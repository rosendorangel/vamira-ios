import type { AppContext } from '../context.js';
import { hybridSearch } from './service.js';
import { providerFor, recordUsage } from '../jobs/process.js';
import { redact } from '../ai/safety.js';
import { offlineProvider, AiRefusalError } from '../ai/providers.js';

export interface Citation { id: string; documentId: string; title: string; page: number; snippet: string }

const DEADLINE_Q = /\b(expir|renew|due|deadline|upcoming|next \d+ days|within)\w*/i;

/**
 * Retrieval-augmented answer with verifiable citations. Only sources retrieved from the
 * caller's workspace are given to the model; citations the model returns are checked
 * against that set and anything else is dropped. With no valid citation the answer is
 * marked as insufficient evidence instead of being presented as fact.
 */
export async function answerQuestion(ctx: AppContext, workspaceId: string, question: string, opts: { documentId?: string; history?: { role: string; content: string }[] } = {}) {
  const hits = await hybridSearch(ctx, workspaceId, question, { documentId: opts.documentId }, 8);
  const sources = hits.map((h, i) => ({ id: `S${i + 1}`, documentId: h.documentId, title: h.title ?? 'Untitled', page: h.page, text: h.text }));

  // Structured deadline rows are strong evidence for date questions ("what expires in 90 days?").
  if (DEADLINE_Q.test(question)) {
    const dl = (await ctx.db.query<any>(
      `SELECT dl.due_date, dl.kind, dl.description, dl.page_no, d.id AS document_id, d.title FROM deadlines dl JOIN documents d ON d.id=dl.document_id
       WHERE dl.workspace_id=$1 AND d.deleted_at IS NULL AND dl.status='open' ${opts.documentId ? 'AND d.id=$2' : ''} ORDER BY dl.due_date LIMIT 10`,
      opts.documentId ? [workspaceId, opts.documentId] : [workspaceId])).rows;
    for (const d of dl) sources.push({ id: `S${sources.length + 1}`, documentId: d.document_id, title: d.title ?? 'Untitled', page: d.page_no ?? 1,
      text: `Deadline (${d.kind}) on ${new Date(d.due_date).toISOString().slice(0, 10)}: ${d.description}` });
  }

  let provider = await providerFor(ctx, workspaceId);
  const forModel = provider.external && ctx.cfg.redactBeforeExternalAi ? sources.map((s) => ({ ...s, text: redact(s.text) })) : sources;
  let out;
  try { out = await provider.answer({ question, sources: forModel, history: opts.history ?? [] }); }
  catch (e) { if (!(e instanceof AiRefusalError)) throw e; provider = offlineProvider; out = await provider.answer({ question, sources, history: [] }); }
  await recordUsage(ctx.db, { workspaceId, operation: 'chat', provider: provider.name, model: provider.model, ...out.usage });

  const byId = new Map(sources.map((s) => [s.id, s]));
  const markers = [...out.result.answer.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]);
  const valid = [...new Set([...out.result.citations, ...markers])].filter((id) => byId.has(id));
  // Renumber the citations the answer actually uses as S1..Sn, in order of first appearance; drop unknown markers.
  const order = [...new Set([...markers.filter((id) => byId.has(id)), ...valid])];
  const renum = new Map(order.map((id, i) => [id, `S${i + 1}`]));
  const answerText = out.result.answer.replace(/\[(S\d+)\]/g, (_m, id) => (renum.has(id) ? `[${renum.get(id)}]` : '')).replace(/[ \t]+\n/g, '\n');
  const citations: Citation[] = order.map((id) => { const s = byId.get(id)!; return { id: renum.get(id)!, documentId: s.documentId, title: s.title, page: s.page, snippet: s.text.slice(0, 240) }; });
  const insufficient = out.result.insufficient_evidence || citations.length === 0;
  return {
    answer: insufficient && citations.length === 0 ? "I couldn't find support for an answer in this workspace's documents." + (out.result.insufficient_evidence ? '' : '') : answerText,
    citations,
    insufficientEvidence: insufficient,
    provider: provider.name,
    simulated: provider.name === 'offline',
  };
}
