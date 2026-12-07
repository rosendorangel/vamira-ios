import fs from 'node:fs/promises';
import path from 'node:path';
import { encrypt, decrypt, subkey } from './crypto.js';

/** Storage-independent interface. Local encrypted disk ships now; S3-compatible is a planned adapter. */
export interface ObjectStorage {
  readonly name: string;
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

/** Encrypts every object at rest with AES-256-GCM; the object key is bound as AAD so blobs can't be swapped. */
export class LocalEncryptedStorage implements ObjectStorage {
  readonly name = 'local-encrypted';
  private key: Buffer;
  constructor(private root: string, masterKey: Buffer) { this.key = subkey(masterKey, 'objects'); }
  private file(key: string) {
    if (!/^[a-z0-9-]+$/i.test(key)) throw new Error('Invalid storage key');
    return path.join(this.root, key.slice(0, 2), key);
  }
  async put(key: string, data: Buffer) {
    const f = this.file(key);
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f, encrypt(this.key, data, key), { mode: 0o600 });
  }
  async get(key: string) { return decrypt(this.key, await fs.readFile(this.file(key)), key); }
  async delete(key: string) { await fs.rm(this.file(key), { force: true }); }
}
