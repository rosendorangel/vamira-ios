import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { shutdownOcr } from '../src/ingest/ocr.js';
import { imagesToPdf } from '../src/ingest/pdf.js';
import { renderPage, HOMEOWNERS_POLICY } from '../src/scripts/fixtures.js';

describe('scanned PDFs (no text layer)', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  let api: ReturnType<typeof client>;
  let ws: { personal: string; business: string };

  beforeAll(async () => {
    env = await setup();
    api = client(env.app);
    ws = await api.signup('scan@example.test');
  });
  afterAll(async () => { await shutdownOcr(); await env.ctx.db.close(); });

  it('OCRs image-only pages and files the document', async () => {
    const pdf = await imagesToPdf([await renderPage(HOMEOWNERS_POLICY[0]), await renderPage(HOMEOWNERS_POLICY[1])]);
    const r = await api.upload(ws.personal, [{ name: 'scan.pdf', data: pdf }]);
    expect(r.status).toBe(202);
    const id = r.data.documents[0].id;
    await drain(env.ctx);
    const d = (await api.get(`/api/workspaces/${ws.personal}/documents/${id}`)).data;
    expect(d.pages).toHaveLength(2);
    expect(d.pages[0].text).toMatch(/HL-HO-558201/);
    expect(d.pages[0].ocr_engine ?? d.pages[0].engine).toBe('tesseract-local-pdf');
    expect(d.document.categorySlug).toBe('insurance');
    expect(d.fields.find((f: any) => f.key === 'policy_number')).toMatchObject({ value: 'HL-HO-558201', page_no: 1 });
  });

  it('keeps the text layer on pages that have one and OCRs only the scanned ones', async () => {
    const scanned = await PDFDocument.load(await imagesToPdf([await renderPage(HOMEOWNERS_POLICY[1])]));
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const p1 = doc.addPage([612, 792]);
    p1.drawText('BORN DIGITAL COVER LETTER for policy HL-HO-558201 from Harborlight Mutual', { x: 40, y: 740, size: 11, font });
    const [copied] = await doc.copyPages(scanned, [0]);
    doc.addPage(copied);
    const r = await api.upload(ws.personal, [{ name: 'mixed.pdf', data: Buffer.from(await doc.save()) }]);
    const id = r.data.documents[0].id;
    await drain(env.ctx);
    const d = (await api.get(`/api/workspaces/${ws.personal}/documents/${id}`)).data;
    const engines = d.pages.map((p: any) => p.ocr_engine ?? p.engine);
    expect(engines).toEqual(['pdf-text-layer', 'tesseract-local-pdf']);
    expect(d.pages[1].text).toMatch(/expires/i);
  });
});
