import crypto from 'node:crypto';
import fs from 'node:fs';
import { encrypt, decrypt } from '../storage/crypto.js';

/**
 * Backup file layout: one JSON header line (salt and scrypt cost, nothing private), then encrypted frames of
 * [length(4)][AES-256-GCM blob]. Each frame is bound to this file and its position, so frames can't be
 * reordered, dropped or swapped between files, and a file that stops early has no 'end' frame.
 */
const MAGIC = 'vamira-backup';
const VERSION = 1;
const SCRYPT = { N: 2 ** 17, r: 8, p: 1 };
const MAX_FRAME = 1024 * 1024 * 1024;
export const MIN_PASSPHRASE = 12;

export type Frame =
  | { type: 'manifest'; createdAt: string; tables: Record<string, string[]> }
  | { type: 'rows'; table: string; json: string }
  | { type: 'object'; key: string; data: Buffer }
  | { type: 'end'; rows: Record<string, number>; objects: number };

const deriveKey = (passphrase: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => crypto.scrypt(passphrase.normalize('NFKC'), salt, 32, { ...SCRYPT, maxmem: 256 * 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k))));

/** A frame is [meta length(4)][meta JSON][body]; the body carries document bytes or table rows as they are. */
function pack(f: Frame): Buffer {
  const body = f.type === 'object' ? f.data : f.type === 'rows' ? Buffer.from(f.json) : Buffer.alloc(0);
  const meta = Buffer.from(JSON.stringify(f.type === 'object' ? { type: f.type, key: f.key } : f.type === 'rows' ? { type: f.type, table: f.table } : f));
  const len = Buffer.alloc(4);
  len.writeUInt32BE(meta.length);
  return Buffer.concat([len, meta, body]);
}
function unpack(b: Buffer): Frame {
  const end = 4 + b.readUInt32BE(0);
  const meta = JSON.parse(b.subarray(4, end).toString('utf8'));
  const body = b.subarray(end);
  if (meta.type === 'object') return { ...meta, data: body };
  if (meta.type === 'rows') return { ...meta, json: body.toString('utf8') };
  return meta;
}

export async function openWriter(file: string, passphrase: string) {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error(`The backup passphrase must be at least ${MIN_PASSPHRASE} characters`);
  const salt = crypto.randomBytes(16);
  const key = await deriveKey(passphrase, salt);
  const id = salt.toString('base64');
  // 'wx': never overwrite an earlier backup.
  const out = await fs.promises.open(file, 'wx', 0o600);
  let seq = 0;
  await out.appendFile(Buffer.from(`${JSON.stringify({ magic: MAGIC, version: VERSION, salt: id })}\n`));
  return {
    async frame(f: Frame) {
      const blob = encrypt(key, pack(f), `${id}:${seq++}`);
      const len = Buffer.alloc(4);
      len.writeUInt32BE(blob.length);
      await out.appendFile(Buffer.concat([len, blob]));
    },
    async finish() { await out.sync(); await out.close(); },
    async abort() { await out.close().catch(() => {}); },
  };
}

/** Yields every frame in order. Throws on a wrong passphrase, any altered byte, or a file that was cut short. */
export async function* readFrames(file: string, passphrase: string): AsyncGenerator<Frame> {
  const fh = await fs.promises.open(file, 'r');
  try {
    const damaged = () => new Error('This backup file is incomplete or damaged');
    let pos = 0;
    const read = async (n: number) => {
      const b = Buffer.alloc(n);
      let got = 0;
      while (got < n) {
        const { bytesRead } = await fh.read(b, got, n - got, pos + got);
        if (!bytesRead) throw damaged();
        got += bytesRead;
      }
      pos += n;
      return b;
    };
    const { size } = await fh.stat();
    const head = (await read(Math.min(size, 512))).toString('latin1');
    const nl = head.indexOf('\n');
    let h: any;
    try { h = JSON.parse(head.slice(0, nl)); } catch { /* reported below */ }
    if (h?.magic !== MAGIC) throw new Error('This is not a Vamira backup file');
    if (h.version !== VERSION) throw new Error('This backup was made by a newer version of Vamira. Update Vamira first.');
    pos = nl + 1;
    const key = await deriveKey(passphrase, Buffer.from(h.salt, 'base64'));
    for (let seq = 0; ; seq++) {
      const len = (await read(4)).readUInt32BE(0);
      if (len > MAX_FRAME || pos + len > size) throw damaged();
      const blob = await read(len);
      let f: Frame;
      try { f = unpack(decrypt(key, blob, `${h.salt}:${seq}`)); }
      catch { throw seq === 0 ? new Error('Wrong passphrase, or the backup file is damaged') : damaged(); }
      yield f;
      if (f.type === 'end') { if (pos !== size) throw damaged(); return; }
    }
  } finally { await fh.close(); }
}
