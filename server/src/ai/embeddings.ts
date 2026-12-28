import crypto from 'node:crypto';
import type { Config } from '../config.js';

export interface Embedder { model: string; /** True when text leaves this server. */ external: boolean; embed(texts: string[]): Promise<number[][]> }

const DIM = 384;
const tokens = (t: string) => t.toLowerCase().normalize('NFKD').match(/[a-z0-9]+/g) ?? [];

/**
 * Local feature-hashing embedder (unigrams + bigrams, signed hashing, L2 normalised).
 * It is lexical, not truly semantic; it keeps search fully local. Set EMBEDDINGS_PROVIDER
 * to gemini or openai for semantic embeddings.
 */
export const localHashEmbedder: Embedder = {
  model: `local-hash-${DIM}`, external: false,
  async embed(texts) {
    return texts.map((t) => {
      const v = new Float64Array(DIM);
      const toks = tokens(t).map((w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w));
      const feats = [...toks, ...toks.slice(1).map((w, i) => `${toks[i]}_${w}`)];
      for (const f of feats) {
        const h = crypto.createHash('md5').update(f).digest();
        const idx = h.readUInt32LE(0) % DIM;
        v[idx] += h[4] & 1 ? 1 : -1;
      }
      const norm = Math.hypot(...v) || 1;
      return Array.from(v, (x) => x / norm);
    });
  },
};

export function makeEmbedder(cfg: Config): Embedder {
  if (cfg.embeddingsProvider === 'gemini' && cfg.geminiApiKey) {
    const model = process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-2';
    return {
      model: `gemini:${model}`, external: true,
      async embed(texts) {
        const out: number[][] = [];
        for (const text of texts) {
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.geminiApiKey! },
            body: JSON.stringify({ content: { parts: [{ text: text.slice(0, 8000) }] }, outputDimensionality: 768 }),
          });
          if (!res.ok) throw new Error(`Gemini embeddings failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
          const j: any = await res.json();
          out.push(j.embedding?.values ?? j.embeddings?.[0]?.values);
        }
        return out;
      },
    };
  }
  if (cfg.embeddingsProvider === 'openai' && cfg.openaiApiKey) {
    const model = process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small';
    return {
      model: `openai:${model}`, external: !/localhost|127\.0\.0\.1|host\.docker\.internal/.test(cfg.openaiBaseUrl),
      async embed(texts) {
        const res = await fetch(`${cfg.openaiBaseUrl}/embeddings`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.openaiApiKey}` },
          body: JSON.stringify({ model, input: texts.map((t) => t.slice(0, 8000)) }),
        });
        if (!res.ok) throw new Error(`OpenAI embeddings failed: ${res.status}`);
        const j: any = await res.json();
        return j.data.map((d: any) => d.embedding);
      },
    };
  }
  return localHashEmbedder;
}

export const toVectorLiteral = (v: number[]) => `[${v.map((x) => (Number.isFinite(x) ? x.toFixed(6) : '0')).join(',')}]`;
