import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { offlineProvider, type AiProvider } from '../src/ai/providers.js';
import { localHashEmbedder, type Embedder } from '../src/ai/embeddings.js';

/** Everything that would have left the server. */
let sent: string[] = [];
const spyAi: AiProvider = { ...offlineProvider, name: 'gemini', model: 'spy', external: true,
  classify(i) { sent.push(JSON.stringify(i)); return offlineProvider.classify(i); },
  answer(i) { sent.push(JSON.stringify(i)); return offlineProvider.answer(i); } };
const spyEmbedder: Embedder = { model: 'spy-embedding', external: true, embed(t) { sent.push(...t); return localHashEmbedder.embed(t); } };

const SSN = '512-44-7788', CARD = '4111 1111 1111 1111', ACCT = '9988776655';
const text = (co: string) => `${co} CREDIT UNION\nLoan statement for Rowan Example\nSocial Security: ${SSN}\nCard ${CARD}\nAccount number: ${ACCT}\nThe balloon payment clause is on this page.\nAmount due $410.00 by 2027-03-20`;
const leaked = () => [SSN, CARD, ACCT].filter((n) => sent.join('\n').includes(n));

describe('what reaches an external AI service', () => {
  let env: Awaited<ReturnType<typeof setup>>; let api: ReturnType<typeof client>; let w: any;
  const models = async () => (await env.ctx.db.query<{ m: string }>('SELECT DISTINCT embedding_model m FROM chunks WHERE workspace_id=$1 ORDER BY 1', [w.personal])).rows.map((r) => r.m);
  const find = async () => (await api.get(`/api/workspaces/${w.personal}/search?q=balloon%20payment`)).data;
  beforeAll(async () => { env = await setup({ ai: spyAi }); env.ctx.embedder = spyEmbedder; api = client(env.app); w = await api.signup('privacy@example.test'); });
  beforeEach(() => { sent = []; });
  afterAll(async () => { await env.ctx.db.close(); });

  it('masks SSN, card and account numbers in classification, indexing, corrections, search and questions', async () => {
    const id = (await api.upload(w.personal, [{ name: 'a.txt', data: Buffer.from(text('HARBOR')) }])).data.documents[0].id;
    await drain(env.ctx);
    await api.patch(`/api/workspaces/${w.personal}/documents/${id}`, { title: `Loan account number ${ACCT}` });
    await api.get(`/api/workspaces/${w.personal}/search?q=${encodeURIComponent(SSN)}`);
    const r = await api.post(`/api/workspaces/${w.personal}/chat`, { question: `Is ${SSN} on my loan statement?`, history: [{ role: 'user', content: `My card is ${CARD}` }] });
    expect(r.status).toBe(200);
    expect(sent.length).toBeGreaterThan(4);
    expect(leaked()).toEqual([]);
  });

  it('sends nothing at all once external AI is off, and search still finds older documents', async () => {
    expect((await api.patch(`/api/workspaces/${w.personal}`, { allowExternalAi: false })).status).toBe(200);
    expect(await models()).toEqual([localHashEmbedder.model]);
    const id = (await api.upload(w.personal, [{ name: 'b.txt', data: Buffer.from(text('MERIDIAN')) }])).data.documents[0].id;
    await drain(env.ctx);
    await api.patch(`/api/workspaces/${w.personal}/documents/${id}`, { title: 'Second loan' });
    expect(JSON.stringify(await find())).toContain('Second loan');
    await api.post(`/api/workspaces/${w.personal}/chat`, { question: 'When is the loan payment due?' });
    expect(sent).toEqual([]);
  });

  it('keeps documents filed locally searchable after external AI is turned back on', async () => {
    await api.patch(`/api/workspaces/${w.personal}`, { allowExternalAi: true });
    expect(JSON.stringify(await find())).toContain('Second loan');
    expect(sent).toEqual(['balloon payment']);
  });
});
