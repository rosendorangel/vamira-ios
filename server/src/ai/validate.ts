import type { Classification } from './schema.js';

const norm = (s: string) => s.toLowerCase().replace(/[\s,$]/g, '');
const MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];

/** Is a (possibly normalised) value actually present in the source text? */
export function groundedIn(text: string, value: string, type: string): boolean {
  const t = norm(text);
  if (t.includes(norm(value))) return true;
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    const variants = [`${m}/${d}/${y}`, `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`, `${MONTHS[m - 1]}`, `${d}.${m}.${y}`];
    const low = text.toLowerCase();
    if (variants.slice(0, 2).some((v) => low.includes(v)) || (low.includes(String(y)) && low.includes(MONTHS[m - 1]) && new RegExp(`\\b${d}\\b`).test(low))) return true;
  }
  if (type === 'amount') {
    const digits = value.replace(/[^\d.]/g, '');
    if (digits && t.includes(digits.replace(/\.00$/, ''))) return true;
  }
  return false;
}

const validDate = (s: string | null | undefined) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

export interface ValidationOutcome { result: Classification; reasons: string[] }

/**
 * Post-LLM validation. Enforces the "never fabricate" rule deterministically:
 * values claimed as extracted but absent from the text are downgraded to inferred,
 * invalid dates are dropped, unknown categories fall back to "other", and each
 * problem lowers confidence and becomes a review reason.
 */
export function validateClassification(c: Classification, text: string, allowedSlugs: Set<string>): ValidationOutcome {
  const reasons: string[] = [];
  let confidence = Math.max(0, Math.min(1, Number(c.confidence) || 0));
  let category = c.category;
  if (!allowedSlugs.has(category)) { reasons.push(`AI proposed unknown category "${category}"`); category = allowedSlugs.has('other') ? 'other' : [...allowedSlugs][0]; confidence = Math.min(confidence, 0.5); }

  let downgraded = 0;
  const fields = c.fields.filter((f) => f.key && f.value).slice(0, 40).map((f) => {
    if (f.source === 'extracted' && !groundedIn(text, f.value, f.type)) { downgraded++; return { ...f, source: 'inferred' as const }; }
    return f;
  });
  if (downgraded) { reasons.push(`${downgraded} value(s) could not be found in the text and are marked as AI interpretations`); confidence -= 0.05 * Math.min(downgraded, 4); }

  const deadlines = c.deadlines.filter((d) => validDate(d.date)).map((d) =>
    d.source === 'extracted' && !groundedIn(text, d.date, 'date') ? { ...d, source: 'inferred' as const } : d);
  if (deadlines.some((d) => d.source === 'inferred')) reasons.push('Some deadline dates were inferred, not read from the document');

  let document_date = validDate(c.document_date) ? c.document_date : null;
  if (document_date && !groundedIn(text, document_date, 'date')) { document_date = null; reasons.push('Document date was not found in the text and was cleared'); }
  let issuer = c.issuer?.trim() || null;
  if (issuer && !norm(text).includes(norm(issuer).slice(0, 12))) { reasons.push('Issuer name is an interpretation (not found verbatim)'); confidence -= 0.05; }

  return {
    result: { ...c, category, issuer, document_date, fields, deadlines, tags: [...new Set(c.tags.map((t) => t.toLowerCase().trim()).filter(Boolean))].slice(0, 10), confidence: Math.max(0, Math.round(confidence * 100) / 100) },
    reasons,
  };
}
