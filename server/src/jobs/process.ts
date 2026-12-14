import type { AppContext } from '../context.js';
import type { Db } from '../db/index.js';
import { uuid, sha256, isoDate } from '../lib/util.js';
import { detectKind, isImage } from '../ingest/filetype.js';
import { enhanceScan, BLUR_THRESHOLD } from '../ingest/image.js';
import { ocrImage } from '../ingest/ocr.js';
import { extractBornDigital, type PageText } from '../ingest/extract.js';
import { imagesToPdf } from '../ingest/pdf.js';
import { ocrScannedPdfPages, MAX_OCR_PAGES } from '../ingest/pdfocr.js';
import { detectInjection, detectSensitive, redact } from '../ai/safety.js';
import { validateClassification } from '../ai/validate.js';
import { offlineProvider, estimateCost, AiRefusalError, type AiProvider } from '../ai/providers.js';
import { toVectorLiteral } from '../ai/embeddings.js';
import { buildFilename } from '../lib/naming.js';
import { chunkPages } from '../search/chunk.js';

const EXT: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/webp': 'webp', 'text/plain': 'txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx' };

export async function recordUsage(db: Db, e: { workspaceId: string; documentId?: string | null; operation: string; provider: string; model: string; inputTokens: number; outputTokens: number; latencyMs: number }) {
  await db.query('INSERT INTO ai_usage (id,workspace_id,document_id,operation,provider,model,input_tokens,output_tokens,cost_usd,latency_ms) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [uuid(), e.workspaceId, e.documentId ?? null, e.operation, e.provider, e.model, e.inputTokens, e.outputTokens, estimateCost(e.model, e), e.latencyMs]);
}

/** Choose the provider for a workspace: workspaces that disallow external AI always use the local engine. */
export async function providerFor(ctx: AppContext, workspaceId: string): Promise<AiProvider> {
  if (!ctx.ai.external) return ctx.ai;
  const { rows } = await ctx.db.query<{ allow_external_ai: boolean }>('SELECT allow_external_ai FROM workspaces WHERE id=$1', [workspaceId]);
  return rows[0]?.allow_external_ai ? ctx.ai : offlineProvider;
}

/**
 * The processing pipeline. Idempotent: every derived artefact for the document is rebuilt
 * inside one transaction at the end, so a retry after any failure never duplicates rows.
 */
export async function processDocument(ctx: AppContext, documentId: string) {
  const { db, storage } = ctx;
  const doc = (await db.query<any>('SELECT d.*, w.naming_template FROM documents d JOIN workspaces w ON w.id=d.workspace_id WHERE d.id=$1 AND d.deleted_at IS NULL', [documentId])).rows[0];
  if (!doc) return;
  const files = (await db.query<any>(`SELECT * FROM document_files WHERE document_id=$1 AND kind IN ('original','original_page') ORDER BY page_no NULLS FIRST`, [documentId])).rows;

  // 1) Text extraction: OCR for images (after enhancement), text layer for born-digital files.
  const pages: PageText[] = [];
  const pageImages: Buffer[] = [];
  let skippedOcrPages = 0;
  for (const f of files) {
    const data = await storage.get(f.storage_key);
    const kind = detectKind(data, doc.original_filename + (f.mime_type === 'text/plain' ? '.txt' : f.mime_type.includes('word') ? '.docx' : f.mime_type.includes('sheet') ? '.xlsx' : ''));
    if (!kind) throw new Error('Stored original has an unrecognised format');
    if (isImage(kind)) {
      let enhanced;
      try { enhanced = await enhanceScan(data); }
      catch { throw new Error(kind === 'heic' ? 'This HEIC photo could not be decoded. Export it as JPEG and upload again.' : 'Image could not be decoded'); }
      pageImages.push(enhanced.image);
      const o = await ocrImage(enhanced.image);
      pages.push({ page: pages.length + 1, text: o.text, engine: 'tesseract-local', confidence: o.confidence, sharpness: enhanced.sharpness });
    } else {
      let extracted = await extractBornDigital(kind, data);
      if (kind === 'pdf') {
        const r = await ocrScannedPdfPages(data, extracted);
        extracted = r.pages;
        skippedOcrPages += r.skipped;
      }
      for (const p of extracted) pages.push({ ...p, page: pages.length + 1 });
    }
  }
  const fullText = pages.map((p) => `[[page ${p.page}]]\n${p.text}`).join('\n\n');
  const plainLen = pages.reduce((n, p) => n + p.text.trim().length, 0);

  // 2) Safety screening on untrusted text.
  const injection = detectInjection(fullText);
  const sensitive = detectSensitive(fullText);
  const reasons: string[] = [];
  if (plainLen < 20) reasons.push('Very little readable text was found');
  if (skippedOcrPages) reasons.push(`Only the first ${MAX_OCR_PAGES} scanned pages were read; ${skippedOcrPages} more were skipped`);
  const lowOcr = pages.filter((p) => p.confidence !== null && p.confidence < 0.6);
  if (lowOcr.length) reasons.push(`Low OCR confidence on page(s) ${lowOcr.map((p) => p.page).join(', ')}`);
  // OCR can misread digits on a soft photo without lowering its confidence ($2?.6? read as $27.67 at 94%).
  const blurryPages = pages.filter((p) => p.sharpness != null && p.sharpness < BLUR_THRESHOLD).map((p) => p.page);
  if (blurryPages.length) reasons.push(`The photo of page ${blurryPages.join(', ')} looks blurry, so numbers may be misread. Check amounts and dates against the photo, or retake it.`);
  if (injection.length) reasons.push('Document contains text that looks like instructions to an AI. It was treated as data only.');

  // 3) Learned preferences (deterministic, no LLM call) and classification.
  const cats = (await db.query<{ id: string; slug: string; name: string }>('SELECT id, slug, name FROM categories WHERE workspace_id=$1 ORDER BY name', [doc.workspace_id])).rows;
  const prefs = (await db.query<{ kind: string; match_key: string; value: any }>('SELECT kind, match_key, value FROM preferences WHERE workspace_id=$1', [doc.workspace_id])).rows;
  const lowerText = fullText.toLowerCase();
  const issuerPref = prefs.find((p) => p.kind === 'issuer_category' && p.match_key.length >= 3 && lowerText.includes(p.match_key));
  const hints = prefs.slice(0, 30).map((p) => p.kind === 'issuer_category' ? `Documents from "${p.match_key}" belong in category ${p.value.category}` : `${p.kind}: ${p.match_key} -> ${JSON.stringify(p.value)}`);

  let provider = await providerFor(ctx, doc.workspace_id);
  const textForAi = provider.external && ctx.cfg.redactBeforeExternalAi ? redact(fullText) : fullText;
  let raw;
  try {
    raw = await provider.classify({ text: textForAi.slice(0, 60000), categories: cats, hints, preferredCategory: issuerPref?.value.category });
  } catch (e) {
    if (!(e instanceof AiRefusalError)) throw e; // network/5xx: let the job retry
    reasons.push('The AI provider declined this document; classified with the local engine');
    provider = offlineProvider;
    raw = await provider.classify({ text: fullText, categories: cats, hints, preferredCategory: issuerPref?.value.category });
  }
  await recordUsage(db, { workspaceId: doc.workspace_id, documentId, operation: 'classify', provider: provider.name, model: provider.model, ...raw.usage });
  const { result: c, reasons: vReasons, deadlineUncertainty } = validateClassification(raw.result, fullText, new Set(cats.map((x) => x.slug)));
  if (issuerPref && c.category !== issuerPref.value.category) reasons.push(`Differs from your usual filing for "${issuerPref.match_key}"`);
  reasons.push(...vReasons);
  if (c.embedded_instructions_detected && !injection.length) reasons.push('The AI noticed instructions embedded in the document. They were ignored.');
  const flagged = injection.length > 0 || c.embedded_instructions_detected;
  // A deadline read from a blurry page is unconfirmed even when the text looks clean.
  for (const [i, d] of c.deadlines.entries()) {
    const pg = d.page ?? (pages.length === 1 ? 1 : null);
    if (!deadlineUncertainty[i] && pg && blurryPages.includes(pg)) deadlineUncertainty[i] = `The photo of page ${pg} is blurry, so this date may be misread.`;
  }
  const unconfirmedDates = deadlineUncertainty.some(Boolean);
  const needsReview = c.confidence < ctx.cfg.reviewThreshold || flagged || plainLen < 20 || lowOcr.length > 0 || unconfirmedDates || blurryPages.length > 0;
  if (c.confidence < ctx.cfg.reviewThreshold) reasons.unshift(`Classification confidence ${Math.round(c.confidence * 100)}% is below the ${Math.round(ctx.cfg.reviewThreshold * 100)}% auto-file threshold`);
  const category = cats.find((x) => x.slug === c.category);

  // 4) Optimised derivative PDF for scans.
  let derivative: { key: string; data: Buffer } | null = null;
  if (pageImages.length) { derivative = { key: uuid(), data: await imagesToPdf(pageImages) }; await storage.put(derivative.key, derivative.data); }

  // Reprocessing must never undo the user's corrections: keep every column, field, tag and deadline they set.
  const userEdits = new Set((await db.query<{ changes: Record<string, unknown> }>(`SELECT changes FROM classification_history WHERE document_id=$1 AND actor='user'`, [documentId])).rows.flatMap((r) => Object.keys(r.changes)));
  const keep = <T,>(key: string, current: T, ai: T) => (userEdits.has(key) ? current : ai);
  const eff = {
    title: keep('title', doc.title, c.title), docType: keep('docType', doc.doc_type, c.document_type), issuer: keep('issuer', doc.issuer, c.issuer),
    docDate: keep('docDate', isoDate(doc.doc_date), c.document_date), categoryId: keep('category', doc.category_id, category?.id ?? null),
  };
  const userDeadlines = (await db.query<{ kind: string; due_date: unknown }>(`SELECT kind, due_date FROM deadlines WHERE document_id=$1 AND source='user'`, [documentId])).rows.map((r) => `${r.kind}|${isoDate(r.due_date as any)}`);
  const priorStatus = new Map((await db.query<{ kind: string; due_date: unknown; status: string }>(`SELECT kind, due_date, status FROM deadlines WHERE document_id=$1 AND source<>'user'`, [documentId])).rows
    .filter((r) => r.status === 'done' || r.status === 'dismissed').map((r) => [`${r.kind}|${isoDate(r.due_date as any)}`, r.status]));
  const userFieldRows = (await db.query<{ key: string; value: string }>(`SELECT key, value FROM document_fields WHERE document_id=$1 AND source='user' ORDER BY key`, [documentId])).rows;
  const userFieldKeys = new Set(userFieldRows.map((r) => r.key));
  const header = `${eff.docType}. ${eff.issuer ?? ''}. ${eff.title}. ${c.summary}${userFieldRows.length ? ` Corrected by the user: ${userFieldRows.map((f) => `${f.key.replace(/_/g, ' ')} ${f.value}`).join('; ')}.` : ''}`;

  // 5) Chunk + embed for hybrid search.
  const chunks = chunkPages(pages);
  const vectors = chunks.length ? await ctx.embedder.embed(chunks.map((ch) => `${eff.title}\n${ch.text}`)) : [];
  const headerVec = (await ctx.embedder.embed([header]))[0];

  const ext = EXT[doc.mime_type] ?? 'bin';
  const filename = userEdits.has('filename') ? doc.filename : buildFilename(doc.naming_template, { date: eff.docDate, issuer: eff.issuer, type: eff.docType, description: eff.title }, ext);
  const oldDerivatives = (await db.query<{ storage_key: string }>(`SELECT storage_key FROM document_files WHERE document_id=$1 AND kind='derivative_pdf'`, [documentId])).rows;

  await db.tx(async (t) => {
    for (const tbl of ['document_pages', 'chunks']) await t.query(`DELETE FROM ${tbl} WHERE document_id=$1`, [documentId]);
    await t.query(`DELETE FROM document_fields WHERE document_id=$1 AND source<>'user'`, [documentId]);
    await t.query(`DELETE FROM deadlines WHERE document_id=$1 AND source<>'user'`, [documentId]);
    if (!userEdits.has('tags')) await t.query(`DELETE FROM document_tags WHERE document_id=$1`, [documentId]);
    await t.query(`DELETE FROM document_files WHERE document_id=$1 AND kind='derivative_pdf'`, [documentId]);
    for (const p of pages) await t.query('INSERT INTO document_pages (document_id,page_no,text,ocr_engine,ocr_confidence,sharpness) VALUES ($1,$2,$3,$4,$5,$6)', [documentId, p.page, p.text, p.engine, p.confidence, p.sharpness ?? null]);
    for (const f of c.fields.filter((x) => !userFieldKeys.has(x.key.slice(0, 60)))) await t.query('INSERT INTO document_fields (id,document_id,key,value,value_type,page_no,source,evidence) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [uuid(), documentId, f.key.slice(0, 60), f.value.slice(0, 500), f.type, f.page, f.source, f.evidence?.slice(0, 300) ?? null]);
    if (!userEdits.has('tags')) for (const tag of c.tags) await t.query('INSERT INTO document_tags (document_id,tag) VALUES ($1,$2) ON CONFLICT DO NOTHING', [documentId, tag.slice(0, 40)]);
    for (const [i, d] of c.deadlines.entries()) {
      const key = `${d.kind}|${d.date}`;
      if (userDeadlines.includes(key)) continue;
      const uncertainty = deadlineUncertainty[i];
      await t.query('INSERT INTO deadlines (id,document_id,workspace_id,kind,due_date,description,page_no,source,status,uncertainty) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [uuid(), documentId, doc.workspace_id, d.kind, d.date, d.description.slice(0, 300), d.page, d.source, uncertainty ? 'unconfirmed' : priorStatus.get(key) ?? 'open', uncertainty]);
    }
    await t.query('INSERT INTO chunks (id,document_id,workspace_id,page_no,chunk_index,text,embedding,embedding_model) VALUES ($1,$2,$3,0,-1,$4,$5,$6)',
      [uuid(), documentId, doc.workspace_id, header, toVectorLiteral(headerVec), ctx.embedder.model]);
    for (const [i, ch] of chunks.entries()) await t.query('INSERT INTO chunks (id,document_id,workspace_id,page_no,chunk_index,text,embedding,embedding_model) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [uuid(), documentId, doc.workspace_id, ch.page, i, ch.text, toVectorLiteral(vectors[i]), ctx.embedder.model]);
    if (derivative) await t.query(`INSERT INTO document_files (id,document_id,kind,storage_key,mime_type,size_bytes,sha256) VALUES ($1,$2,'derivative_pdf',$3,'application/pdf',$4,$5)`,
      [uuid(), documentId, derivative.key, derivative.data.length, sha256(derivative.data)]);
    await t.query(
      `UPDATE documents SET status=$2, title=$3, filename=$4, category_id=$5, doc_type=$6, issuer=$7, doc_date=$8, summary=$9, confidence=$10,
         review_reasons=$11, flags=$12, ai_provider=$13, ai_model=$14, page_count=$15, last_error=NULL, updated_at=now() WHERE id=$1`,
      [documentId, needsReview ? 'needs_review' : 'filed', eff.title, filename, eff.categoryId, eff.docType, eff.issuer, isoDate(eff.docDate), c.summary, c.confidence,
        JSON.stringify([...new Set(reasons)]), JSON.stringify({ injection_suspected: flagged, sensitive, redacted_for_ai: provider.external && ctx.cfg.redactBeforeExternalAi }),
        provider.name, raw.usage.model ?? provider.model, Math.max(pages.length, 1)]);
    await t.query('INSERT INTO classification_history (id,document_id,actor,changes) VALUES ($1,$2,$3,$4)',
      [uuid(), documentId, 'ai', JSON.stringify({ provider: provider.name, model: raw.usage.model ?? provider.model, category: c.category, document_type: c.document_type, confidence: c.confidence, filename })]);
  });
  for (const o of oldDerivatives) await storage.delete(o.storage_key);
}

/** Re-embed the document's summary chunk after a user correction, so search and answers use the corrected facts. */
export async function refreshHeaderChunk(ctx: AppContext, documentId: string) {
  const d = (await ctx.db.query<any>('SELECT workspace_id, title, doc_type, issuer, summary FROM documents WHERE id=$1', [documentId])).rows[0];
  if (!d) return;
  const userFields = (await ctx.db.query<{ key: string; value: string }>(`SELECT key, value FROM document_fields WHERE document_id=$1 AND source='user' ORDER BY key`, [documentId])).rows;
  const header = `${d.doc_type ?? ''}. ${d.issuer ?? ''}. ${d.title ?? ''}. ${d.summary ?? ''}${userFields.length ? ` Corrected by the user: ${userFields.map((f) => `${f.key.replace(/_/g, ' ')} ${f.value}`).join('; ')}.` : ''}`;
  const vec = (await ctx.embedder.embed([header]))[0];
  await ctx.db.tx(async (t) => {
    await t.query('DELETE FROM chunks WHERE document_id=$1 AND chunk_index=-1', [documentId]);
    await t.query('INSERT INTO chunks (id,document_id,workspace_id,page_no,chunk_index,text,embedding,embedding_model) VALUES ($1,$2,$3,0,-1,$4,$5,$6)',
      [uuid(), documentId, d.workspace_id, header, toVectorLiteral(vec), ctx.embedder.model]);
  });
}
