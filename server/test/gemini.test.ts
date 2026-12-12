import { describe, it, expect } from 'vitest';
import { _geminiProviderForTests as geminiProvider, offlineProvider } from '../src/ai/providers.js';
import { loadConfig } from '../src/config.js';

const cats = [{ slug: 'invoices', name: 'Invoices' }, { slug: 'other', name: 'Other' }];
const text = 'NORTHWIND CLOUD SERVICES LLC\nInvoice Number: INV-1\nTotal: $10.00';

async function goodBody() {
  const { result } = await offlineProvider.classify({ text, categories: cats, hints: [] });
  return { candidates: [{ content: { parts: [{ text: 'thinking...', thought: true }, { text: JSON.stringify(result) }] } }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, thoughtsTokenCount: 20 } };
}

describe('Gemini provider resilience', () => {
  const cfg = loadConfig({ dataDir: '/tmp/vamira-gemini-test' });
  cfg.geminiApiKey = 'test'; cfg.geminiModel = 'main-model'; cfg.geminiFallbackModel = 'backup-model'; cfg.geminiThinkingLevel = 'low';

  it('retries an overloaded model, then falls back, and reports the model that answered', async () => {
    const calls: { model: string; body: any }[] = [];
    const body = await goodBody();
    const fakeFetch = (async (url: string, init: any) => {
      const model = url.match(/models\/([^:]+):/)![1];
      calls.push({ model, body: JSON.parse(init.body) });
      if (model === 'main-model') return new Response('{"error":{"code":503}}', { status: 503 });
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;
    const p = geminiProvider(cfg, fakeFetch, [1, 1]);
    const out = await p.classify({ text, categories: cats, hints: [] });
    expect(calls.filter((c) => c.model === 'main-model')).toHaveLength(3);
    expect(calls.at(-1)!.model).toBe('backup-model');
    expect(calls[0].body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
    expect(out.usage).toMatchObject({ model: 'backup-model', inputTokens: 100, outputTokens: 70 });
    expect(out.result.category).toBeTruthy();
  });

  it('does not retry a request the API rejects outright', async () => {
    let n = 0;
    const fakeFetch = (async () => { n++; return new Response('{"error":{"code":403}}', { status: 403 }); }) as unknown as typeof fetch;
    await expect(geminiProvider(cfg, fakeFetch, [1, 1]).classify({ text, categories: cats, hints: [] })).rejects.toThrow(/403/);
    expect(n).toBe(1);
  });
});
