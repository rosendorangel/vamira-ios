/**
 * Run the launch reference scenario against the configured AI provider (e.g. Gemini).
 * Synthetic documents only. Uses an in-memory database and a temporary data folder.
 *   GEMINI_API_KEY=... npm run scenario:live --workspace server
 * Writes a JSON report to docs/launch/evidence/ when REPORT_PATH is set.
 */
import fs from 'node:fs';
import { setup, client } from '../../test/helpers.js';
import { runScenario } from '../../test/reference/scenario.js';
import { shutdownOcr } from '../ingest/ocr.js';
import { loadConfig } from '../config.js';

const cfg = loadConfig({ masterKey: Buffer.alloc(32) });
const env = await setup({ cfg: { aiProvider: cfg.aiProvider, embeddingsProvider: cfg.embeddingsProvider } });
const api = client(env.app);
const ws = await api.signup('ref-live@example.test');
const started = new Date().toISOString();
const checks = await runScenario(env.ctx, api, ws, (s) => console.log(s));
const usage = (await env.ctx.db.query<any>('SELECT operation, provider, model, count(*)::int AS calls, sum(cost_usd)::float AS cost, avg(latency_ms)::int AS avg_ms FROM ai_usage GROUP BY 1,2,3')).rows;
const passed = checks.filter((c) => c.pass).length;
console.log(`\n${passed}/${checks.length} checks passed with ${env.ctx.ai.name} (${env.ctx.ai.model})`);
console.table(usage);
if (process.env.REPORT_PATH) fs.writeFileSync(process.env.REPORT_PATH, JSON.stringify({ started, provider: env.ctx.ai.name, model: env.ctx.ai.model, passed, total: checks.length, checks, usage }, null, 2));
await shutdownOcr();
await env.ctx.db.close();
