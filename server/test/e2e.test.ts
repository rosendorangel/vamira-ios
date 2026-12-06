import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { shutdownOcr } from '../src/ingest/ocr.js';
import { renderPage, HOMEOWNERS_POLICY, VENDOR_INVOICE_TXT } from '../src/scripts/fixtures.js';
import { sha256 } from '../src/lib/util.js';

describe('capture → OCR → classify → file → search → cited answer → correction', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  let api: ReturnType<typeof client>;
  let ws: { personal: string; business: string };
  let docId: string;
  let pages: Buffer[];

  beforeAll(async () => {
    env = await setup();
    api = client(env.app);
    ws = await api.signup('jordan@example.test');
    pages = [await renderPage(HOMEOWNERS_POLICY[0], { rotate: 2 }), await renderPage(HOMEOWNERS_POLICY[1])];
  });
  afterAll(async () => { await shutdownOcr(); await env.ctx.db.close(); });

  it('accepts a multi-page scan and preserves the originals byte-for-byte', async () => {
    const r = await api.upload(ws.personal, [{ name: 'page1.jpg', data: pages[0] }, { name: 'page2.jpg', data: pages[1] }], true);
    expect(r.status).toBe(202);
    expect(r.data.documents).toHaveLength(1);
    docId = r.data.documents[0].id;
    await drain(env.ctx);
    const d = await api.get(`/api/workspaces/${ws.personal}/documents/${docId}`);
    expect(d.status).toBe(200);
    const originals = d.data.files.filter((f: any) => f.kind === 'original_page');
    expect(originals.map((f: any) => f.page_no)).toEqual([1, 2]);
    for (const [i, f] of originals.entries()) {
      const bin = await api.get(`/api/workspaces/${ws.personal}/documents/${docId}/files/${f.id}`);
      expect(sha256(bin.data)).toBe(sha256(pages[i]));
    }
    expect(d.data.files.some((f: any) => f.kind === 'derivative_pdf')).toBe(true);
  });

  it('OCRs every page, classifies, extracts facts with page provenance and names the file', async () => {
    const d = (await api.get(`/api/workspaces/${ws.personal}/documents/${docId}`)).data;
    expect(d.pages).toHaveLength(2);
    expect(d.pages[0].text).toMatch(/HL-HO-558201/);
    expect(d.pages[1].text).toMatch(/expires/i);
    expect(d.document.categorySlug).toBe('insurance');
    expect(d.document.pageCount).toBe(2);
    expect(['filed', 'needs_review']).toContain(d.document.status);
    const policy = d.fields.find((f: any) => f.key === 'policy_number');
    expect(policy).toMatchObject({ value: 'HL-HO-558201', source: 'extracted', page_no: 1 });
    expect(d.deadlines.some((x: any) => x.due_date === '2027-04-01' && x.kind === 'expiration')).toBe(true);
    expect(d.document.filename).toMatch(/^2026-04-01_Harborlight-Mutual-Insurance-Company_Insurance-policy_Homeowners-Insurance-Policy-Declarations-Page\.pdf$/);
    expect(d.history[0].actor).toBe('ai');
  });

  it('finds the document with a natural-language search', async () => {
    const r = await api.get(`/api/workspaces/${ws.personal}/search?q=${encodeURIComponent('find my homeowners insurance policy')}`);
    expect(r.status).toBe(200);
    expect(r.data.results[0].documentId).toBe(docId);
  });

  it('answers a question with a citation that opens the source page', async () => {
    const r = await api.post(`/api/workspaces/${ws.personal}/chat`, { question: 'When does my homeowners insurance policy expire?' });
    expect(r.status).toBe(200);
    expect(r.data.insufficientEvidence).toBe(false);
    expect(r.data.answer).toMatch(/2027-04-01/);
    const cite = r.data.citations.find((c: any) => c.documentId === docId);
    expect(cite).toBeTruthy();
    expect([1, 2]).toContain(cite.page);
    // The cited source resolves to an openable document in this workspace.
    expect((await api.get(`/api/workspaces/${ws.personal}/documents/${cite.documentId}`)).status).toBe(200);
  });

  it('abstains instead of guessing when nothing supports an answer', async () => {
    const r = await api.post(`/api/workspaces/${ws.personal}/chat`, { question: 'What is my passport number?' });
    expect(r.data.insufficientEvidence).toBe(true);
    expect(r.data.citations).toHaveLength(0);
  });

  it('lets the user correct the classification, records history and learns the preference', async () => {
    const cats = (await api.get(`/api/workspaces/${ws.personal}/categories`)).data.categories;
    const realEstate = cats.find((c: any) => c.slug === 'real-estate');
    const r = await api.patch(`/api/workspaces/${ws.personal}/documents/${docId}`, { categoryId: realEstate.id, tags: ['home', 'insurance'] });
    expect(r.status).toBe(200);
    const d = (await api.get(`/api/workspaces/${ws.personal}/documents/${docId}`)).data;
    expect(d.document.categorySlug).toBe('real-estate');
    expect(d.history[0]).toMatchObject({ actor: 'user' });
    const prefs = (await api.get(`/api/workspaces/${ws.personal}/preferences`)).data.preferences;
    expect(prefs[0]).toMatchObject({ kind: 'issuer_category', value: { category: 'real-estate' } });
    // Preferences are editable/deletable by the user.
    expect((await api.del(`/api/workspaces/${ws.personal}/preferences/${prefs[0].id}`)).status).toBe(200);
  });

  it('extracts business invoice facts from a text upload', async () => {
    const r = await api.upload(ws.business, [{ name: 'invoice.txt', data: Buffer.from(VENDOR_INVOICE_TXT) }]);
    await drain(env.ctx);
    const d = (await api.get(`/api/workspaces/${ws.business}/documents/${r.data.documents[0].id}`)).data;
    expect(d.document.categorySlug).toBe('invoices');
    expect(d.fields.find((f: any) => f.key === 'total')?.value).toBe('$635.04');
    expect(d.fields.find((f: any) => f.key === 'invoice_number')?.value).toBe('INV-20931');
    expect(d.deadlines.some((x: any) => x.due_date === '2026-12-02' && x.kind === 'payment_due')).toBe(true);
  });

  it('rejects unsupported or disguised files', async () => {
    const r = await api.upload(ws.personal, [{ name: 'evil.pdf', data: Buffer.from('MZ\x90\x00 not a pdf') }]);
    expect(r.status).toBe(415);
  });
});
