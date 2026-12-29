import type { AppContext } from '../context.js';
import { detectKind, isImage, KIND_MIME, type Kind } from './filetype.js';
import { uuid, sha256, HttpError } from '../lib/util.js';
import { enqueue } from '../jobs/queue.js';

export interface IncomingFile { name: string; data: Buffer }

/**
 * Capture entry point. Validates and preserves the untouched originals, then queues
 * processing. Multiple images with combine=true become one multi-page document in the
 * order given. Re-uploading identical bytes returns the existing record (idempotent).
 */
export async function ingestDocument(ctx: AppContext, workspaceId: string, userId: string, files: IncomingFile[], combine: boolean) {
  if (!files.length) throw new HttpError(400, 'No files received');
  const typed: (IncomingFile & { kind: Kind })[] = [];
  const refused: { name: string; error: HttpError }[] = [];
  for (const f of files) {
    const kind = detectKind(f.data, f.name);
    const error = !f.data.length ? new HttpError(400, `${f.name} is empty`)
      : f.data.length > ctx.cfg.maxUploadBytes ? new HttpError(413, `${f.name} is larger than ${Math.round(ctx.cfg.maxUploadBytes / 1048576)} MB, the most Vamira takes`)
      : !kind ? new HttpError(415, `${f.name}: unsupported file type. Use PDF, JPEG, PNG, HEIC, WEBP, DOCX, XLSX or TXT.`) : null;
    if (error) refused.push({ name: f.name, error }); else typed.push({ ...f, kind: kind! });
  }
  // One document must be complete. In a batch of separate files, one bad file must not hold back the others.
  if (refused.length && (combine || !typed.length)) throw refused[0].error;
  const groups: (typeof typed)[] = combine
    ? (typed.every((f) => isImage(f.kind)) ? [typed] : (() => { throw new HttpError(400, 'Only images can be combined into one multi-page document'); })())
    : typed.map((f) => [f]);

  const results = [];
  for (const group of groups) results.push(await ingestGroup(ctx, workspaceId, userId, group));
  return { results, rejected: refused.map((r) => ({ name: r.name, error: r.error.message })) };
}

async function ingestGroup(ctx: AppContext, workspaceId: string, userId: string, group: { name: string; data: Buffer; kind: Kind }[]) {
  const multi = group.length > 1;
  const digest = sha256(Buffer.concat(group.map((f) => Buffer.from(sha256(f.data)))));
  const existing = await ctx.db.query<{ id: string; status: string }>(
    'SELECT id, status FROM documents WHERE workspace_id=$1 AND sha256=$2 AND deleted_at IS NULL', [workspaceId, digest]);
  if (existing.rows[0]) return { id: existing.rows[0].id, status: existing.rows[0].status, duplicate: true };

  const id = uuid();
  const stored: { key: string; f: (typeof group)[number]; page: number }[] = [];
  for (const [i, f] of group.entries()) {
    const key = uuid();
    await ctx.storage.put(key, f.data);
    stored.push({ key, f, page: i + 1 });
  }
  const mime = multi ? 'application/pdf' : KIND_MIME[group[0].kind];
  const originalName = multi ? `Scan (${group.length} pages)` : group[0].name;
  try {
    await ctx.db.tx(async (t) => {
      await t.query(
        `INSERT INTO documents (id,workspace_id,status,original_filename,mime_type,size_bytes,page_count,sha256,created_by,title)
         VALUES ($1,$2,'processing',$3,$4,$5,$6,$7,$8,$3)`,
        [id, workspaceId, originalName.slice(0, 200), mime, group.reduce((n, f) => n + f.data.length, 0), group.length, digest, userId]);
      for (const s of stored) {
        await t.query('INSERT INTO document_files (id,document_id,kind,page_no,storage_key,mime_type,size_bytes,sha256) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [uuid(), id, multi ? 'original_page' : 'original', multi ? s.page : null, s.key, KIND_MIME[s.f.kind], s.f.data.length, sha256(s.f.data)]);
      }
      await enqueue(t, { workspaceId, documentId: id, type: 'process_document' });
    });
  } catch (e: any) {
    // Lost a race with a concurrent identical upload: clean up our blobs and return the winner.
    for (const s of stored) await ctx.storage.delete(s.key);
    const again = await ctx.db.query<{ id: string; status: string }>('SELECT id, status FROM documents WHERE workspace_id=$1 AND sha256=$2 AND deleted_at IS NULL', [workspaceId, digest]);
    if (again.rows[0]) return { id: again.rows[0].id, status: again.rows[0].status, duplicate: true };
    throw e;
  }
  return { id, status: 'processing', duplicate: false };
}
