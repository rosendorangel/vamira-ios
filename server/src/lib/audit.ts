import type { Db } from '../db/index.js';
import { uuid } from './util.js';
export async function audit(db: Db, e: { userId?: string | null; workspaceId?: string | null; action: string; targetType?: string; targetId?: string; metadata?: unknown; ip?: string }) {
  await db.query('INSERT INTO audit_log (id,user_id,workspace_id,action,target_type,target_id,metadata,ip) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [uuid(), e.userId ?? null, e.workspaceId ?? null, e.action, e.targetType ?? null, e.targetId ?? null, JSON.stringify(e.metadata ?? {}), e.ip ?? null]);
}
