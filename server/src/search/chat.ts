import type { AppContext } from '../context.js';
import { hybridSearch } from './service.js';
import { recordUsage } from '../jobs/process.js';
import { providerFor } from '../ai/access.js';
import { redact } from '../ai/safety.js';
import { claimFor, supportingPage, supportingQuote } from './quote.js';
import { BLUR_THRESHOLD } from '../ingest/image.js';
import { offlineProvider, AiRefusalError } from '../ai/providers.js';

export interface Citation { id: string; documentId: string; title: string; page: number; snippet: string; quote: string | null }

const DEADLINE_Q = /\b(expir|renew|due|deadline|upcoming|next \d+ days|within)\w*/i;

/**
 * Retrieval-augmented answer with verifiable citations. Only sources retrieved from the
 * caller's workspace are given to the model; citations the model returns are checked
 * against that set and anything else is dropped. With no valid citation the answer is
 * marked as insufficient evidence instead of being presented as fact.
 */
export async function answerQuestion(ctx: AppContext, workspaceId: string, question: string, opts: { documentId?: string; history?: { role: string; content: string }[] } = {}) {
  const hits = await hybridSearch(ctx, workspaceId, question, { documentId: opts.documentId }, 8);
  const blurry = new Set(hits.length ? (await ctx.db.query<{ document_id: string; page_no: number }>(
    `SELECT document_id, page_no FROM document_pages WHERE document_id = ANY($1::uuid[]) AND sharpness IS NOT NULL AND sharpness < ${BLUR_THRESHOLD}`, [[...new Set(hits.map((h) => h.documentId))]])).rows.map((r) => `${r.document_id}#${r.page_no}`) : []);
  const sources = hits.map((h, i) => ({ id: `S${i + 1}`, documentId: h.documentId, title: h.title ?? 'Untitled', page: h.page, summary: h.summary,
    text: blurry.has(`${h.documentId}#${h.page}`) ? `[LOW-QUALITY PHOTO: numbers on this page may be misread by OCR]\n${h.text}` : h.text }));

  // Structured deadline rows are strong evidence for date questions ("what expires in 90 days?").
  if (DEADLINE_Q.test(question)) {
    const dl = (await ctx.db.query<any>(
      `SELECT dl.due_date, dl.kind, dl.description, dl.page_no, dl.status, dl.uncertainty, d.id AS document_id, d.title FROM deadlines dl JOIN documents d ON d.id=dl.document_id
       WHERE dl.workspace_id=$1 AND d.deleted_at IS NULL AND dl.status IN ('open','unconfirmed') ${opts.documentId ? 'AND d.id=$2' : ''} ORDER BY dl.due_date LIMIT 10`,
      opts.documentId ? [workspaceId, opts.documentId] : [workspaceId])).rows;
    for (const d of dl) sources.push({ id: `S${sources.length + 1}`, documentId: d.document_id, title: d.title ?? 'Untitled', page: d.page_no ?? 1, summary: false,
      text: d.status === 'unconfirmed'
        ? `UNCONFIRMED deadline (${d.kind}), not yet confirmed by the user: ${d.uncertainty ?? ''} Vamira's reading: ${new Date(d.due_date).toISOString().slice(0, 10)}: ${d.description}`
        : `Deadline (${d.kind}) on ${new Date(d.due_date).toISOString().slice(0, 10)}: ${d.description}` });
  }

  let provider = await providerFor(ctx, workspaceId);
  // The question, the earlier messages and document titles can hold the same numbers as the documents, so all are masked.
  const mask = provider.external && ctx.cfg.redactBeforeExternalAi ? redact : (s: string) => s;
  const forModel = sources.map((s) => ({ ...s, title: mask(s.title), text: mask(s.text) }));
  let out;
  try { out = await provider.answer({ question: mask(question), sources: forModel, history: (opts.history ?? []).map((h) => ({ ...h, content: mask(h.content) })) }); }
  catch (e) { if (!(e instanceof AiRefusalError)) throw e; provider = offlineProvider; out = await provider.answer({ question, sources, history: [] }); }
  await recordUsage(ctx.db, { workspaceId, operation: 'chat', provider: provider.name, model: provider.model, ...out.usage });

  const byId = new Map(sources.map((s) => [s.id, s]));
  // A document's summary entry is on no page. When the answer leans on it, cite the page that really holds the value.
  const cited = [...new Set([...out.result.answer.matchAll(/\bS\d+\b/g)].map((m) => m[0]).concat(out.result.citations))].filter((id) => byId.has(id));
  const docIds = [...new Set(cited.map((id) => byId.get(id)!.documentId))];
  const pageRows = docIds.length ? (await ctx.db.query<{ document_id: string; page_no: number; text: string }>(
    'SELECT p.document_id, p.page_no, p.text FROM document_pages p JOIN documents d ON d.id=p.document_id WHERE d.workspace_id=$1 AND p.document_id = ANY($2::uuid[]) ORDER BY p.page_no', [workspaceId, docIds])).rows : [];
  const pagesOf = (documentId: string) => pageRows.filter((p) => p.document_id === documentId).map((p) => ({ page: p.page_no, text: p.text }));
  for (const id of cited) {
    const s = byId.get(id)!;
    const real = s.summary ? supportingPage(pagesOf(s.documentId), claimFor(out.result.answer, id)) : null;
    if (real) { s.page = real.page; s.text = real.text; }
  }
  const quoteFor = (id: string) => { const s = byId.get(id)!; const p = pagesOf(s.documentId).find((x) => x.page === s.page); return p ? supportingQuote(p.text, claimFor(out.result.answer, id)) : null; };
  // Several chunks from the same page are one citation to the reader: point them all at the first.
  const firstForPage = new Map<string, string>();
  const canon = (id: string) => {
    const s = byId.get(id);
    if (!s) return undefined;
    const key = `${s.documentId}#${s.page}`;
    if (!firstForPage.has(key)) firstForPage.set(key, id);
    return firstForPage.get(key)!;
  };
  // Models write [S1] or grouped [S1, S3]; accept both.
  const GROUP = /\[(S\d+(?:\s*,\s*S\d+)*)\]/g;
  const markers = [...out.result.answer.matchAll(GROUP)].flatMap((m) => m[1].split(/\s*,\s*/)).map(canon).filter((x): x is string => !!x);
  const listed = out.result.citations.map(canon).filter((x): x is string => !!x);
  // Renumber the citations the answer actually uses as S1..Sn, in order of first appearance; drop unknown markers.
  const order = [...new Set([...markers, ...listed])];
  const renum = new Map(order.map((id, i) => [id, `S${i + 1}`]));
  const answerText = out.result.answer.replace(GROUP, (_m, group: string) => {
    const ids = [...new Set(group.split(/\s*,\s*/).map(canon).filter((x): x is string => !!x && renum.has(x)))];
    return ids.map((id) => `[${renum.get(id)}]`).join('');
  }).replace(/[ \t]+([.,;:])/g, '$1').replace(/[ \t]+\n/g, '\n');
  const citations: Citation[] = order.map((id) => { const s = byId.get(id)!; return { id: renum.get(id)!, documentId: s.documentId, title: s.title, page: s.page, snippet: s.text.slice(0, 240), quote: quoteFor(id) }; });
  const insufficient = out.result.insufficient_evidence || citations.length === 0;
  return {
    answer: insufficient && citations.length === 0 ? "I couldn't find support for an answer in this workspace's documents." : answerText,
    citations,
    insufficientEvidence: insufficient,
    provider: provider.name,
    simulated: provider.name === 'offline',
  };
}
