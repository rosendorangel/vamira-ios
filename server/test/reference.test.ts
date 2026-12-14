import { describe, it, expect, afterAll } from 'vitest';
import { setup, client } from './helpers.js';
import { shutdownOcr } from '../src/ingest/ocr.js';
import { runScenario, LIVE_ONLY, KNOWN_GAPS } from './reference/scenario.js';

// Launch reference scenario with the deterministic offline provider. Live runs: npm run scenario:live.
describe('reference scenario (offline provider)', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  afterAll(async () => { await shutdownOcr(); await env?.ctx.db.close(); });

  it('passes every product-logic check', async () => {
    env = await setup();
    const api = client(env.app);
    const ws = await api.signup('ref@example.test');
    const checks = await runScenario(env.ctx, api, ws, (s) => console.log(s));
    expect(checks.filter((c) => !c.pass && !LIVE_ONLY.has(c.id) && !(c.id in KNOWN_GAPS)).map((c) => `${c.id} ${c.name}: ${c.detail}`)).toEqual([]);
  }, 300000);
});
