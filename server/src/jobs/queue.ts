import type { Db } from '../db/index.js';
import { uuid } from '../lib/util.js';

export async function enqueue(db: Db, j: { workspaceId: string; documentId: string; type: string; maxAttempts?: number }) {
  // The partial unique index (document_id, type) WHERE active makes this a no-op if a job is already queued/running.
  await db.query(
    `INSERT INTO jobs (id,workspace_id,document_id,type,status,max_attempts) VALUES ($1,$2,$3,$4,'queued',$5)
     ON CONFLICT DO NOTHING`, [uuid(), j.workspaceId, j.documentId, j.type, j.maxAttempts ?? 3]);
}

export interface JobRow { id: string; workspace_id: string; document_id: string; type: string; attempts: number; max_attempts: number }

export async function claimNext(db: Db): Promise<JobRow | null> {
  const { rows } = await db.query<JobRow>(
    `UPDATE jobs SET status='running', locked_at=now(), attempts=attempts+1, updated_at=now()
     WHERE id = (SELECT id FROM jobs WHERE status='queued' AND run_after <= now() ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING id, workspace_id, document_id, type, attempts, max_attempts`);
  return rows[0] ?? null;
}

/** Re-queue jobs whose worker died mid-run (e.g. a crash or deploy). */
export async function recoverStale(db: Db, olderThanMinutes = 10) {
  await db.query(`UPDATE jobs SET status='queued', locked_at=NULL, updated_at=now()
    WHERE status='running' AND locked_at < now() - ($1 || ' minutes')::interval`, [String(olderThanMinutes)]);
}
