import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setup, client } from './helpers.js';
import { drain, runOnce } from '../src/jobs/worker.js';
import { offlineProvider, type AiProvider } from '../src/ai/providers.js';
import { VENDOR_INVOICE_TXT } from '../src/scripts/fixtures.js';

let failuresLeft = 0;
const flakyProvider: AiProvider = {
  ...offlineProvider, name: 'openai-compatible', model: 'flaky-test-model',
  async classify(i) {
    if (failuresLeft > 0) { failuresLeft--; throw new Error('Simulated provider outage (503)'); }
    return offlineProvider.classify(i);
  },
};

async function counts(env: Awaited<ReturnType<typeof setup>>, id: string) {
  const q = async (sql: string) => (await env.ctx.db.query<{ n: number }>(sql, [id])).rows[0].n;
  return {
    docs: await q('SELECT count(*)::int n FROM documents WHERE id=$1'),
    pages: await q('SELECT count(*)::int n FROM document_pages WHERE document_id=$1'),
    fields: await q('SELECT count(*)::int n FROM document_fields WHERE document_id=$1'),
    chunks: await q('SELECT count(*)::int n FROM chunks WHERE document_id=$1'),
    deadlines: await q('SELECT count(*)::int n FROM deadlines WHERE document_id=$1'),
    derivatives: await q("SELECT count(*)::int n FROM document_files WHERE document_id=$1 AND kind='derivative_pdf'"),
  };
}

describe('recoverable processing', () => {
  let env: Awaited<ReturnType<typeof setup>>; let api: ReturnType<typeof client>; let w: any;
  beforeAll(async () => { env = await setup({ ai: flakyProvider }); api = client(env.app); w = await api.signup('rio@example.test'); });
  afterAll(async () => { await env.ctx.db.close(); });

  it('retries a transient AI failure and ends with exactly one complete record', async () => {
    failuresLeft = 1;
    const id = (await api.upload(w.business, [{ name: 'invoice.txt', data: Buffer.from(VENDOR_INVOICE_TXT) }])).data.documents[0].id;
    await runOnce(env.ctx);
    let d = (await api.get(`/api/workspaces/${w.business}/documents/${id}`)).data;
    expect(d.document.status).toBe('processing');
    expect(d.document.lastError).toMatch(/outage/);
    expect(d.job).toMatchObject({ status: 'queued', attempts: 1 });
    await env.ctx.db.query(`UPDATE jobs SET run_after=now() WHERE document_id=$1`, [id]); // skip backoff
    await drain(env.ctx);
    d = (await api.get(`/api/workspaces/${w.business}/documents/${id}`)).data;
    expect(['filed', 'needs_review']).toContain(d.document.status);
    expect(d.document.lastError).toBeNull();
    const c = await counts(env, id);
    expect(c.docs).toBe(1);
    expect(c.pages).toBe(1);
  });

  it('re-uploading the same file returns the existing record instead of a duplicate', async () => {
    const r1 = await api.upload(w.business, [{ name: 'invoice-again.txt', data: Buffer.from(VENDOR_INVOICE_TXT) }]);
    expect(r1.data.documents[0].duplicate).toBe(true);
    const all = (await api.get(`/api/workspaces/${w.business}/documents`)).data.documents;
    expect(all).toHaveLength(1);
  });

  it('marks a document failed after max attempts, then recovers it via reprocess without duplicating derived data', async () => {
    failuresLeft = 99;
    const id = (await api.upload(w.personal, [{ name: 'bill.txt', data: Buffer.from('CASCADE ELECTRIC UTILITIES\nAccount Number: CE-4410\nAmount due $82.10 by 2026-12-20\nService period electricity kWh') }])).data.documents[0].id;
    for (let i = 0; i < 3; i++) { await env.ctx.db.query(`UPDATE jobs SET run_after=now() WHERE document_id=$1`, [id]); await runOnce(env.ctx); }
    let d = (await api.get(`/api/workspaces/${w.personal}/documents/${id}`)).data;
    expect(d.document.status).toBe('failed');
    expect(d.job.status).toBe('failed');

    failuresLeft = 0;
    expect((await api.post(`/api/workspaces/${w.personal}/documents/${id}/reprocess`)).status).toBe(200);
    // A second click while queued must not create a second job.
    await api.post(`/api/workspaces/${w.personal}/documents/${id}/reprocess`);
    const active = (await env.ctx.db.query<{ n: number }>(`SELECT count(*)::int n FROM jobs WHERE document_id=$1 AND status='queued'`, [id])).rows[0].n;
    expect(active).toBe(1);
    await drain(env.ctx);
    const first = await counts(env, id);
    expect(first.pages).toBe(1);

    await api.post(`/api/workspaces/${w.personal}/documents/${id}/reprocess`);
    await drain(env.ctx);
    expect(await counts(env, id)).toEqual(first);
    d = (await api.get(`/api/workspaces/${w.personal}/documents/${id}`)).data;
    expect(d.document.categorySlug).toBe('utilities');
  });

  it('requeues jobs left running by a crashed worker', async () => {
    const id = (await api.upload(w.personal, [{ name: 'note.txt', data: Buffer.from('ACME WARRANTY SERVICES\nWarranty for refrigerator serial number RF-2209. Warranty expires 2028-06-30.') }])).data.documents[0].id;
    await env.ctx.db.query(`UPDATE jobs SET status='running', locked_at=now() - interval '1 hour', attempts=1 WHERE document_id=$1`, [id]);
    const { recoverStale } = await import('../src/jobs/queue.js');
    await recoverStale(env.ctx.db);
    await drain(env.ctx);
    const d = (await api.get(`/api/workspaces/${w.personal}/documents/${id}`)).data;
    expect(d.document.categorySlug).toBe('warranties');
  });
  it('fails a document whose worker keeps dying instead of crash-looping', async () => {
    const id = (await api.upload(w.personal, [{ name: 'loop.txt', data: Buffer.from('LOOPING DOCUMENT\nThis file kept crashing the worker.') }])).data.documents[0].id;
    await env.ctx.db.query(`UPDATE jobs SET status='running', locked_at=now() - interval '1 hour', attempts=max_attempts WHERE document_id=$1`, [id]);
    const { recoverStale } = await import('../src/jobs/queue.js');
    expect(await recoverStale(env.ctx.db)).toBe(1);
    const job = (await env.ctx.db.query<{ status: string }>(`SELECT status FROM jobs WHERE document_id=$1`, [id])).rows[0];
    expect(job.status).toBe('failed');
    const d = (await api.get(`/api/workspaces/${w.personal}/documents/${id}`)).data;
    expect(d.document.status).toBe('failed');
  });

  it('leaves a job with a fresh heartbeat alone', async () => {
    const id = (await api.upload(w.personal, [{ name: 'live.txt', data: Buffer.from('LIVE JOB\nStill being processed.') }])).data.documents[0].id;
    await env.ctx.db.query(`UPDATE jobs SET status='running', locked_at=now(), attempts=1 WHERE document_id=$1`, [id]);
    const { recoverStale } = await import('../src/jobs/queue.js');
    expect(await recoverStale(env.ctx.db)).toBe(0);
    await env.ctx.db.query(`UPDATE jobs SET status='queued', locked_at=NULL WHERE document_id=$1`, [id]);
    await drain(env.ctx);
  });
});
