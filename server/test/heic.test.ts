import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { shutdownOcr } from '../src/ingest/ocr.js';
import { sha256 } from '../src/lib/util.js';

// Synthetic page (fictional policy) encoded as HEIC, the iPhone camera default.
const HEIC = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'policy-page.heic'));

describe('iPhone HEIC photos', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  let api: ReturnType<typeof client>;
  let ws: { personal: string; business: string };

  beforeAll(async () => { env = await setup(); api = client(env.app); ws = await api.signup('heic@example.test'); });
  afterAll(async () => { await shutdownOcr(); await env.ctx.db.close(); });

  it('decodes, OCRs and files a HEIC photo while keeping the original', async () => {
    const r = await api.upload(ws.personal, [{ name: 'IMG_0001.HEIC', data: HEIC }]);
    expect(r.status).toBe(202);
    const id = r.data.documents[0].id;
    await drain(env.ctx);
    const d = (await api.get(`/api/workspaces/${ws.personal}/documents/${id}`)).data;
    expect(d.document.lastError ?? d.document.last_error ?? null).toBeNull();
    expect(d.pages[0].text).toMatch(/HL-HO-558201/);
    expect(d.document.categorySlug).toBe('insurance');
    const original = d.files.find((f: any) => f.kind === 'original' || f.kind === 'original_page');
    const bin = await api.get(`/api/workspaces/${ws.personal}/documents/${id}/files/${original.id}`);
    expect(sha256(bin.data)).toBe(sha256(HEIC));
    expect(d.files.some((f: any) => f.kind === 'derivative_pdf')).toBe(true);
  });
});
