import type { Context } from 'hono';
import type { AppContext } from '../context.js';
import type { SessionUser } from '../auth/service.js';
import { HttpError, isUuid } from '../lib/util.js';
import { requireMembership, type Role } from '../lib/workspaces.js';

export type Env = { Variables: { user: SessionUser; ctx: AppContext } };

export const clientIp = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0].trim() ?? 'local';

export function user(c: Context<Env>) {
  const u = c.get('user');
  if (!u || u.mfaPending) throw new HttpError(401, 'Sign in required');
  return u;
}

export async function ws(c: Context<Env>, min: Role = 'viewer') {
  const u = user(c);
  const wid = c.req.param('wid')!;
  const role = await requireMembership(c.get('ctx').db, u.id, wid, min);
  return { u, wid, role };
}

/** Loads a document only if it belongs to the already-authorised workspace. */
export async function docIn(c: Context<Env>, wid: string, id: string, includeDeleted = false) {
  if (!isUuid(id)) throw new HttpError(404, 'Document not found');
  const { rows } = await c.get('ctx').db.query<any>(`SELECT * FROM documents WHERE id=$1 AND workspace_id=$2 ${includeDeleted ? '' : 'AND deleted_at IS NULL'}`, [id, wid]);
  if (!rows[0]) throw new HttpError(404, 'Document not found');
  return rows[0];
}
