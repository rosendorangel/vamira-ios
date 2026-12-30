/**
 * Keeps unsent pages on this device, so closing the app does not lose them.
 * Only `capture.ts` uses this. Nothing here is sent anywhere, and everything is erased once it is uploaded or the person signs out.
 */
export interface Kept { id: string; name: string; blob: Blob }
export interface KeptList { ws: string; pages: Kept[]; files: Kept[] }
interface FileRow { id: string; name: string; type: string; data: ArrayBuffer }
interface ListRow { ws: string; owner: string; pages: string[]; files: string[] }

const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });

/** Opened for each job and closed again: iPhones drop a connection that was left open while the app was in the background. */
async function withDb<T>(job: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const open = indexedDB.open('vamira-waiting', 1);
  open.onupgradeneeded = () => { open.result.createObjectStore('files', { keyPath: 'id' }); open.result.createObjectStore('lists', { keyPath: 'ws' }); };
  const db = await done(open);
  try { return await job(db); } finally { db.close(); }
}

export const clearKept = () => withDb(async (db) => {
  const t = db.transaction(['files', 'lists'], 'readwrite');
  t.objectStore('files').clear(); t.objectStore('lists').clear();
  await finished(t);
});

/** What this person still had waiting. Anything left by someone else is erased, never shown. */
export async function loadKept(owner: string): Promise<KeptList[]> {
  const found = await withDb(async (db) => {
    const t = db.transaction(['files', 'lists']);
    const [lists, files] = await Promise.all([done<ListRow[]>(t.objectStore('lists').getAll()), done<FileRow[]>(t.objectStore('files').getAll())]);
    return { lists, files: new Map(files.map((f) => [f.id, f])) };
  });
  if (found.lists.some((l) => l.owner !== owner)) { await clearKept(); return []; }
  const pick = (ids: string[]) => ids.flatMap((id) => { const f = found.files.get(id); return f ? [{ id, name: f.name, blob: new File([f.data], f.name, { type: f.type }) }] : []; });
  return found.lists.map((l) => ({ ws: l.ws, pages: pick(l.pages), files: pick(l.files) }));
}

/** Makes the stored copy match what is waiting in one workspace, and erases every file no workspace is waiting for. */
export const saveKept = (owner: string, { ws, pages, files }: KeptList) => withDb(async (db) => {
  const have = new Set(await done(db.transaction('files').objectStore('files').getAllKeys()));
  // One at a time, so a long document does not fill the phone's memory.
  for (const f of [...pages, ...files]) {
    if (have.has(f.id)) continue;
    const row: FileRow = { id: f.id, name: f.name, type: f.blob.type, data: await f.blob.arrayBuffer() };
    const t = db.transaction('files', 'readwrite');
    t.objectStore('files').put(row);
    await finished(t);
  }
  const t = db.transaction(['files', 'lists'], 'readwrite'), lists = t.objectStore('lists'), store = t.objectStore('files');
  if (pages.length || files.length) lists.put({ ws, owner, pages: pages.map((p) => p.id), files: files.map((f) => f.id) } satisfies ListRow); else lists.delete(ws);
  const all = lists.getAll() as IDBRequest<ListRow[]>;
  all.onsuccess = () => {
    const wanted = new Set(all.result.flatMap((l) => [...l.pages, ...l.files]));
    const keys = store.getAllKeys();
    keys.onsuccess = () => keys.result.forEach((k) => { if (!wanted.has(k as string)) store.delete(k); });
  };
  await finished(t);
});
