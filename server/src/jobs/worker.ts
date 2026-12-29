import type { AppContext } from '../context.js';
import { claimNext, recoverStale } from './queue.js';
import { processDocument } from './process.js';
import { UnreadableError } from '../lib/util.js';

/** Runs one job if available. Returns false when the queue is empty. */
export async function runOnce(ctx: AppContext): Promise<boolean> {
  const job = await claimNext(ctx.db);
  if (!job) return false;
  // Heartbeat: keep the lock fresh so recoverStale can tell a live job from an orphaned one.
  const heartbeat = setInterval(() => {
    ctx.db.query(`UPDATE jobs SET locked_at=now() WHERE id=$1 AND status='running'`, [job.id]).catch(() => {});
  }, 30_000);
  try {
    if (job.type === 'process_document') await processDocument(ctx, job.document_id);
    await ctx.db.query(`UPDATE jobs SET status='succeeded', locked_at=NULL, last_error=NULL, updated_at=now() WHERE id=$1`, [job.id]);
  } catch (e: any) {
    const msg = String(e?.message ?? e).slice(0, 500);
    const final = e instanceof UnreadableError || job.attempts >= job.max_attempts;
    const backoffSec = 5 * 2 ** (job.attempts - 1);
    await ctx.db.query(
      `UPDATE jobs SET status=$2, locked_at=NULL, last_error=$3, run_after=now() + ($4 || ' seconds')::interval, updated_at=now() WHERE id=$1`,
      [job.id, final ? 'failed' : 'queued', msg, String(backoffSec)]);
    await ctx.db.query(`UPDATE documents SET last_error=$2, status=CASE WHEN $3 THEN 'failed' ELSE status END, updated_at=now() WHERE id=$1`, [job.document_id, msg, final]);
    console.error(`[vamira] job ${job.id} attempt ${job.attempts} failed: ${msg}`);
  } finally {
    clearInterval(heartbeat);
  }
  return true;
}

/** Drain the queue (used by tests and the seed script). */
export async function drain(ctx: AppContext, maxJobs = 100) {
  for (let i = 0; i < maxJobs && (await runOnce(ctx)); i++);
}

export function startWorker(ctx: AppContext, intervalMs = 750) {
  let stopped = false, busy = false;
  let lastRecovery = 0;
  const timer = setInterval(async () => {
    if (busy || stopped) return;
    busy = true;
    if (Date.now() - lastRecovery > 60_000) {
      lastRecovery = Date.now();
      try {
        const n = await recoverStale(ctx.db);
        if (n) console.warn(`[vamira] recovered ${n} interrupted job(s)`);
      } catch (e) { console.error('[vamira] recovery error', e); }
    }
    try { while (!stopped && (await runOnce(ctx))); } catch (e) { console.error('[vamira] worker error', e); } finally { busy = false; }
  }, intervalMs);
  return () => { stopped = true; clearInterval(timer); };
}
