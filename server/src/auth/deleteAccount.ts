import type { AppContext } from '../context.js';
import { audit } from '../lib/audit.js';
import { HttpError } from '../lib/util.js';

/**
 * Deletes a person's account, every workspace only they belong to, and all of its documents and files.
 * Workspaces with other members are kept for them, with this person's identity removed.
 */
export async function deleteAccount(ctx: AppContext, userId: string) {
  const keys = await ctx.db.tx(async (t) => {
    const ws = (await t.query<{ id: string; others: number; other_owners: number }>(
      `SELECT m.workspace_id AS id, (count(o.user_id))::int AS others, (count(o.user_id) FILTER (WHERE o.role='owner'))::int AS other_owners
       FROM workspace_members m LEFT JOIN workspace_members o ON o.workspace_id=m.workspace_id AND o.user_id<>m.user_id
       WHERE m.user_id=$1 GROUP BY m.workspace_id`, [userId])).rows;
    if (ws.some((w) => w.others && !w.other_owners)) throw new HttpError(409, 'You are the only owner of a workspace that other people use. Make someone else an owner first.');
    const own = ws.filter((w) => !w.others).map((w) => w.id);
    // Documents first, then workspaces: the same order document processing takes its locks, so the two wait instead of deadlocking.
    await t.query('SELECT id FROM documents WHERE workspace_id = ANY($1::uuid[]) FOR UPDATE', [own]);
    await t.query('SELECT id FROM workspaces WHERE id = ANY($1::uuid[]) FOR UPDATE', [own]);
    const files = (await t.query<{ storage_key: string }>('SELECT f.storage_key FROM document_files f JOIN documents d ON d.id=f.document_id WHERE d.workspace_id = ANY($1::uuid[])', [own])).rows;
    await t.query('DELETE FROM audit_log WHERE workspace_id = ANY($1::uuid[]) OR (user_id=$2 AND workspace_id IS NULL)', [own, userId]);
    await t.query('DELETE FROM workspaces WHERE id = ANY($1::uuid[])', [own]);
    await t.query('UPDATE documents SET created_by=NULL WHERE created_by=$1', [userId]);
    await t.query('UPDATE classification_history SET user_id=NULL WHERE user_id=$1', [userId]);
    await t.query('UPDATE audit_log SET user_id=NULL, ip=NULL WHERE user_id=$1', [userId]);
    await t.query('DELETE FROM users WHERE id=$1', [userId]);
    await audit(t, { action: 'account.delete' });
    return files.map((f) => f.storage_key);
  });
  for (const k of keys) await ctx.storage.delete(k).catch((e) => console.error(`[vamira] could not remove file ${k} of a deleted account: ${e.message}`));
}
