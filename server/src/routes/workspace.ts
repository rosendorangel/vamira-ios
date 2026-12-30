import { invoiceNumber, otherVersions, totalOf } from '../lib/versions.js';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from './helpers.js';
import { ws, docIn, clientIp, user } from './helpers.js';
import { HttpError, uuid, isoDate, isUuid, isDay } from '../lib/util.js';
import { audit } from '../lib/audit.js';
import { createWorkspace } from '../lib/workspaces.js';
import { ingestDocument } from '../ingest/service.js';
import { reindexLocally } from '../ai/access.js';
import { enqueue } from '../jobs/queue.js';
import { hybridSearch, groupByDocument } from '../search/service.js';
import { answerQuestion } from '../search/chat.js';
import { refreshHeaderChunk } from '../jobs/process.js';
import { BLUR_THRESHOLD } from '../ingest/image.js';
import { pdfPageImage } from '../ingest/pdfpage.js';
import { buildFilename } from '../lib/naming.js';

const docOut = (d: any) => ({
  id: d.id, status: d.status, title: d.title, filename: d.filename, originalFilename: d.original_filename, mimeType: d.mime_type,
  sizeBytes: Number(d.size_bytes), pageCount: d.page_count, categoryId: d.category_id, category: d.category_name ?? null, categorySlug: d.category_slug ?? null,
  docType: d.doc_type, issuer: d.issuer, docDate: isoDate(d.doc_date), summary: d.summary, confidence: d.confidence,
  reviewReasons: d.review_reasons, flags: d.flags, aiProvider: d.ai_provider, aiModel: d.ai_model, lastError: d.last_error,
  createdAt: d.created_at, updatedAt: d.updated_at, deletedAt: d.deleted_at, tags: d.tags ?? undefined,
});

const DOC_SELECT = `SELECT d.*, cat.name AS category_name, cat.slug AS category_slug,
  (SELECT coalesce(json_agg(tag ORDER BY tag), '[]') FROM document_tags t WHERE t.document_id=d.id) AS tags
  FROM documents d LEFT JOIN categories cat ON cat.id=d.category_id`;

export function workspaceRoutes() {
  const r = new Hono<Env>();

  r.get('/', async (c) => {
    const u = user(c);
    const rows = (await c.get('ctx').db.query(`SELECT w.id, w.name, w.kind, w.naming_template, w.allow_external_ai, m.role FROM workspaces w JOIN workspace_members m ON m.workspace_id=w.id WHERE m.user_id=$1 ORDER BY w.created_at`, [u.id])).rows;
    return c.json({ workspaces: rows });
  });

  r.post('/', async (c) => {
    const u = user(c);
    const b = z.object({ name: z.string().min(1).max(60), kind: z.enum(['personal', 'business']) }).parse(await c.req.json());
    const ctx = c.get('ctx');
    const id = await ctx.db.tx((t) => createWorkspace(t, u.id, b.name, b.kind));
    await audit(ctx.db, { userId: u.id, workspaceId: id, action: 'workspace.create', ip: clientIp(c) });
    return c.json({ id });
  });

  r.patch('/:wid', async (c) => {
    const { u, wid } = await ws(c, 'owner');
    const b = z.object({ name: z.string().min(1).max(60).optional(), namingTemplate: z.string().max(120).optional(), allowExternalAi: z.boolean().optional() }).parse(await c.req.json());
    if (b.namingTemplate !== undefined && !/\{(date|issuer|type|description)\}/.test(b.namingTemplate)) throw new HttpError(400, 'Template must include at least one of {date} {issuer} {type} {description}');
    const db = c.get('ctx').db;
    if (b.name) await db.query('UPDATE workspaces SET name=$2 WHERE id=$1', [wid, b.name]);
    if (b.namingTemplate) await db.query('UPDATE workspaces SET naming_template=$2 WHERE id=$1', [wid, b.namingTemplate]);
    if (b.allowExternalAi !== undefined) {
      await db.query('UPDATE workspaces SET allow_external_ai=$2 WHERE id=$1', [wid, b.allowExternalAi]);
      if (!b.allowExternalAi) await reindexLocally(c.get('ctx'), wid);
    }
    await audit(db, { userId: u.id, workspaceId: wid, action: 'workspace.update', metadata: b, ip: clientIp(c) });
    return c.json({ ok: true });
  });

  // ---------- Home dashboard ----------
  r.get('/:wid/summary', async (c) => {
    const { wid } = await ws(c);
    const db = c.get('ctx').db;
    const [counts, review, recent, deadlines, activity, usage, unconfirmed] = await Promise.all([
      db.query(`SELECT status, count(*)::int AS n FROM documents WHERE workspace_id=$1 AND deleted_at IS NULL GROUP BY status`, [wid]),
      db.query(`${DOC_SELECT} WHERE d.workspace_id=$1 AND d.deleted_at IS NULL AND d.status IN ('needs_review','failed') ORDER BY d.updated_at DESC LIMIT 6`, [wid]),
      db.query(`${DOC_SELECT} WHERE d.workspace_id=$1 AND d.deleted_at IS NULL ORDER BY d.created_at DESC LIMIT 8`, [wid]),
      db.query(`SELECT dl.*, d.title FROM deadlines dl JOIN documents d ON d.id=dl.document_id WHERE dl.workspace_id=$1 AND dl.status='open' AND d.deleted_at IS NULL AND dl.due_date >= current_date - 7 ORDER BY dl.due_date LIMIT 6`, [wid]),
      db.query(`SELECT action, target_id, metadata, created_at FROM audit_log WHERE workspace_id=$1 ORDER BY created_at DESC LIMIT 8`, [wid]),
      db.query(`SELECT count(*)::int AS calls, coalesce(sum(input_tokens+output_tokens),0)::int AS tokens, coalesce(sum(cost_usd),0)::float AS cost FROM ai_usage WHERE workspace_id=$1 AND created_at > now() - interval '30 days'`, [wid]),
      db.query(`SELECT count(*)::int AS n FROM deadlines dl JOIN documents d ON d.id=dl.document_id WHERE dl.workspace_id=$1 AND dl.status='unconfirmed' AND d.deleted_at IS NULL`, [wid]),
    ]);
    return c.json({
      counts: Object.fromEntries(counts.rows.map((x: any) => [x.status, x.n])),
      review: review.rows.map(docOut), recent: recent.rows.map(docOut),
      deadlines: deadlines.rows.map((d: any) => ({ id: d.id, documentId: d.document_id, title: d.title, kind: d.kind, dueDate: isoDate(d.due_date), description: d.description, source: d.source })),
      activity: activity.rows, aiUsage30d: usage.rows[0], unconfirmedDeadlines: unconfirmed.rows[0].n,
    });
  });

  // ---------- Categories ----------
  r.get('/:wid/categories', async (c) => {
    const { wid } = await ws(c);
    const rows = (await c.get('ctx').db.query(`SELECT cat.id, cat.slug, cat.name, cat.parent_id, cat.is_system,
      (SELECT count(*)::int FROM documents d WHERE d.category_id=cat.id AND d.deleted_at IS NULL) AS count FROM categories cat WHERE workspace_id=$1 ORDER BY name`, [wid])).rows;
    const n = (await c.get('ctx').db.query<any>('SELECT count(*)::int AS total, count(*) FILTER (WHERE category_id IS NULL)::int AS unfiled FROM documents WHERE workspace_id=$1 AND deleted_at IS NULL', [wid])).rows[0];
    const types = (await c.get('ctx').db.query<any>('SELECT DISTINCT doc_type FROM documents WHERE workspace_id=$1 AND deleted_at IS NULL AND doc_type IS NOT NULL ORDER BY doc_type', [wid])).rows.map((t) => t.doc_type);
    return c.json({ categories: rows, total: n.total, unfiled: n.unfiled, types });
  });
  r.post('/:wid/categories', async (c) => {
    const { wid } = await ws(c, 'editor');
    const b = z.object({ name: z.string().trim().min(1).max(60), parentId: z.string().nullable().optional() }).parse(await c.req.json());
    const db = c.get('ctx').db;
    const id = uuid();
    const taken = (await db.query<{ slug: string; name: string }>('SELECT slug, name FROM categories WHERE workspace_id=$1', [wid])).rows;
    if (taken.some((x) => x.name.toLowerCase() === b.name.toLowerCase())) throw new HttpError(409, `You already have a folder called ${b.name}`);
    // Different names can shorten to the same slug, and a name in another alphabet shortens to nothing.
    const base = b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'custom';
    const slug = taken.some((x) => x.slug === base) ? `${base}-${id.slice(0, 6)}` : base;
    if (b.parentId && !(isUuid(b.parentId) && (await db.query('SELECT 1 FROM categories WHERE id=$1 AND workspace_id=$2', [b.parentId, wid])).rows[0])) throw new HttpError(400, 'Invalid parent');
    await db.query('INSERT INTO categories (id,workspace_id,parent_id,slug,name) VALUES ($1,$2,$3,$4,$5)', [id, wid, b.parentId ?? null, slug, b.name]);
    return c.json({ id, slug });
  });

  // ---------- Documents ----------
  r.get('/:wid/documents', async (c) => {
    const { wid } = await ws(c);
    const q = c.req.query();
    const where = ['d.workspace_id=$1', q.trash === '1' ? 'd.deleted_at IS NOT NULL' : 'd.deleted_at IS NULL'];
    const params: unknown[] = [wid];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
    if (q.status) add('d.status = ?', q.status);
    if (q.category === 'none') where.push('d.category_id IS NULL');
    else if (q.category && isUuid(q.category)) add('d.category_id = ?', q.category);
    if (q.tag) add('EXISTS (SELECT 1 FROM document_tags t WHERE t.document_id=d.id AND t.tag = ?)', q.tag);
    const sort = ({ date: 'd.doc_date', created: 'd.created_at', title: 'd.title', name: 'd.filename' } as Record<string, string>)[q.sort ?? 'created'] ?? 'd.created_at';
    const limit = Math.min(2000, Math.max(1, Number.parseInt(q.limit ?? '', 10) || 200));
    const order = q.order === 'asc' ? 'ASC' : 'DESC';
    const rows = (await c.get('ctx').db.query(`${DOC_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${sort} ${order} NULLS LAST, d.created_at DESC LIMIT ${limit}`, params)).rows;
    // The list stops at the limit, so the count is asked for separately and never read off the list.
    const total = rows.length < limit ? rows.length : (await c.get('ctx').db.query<any>(`SELECT count(*)::int AS n FROM documents d WHERE ${where.join(' AND ')}`, params)).rows[0].n;
    return c.json({ documents: rows.map(docOut), total });
  });

  r.post('/:wid/documents', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const body = await c.req.parseBody({ all: true });
    const raw = body['files'] ?? body['files[]'] ?? body['file'];
    const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter((f): f is File => typeof f === 'object' && 'arrayBuffer' in f);
    const files = await Promise.all(list.map(async (f) => ({ name: f.name || 'upload', data: Buffer.from(await f.arrayBuffer()) })));
    const ctx = c.get('ctx');
    const { results, rejected } = await ingestDocument(ctx, wid, u.id, files, body['combine'] === 'true');
    for (const res of results) await audit(ctx.db, { userId: u.id, workspaceId: wid, action: res.duplicate ? 'document.duplicate_upload' : 'document.upload', targetType: 'document', targetId: res.id, ip: clientIp(c) });
    return c.json({ documents: results, rejected }, 202);
  });

  r.get('/:wid/documents/:id', async (c) => {
    const { wid } = await ws(c);
    const id = c.req.param('id');
    const base = await docIn(c, wid, id, true);
    const db = c.get('ctx').db;
    const [d, files, pages, fields, deadlines, history, related, job] = await Promise.all([
      db.query(`${DOC_SELECT} WHERE d.id=$1`, [id]),
      db.query(`SELECT id, kind, page_no, mime_type, size_bytes FROM document_files WHERE document_id=$1 ORDER BY kind, page_no NULLS FIRST`, [id]),
      db.query(`SELECT page_no, text, ocr_engine, ocr_confidence, sharpness, (sharpness IS NOT NULL AND sharpness < ${BLUR_THRESHOLD}) AS blurry FROM document_pages WHERE document_id=$1 ORDER BY page_no`, [id]),
      db.query(`SELECT id, key, value, value_type, page_no, source, evidence FROM document_fields WHERE document_id=$1 ORDER BY source, key`, [id]),
      db.query(`SELECT id, kind, due_date, description, page_no, source, status, uncertainty FROM deadlines WHERE document_id=$1 ORDER BY due_date`, [id]),
      db.query(`SELECT actor, changes, created_at FROM classification_history WHERE document_id=$1 ORDER BY created_at DESC`, [id]),
      base.issuer ? db.query(`SELECT id, title, doc_date, doc_type FROM documents WHERE workspace_id=$1 AND id<>$2 AND deleted_at IS NULL AND lower(issuer)=lower($3) ORDER BY doc_date DESC NULLS LAST LIMIT 8`, [wid, id, base.issuer]) : Promise.resolve({ rows: [] }),
      db.query(`SELECT status, attempts, max_attempts, last_error, run_after FROM jobs WHERE document_id=$1 ORDER BY created_at DESC LIMIT 1`, [id]),
    ]);
    // Similar documents in this workspace: the same invoice number, or the same sender, date and total.
    const own = totalOf(fields.rows);
    const dups = await otherVersions(db, { workspaceId: wid, documentId: id, issuer: base.issuer, number: invoiceNumber(fields.rows), total: own, docDate: isoDate(base.doc_date) });
    return c.json({
      document: docOut(d.rows[0]), files: files.rows, pages: pages.rows, fields: fields.rows,
      deadlines: deadlines.rows.map((x: any) => ({ ...x, due_date: isoDate(x.due_date) })), history: history.rows,
      related: related.rows.map((x: any) => ({ ...x, doc_date: isoDate(x.doc_date) })), possibleDuplicates: dups, total: own, job: job.rows[0] ?? null,
    });
  });

  r.get('/:wid/documents/:id/files/:fileId', async (c) => {
    const { u, wid } = await ws(c);
    const id = c.req.param('id');
    const doc = await docIn(c, wid, id, true);
    const ctx = c.get('ctx');
    const fid = c.req.param('fileId');
    if (!isUuid(fid)) throw new HttpError(404, 'File not found');
    const f = (await ctx.db.query<any>('SELECT * FROM document_files WHERE id=$1 AND document_id=$2', [fid, id])).rows[0];
    if (!f) throw new HttpError(404, 'File not found');
    const data = await ctx.storage.get(f.storage_key);
    const download = c.req.query('download') === '1';
    const name = (f.kind === 'derivative_pdf' ? (doc.filename ?? 'document').replace(/\.[a-z0-9]+$/i, '') + '.pdf' : doc.filename ?? doc.original_filename).replace(/[^\w.\- ()]/g, '_');
    if (download) await audit(ctx.db, { userId: u.id, workspaceId: wid, action: 'document.download', targetType: 'document', targetId: id, ip: clientIp(c) });
    return new Response(new Uint8Array(data), { headers: {
      'content-type': f.mime_type, 'content-length': String(data.length), 'cache-control': 'private, no-store',
      'content-disposition': `${download ? 'attachment' : 'inline'}; filename="${name}"`, 'x-content-type-options': 'nosniff',
    } });
  });

  /** One page of a stored PDF as a picture, for phones that cannot show a whole PDF inside the app. */
  r.get('/:wid/documents/:id/files/:fileId/pages/:page', async (c) => {
    const { wid } = await ws(c);
    const id = c.req.param('id'), fid = c.req.param('fileId'), page = c.req.param('page');
    await docIn(c, wid, id, true);
    const ctx = c.get('ctx');
    if (!isUuid(fid) || !/^[1-9]\d{0,4}$/.test(page)) throw new HttpError(404, 'Page not found');
    const f = (await ctx.db.query<any>(`SELECT storage_key FROM document_files WHERE id=$1 AND document_id=$2 AND mime_type='application/pdf'`, [fid, id])).rows[0];
    if (!f) throw new HttpError(404, 'Page not found');
    const data = await ctx.storage.get(f.storage_key);
    let image: Buffer | null;
    try { image = await pdfPageImage(data, Number(page)); } catch { throw new HttpError(422, "This page can't be shown. Open the original instead."); }
    if (!image) throw new HttpError(404, 'Page not found');
    return new Response(new Uint8Array(image), { headers: { 'content-type': 'image/jpeg', 'content-length': String(image.length), 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
  });

  r.patch('/:wid/documents/:id', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const id = c.req.param('id');
    const before = await docIn(c, wid, id);
    const b = z.object({
      title: z.string().max(200).optional(), filename: z.string().max(200).optional(), categoryId: z.string().nullable().optional(),
      docType: z.string().max(80).optional(), issuer: z.string().max(120).nullable().optional(), docDate: z.string().nullable().optional(),
      tags: z.array(z.string().max(40)).max(20).optional(),
      /** `id` corrects that one reading. Without it, every reading with this key is replaced. */
      fields: z.array(z.object({ id: z.string().optional(), key: z.string().max(60), value: z.string().max(500), type: z.string().default('text'), page: z.number().nullable().optional() })).optional(),
      regenerateFilename: z.boolean().optional(),
    }).parse(await c.req.json());
    const ctx = c.get('ctx');
    const db = ctx.db;
    let category: { id: string; slug: string } | undefined;
    if (b.categoryId) {
      if (!isUuid(b.categoryId)) throw new HttpError(400, 'Invalid category');
      category = (await db.query<any>('SELECT id, slug FROM categories WHERE id=$1 AND workspace_id=$2', [b.categoryId, wid])).rows[0];
      if (!category) throw new HttpError(400, 'Category does not belong to this workspace');
    }
    if (b.docDate && !isDay(b.docDate)) throw new HttpError(400, 'That date does not exist. Use YYYY-MM-DD.');
    if (b.title !== undefined && !b.title.trim()) throw new HttpError(400, 'Give the document a title');
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    const set: string[] = []; const params: unknown[] = [id];
    const upd = (col: string, key: string, val: unknown, prev: unknown) => { if (val !== undefined && val !== prev) { params.push(val); set.push(`${col}=$${params.length}`); changes[key] = { from: prev, to: val }; } };
    upd('title', 'title', b.title, before.title);
    upd('category_id', 'category', b.categoryId, before.category_id);
    upd('doc_type', 'docType', b.docType, before.doc_type);
    upd('issuer', 'issuer', b.issuer, before.issuer);
    upd('doc_date', 'docDate', b.docDate, isoDate(before.doc_date));
    let filename = b.filename;
    if (b.regenerateFilename) {
      const tmpl = (await db.query<any>('SELECT naming_template FROM workspaces WHERE id=$1', [wid])).rows[0].naming_template;
      const ext = (before.filename ?? before.original_filename).split('.').pop();
      filename = buildFilename(tmpl, { date: b.docDate ?? isoDate(before.doc_date), issuer: b.issuer ?? before.issuer, type: b.docType ?? before.doc_type, description: b.title ?? before.title }, ext);
    }
    if (filename) filename = filename.replace(/[\/\\:*?"<>|]/g, '-');
    upd('filename', 'filename', filename, before.filename);
    await db.tx(async (t) => {
      // Waits for a reading that is being saved, so a correction and a reading never overwrite each other.
      await t.query('SELECT id FROM documents WHERE id=$1 FOR UPDATE', [id]);
      if (set.length) await t.query(`UPDATE documents SET ${set.join(', ')}, updated_at=now() WHERE id=$1`, params);
      if (b.tags) { await t.query('DELETE FROM document_tags WHERE document_id=$1', [id]); for (const tag of b.tags) await t.query('INSERT INTO document_tags VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, tag.toLowerCase()]); changes.tags = { from: null, to: b.tags }; }
      if (b.fields) {
        for (const f of b.fields) {
          const old = f.id ? (await t.query<any>('DELETE FROM document_fields WHERE document_id=$1 AND id=$2 RETURNING *', [id, f.id])).rows[0] : null;
          if (f.id && !old) throw new HttpError(409, 'This value has changed since you opened it. Reload the page and try again.');
          if (!f.id) await t.query(`DELETE FROM document_fields WHERE document_id=$1 AND key=$2`, [id, f.key]);
          // The line it was read from stays with the correction, so the original can still be checked.
          if (f.value) await t.query(`INSERT INTO document_fields (id,document_id,key,value,value_type,page_no,source,evidence) VALUES ($1,$2,$3,$4,$5,$6,'user',$7)`,
            [uuid(), id, old?.key ?? f.key, f.value, old?.value_type ?? f.type, old ? old.page_no : f.page ?? null, old ? old.evidence ?? '' : null]);
        }
        changes.fields = { from: null, to: b.fields.map((f) => f.key) };
      }
      if (Object.keys(changes).length) await t.query('INSERT INTO classification_history (id,document_id,actor,user_id,changes) VALUES ($1,$2,$3,$4,$5)', [uuid(), id, 'user', u.id, JSON.stringify(changes)]);
      // Learn: remember the user's category choice for this issuer (workspace-scoped).
      const issuer = (b.issuer ?? before.issuer)?.trim().toLowerCase();
      if (category && changes.category && issuer) {
        await t.query(`INSERT INTO preferences (id,workspace_id,kind,match_key,value) VALUES ($1,$2,'issuer_category',$3,$4)
          ON CONFLICT (workspace_id,kind,match_key) DO UPDATE SET value=EXCLUDED.value, hits=preferences.hits+1, updated_at=now()`, [uuid(), wid, issuer.slice(0, 80), JSON.stringify({ category: category.slug })]);
      }
    });
    if (changes.title || changes.docType || changes.issuer || changes.fields) await refreshHeaderChunk(ctx, id);
    await audit(db, { userId: u.id, workspaceId: wid, action: 'document.update', targetType: 'document', targetId: id, metadata: Object.keys(changes), ip: clientIp(c) });
    return c.json({ ok: true, changes });
  });

  r.post('/:wid/documents/:id/approve', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const id = c.req.param('id');
    const d = await docIn(c, wid, id);
    if (d.status !== 'needs_review') throw new HttpError(409, 'Document is not awaiting review');
    const db = c.get('ctx').db;
    await db.query(`UPDATE documents SET status='filed', updated_at=now() WHERE id=$1`, [id]);
    await db.query('INSERT INTO classification_history (id,document_id,actor,user_id,changes) VALUES ($1,$2,$3,$4,$5)', [uuid(), id, 'user', u.id, JSON.stringify({ status: { from: 'needs_review', to: 'filed' } })]);
    await audit(db, { userId: u.id, workspaceId: wid, action: 'document.approve', targetType: 'document', targetId: id, ip: clientIp(c) });
    return c.json({ ok: true });
  });

  r.post('/:wid/documents/:id/reprocess', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const id = c.req.param('id');
    await docIn(c, wid, id);
    const db = c.get('ctx').db;
    await db.query(`UPDATE documents SET status='processing', last_error=NULL, updated_at=now() WHERE id=$1`, [id]);
    await enqueue(db, { workspaceId: wid, documentId: id, type: 'process_document' });
    await audit(db, { userId: u.id, workspaceId: wid, action: 'document.reprocess', targetType: 'document', targetId: id, ip: clientIp(c) });
    return c.json({ ok: true });
  });

  /** Soft delete (to Trash) by default. Permanent deletion requires an explicit confirmation phrase. */
  r.delete('/:wid/documents/:id', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const id = c.req.param('id');
    const ctx = c.get('ctx');
    const permanent = c.req.query('permanent') === '1';
    await docIn(c, wid, id, permanent);
    if (!permanent) {
      await ctx.db.query('UPDATE documents SET deleted_at=now() WHERE id=$1', [id]);
      await audit(ctx.db, { userId: u.id, workspaceId: wid, action: 'document.trash', targetType: 'document', targetId: id, ip: clientIp(c) });
      return c.json({ ok: true, trashed: true });
    }
    const b = z.object({ confirm: z.literal('DELETE') }).safeParse(await c.req.json().catch(() => ({})));
    if (!b.success) throw new HttpError(400, 'Permanent deletion requires {"confirm":"DELETE"}');
    const keys = (await ctx.db.query<any>('SELECT storage_key FROM document_files WHERE document_id=$1', [id])).rows;
    await ctx.db.query('DELETE FROM documents WHERE id=$1', [id]);
    for (const k of keys) await ctx.storage.delete(k.storage_key);
    await audit(ctx.db, { userId: u.id, workspaceId: wid, action: 'document.delete_permanent', targetType: 'document', targetId: id, ip: clientIp(c) });
    return c.json({ ok: true, deleted: true });
  });

  r.post('/:wid/documents/:id/restore', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const id = c.req.param('id');
    const d = await docIn(c, wid, id, true);
    // The same file may have been added again since. Two live copies are never kept.
    const copy = d.deleted_at && (await c.get('ctx').db.query('SELECT 1 FROM documents WHERE workspace_id=$1 AND sha256=$2 AND deleted_at IS NULL', [wid, d.sha256])).rows[0];
    if (copy) throw new HttpError(409, 'You already have this file in Documents, so there is nothing to restore.');
    await c.get('ctx').db.query('UPDATE documents SET deleted_at=NULL WHERE id=$1', [id]);
    // Moved to Trash while it was being read: that reading was thrown away, so start it again.
    if (d.status === 'processing') await enqueue(c.get('ctx').db, { workspaceId: wid, documentId: id, type: 'process_document' });
    await audit(c.get('ctx').db, { userId: u.id, workspaceId: wid, action: 'document.restore', targetType: 'document', targetId: id, ip: clientIp(c) });
    return c.json({ ok: true });
  });

  // ---------- Search & assistant ----------
  r.get('/:wid/search', async (c) => {
    const { wid } = await ws(c);
    const q = c.req.query();
    if (!q.q?.trim()) return c.json({ results: [] });
    const hits = await hybridSearch(c.get('ctx'), wid, q.q, { categoryId: isUuid(q.category ?? '') ? q.category : undefined, from: isDay(q.from) ? q.from : undefined, to: isDay(q.to) ? q.to : undefined, docType: q.type || undefined }, 30);
    return c.json({ results: groupByDocument(hits).slice(0, 20) });
  });

  r.post('/:wid/chat', async (c) => {
    const { u, wid } = await ws(c);
    const b = z.object({
      question: z.string().min(1).max(2000), documentId: z.string().optional(),
      history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) })).max(20).optional(),
    }).parse(await c.req.json());
    if (b.documentId) await docIn(c, wid, b.documentId);
    const ctx = c.get('ctx');
    const out = await answerQuestion(ctx, wid, b.question, { documentId: b.documentId, history: b.history });
    await audit(ctx.db, { userId: u.id, workspaceId: wid, action: 'assistant.query', metadata: { citations: out.citations.length, provider: out.provider }, ip: clientIp(c) });
    return c.json(out);
  });

  // ---------- Deadlines ----------
  r.get('/:wid/deadlines', async (c) => {
    const { wid } = await ws(c);
    const rows = (await c.get('ctx').db.query(`SELECT dl.*, d.title FROM deadlines dl JOIN documents d ON d.id=dl.document_id WHERE dl.workspace_id=$1 AND d.deleted_at IS NULL ORDER BY dl.status, dl.due_date`, [wid])).rows;
    return c.json({ deadlines: rows.map((d: any) => ({ id: d.id, documentId: d.document_id, title: d.title, kind: d.kind, dueDate: isoDate(d.due_date), description: d.description, source: d.source, status: d.status, page: d.page_no, uncertainty: d.uncertainty ?? null })) });
  });
  const DeadlineKind = z.enum(['renewal', 'expiration', 'payment_due', 'filing', 'appointment', 'other']);
  const IsoDate = z.string().refine(isDay, 'That date does not exist. Use YYYY-MM-DD.');
  /**
   * Confirm, correct, complete or dismiss a deadline. Changing the date, kind or description makes it the user's
   * (source=user), clears the uncertainty note, and keeps it through reprocessing.
   */
  r.patch('/:wid/deadlines/:did', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const b = z.object({ status: z.enum(['open', 'done', 'dismissed']).optional(), dueDate: IsoDate.optional(), kind: DeadlineKind.optional(), description: z.string().min(1).max(300).optional() }).parse(await c.req.json());
    const did = c.req.param('did');
    if (!isUuid(did)) throw new HttpError(404, 'Not found');
    const db = c.get('ctx').db;
    const before = (await db.query<any>('SELECT * FROM deadlines WHERE id=$1 AND workspace_id=$2', [did, wid])).rows[0];
    if (!before) throw new HttpError(404, 'Not found');
    const edited = (b.dueDate !== undefined && b.dueDate !== isoDate(before.due_date)) || (b.kind !== undefined && b.kind !== before.kind) || (b.description !== undefined && b.description !== before.description);
    // Opening an unconfirmed date is the user's confirmation of it.
    const confirmed = before.status === 'unconfirmed' && (b.status === 'open' || edited);
    const status = b.status ?? (confirmed ? 'open' : before.status);
    await db.tx(async (t) => {
      await t.query(`UPDATE deadlines SET status=$3, due_date=$4, kind=$5, description=$6, source=$7, uncertainty=$8 WHERE id=$1 AND workspace_id=$2`,
        [did, wid, status, b.dueDate ?? isoDate(before.due_date), b.kind ?? before.kind, b.description ?? before.description, edited || confirmed ? 'user' : before.source, edited || confirmed ? null : before.uncertainty]);
      if (edited || confirmed) await t.query('INSERT INTO classification_history (id,document_id,actor,user_id,changes) VALUES ($1,$2,$3,$4,$5)', [uuid(), before.document_id, 'user', u.id,
        JSON.stringify({ deadline: { from: { date: isoDate(before.due_date), kind: before.kind, status: before.status }, to: { date: b.dueDate ?? isoDate(before.due_date), kind: b.kind ?? before.kind, status } } })]);
    });
    await audit(db, { userId: u.id, workspaceId: wid, action: confirmed ? 'deadline.confirm' : edited ? 'deadline.update' : 'deadline.status', targetType: 'deadline', targetId: did, ip: clientIp(c) });
    return c.json({ ok: true, status });
  });
  r.post('/:wid/documents/:id/deadlines', async (c) => {
    const { u, wid } = await ws(c, 'editor');
    const id = c.req.param('id');
    await docIn(c, wid, id);
    const b = z.object({ dueDate: IsoDate, kind: DeadlineKind.default('other'), description: z.string().min(1).max(300), page: z.number().int().positive().nullable().optional() }).parse(await c.req.json());
    const db = c.get('ctx').db;
    // Saving the same reminder twice (a double tap, a retry) keeps one.
    const did = uuid();
    const existing = await db.tx(async (t) => {
    await t.query('SELECT id FROM documents WHERE id=$1 FOR UPDATE', [id]);
    const same = (await t.query<any>(`SELECT id FROM deadlines WHERE document_id=$1 AND kind=$2 AND due_date=$3 AND lower(description)=lower($4) AND source='user' AND status='open'`, [id, b.kind, b.dueDate, b.description])).rows[0];
    if (same) return same.id as string;
    await t.query(`INSERT INTO deadlines (id,document_id,workspace_id,kind,due_date,description,page_no,source,status) VALUES ($1,$2,$3,$4,$5,$6,$7,'user','open')`, [did, id, wid, b.kind, b.dueDate, b.description, b.page ?? null]);
    await t.query('INSERT INTO classification_history (id,document_id,actor,user_id,changes) VALUES ($1,$2,$3,$4,$5)', [uuid(), id, 'user', u.id, JSON.stringify({ deadline: { from: null, to: { date: b.dueDate, kind: b.kind } } })]);
    return null;
    });
    if (existing) return c.json({ ok: true, id: existing, existing: true });
    await audit(db, { userId: u.id, workspaceId: wid, action: 'deadline.create', targetType: 'deadline', targetId: did, ip: clientIp(c) });
    return c.json({ ok: true, id: did });
  });

  // ---------- Activity, learned preferences, export ----------
  r.get('/:wid/activity', async (c) => {
    const { wid } = await ws(c);
    const db = c.get('ctx').db;
    const [log, usage] = await Promise.all([
      db.query(`SELECT a.action, a.target_type, a.target_id, a.metadata, a.created_at, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id WHERE a.workspace_id=$1 ORDER BY a.created_at DESC LIMIT 100`, [wid]),
      db.query(`SELECT operation, provider, model, count(*)::int AS calls, sum(input_tokens)::int AS input_tokens, sum(output_tokens)::int AS output_tokens, sum(cost_usd)::float AS cost_usd, avg(latency_ms)::int AS avg_latency_ms
                FROM ai_usage WHERE workspace_id=$1 GROUP BY operation, provider, model ORDER BY operation`, [wid]),
    ]);
    const acc = (await db.query<any>(`SELECT count(*) FILTER (WHERE actor='ai')::int AS ai_runs,
      count(DISTINCT document_id) FILTER (WHERE actor='user' AND changes ? 'category')::int AS category_corrections
      FROM classification_history h JOIN documents d ON d.id=h.document_id WHERE d.workspace_id=$1`, [wid])).rows[0];
    return c.json({ audit: log.rows, aiUsage: usage.rows, classification: acc });
  });
  r.get('/:wid/preferences', async (c) => {
    const { wid } = await ws(c);
    return c.json({ preferences: (await c.get('ctx').db.query('SELECT id, kind, match_key, value, hits, updated_at FROM preferences WHERE workspace_id=$1 ORDER BY updated_at DESC', [wid])).rows });
  });
  r.delete('/:wid/preferences/:pid', async (c) => {
    const { wid } = await ws(c, 'editor');
    const pid = c.req.param('pid');
    if (!isUuid(pid)) throw new HttpError(404, 'Not found');
    await c.get('ctx').db.query('DELETE FROM preferences WHERE id=$1 AND workspace_id=$2', [pid, wid]);
    return c.json({ ok: true });
  });
  r.get('/:wid/export', async (c) => {
    const { u, wid } = await ws(c, 'owner');
    const db = c.get('ctx').db;
    const [w, cats, docs, fields, tags, dls] = await Promise.all([
      db.query('SELECT id, name, kind, naming_template FROM workspaces WHERE id=$1', [wid]),
      db.query('SELECT id, slug, name, parent_id FROM categories WHERE workspace_id=$1', [wid]),
      db.query('SELECT id, status, title, filename, original_filename, mime_type, category_id, doc_type, issuer, doc_date, summary, confidence, created_at FROM documents WHERE workspace_id=$1 AND deleted_at IS NULL', [wid]),
      db.query('SELECT f.document_id, f.key, f.value, f.value_type, f.page_no, f.source FROM document_fields f JOIN documents d ON d.id=f.document_id WHERE d.workspace_id=$1', [wid]),
      db.query('SELECT t.document_id, t.tag FROM document_tags t JOIN documents d ON d.id=t.document_id WHERE d.workspace_id=$1', [wid]),
      db.query('SELECT document_id, kind, due_date, description, source, status FROM deadlines WHERE workspace_id=$1', [wid]),
    ]);
    await audit(db, { userId: u.id, workspaceId: wid, action: 'workspace.export', ip: clientIp(c) });
    c.header('content-disposition', `attachment; filename="vamira-export-${w.rows[0].name.replace(/\W+/g, '-')}.json"`);
    return c.json({ exportedAt: new Date().toISOString(), format: 'vamira-export-v1', workspace: w.rows[0], categories: cats.rows, documents: docs.rows, fields: fields.rows, tags: tags.rows, deadlines: dls.rows });
  });

  return r;
}
