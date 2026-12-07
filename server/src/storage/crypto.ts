import crypto from 'node:crypto';

/** AES-256-GCM envelope: [version=1][iv(12)][tag(16)][ciphertext]. */
export function encrypt(key: Buffer, plain: Buffer, aad?: string): Buffer {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (aad) c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), ct]);
}

export function decrypt(key: Buffer, blob: Buffer, aad?: string): Buffer {
  if (blob[0] !== 1) throw new Error('Unknown ciphertext version');
  const iv = blob.subarray(1, 13), tag = blob.subarray(13, 29), ct = blob.subarray(29);
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]);
}

/** Derive a purpose-specific subkey so one master key never encrypts two kinds of data directly. */
export function subkey(master: Buffer, purpose: string): Buffer {
  return Buffer.from(crypto.hkdfSync('sha256', master, Buffer.alloc(0), Buffer.from(`vamira:${purpose}`), 32));
}

export const encryptString = (key: Buffer, s: string) => encrypt(key, Buffer.from(s, 'utf8')).toString('base64');
export const decryptString = (key: Buffer, b64: string) => decrypt(key, Buffer.from(b64, 'base64')).toString('utf8');
