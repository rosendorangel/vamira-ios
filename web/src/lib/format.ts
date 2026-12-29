/** Wording and date formatting shared by every screen, so one thing is always called one name. */

export const fmtDate = (s: string | null | undefined) => (s ? new Date(s + (s.length === 10 ? 'T00:00:00' : '')).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—');

export const relTime = (s: string) => {
  const diff = (Date.now() - new Date(s).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return fmtDate(s);
};

export const daysUntil = (d: string) => Math.round((new Date(d + 'T00:00:00').getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);

/** Always how long is left. Past 60 days it also gives the full date, because the postmark has no year. */
export function dueLabel(d: string) {
  const n = daysUntil(d);
  if (n < 0) return n === -1 ? '1 day overdue' : `${-n} days overdue`;
  if (n === 0) return 'Due today';
  if (n === 1) return 'Tomorrow';
  if (n <= 60) return `In ${n} days`;
  return `${fmtDate(d)}, in ${n <= 120 ? `${n} days` : `${Math.round(n / 30.44)} months`}`;
}

/** How Vamira knows a value, in words anyone can act on. */
export const provLabel = (source: string) => (({ extracted: 'read', inferred: 'worked out', user: 'by you' }) as Record<string, string>)[source] ?? source;

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const DEADLINE_KINDS: [string, string][] = [['payment_due', 'Payment due'], ['renewal', 'Renewal'], ['expiration', 'Expires'], ['filing', 'Filing due'], ['appointment', 'Appointment'], ['other', 'Other']];
export const kindLabel = (k: string) => DEADLINE_KINDS.find(([v]) => v === k)?.[1] ?? k.replace(/_/g, ' ');

/** "account_number" becomes "Account number". */
export const fieldLabel = (key: string) => { const s = key.replace(/_/g, ' '); return s[0].toUpperCase() + s.slice(1); };

/** A value as people read it: dates in words, everything else as written. */
export const fieldValue = (f: { value: string; value_type: string }) => (f.value_type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(f.value) ? fmtDate(f.value) : f.value);

/** Review reasons in plain words. The date reason is left out: the date panel already asks that question. */
export const reviewReasons = (reasons: string[]) => reasons.filter((r) => !r.startsWith('Confirm the date')).map((r) => {
  const m = /^Classification confidence (\d+)%/.exec(r);
  if (m) return `Vamira is only ${m[1]}% sure what this is. Check the type and category.`;
  if (r.startsWith('Issuer name is an interpretation')) return "The sender's name isn't written in exactly these words. Check who it's from.";
  const hard = /^Low OCR confidence on page\(s\) (.+)$/.exec(r);
  return hard ? `The words on page ${hard[1]} were hard to read. Check them against the original.` : r;
});

/** The question behind a date that can be read more than one way. */
export const dateReasons = (reasons: string[]) => reasons.filter((r) => r.startsWith('Confirm the date: ')).map((r) => `Date not confirmed. ${r.slice(18)}`);

const ACTIONS: Record<string, string> = {
  'document.upload': 'Uploaded a document', 'document.update': 'Edited document details', 'document.approve': 'Approved a document',
  'document.reprocess': 'Reprocessed a document', 'document.trash': 'Moved a document to Trash', 'document.restore': 'Restored a document',
  'document.delete_permanent': 'Permanently deleted a document', 'document.download': 'Downloaded a document',
  'document.duplicate_upload': 'Uploaded a duplicate (merged)', 'assistant.query': 'Asked the assistant',
  'workspace.export': 'Exported the library', 'workspace.create': 'Created the workspace', 'workspace.update': 'Changed workspace settings',
  'deadline.confirm': 'Confirmed a date', 'deadline.update': 'Changed a date', 'deadline.status': 'Updated a task', 'deadline.create': 'Added a date',
};
export const actionLabel = (a: string) => ACTIONS[a] ?? a;

/** "Chrome on Windows" instead of a raw user-agent string. */
export function deviceLabel(ua: string | null | undefined) {
  if (!ua) return 'Unknown device';
  const app = /VamiraApp/.test(ua) ? 'Vamira app' : /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : null;
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : null;
  return app && os ? `${app} on ${os}` : app ?? os ?? ua.slice(0, 40);
}
