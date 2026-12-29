import type { Db } from '../db/index.js';

/** Finds other copies or versions of one bill in the same workspace. It only ever reports them: nothing is merged, replaced or filed because of a match. */

interface F { key: string; value: string }
const TOTAL_KEYS = ['total', 'total_due', 'amount_due', 'total_amount', 'balance_due'];
const NUMBER_KEYS = ['invoice_number', 'invoice_no', 'invoice_id'];
const pick = (fields: F[], keys: string[]) => keys.map((k) => fields.find((f) => f.key === k)?.value).find(Boolean) ?? null;
export const totalOf = (fields: F[]) => pick(fields, TOTAL_KEYS);
export const invoiceNumber = (fields: F[]) => pick(fields, NUMBER_KEYS);

const SIGNS: Record<string, string> = { $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY' };
/** Reads "USD 1,284.00", "$1284", "1.284,00 €" and "-$20.00". Returns null when there is no amount to read. */
export function money(v: string | null): { cents: number; currency: string | null } | null {
  const num = /\d[\d.,'\s]*/.exec(v ?? '')?.[0].replace(/[.,'\s]+$/, '').replace(/[\s']/g, '');
  if (!v || !num) return null;
  // The last separator marks the cents only when one or two digits follow it.
  const m = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(num)!;
  const cents = Number(m[1].replace(/[.,]/g, '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  const credit = /^[^\d]*[-\u2212(]/.test(v) || /\bcredit\b|\bCR\b/i.test(v);
  return { cents: credit ? -cents : cents, currency: /\b(USD|EUR|GBP|CAD|AUD|JPY|CHF|MXN|INR)\b/i.exec(v)?.[1].toUpperCase() ?? SIGNS[/[$€£¥]/.exec(v)?.[0] ?? ''] ?? null };
}
/** null when either side can't be read. */
const sameMoney = (a: string | null, b: string | null) => { const x = money(a), y = money(b); return x && y ? x.cents === y.cents && (!x.currency || !y.currency || x.currency === y.currency) : null; };
const plain = (v: string | null) => (v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** `same`: this bill again. `revised`: the same invoice number with another total. */
export interface Version { id: string; title: string | null; total: string | null; number: string | null; docDate: string | null; kind: 'same' | 'revised' }

export async function otherVersions(db: Db, me: { workspaceId: string; documentId: string; issuer: string | null; number: string | null; total: string | null; docDate?: string | null }): Promise<Version[]> {
  if (!me.issuer || (!me.number && !me.total)) return [];
  const { rows } = await db.query<any>(
    `SELECT d.id, d.title, to_char(d.doc_date, 'YYYY-MM-DD') AS doc_date,
       (SELECT coalesce(json_agg(json_build_object('key', f.key, 'value', f.value) ORDER BY f.key), '[]') FROM document_fields f WHERE f.document_id=d.id) AS fields
     FROM documents d WHERE d.workspace_id=$1 AND d.id<>$2 AND d.deleted_at IS NULL AND lower(d.issuer)=lower($3) ORDER BY d.created_at DESC`, [me.workspaceId, me.documentId, me.issuer]);
  const out: Version[] = [];
  for (const r of rows) {
    const total = totalOf(r.fields), number = invoiceNumber(r.fields);
    const sameTotal = sameMoney(total, me.total);
    const sameNumber = !!me.number && plain(number) === plain(me.number);
    const kind = sameNumber ? (sameTotal === false ? 'revised' : 'same')
      : sameTotal && !!me.docDate && r.doc_date === me.docDate && !(me.number && number) ? 'same' : null;
    if (kind) out.push({ id: r.id, title: r.title, total, number, docDate: r.doc_date, kind });
  }
  return out;
}
