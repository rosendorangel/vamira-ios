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

/**
 * Re-queue jobs whose worker died mid-run (crash, out-of-memory, deploy). Running jobs refresh
 * locked_at every 30s (see runOnce), so a lock older than the threshold means the worker is gone.
 * A job that has used all its attempts is marked failed instead, so one bad file cannot crash-loop the worker.
 */
export async function recoverStale(db: Db, olderThanSeconds = 120) {
  const { rows } = await db.query<{ id: string; document_id: string; final: boolean }>(
    `UPDATE jobs SET status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
       locked_at=NULL, last_error='Processing stopped unexpectedly (worker restarted)', updated_at=now()
     WHERE status='running' AND locked_at < now() - ($1 || ' seconds')::interval
     RETURNING id, document_id, attempts >= max_attempts AS final`, [String(olderThanSeconds)]);
  for (const r of rows.filter((r) => r.final)) {
    await db.query(`UPDATE documents SET status='failed', last_error='Processing stopped unexpectedly (worker restarted)', updated_at=now() WHERE id=$1`, [r.document_id]);
  }
  return rows.length;
}
