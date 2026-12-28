import type { AppContext } from '../context.js';
import { offlineProvider, type AiProvider } from './providers.js';
import { localHashEmbedder, toVectorLiteral, type Embedder } from './embeddings.js';
import { redact } from './safety.js';

/**
 * The only way to reach an AI service for a workspace. Both functions apply the owner's "Allow external AI" switch,
 * so nothing else should call ctx.ai or ctx.embedder directly with document text or questions.
 */
async function allowsExternal(ctx: AppContext, workspaceId: string) {
  const { rows } = await ctx.db.query<{ allow_external_ai: boolean }>('SELECT allow_external_ai FROM workspaces WHERE id=$1', [workspaceId]);
  return rows[0]?.allow_external_ai === true;
}

export async function providerFor(ctx: AppContext, workspaceId: string): Promise<AiProvider> {
  return !ctx.ai.external || (await allowsExternal(ctx, workspaceId)) ? ctx.ai : offlineProvider;
}

/** Search indexing sends text too, so it follows the same switch and the same masking of SSNs, cards and accounts. */
export async function embedderFor(ctx: AppContext, workspaceId: string): Promise<Embedder> {
  const e = ctx.embedder;
  if (!e.external) return e;
  if (!(await allowsExternal(ctx, workspaceId))) return localHashEmbedder;
  return ctx.cfg.redactBeforeExternalAi ? { ...e, embed: (texts) => e.embed(texts.map(redact)) } : e;
}

/** After external AI is turned off, rebuild the search index locally so meaning-based search keeps working. */
export async function reindexLocally(ctx: AppContext, workspaceId: string) {
  for (;;) {
    const { rows } = await ctx.db.query<{ id: string; text: string }>('SELECT id, text FROM chunks WHERE workspace_id=$1 AND embedding_model IS DISTINCT FROM $2 LIMIT 200', [workspaceId, localHashEmbedder.model]);
    if (!rows.length) return;
    const vectors = await localHashEmbedder.embed(rows.map((r) => r.text));
    for (const [i, r] of rows.entries()) await ctx.db.query('UPDATE chunks SET embedding=$2, embedding_model=$3 WHERE id=$1', [r.id, toVectorLiteral(vectors[i]), localHashEmbedder.model]);
  }
}
