import type { Db } from '../db/index.js';
import { uuid, HttpError, isUuid } from './util.js';
import { PERSONAL_CATEGORIES, BUSINESS_CATEGORIES } from './categories.js';

export type Role = 'owner' | 'editor' | 'viewer';
const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };

export async function createWorkspace(db: Db, userId: string, name: string, kind: 'personal' | 'business') {
  const id = uuid();
  await db.query('INSERT INTO workspaces (id,name,kind) VALUES ($1,$2,$3)', [id, name, kind]);
  await db.query('INSERT INTO workspace_members (workspace_id,user_id,role) VALUES ($1,$2,$3)', [id, userId, 'owner']);
  for (const [slug, cname] of kind === 'personal' ? PERSONAL_CATEGORIES : BUSINESS_CATEGORIES) {
    await db.query('INSERT INTO categories (id,workspace_id,slug,name,is_system) VALUES ($1,$2,$3,$4,true)', [uuid(), id, slug, cname]);
  }
  return id;
}

export async function createDefaultWorkspaces(db: Db, userId: string) {
  await createWorkspace(db, userId, 'Personal', 'personal');
  await createWorkspace(db, userId, 'Business', 'business');
}

/**
 * The single gate for workspace access. Every workspace-scoped route calls this first;
 * non-members get 404 (not 403) so workspace ids can't be probed.
 */
export async function requireMembership(db: Db, userId: string, workspaceId: string, min: Role = 'viewer') {
  if (!isUuid(workspaceId)) throw new HttpError(404, 'Workspace not found');
  const { rows } = await db.query<{ role: Role }>('SELECT role FROM workspace_members WHERE workspace_id=$1 AND user_id=$2', [workspaceId, userId]);
  if (!rows[0]) throw new HttpError(404, 'Workspace not found');
  if (RANK[rows[0].role] < RANK[min]) throw new HttpError(403, 'You do not have permission for this action');
  return rows[0].role;
}
