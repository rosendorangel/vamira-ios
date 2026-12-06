import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setup, client } from './helpers.js';

describe('authentication & sessions', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => { env = await setup(); });
  afterAll(async () => { await env.ctx.db.close(); });

  it('creates personal and business workspaces on sign-up', async () => {
    const api = client(env.app);
    const { me } = await api.signup('casey@example.test');
    expect(me.workspaces.map((w: any) => w.kind).sort()).toEqual(['business', 'personal']);
  });

  it('rejects weak passwords and duplicate accounts', async () => {
    const api = client(env.app);
    expect((await api.post('/api/auth/register', { email: 'weak@example.test', password: 'short' })).status).toBe(400);
    expect((await api.post('/api/auth/register', { email: 'casey@example.test', password: 'another long password' })).status).toBe(409);
  });

  it('requires the CSRF header on state-changing requests', async () => {
    const res = await env.app.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'casey@example.test', password: 'correct horse battery' }) });
    expect(res.status).toBe(403);
  });

  it('never stores session tokens or passwords in plain text', async () => {
    const u = (await env.ctx.db.query<any>(`SELECT password_hash FROM users WHERE email='casey@example.test'`)).rows[0];
    expect(u.password_hash).toMatch(/^scrypt\$/);
    const api = client(env.app);
    await api.post('/api/auth/login', { email: 'casey@example.test', password: 'correct horse battery' });
    const sessions = (await env.ctx.db.query<any>('SELECT id FROM sessions')).rows;
    expect(sessions.every((s: any) => /^[0-9a-f]{64}$/.test(s.id))).toBe(true);
  });

  it('enforces TOTP multi-factor authentication once enabled', async () => {
    const api = client(env.app);
    await api.signup('mfa@example.test');
    await api.post('/api/auth/mfa/enroll');
    const uid = (await env.ctx.db.query<any>(`SELECT id FROM users WHERE email='mfa@example.test'`)).rows[0].id;
    expect((await api.post('/api/auth/mfa/confirm', { code: '000000' })).status).toBe(400);
    expect((await api.post('/api/auth/mfa/confirm', { code: await env.ctx.auth.currentCodeForTests(uid) })).status).toBe(200);
    await api.post('/api/auth/logout');

    const fresh = client(env.app);
    const login = await fresh.post('/api/auth/login', { email: 'mfa@example.test', password: 'correct horse battery' });
    expect(login.data.mfaRequired).toBe(true);
    expect((await fresh.get('/api/workspaces')).status).toBe(401);
    expect((await fresh.post('/api/auth/mfa/verify', { code: '123456' })).status).toBe(401);
    expect((await fresh.post('/api/auth/mfa/verify', { code: await env.ctx.auth.currentCodeForTests(uid) })).status).toBe(200);
    expect((await fresh.get('/api/workspaces')).status).toBe(200);
  });

  it('locks out repeated wrong passwords', async () => {
    const api = client(env.app);
    for (let i = 0; i < 5; i++) await api.post('/api/auth/login', { email: 'casey@example.test', password: 'wrong password!!' });
    expect((await api.post('/api/auth/login', { email: 'casey@example.test', password: 'correct horse battery' })).status).toBe(429);
  });
});
