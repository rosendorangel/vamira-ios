import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { setup, client } from './helpers.js';
import { drain, runOnce } from '../src/jobs/worker.js';
import { BACKUP_TABLES } from '../src/backup/service.js';
import { offlineProvider, type AiProvider } from '../src/ai/providers.js';
import { renderPage } from '../src/scripts/fixtures.js';
import { shutdownOcr } from '../src/ingest/ocr.js';

const PW = 'correct horse battery';
let during: (() => Promise<void>) | null = null;
const ai: AiProvider = { ...offlineProvider, async classify(i) { const f = during; during = null; await f?.(); return offlineProvider.classify(i); } };

describe('deleting an account', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  const files = () => { const d = path.join(env.dataDir, 'objects'); return fs.existsSync(d) ? fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length : 0; };
  /** Every row in the database as text, to search for anything left behind. */
  const everything = async () => (await Promise.all([...BACKUP_TABLES, 'sessions'].map(async (t) => (await env.ctx.db.query<{ j: string }>(`SELECT to_jsonb(x)::text j FROM ${t} x`)).rows.map((r) => r.j).join('\n')))).join('\n');
  const person = async (name: string) => { const api = client(env.app); const w = await api.signup(`${name}@example.test`); return { api, w, id: w.me.user.id as string }; };
  const doc = (co: string) => [{ name: `${co}.txt`, data: Buffer.from(`${co} UTILITIES\nAccount Number: CE-1\nAmount due $82.10 by 2027-12-20`) }];

  beforeAll(async () => { env = await setup({ ai }); });
  afterAll(async () => { await shutdownOcr(); await env.ctx.db.close(); });

  it('removes every row and file of that person and nothing of anyone else', async () => {
    const [ana, ben] = [await person('ana'), await person('ben')];
    await ben.api.upload(ben.w.personal, doc('BENCO'));
    await drain(env.ctx);
    const [benFiles, benDocs] = [files(), (await ben.api.get(`/api/workspaces/${ben.w.personal}/documents`)).data];
    await ana.api.upload(ana.w.personal, doc('ANACO')); await ana.api.upload(ana.w.business, doc('ANABIZ'));
    await drain(env.ctx);
    await ana.api.post(`/api/calendar/feed?workspace=${ana.w.personal}`);

    for (const body of [{}, { password: PW }, { password: PW, confirm: 'delete' }]) expect((await ana.api.del('/api/auth/account', body)).status).toBe(400);
    expect((await ana.api.del('/api/auth/account', { password: 'wrong password', confirm: 'DELETE' })).status).toBe(403);
    expect(files()).toBeGreaterThan(benFiles);

    expect((await ana.api.del('/api/auth/account', { password: PW, confirm: 'DELETE' })).status).toBe(200);
    const left = await everything();
    for (const s of [ana.id, ana.w.personal, ana.w.business, 'ana@example.test', 'ANACO', 'ANABIZ']) expect(left).not.toContain(s);
    expect(files()).toBe(benFiles);
    expect((await ben.api.get(`/api/workspaces/${ben.w.personal}/documents`)).data).toEqual(benDocs);
    expect((await ana.api.get('/api/auth/me')).data.user).toBeNull();
    expect((await client(env.app).post('/api/auth/login', { email: 'ana@example.test', password: PW })).status).toBe(401);
  });

  it('keeps a shared workspace for its other owner, and refuses when there would be no owner', async () => {
    const [cat, dan] = [await person('cat'), await person('dan')];
    await cat.api.upload(cat.w.business, doc('SHARED')); await drain(env.ctx);
    const share = (role: string) => env.ctx.db.query('INSERT INTO workspace_members (workspace_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT (workspace_id,user_id) DO UPDATE SET role=$3', [cat.w.business, dan.id, role]);
    await share('editor');
    expect((await cat.api.del('/api/auth/account', { password: PW, confirm: 'DELETE' })).status).toBe(409);
    expect((await cat.api.get('/api/auth/me')).data.user).not.toBeNull();
    await share('owner');
    expect((await cat.api.del('/api/auth/account', { password: PW, confirm: 'DELETE' })).status).toBe(200);
    expect((await dan.api.get(`/api/workspaces/${cat.w.business}/documents`)).data.documents).toHaveLength(1);
    expect(await everything()).not.toContain(cat.id);
  });

  it('leaves no file behind when a photo is still being read', async () => {
    const eve = await person('eve'); const before = files();
    await eve.api.upload(eve.w.personal, [{ name: 'p.jpg', data: await renderPage(['EVECO UTILITIES', 'Amount due $10.00 by 2027-01-05']) }]);
    during = async () => { expect((await eve.api.del('/api/auth/account', { password: PW, confirm: 'DELETE' })).status).toBe(200); };
    await runOnce(env.ctx);
    expect(during).toBeNull();
    expect(files()).toBe(before);
    expect(await everything()).not.toContain('EVECO');
  });

  it('limits wrong password guesses', async () => {
    const fay = await person('fay');
    for (let i = 0; i < 5; i++) expect((await fay.api.del('/api/auth/account', { password: 'nope nope nope', confirm: 'DELETE' })).status).toBe(403);
    expect((await fay.api.del('/api/auth/account', { password: PW, confirm: 'DELETE' })).status).toBe(429);
  });
});
