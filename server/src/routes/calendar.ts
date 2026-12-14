import crypto from 'node:crypto';
import { Hono } from 'hono';
import type { Env } from './helpers.js';
import { user } from './helpers.js';
import { sha256, isoDate } from '../lib/util.js';
import { audit } from '../lib/audit.js';
import { redact } from '../ai/safety.js';
import { buildCalendar } from '../lib/ical.js';
import { requireMembership } from '../lib/workspaces.js';

const KIND_LABEL: Record<string, string> = {
  expiration: 'Expires', renewal: 'Renewal', payment_due: 'Payment due', filing: 'Filing due', appointment: 'Appointment', other: 'Due',
};

/** Public origin of this server as the browser sees it (works behind Tailscale serve or a reverse proxy). */
function origin(c: any) {
  const u = new URL(c.req.url);
  const host = c.req.header('x-forwarded-host')?.split(',')[0].trim() ?? c.req.header('host') ?? u.host;
  // Tailscale serve only answers on https, even though it talks to Vamira over plain http.
  const proto = c.req.header('x-forwarded-proto')?.split(',')[0].trim() ?? (host.endsWith('.ts.net') ? 'https' : u.protocol.replace(':', ''));
  return `${proto}://${host}`;
}

export function calendarRoutes() {
  const r = new Hono<Env>();

  /** Feeds are per workspace (?workspace=<id>). The caller must be a member of that workspace. */
  async function scope(c: any) {
    const u = user(c);
    const wid = c.req.query('workspace') ?? '';
    await requireMembership(c.get('ctx').db, u.id, wid, 'viewer');
    return { u, wid };
  }

  r.get('/feed', async (c) => {
    const { u, wid } = await scope(c);
    const db = c.get('ctx').db;
    const row = (await db.query<any>('SELECT created_at FROM calendar_feeds WHERE user_id=$1 AND workspace_id=$2', [u.id, wid])).rows[0];
    const legacy = (await db.query<any>('SELECT 1 FROM calendar_feeds WHERE user_id=$1 AND workspace_id IS NULL', [u.id])).rows.length > 0;
    return c.json({ enabled: !!row, createdAt: row?.created_at ?? null, legacyAllWorkspaces: legacy });
  });

  r.post('/feed', async (c) => {
    const { u, wid } = await scope(c);
    const ctx = c.get('ctx');
    const token = crypto.randomBytes(24).toString('base64url');
    await ctx.db.tx(async (t) => {
      await t.query('DELETE FROM calendar_feeds WHERE user_id=$1 AND workspace_id=$2', [u.id, wid]);
      await t.query('INSERT INTO calendar_feeds (user_id, workspace_id, token_hash) VALUES ($1,$2,$3)', [u.id, wid, sha256(token)]);
    });
    await audit(ctx.db, { userId: u.id, workspaceId: wid, action: 'calendar.feed_created' });
    return c.json({ url: `${origin(c)}/api/calendar/feeds/${token}.ics` });
  });

  r.delete('/feed', async (c) => {
    const { u, wid } = await scope(c);
    const ctx = c.get('ctx');
    const all = c.req.query('legacy') === '1';
    if (all) await ctx.db.query('DELETE FROM calendar_feeds WHERE user_id=$1 AND workspace_id IS NULL', [u.id]);
    else await ctx.db.query('DELETE FROM calendar_feeds WHERE user_id=$1 AND workspace_id=$2', [u.id, wid]);
    await audit(ctx.db, { userId: u.id, workspaceId: wid, action: all ? 'calendar.legacy_feed_revoked' : 'calendar.feed_revoked' });
    return c.json({ ok: true });
  });

  r.get('/feeds/:file', async (c) => {
    const m = /^([A-Za-z0-9_-]{20,64})\.ics$/.exec(c.req.param('file'));
    if (!m) return c.text('Not found', 404);
    const db = c.get('ctx').db;
    const feed = (await db.query<any>('SELECT user_id, workspace_id FROM calendar_feeds WHERE token_hash=$1', [sha256(m[1])])).rows[0];
    if (!feed) return c.text('Not found', 404);
    // Membership is checked on every fetch, so leaving a workspace removes its deadlines from the feed.
    const rows = (await db.query<any>(`
      SELECT dl.id, dl.kind, dl.due_date, dl.description, dl.workspace_id, d.id AS document_id, d.title, w.name AS workspace
      FROM deadlines dl
      JOIN documents d ON d.id=dl.document_id AND d.deleted_at IS NULL
      JOIN workspaces w ON w.id=dl.workspace_id
      JOIN workspace_members m ON m.workspace_id=dl.workspace_id AND m.user_id=$1
      WHERE dl.status='open' AND dl.due_date >= current_date - 30 AND ($2::uuid IS NULL OR dl.workspace_id=$2)
      ORDER BY dl.due_date LIMIT 500`, [feed.user_id, feed.workspace_id])).rows;
    const wsName = feed.workspace_id ? (await db.query<any>('SELECT name FROM workspaces WHERE id=$1', [feed.workspace_id])).rows[0]?.name : null;
    const base = origin(c);
    const body = buildCalendar(wsName ? `Vamira · ${wsName}` : 'Vamira deadlines', rows.map((x) => ({
      uid: `${x.id}@vamira`,
      date: isoDate(x.due_date)!,
      summary: `${KIND_LABEL[x.kind] ?? 'Due'}: ${x.title ?? 'Document'}`,
      description: `${redact(x.description)}\n\nWorkspace: ${x.workspace}\n${base}/documents/${x.document_id}?ws=${x.workspace_id}`,
      url: `${base}/documents/${x.document_id}?ws=${x.workspace_id}`,
      alarmsDaysBefore: [7, 1],
    })));
    return c.body(body, 200, { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=900' });
  });
  return r;
}
