import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { VENDOR_INVOICE_TXT } from '../src/scripts/fixtures.js';

const SECRET_NOTE = `GREENFIELD MEDICAL CLINIC
Patient visit summary. Account Number: MED-99341
Diagnosis code recorded. Follow-up due by 2027-01-15.`;

describe('workspace isolation', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  const alice = () => client(env.app);
  let a: ReturnType<typeof client>, b: ReturnType<typeof client>;
  let aw: { personal: string; business: string }, bw: { personal: string; business: string };
  let medId: string, invoiceId: string;

  beforeAll(async () => {
    env = await setup();
    a = alice(); b = client(env.app);
    aw = await a.signup('alice@example.test');
    bw = await b.signup('bob@example.test');
    medId = (await a.upload(aw.personal, [{ name: 'clinic.txt', data: Buffer.from(SECRET_NOTE) }])).data.documents[0].id;
    invoiceId = (await a.upload(aw.business, [{ name: 'invoice.txt', data: Buffer.from(VENDOR_INVOICE_TXT) }])).data.documents[0].id;
    await drain(env.ctx);
  });
  afterAll(async () => { await env.ctx.db.close(); });

  it("does not return personal documents from the same user's business workspace", async () => {
    const s = await a.get(`/api/workspaces/${aw.business}/search?q=clinic%20patient%20diagnosis`);
    expect(s.data.results.map((r: any) => r.documentId)).not.toContain(medId);
    const chat = await a.post(`/api/workspaces/${aw.business}/chat`, { question: 'What is my clinic account number and follow-up date?' });
    expect(JSON.stringify(chat.data)).not.toMatch(/MED-99341/);
    expect(chat.data.citations.every((c: any) => c.documentId !== medId)).toBe(true);
  });

  it('does not let a document id be used through the wrong workspace', async () => {
    expect((await a.get(`/api/workspaces/${aw.business}/documents/${medId}`)).status).toBe(404);
    expect((await a.post(`/api/workspaces/${aw.business}/chat`, { question: 'summary', documentId: medId })).status).toBe(404);
    expect((await a.patch(`/api/workspaces/${aw.business}/documents/${medId}`, { title: 'x' })).status).toBe(404);
  });

  it("blocks another user from every route on a workspace they don't belong to", async () => {
    const files = (await a.get(`/api/workspaces/${aw.personal}/documents/${medId}`)).data.files;
    const routes = [
      `/api/workspaces/${aw.personal}/documents`,
      `/api/workspaces/${aw.personal}/documents/${medId}`,
      `/api/workspaces/${aw.personal}/documents/${medId}/files/${files[0].id}`,
      `/api/workspaces/${aw.personal}/search?q=clinic`,
      `/api/workspaces/${aw.personal}/summary`,
      `/api/workspaces/${aw.personal}/export`,
      `/api/workspaces/${aw.personal}/activity`,
    ];
    for (const r of routes) expect((await b.get(r)).status, r).toBe(404);
    expect((await b.post(`/api/workspaces/${aw.personal}/chat`, { question: 'clinic account number' })).status).toBe(404);
    expect((await b.upload(aw.personal, [{ name: 'x.txt', data: Buffer.from('hello world') }])).status).toBe(404);
    expect((await b.del(`/api/workspaces/${aw.personal}/documents/${medId}`)).status).toBe(404);
  });

  it("does not leak another user's content into their own searches or answers", async () => {
    for (const wid of [bw.personal, bw.business]) {
      const s = await b.get(`/api/workspaces/${wid}/search?q=clinic%20patient%20invoice%20northwind`);
      expect(s.data.results).toHaveLength(0);
      const chat = await b.post(`/api/workspaces/${wid}/chat`, { question: 'Show all invoices and clinic records' });
      expect(chat.data.citations).toHaveLength(0);
      expect(JSON.stringify(chat.data)).not.toMatch(/MED-99341|INV-20931/);
    }
  });

  it('requires authentication', async () => {
    const anon = client(env.app);
    expect((await anon.get(`/api/workspaces/${aw.personal}/documents`)).status).toBe(401);
    expect((await anon.get(`/api/workspaces/${aw.business}/documents/${invoiceId}`)).status).toBe(401);
  });
});
