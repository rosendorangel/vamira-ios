import crypto from 'node:crypto';
export const uuid = () => crypto.randomUUID();
export const sha256 = (buf: Buffer | string) => crypto.createHash('sha256').update(buf).digest('hex');
export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export function isoDate(d: unknown): string | null {
  if (!d) return null;
  if (d instanceof Date) return isNaN(+d) ? null : d.toISOString().slice(0, 10);
  const s = String(d);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}
