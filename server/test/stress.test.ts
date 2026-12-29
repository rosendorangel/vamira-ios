import { describe, it, expect } from 'vitest';
import zlib from 'node:zlib';
import { setup, client } from './helpers.js';
import { runOnce } from '../src/jobs/worker.js';
import { unpackedSize } from '../src/ingest/extract.js';

/** A one-entry ZIP that holds `mb` megabytes of spaces. */
function bigZip(mb: number) {
  const raw = Buffer.alloc(mb * 1024 * 1024, 32), data = zlib.deflateRawSync(raw), name = Buffer.from('word/document.xml');
  const local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22), crc = zlib.crc32(raw);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
  dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(crc, 16); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(raw.length, 24); dir.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(dir.length + name.length, 12); end.writeUInt32LE(30 + name.length + data.length, 16);
  return Buffer.concat([local, name, data, dir, name, end]);
}

/** Uploads one file, runs its job once and returns the document. */
async function read(name: string, data: Buffer) {
  const { ctx, app } = await setup();
  const c = client(app);
  const { personal } = await c.signup('a@example.com');
  const r = await c.upload(personal, [{ name, data }]);
  expect(r.status).toBe(202);
  const id = r.data.documents[0].id;
  await runOnce(ctx);
  return (await c.get(`/api/workspaces/${personal}/documents/${id}`)).data;
}

describe('files that used to break reading', () => {
  it('reads text that holds NUL characters, UTF-16 and old Windows letters', async () => {
    const nul = await read('a.txt', Buffer.from('Invoice total $10.00\n'.repeat(300) + '\u0000tail'));
    expect(nul.document.status).not.toBe('failed');
    expect((await read('b.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Invoice total $10.00', 'utf16le')]))).pages[0].text).toBe('Invoice total $10.00');
    expect((await read('c.txt', Buffer.from('Caf\u00e9 total $10.00', 'latin1'))).pages[0].text).toBe('Café total $10.00');
  });
  it('fails once, in plain words, when a file can never be read', async () => {
    for (const [name, data] of [['a.pdf', Buffer.from('%PDF-1.7 no')], ['a.docx', Buffer.from('PK\u0003\u0004no')], ['a.jpg', Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3])]] as const) {
      const d = await read(name, data);
      expect(d.document.status).toBe('failed');
      expect(d.job.attempts).toBe(1);
      expect(d.document.lastError).toMatch(/looks damaged/);
    }
  });
  it('refuses to unpack an archive that grows out of proportion', async () => {
    const zip = bigZip(200);
    expect(zip.length).toBeLessThan(1024 * 1024);
    expect(unpackedSize(zip)).toBe(200 * 1024 * 1024);
    expect((await read('a.docx', zip)).document.lastError).toMatch(/unpacks to far more/);
  });
  it('indexes only the first part of a very long file and says so', async () => {
    const d = await read('a.txt', Buffer.from('word '.repeat(300_000)));
    expect(d.pages[0].text.length).toBe(1_000_000);
    expect(d.document.reviewReasons.join()).toMatch(/very long/);
  });
});

describe('requests that used to end in an error 500', () => {
  it('keeps the good files of a batch and names the bad ones', async () => {
    const { app } = await setup();
    const c = client(app);
    const { personal } = await c.signup('a@example.com');
    const good = { name: 'good.txt', data: Buffer.from('Invoice total $5.00') };
    const r = await c.upload(personal, [good, { name: 'empty.txt', data: Buffer.alloc(0) }, { name: 'x.exe', data: Buffer.from('MZ') }]);
    expect(r.status).toBe(202);
    expect(r.data.documents).toHaveLength(1);
    expect(r.data.rejected.map((x: any) => x.name)).toEqual(['empty.txt', 'x.exe']);
    expect((await c.upload(personal, [{ name: 'empty.txt', data: Buffer.alloc(0) }])).status).toBe(400);
  });
  it('answers impossible values with a reason', async () => {
    const { app } = await setup();
    const c = client(app);
    const { personal, business } = await c.signup('a@example.com');
    const w = `/api/workspaces/${personal}`;
    const file = [{ name: 'a.txt', data: Buffer.from('Invoice total $5.00') }];
    const id = (await c.upload(personal, file)).data.documents[0].id;
    const status = async (p: Promise<{ status: number }>) => (await p).status;
    expect(await status(c.patch(`${w}/documents/${id}`, { docDate: '2026-02-30' }))).toBe(400);
    expect(await status(c.patch(`${w}/documents/${id}`, { title: '  ' }))).toBe(400);
    expect(await status(c.patch(`${w}/documents/${id}`, { title: 'a\u0000b' }))).toBe(400);
    expect(await status(c.post(`${w}/documents/${id}/deadlines`, { dueDate: '2026-02-30', description: 'x' }))).toBe(400);
    expect(await status(c.get(`${w}/search?q=invoice&from=2026-02-30`))).toBe(200);
    expect(await status(c.post(`${w}/categories`, { name: 'Boats' }))).toBe(200);
    expect(await status(c.post(`${w}/categories`, { name: 'boats' }))).toBe(409);
    expect(await status(c.post(`${w}/categories`, { name: '   ' }))).toBe(400);
    expect(await status(c.post(`${w}/categories`, { name: '請求書' }))).toBe(200);
    expect(await status(c.post(`${w}/categories`, { name: '税金' }))).toBe(200);
    const theirs = (await c.post(`/api/workspaces/${business}/categories`, { name: 'Business only' })).data.id;
    expect(await status(c.post(`${w}/categories`, { name: 'Child', parentId: theirs }))).toBe(400);
    // In Trash, added again, then restored: one live copy, and a plain answer.
    await c.del(`${w}/documents/${id}`);
    expect((await c.upload(personal, file)).data.documents[0].duplicate).toBe(false);
    expect(await status(c.post(`${w}/documents/${id}/restore`))).toBe(409);
  });
});
