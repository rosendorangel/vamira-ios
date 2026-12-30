import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import sharp from 'sharp';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { shutdownOcr } from '../src/ingest/ocr.js';

/** Made-up PDF. Each page is filled with its own colour, so the picture proves which page was drawn. */
const COLOURS = [[1, 0.8, 0.8], [0.8, 1, 0.8], [0.8, 0.8, 1]] as const;
async function colourPdf(size: [number, number] = [612, 792]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  COLOURS.forEach((c, i) => {
    const p = doc.addPage(size);
    p.drawRectangle({ x: 0, y: 0, width: size[0], height: size[1], color: rgb(c[0], c[1], c[2]) });
    p.drawText(`Made-up lease, page ${i + 1}, from Example Property Office`, { x: 40, y: size[1] / 2, size: 12, font });
  });
  return Buffer.from(await doc.save());
}
/** The strongest channel of the corner pixel: 0 red, 1 green, 2 blue. */
async function tint(jpeg: Buffer) {
  const { data } = await sharp(jpeg).extract({ left: 5, top: 5, width: 1, height: 1 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return [...data].indexOf(Math.max(...data));
}

describe('PDF pages as pictures (iPhone)', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  let api: ReturnType<typeof client>;
  let ws: { personal: string; business: string };
  let base: string, file: string;

  beforeAll(async () => {
    env = await setup(); api = client(env.app); ws = await api.signup('pages@example.test');
    const id = (await api.upload(ws.personal, [{ name: 'lease.pdf', data: await colourPdf() }])).data.documents[0].id;
    await drain(env.ctx);
    base = `/api/workspaces/${ws.personal}/documents/${id}`;
    file = (await api.get(base)).data.files.find((f: any) => f.kind === 'original').id;
  });
  afterAll(async () => { await shutdownOcr(); await env.ctx.db.close(); });

  it('draws every page, each one its own', async () => {
    const all = await Promise.all([1, 2, 3].map((n) => api.get(`${base}/files/${file}/pages/${n}`)));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(all[0].headers.get('content-type')).toBe('image/jpeg');
    expect(all[0].headers.get('cache-control')).toBe('private, no-store');
    expect(await Promise.all(all.map((r) => tint(r.data)))).toEqual([0, 1, 2]);
    expect((await sharp(all[0].data).metadata()).width).toBe(1600);
  });

  it('answers 404 for pages and files that are not there', async () => {
    for (const p of ['0', '4', '-1', 'x', '1e1', '999999']) expect((await api.get(`${base}/files/${file}/pages/${p}`)).status, p).toBe(404);
    expect((await api.get(`${base}/files/not-a-file/pages/1`)).status).toBe(404);
  });

  it('refuses other people, other workspaces and signed-out visitors', async () => {
    const url = `${base}/files/${file}/pages/1`;
    const other = client(env.app); await other.signup('stranger@example.test');
    expect([403, 404]).toContain((await other.get(url)).status);
    expect((await client(env.app).get(url)).status).toBe(401);
    expect((await api.get(url.replace(ws.personal, ws.business))).status).toBe(404);
  });

  it('does not treat a photo as a PDF', async () => {
    const png = await sharp({ create: { width: 400, height: 500, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const id = (await api.upload(ws.personal, [{ name: 'photo.png', data: png }])).data.documents[0].id;
    const b = `/api/workspaces/${ws.personal}/documents/${id}`;
    const f = (await api.get(b)).data.files.find((x: any) => x.kind === 'original').id;
    expect((await api.get(`${b}/files/${f}/pages/1`)).status).toBe(404);
  });

  it('draws a very long page smaller instead of running out of memory', async () => {
    const id = (await api.upload(ws.personal, [{ name: 'long.pdf', data: await colourPdf([100, 14000]) }])).data.documents[0].id;
    const b = `/api/workspaces/${ws.personal}/documents/${id}`;
    const f = (await api.get(b)).data.files.find((x: any) => x.kind === 'original').id;
    const r = await api.get(`${b}/files/${f}/pages/2`);
    const m = await sharp(r.data).metadata();
    expect(m.width! * m.height!).toBeLessThanOrEqual(10_300_000);
  });
});
