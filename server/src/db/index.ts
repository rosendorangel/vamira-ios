import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface QueryResult<T> { rows: T[] }
export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  kind: 'pglite' | 'postgres';
}

const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');

/** Opens Postgres (DATABASE_URL) or an embedded PGlite database with pgvector (local dev / tests). */
export async function openDb(opts: { databaseUrl?: string; dataDir?: string; inMemory?: boolean }): Promise<Db> {
  let db: Db;
  if (opts.databaseUrl) {
    const pg = (await import('pg')).default;
    const pool = new pg.Pool({ connectionString: opts.databaseUrl, max: 10 });
    const wrap = (client: { query: (s: string, p?: unknown[]) => Promise<any> }): Db => ({
      kind: 'postgres',
      async query(sql, params) { const r = await client.query(sql, params as any[]); return { rows: r.rows }; },
      async exec(sql) { await client.query(sql); },
      async tx(fn) { return fn(this); },
      async close() {},
    });
    db = {
      ...wrap(pool),
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const out = await fn(wrap(client));
          await client.query('COMMIT');
          return out;
        } catch (e) { await client.query('ROLLBACK'); throw e; }
        finally { client.release(); }
      },
      async close() { await pool.end(); },
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const { vector } = await import('@electric-sql/pglite-pgvector');
    let dir: string | undefined;
    if (!opts.inMemory && opts.dataDir) { dir = path.join(opts.dataDir, 'pgdata'); fs.mkdirSync(dir, { recursive: true }); }
    const pg = new PGlite({ dataDir: dir, extensions: { vector } });
    const wrapTx = (t: any): Db => ({
      kind: 'pglite',
      async query(sql, params) { const r = await t.query(sql, params as any[]); return { rows: r.rows }; },
      async exec(sql) { await t.exec(sql); },
      async tx(fn) { return fn(this); },
      async close() {},
    });
    db = {
      kind: 'pglite',
      async query(sql, params) { const r = await pg.query(sql, params as any[]); return { rows: r.rows as any[] }; },
      async exec(sql) { await pg.exec(sql); },
      async tx(fn) { return pg.transaction((t: any) => fn(wrapTx(t))); },
      async close() { await pg.close(); },
    };
  }
  await db.exec(fs.readFileSync(schemaPath, 'utf8'));
  return db;
}
