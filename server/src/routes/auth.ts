import { Hono } from 'hono';
import { setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Env } from './helpers.js';
import { clientIp, user } from './helpers.js';
import { HttpError } from '../lib/util.js';
import { audit } from '../lib/audit.js';
import { SESSION_TTL_MS } from '../auth/service.js';
import { deleteAccount } from '../auth/deleteAccount.js';

export const SESSION_COOKIE = 'vamira_session';

export function authRoutes() {
  const r = new Hono<Env>();
  const setSession = (c: any, token: string) => setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'Lax', secure: c.get('ctx').cfg.cookieSecure, path: '/', maxAge: SESSION_TTL_MS / 1000 });

  r.post('/register', async (c) => {
    const b = z.object({ email: z.string(), password: z.string(), name: z.string().default('') }).parse(await c.req.json());
    const ctx = c.get('ctx');
    const id = await ctx.auth.register(b.email, b.password, b.name);
    const s = await ctx.auth.createSession(id, false, clientIp(c), c.req.header('user-agent') ?? '');
    setSession(c, s.token);
    await audit(ctx.db, { userId: id, action: 'auth.register', ip: clientIp(c) });
    return c.json({ ok: true });
  });

  r.post('/login', async (c) => {
    const b = z.object({ email: z.string(), password: z.string() }).parse(await c.req.json());
    const ctx = c.get('ctx');
    const s = await ctx.auth.login(b.email, b.password, clientIp(c), c.req.header('user-agent') ?? '');
    setSession(c, s.token);
    return c.json({ mfaRequired: s.mfaRequired });
  });

  r.post('/mfa/verify', async (c) => {
    const u = c.get('user');
    if (!u) throw new HttpError(401, 'Sign in first');
    const { code } = z.object({ code: z.string() }).parse(await c.req.json());
    await c.get('ctx').auth.completeMfaLogin(u.sessionId, u.id, code);
    await audit(c.get('ctx').db, { userId: u.id, action: 'auth.login', ip: clientIp(c), metadata: { mfa: true } });
    return c.json({ ok: true });
  });

  r.post('/logout', async (c) => {
    const u = c.get('user');
    if (u) await c.get('ctx').auth.logout(u.sessionId);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  r.get('/me', async (c) => {
    const u = c.get('user');
    if (!u) return c.json({ user: null });
    if (u.mfaPending) return c.json({ user: null, mfaPending: true });
    const workspaces = (await c.get('ctx').db.query(
      `SELECT w.id, w.name, w.kind, w.naming_template, w.allow_external_ai, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id WHERE m.user_id=$1 ORDER BY w.kind DESC, w.created_at`, [u.id])).rows;
    return c.json({ user: { id: u.id, email: u.email, name: u.name, mfaEnabled: u.mfaEnabled }, workspaces });
  });

  r.post('/mfa/enroll', async (c) => {
    const u = user(c);
    return c.json(await c.get('ctx').auth.beginMfaEnrollment(u.id, u.email));
  });
  r.post('/mfa/confirm', async (c) => {
    const u = user(c);
    const { code } = z.object({ code: z.string() }).parse(await c.req.json());
    await c.get('ctx').auth.confirmMfaEnrollment(u.id, code);
    await audit(c.get('ctx').db, { userId: u.id, action: 'auth.mfa_enabled', ip: clientIp(c) });
    return c.json({ ok: true });
  });
  r.get('/sessions', async (c) => {
    const u = user(c);
    const rows = await c.get('ctx').auth.listSessions(u.id);
    return c.json({ sessions: rows.map((s: any) => ({ ...s, id: undefined, current: s.id === u.sessionId })) });
  });
  r.delete('/account', async (c) => {
    const u = user(c);
    const b = z.object({ password: z.string(), confirm: z.literal('DELETE') }).safeParse(await c.req.json().catch(() => ({})));
    if (!b.success) throw new HttpError(400, 'Deleting an account requires your password and {"confirm":"DELETE"}');
    const ctx = c.get('ctx');
    await ctx.auth.confirmPassword(u.id, b.data.password, clientIp(c));
    await deleteAccount(ctx, u.id);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.json({ ok: true });
  });
  return r;
}
