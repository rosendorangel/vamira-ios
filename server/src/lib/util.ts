import crypto from 'node:crypto';
export const uuid = () => crypto.randomUUID();
export const sha256 = (buf: Buffer | string) => crypto.createHash('sha256').update(buf).digest('hex');
export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
/** Thrown while reading a file that will never be readable, so trying again is pointless. The message is shown to the user. */
export class UnreadableError extends Error {}
/** A real calendar day as YYYY-MM-DD. February 30 is not one, and Postgres refuses it. */
export const isDay = (v?: string | null): v is string => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '0001') return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !isNaN(+d) && d.toISOString().slice(0, 10) === v;
};
/** Postgres text cannot hold a NUL character. */
export const noNul = (s: string) => s.replace(/\u0000/g, '');
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export function isoDate(d: unknown): string | null {
  if (!d) return null;
  if (d instanceof Date) return isNaN(+d) ? null : d.toISOString().slice(0, 10);
  const s = String(d);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}
