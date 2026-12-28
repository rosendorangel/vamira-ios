import fs from 'node:fs';
import type { AppContext } from '../context.js';
import type { Db } from '../db/index.js';
import { decryptString, encryptString, subkey } from '../storage/crypto.js';
import { sha256 } from '../lib/util.js';
import { openWriter, readFrames } from './format.js';

type Ctx = Pick<AppContext, 'cfg' | 'db' | 'storage'>;

/** Every table in a backup, parents before children. A test fails if the schema gains a table that is not listed. */
export const BACKUP_TABLES = ['users', 'workspaces', 'workspace_members', 'categories', 'documents', 'document_files', 'document_pages',
  'document_fields', 'document_tags', 'chunks', 'deadlines', 'jobs', 'classification_history', 'preferences', 'ai_usage', 'audit_log', 'calendar_feeds'];
/** Sign-ins are left out on purpose: everyone signs in again after a restore. */
export const NOT_BACKED_UP = ['sessions'];

const BATCH = 200;
export interface BackupSummary { createdAt: string; rows: Record<string, number>; objects: number }

/** Columns that can be written back (generated ones, like the search index, rebuild themselves). */
async function columnsOf(db: Db, table: string): Promise<string[]> {
  return (await db.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated='NEVER' ORDER BY ordinal_position`, [table])).rows.map((r) => r.column_name);
}

/** Two-step sign-in secrets are encrypted with the install's own key, so they are re-keyed on the way out and in. */
const mapTotp = (json: string, fn: (s: string) => string) =>
  JSON.stringify(JSON.parse(json).map((u: any) => (u.totp_secret_enc ? { ...u, totp_secret_enc: fn(u.totp_secret_enc) } : u)));

/**
 * Writes everything into one passphrase-encrypted file. Documents are stored decrypted inside that envelope, so the
 * backup restores onto an install with a different master key and the key itself is never in the file.
 * Safe while the app is running: all tables are read from one database snapshot.
 */
export async function createBackup(ctx: Ctx, file: string, passphrase: string): Promise<BackupSummary> {
  const totpKey = subkey(ctx.cfg.masterKey, 'totp');
  const w = await openWriter(file, passphrase);
  try {
    const summary: BackupSummary = { createdAt: new Date().toISOString(), rows: {}, objects: 0 };
    await ctx.db.tx(async (t) => {
      await t.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      const tables: Record<string, string[]> = {};
      for (const table of BACKUP_TABLES) tables[table] = await columnsOf(t, table);
      await w.frame({ type: 'manifest', createdAt: summary.createdAt, tables });
      for (const table of BACKUP_TABLES) {
        summary.rows[table] = 0;
        await t.exec(`DECLARE backup_rows CURSOR FOR SELECT row_to_json(x)::text AS j FROM (SELECT ${tables[table].map((c) => `"${c}"`).join(',')} FROM ${table}) x`);
        // Categories point at each other (parent_id), so they travel in one batch and are inserted together.
        const batch = table === 'categories' ? 'ALL' : BATCH;
        for (;;) {
          const { rows } = await t.query<{ j: string }>(`FETCH ${batch} FROM backup_rows`);
          if (!rows.length) break;
          let json = `[${rows.map((r) => r.j).join(',')}]`;
          if (table === 'users') json = mapTotp(json, (s) => decryptString(totpKey, s));
          await w.frame({ type: 'rows', table, json });
          summary.rows[table] += rows.length;
        }
        await t.exec('CLOSE backup_rows');
      }
      for (const { storage_key: key, sha256: expected } of (await t.query<{ storage_key: string; sha256: string }>('SELECT storage_key, sha256 FROM document_files ORDER BY storage_key')).rows) {
        let data: Buffer;
        // Most likely cause: the document was reprocessed or deleted while the backup was running.
        try { data = await ctx.storage.get(key); } catch (e: any) { throw new Error(`A document file could not be read (${key}: ${e.message}). Run the backup again.`); }
        if (sha256(data) !== expected) throw new Error(`Document file ${key} does not match its recorded checksum`);
        await w.frame({ type: 'object', key, data });
        summary.objects++;
      }
    });
    await w.frame({ type: 'end', rows: summary.rows, objects: summary.objects });
    await w.finish();
    return summary;
  } catch (e) {
    await w.abort();
    await fs.promises.rm(file, { force: true }); // never leave a partial file that looks like a backup
    throw e;
  }
}

/** Reads the whole file and checks that every document file is present and matches its checksum. */
async function readBackup(file: string, passphrase: string, on: {
  manifest?: (tables: Record<string, string[]>) => Promise<void>;
  rows?: (table: string, json: string) => Promise<void>;
  object?: (key: string, data: Buffer) => Promise<void>;
} = {}): Promise<BackupSummary> {
  const expected = new Map<string, string>();
  const summary: BackupSummary = { createdAt: '', rows: {}, objects: 0 };
  for await (const f of readFrames(file, passphrase)) {
    if (f.type === 'manifest') {
      summary.createdAt = f.createdAt;
      for (const t of Object.keys(f.tables)) summary.rows[t] = 0;
      await on.manifest?.(f.tables);
    } else if (f.type === 'rows') {
      const rows = JSON.parse(f.json) as any[];
      summary.rows[f.table] += rows.length;
      if (f.table === 'document_files') for (const r of rows) expected.set(r.storage_key, r.sha256);
      await on.rows?.(f.table, f.json);
    } else if (f.type === 'object') {
      if (expected.get(f.key) !== sha256(f.data)) throw new Error(`Document file ${f.key} does not match its checksum`);
      expected.delete(f.key);
      summary.objects++;
      await on.object?.(f.key, f.data);
    } else {
      const same = f.objects === summary.objects && Object.keys({ ...f.rows, ...summary.rows }).every((t) => f.rows[t] === summary.rows[t]);
      if (!same || expected.size) throw new Error('This backup is missing records or document files');
    }
  }
  return summary;
}

export const verifyBackup = (file: string, passphrase: string) => readBackup(file, passphrase);

/** Restores into an empty install only, so it can never overwrite existing documents. All or nothing. */
export async function restoreBackup(ctx: Ctx, file: string, passphrase: string): Promise<BackupSummary> {
  const totpKey = subkey(ctx.cfg.masterKey, 'totp');
  const written: string[] = [];
  try {
    return await ctx.db.tx(async (t) => {
      // Blocks sign-ups until the restore finishes, so the emptiness check stays true.
      await t.exec('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
      if ((await t.query('SELECT 1 FROM users LIMIT 1')).rows.length) throw new Error('This Vamira already has an account. Restore only works on a new, empty install, so nothing here can be overwritten.');
      let tables: Record<string, string[]> = {};
      return readBackup(file, passphrase, {
        async manifest(m) {
          for (const [table, cols] of Object.entries(m)) {
            const here = BACKUP_TABLES.includes(table) ? await columnsOf(t, table) : [];
            if (cols.some((c) => !here.includes(c))) throw new Error('This backup was made by a newer version of Vamira. Update Vamira first.');
          }
          tables = m;
        },
        async rows(table, json) {
          if (!tables[table]) throw new Error(`Unexpected table in backup: ${table}`);
          if (table === 'users') json = mapTotp(json, (s) => encryptString(totpKey, s));
          const cols = tables[table].map((c) => `"${c}"`).join(',');
          await t.query(`INSERT INTO ${table} (${cols}) SELECT ${cols} FROM json_populate_recordset(NULL::${table}, $1::json)`, [json]);
        },
        async object(key, data) { written.push(key); await ctx.storage.put(key, data); },
      });
    });
  } catch (e) {
    for (const key of written) await ctx.storage.delete(key).catch(() => {});
    throw e;
  }
}
