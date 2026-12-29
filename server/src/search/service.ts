import type { AppContext } from '../context.js';
import { localHashEmbedder, toVectorLiteral } from '../ai/embeddings.js';
import { embedderFor } from '../ai/access.js';
import { queryTerms } from '../ai/offline.js';

export interface SearchFilters { categoryId?: string; docType?: string; from?: string; to?: string; documentId?: string; status?: string }
/** `summary` marks the document's own header entry (title and AI summary). It is on no page, so it can't be quoted as one. */
export interface Hit { chunkId: string; documentId: string; page: number; summary: boolean; text: string; score: number; title: string; filename: string | null; docDate: string | null; category: string | null }

/**
 * Hybrid retrieval: Postgres full-text rank + pgvector cosine similarity, fused with
 * reciprocal-rank fusion. The workspace filter is applied inside both SQL queries,
 * before ranking, so other workspaces' chunks are never candidates.
 */
export async function hybridSearch(ctx: AppContext, workspaceId: string, query: string, filters: SearchFilters = {}, limit = 8): Promise<Hit[]> {
  const where: string[] = ['c.workspace_id = $1', 'd.deleted_at IS NULL', 'd.workspace_id = $1'];
  const params: unknown[] = [workspaceId];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
  if (filters.categoryId) add('d.category_id = ?', filters.categoryId);
  if (filters.docType) add('d.doc_type ILIKE ?', `%${filters.docType}%`);
  if (filters.from) add('d.doc_date >= ?', filters.from);
  if (filters.to) add('d.doc_date <= ?', filters.to);
  if (filters.documentId) add('d.id = ?', filters.documentId);
  if (filters.status) add('d.status = ?', filters.status);
  const base = `FROM chunks c JOIN documents d ON d.id = c.document_id LEFT JOIN categories cat ON cat.id = d.category_id WHERE ${where.join(' AND ')}`;
  const cols = 'c.id, c.document_id, c.page_no, c.text, d.title, d.filename, d.doc_date, cat.name AS category';

  const terms = queryTerms(query);
  const tsq = terms.length ? terms.join(' | ') : null;
  const fts = tsq
    ? (await ctx.db.query<any>(`SELECT ${cols}, ts_rank(c.tsv, to_tsquery('english', $${params.length + 1})) AS r ${base} AND c.tsv @@ to_tsquery('english', $${params.length + 1}) ORDER BY r DESC LIMIT 40`,
      [...params, tsq.replace(/[^\p{L}\p{N}| ]/gu, '')])).rows
    : [];
  // Documents filed while external AI was off keep local vectors, so those are searched as well.
  const active = await embedderFor(ctx, workspaceId);
  const vectorHits = async (e: typeof active) => (await ctx.db.query<any>(`SELECT ${cols}, 1 - (c.embedding <=> $${params.length + 1}::vector) AS r ${base} AND c.embedding_model = $${params.length + 2} ORDER BY c.embedding <=> $${params.length + 1}::vector LIMIT 40`,
    [...params, toVectorLiteral((await e.embed([query]))[0]), e.model])).rows;
  const vec = [await vectorHits(active), ...(active.external ? [await vectorHits(localHashEmbedder)] : [])];

  const fused = new Map<string, Hit>();
  const K = 60;
  const addList = (rows: any[], weight: number, minScore = -Infinity) => rows.forEach((r, i) => {
    if (r.r < minScore) return;
    const prev = fused.get(r.id);
    const s = weight / (K + i + 1);
    if (prev) prev.score += s;
    else fused.set(r.id, { chunkId: r.id, documentId: r.document_id, page: r.page_no || 1, summary: !r.page_no, text: r.text, score: s, title: r.title, filename: r.filename, docDate: r.doc_date ? new Date(r.doc_date).toISOString().slice(0, 10) : null, category: r.category });
  });
  addList(fts, 1.0);
  for (const v of vec) addList(v, 1.0, 0.05);
  return [...fused.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Collapse chunk hits to one result per document for the library search UI. */
export function groupByDocument(hits: Hit[]) {
  const seen = new Map<string, Hit>();
  for (const h of hits) if (!seen.has(h.documentId)) seen.set(h.documentId, h);
  return [...seen.values()];
}
