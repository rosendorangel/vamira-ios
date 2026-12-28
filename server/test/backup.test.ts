import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { VENDOR_INVOICE_TXT } from '../src/scripts/fixtures.js';
import { BACKUP_TABLES, NOT_BACKED_UP, createBackup, restoreBackup, verifyBackup } from '../src/backup/service.js';

const PASS = 'a long backup passphrase';
type Env = Awaited<ReturnType<typeof setup>>;
const objectFiles = (e: Env) => { const d = path.join(e.dataDir, 'objects'); return fs.existsSync(d) ? fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).length : 0; };

describe('backup and restore', () => {
  let env: Env; let api: ReturnType<typeof client>; let w: any; let uid: string; let file: string; let docId: string;
  const extra: Env[] = [];
  const fresh = async () => { const e = await setup(); extra.push(e); return e; };

  beforeAll(async () => {
    env = await setup(); api = client(env.app); w = await api.signup('backup@example.test');
    uid = w.me.user.id;
    docId = (await api.upload(w.business, [{ name: 'invoice.txt', data: Buffer.from(VENDOR_INVOICE_TXT) }])).data.documents[0].id;
    await api.upload(w.personal, [{ name: 'note.txt', data: Buffer.from('ACME WARRANTY SERVICES\nWarranty for refrigerator, café “Zoë”. Warranty expires 2028-06-30.') }]);
    await drain(env.ctx);
    await api.patch(`/api/workspaces/${w.business}/documents/${docId}`, { title: 'My corrected title' });
    // A child category stored before its parent must still restore.
    const [child, parent] = [crypto.randomUUID(), crypto.randomUUID()];
    await env.ctx.db.query('INSERT INTO categories (id,workspace_id,slug,name) VALUES ($1,$2,$3,$3)', [child, w.personal, 'child']);
    await env.ctx.db.query('INSERT INTO categories (id,workspace_id,slug,name) VALUES ($1,$2,$3,$3)', [parent, w.personal, 'parent']);
    await env.ctx.db.query('UPDATE categories SET parent_id=$1 WHERE id=$2', [parent, child]);
    await env.ctx.auth.beginMfaEnrollment(uid, 'backup@example.test');
    await env.ctx.auth.confirmMfaEnrollment(uid, await env.ctx.auth.currentCodeForTests(uid));
    file = path.join(env.dataDir, 'one.vamira-backup');
    await createBackup(env.ctx, file, PASS);
  });
  afterAll(async () => { for (const e of [env, ...extra]) await e.ctx.db.close(); });

  it('covers every table in the schema', async () => {
    const tables = (await env.ctx.db.query<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema='public'`)).rows.map((r) => r.table_name);
    expect(tables.sort()).toEqual([...BACKUP_TABLES, ...NOT_BACKED_UP].sort());
  });

  it('restores every row and file onto a new install with a different key', async () => {
    const to = await fresh();
    await restoreBackup(to.ctx, file, PASS);
    for (const t of BACKUP_TABLES) {
      const sql = `SELECT to_jsonb(x)${t === 'users' ? " - 'totp_secret_enc'" : ''} j FROM ${t} x ORDER BY to_jsonb(x)::text`;
      expect((await to.ctx.db.query(sql)).rows, t).toEqual((await env.ctx.db.query(sql)).rows);
    }
    expect(objectFiles(to)).toBe(objectFiles(env));
    // The person can sign in, pass two-step verification, open the original and search.
    const c = client(to.app);
    expect((await c.post('/api/auth/login', { email: 'backup@example.test', password: 'correct horse battery' })).data.mfaRequired).toBe(true);
    expect((await c.post('/api/auth/mfa/verify', { code: await to.ctx.auth.currentCodeForTests(uid) })).status).toBe(200);
    const d = (await c.get(`/api/workspaces/${w.business}/documents/${docId}`)).data;
    expect(d.document.title).toBe('My corrected title');
    const key = (await to.ctx.db.query<{ storage_key: string }>(`SELECT storage_key FROM document_files WHERE document_id=$1 AND kind='original'`, [docId])).rows[0].storage_key;
    expect((await to.ctx.storage.get(key)).toString()).toBe(VENDOR_INVOICE_TXT);
  });

  it('never shows document text, emails or titles in the file', () => {
    const raw = fs.readFileSync(file).toString('latin1');
    for (const s of ['backup@example.test', 'ACME WARRANTY', 'My corrected title', VENDOR_INVOICE_TXT.slice(0, 20)]) expect(raw).not.toContain(s);
  });

  it('refuses to restore over an existing account', async () => {
    await expect(restoreBackup(env.ctx, file, PASS)).rejects.toThrow(/already has an account/);
    expect((await api.get(`/api/workspaces/${w.business}/documents/${docId}`)).status).toBe(200);
  });

  it('rejects a wrong passphrase, a cut-short file and an altered file, and leaves nothing behind', async () => {
    await expect(verifyBackup(file, 'not the passphrase')).rejects.toThrow(/Wrong passphrase/);
    const raw = fs.readFileSync(file);
    const cut = path.join(env.dataDir, 'cut'); fs.writeFileSync(cut, raw.subarray(0, raw.length - 200));
    const bad = path.join(env.dataDir, 'bad'); const b = Buffer.from(raw); b[b.length - 100] ^= 1; fs.writeFileSync(bad, b);
    const to = await fresh();
    for (const f of [cut, bad]) {
      await expect(verifyBackup(f, PASS)).rejects.toThrow(/incomplete or damaged/);
      await expect(restoreBackup(to.ctx, f, PASS)).rejects.toThrow(/incomplete or damaged/);
    }
    expect((await to.ctx.db.query('SELECT 1 FROM users')).rows).toHaveLength(0);
    expect(objectFiles(to)).toBe(0);
  });

  it('does not leave a partial file when a document is unreadable, and never overwrites a backup', async () => {
    await expect(createBackup(env.ctx, file, PASS)).rejects.toThrow(/EEXIST/);
    expect((await verifyBackup(file, PASS)).rows.documents).toBe(2);
    await expect(createBackup(env.ctx, path.join(env.dataDir, 'x'), 'short')).rejects.toThrow(/at least 12/);
    const key = (await env.ctx.db.query<{ storage_key: string }>('SELECT storage_key FROM document_files LIMIT 1')).rows[0].storage_key;
    const f = path.join(env.dataDir, 'objects', key.slice(0, 2), key);
    fs.renameSync(f, `${f}-moved`);
    const out = path.join(env.dataDir, 'partial');
    await expect(createBackup(env.ctx, out, PASS)).rejects.toThrow(/could not be read/);
    expect(fs.existsSync(out)).toBe(false);
    fs.renameSync(`${f}-moved`, f);
  });
});
