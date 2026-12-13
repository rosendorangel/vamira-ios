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

const MONTH_NAMES = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const human = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTH_NAMES[m - 1][0].toUpperCase()}${MONTH_NAMES[m - 1].slice(1)} ${d}, ${y}`; };

/**
 * Does the document only state this date in a numeric form that could be read two ways
 * (04/05/2027 = April 5 or May 4)? Returns a plain-language explanation, or null when the
 * date is written unambiguously somewhere (ISO, month name, or a day above 12).
 */
export function dateAmbiguity(text: string, iso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (m === d || m > 12 || d > 12) return null;
  const low = text.toLowerCase();
  if (low.includes(iso)) return null;
  const mon = MONTH_NAMES[m - 1];
  if (new RegExp(`\\b(${mon}|${mon.slice(0, 3)})\\.?\\s+0?${d}\\b[^\\n]{0,4}${y}`).test(low) || new RegExp(`\\b0?${d}\\s+(${mon}|${mon.slice(0, 3)})\\.?,?\\s+${y}`).test(low)) return null;
  const yy = String(y).slice(2);
  const re = new RegExp(`(?<![\\d/.-])0?(${m}|${d})[/.-]0?(${m}|${d})[/.-](${y}|${yy})(?![\\d])`);
  const hit = re.exec(text);
  if (!hit || Number(hit[1]) === Number(hit[2])) return null;
  // If another numeric date in the same document settles the convention (03/15/2027 can only be
  // month/day), use it: the date is unambiguous when that reading gives this ISO date.
  const all = [...text.matchAll(/(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?!\d)/g)].map((x) => [Number(x[1]), Number(x[2])]);
  const mdy = all.some(([a, b]) => b > 12 && a <= 12), dmy = all.some(([a, b]) => a > 12 && b <= 12);
  if (mdy !== dmy && Number(hit[1]) === (mdy ? m : d)) return null;
  const swapped = `${y}-${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}`;
  return `The document says ${hit[0]}, which could mean ${human(iso)} or ${human(swapped)}.`;
}

const validDate = (s: string | null | undefined) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

/** Why a deadline cannot be trusted yet, index-aligned with result.deadlines (null = confirmed by the text). */
export interface ValidationOutcome { result: Classification; reasons: string[]; deadlineUncertainty: (string | null)[] }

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
    if (f.source === 'extracted' && f.type === 'date' && dateAmbiguity(text, f.value)) return { ...f, source: 'inferred' as const };
    return f;
  });
  if (downgraded) { reasons.push(`${downgraded} value(s) could not be found in the text and are marked as AI interpretations`); confidence -= 0.05 * Math.min(downgraded, 4); }

  const deadlines = c.deadlines.filter((d) => validDate(d.date)).map((d) =>
    d.source === 'extracted' && !groundedIn(text, d.date, 'date') ? { ...d, source: 'inferred' as const } : d);
  // Zero invented deadlines: an inferred or ambiguous date never becomes a live reminder on its own.
  const deadlineUncertainty = deadlines.map((d) => dateAmbiguity(text, d.date) ?? (d.source === 'inferred' ? `Vamira inferred ${human(d.date)}; that date isn't written in the document.` : null));
  for (const u of deadlineUncertainty) if (u) reasons.push(`Confirm the date: ${u}`);
  if (deadlineUncertainty.some(Boolean)) confidence = Math.min(confidence, 0.7);

  let document_date = validDate(c.document_date) ? c.document_date : null;
  if (document_date && !groundedIn(text, document_date, 'date')) { document_date = null; reasons.push('Document date was not found in the text and was cleared'); }
  const docDateAmbiguity = document_date ? dateAmbiguity(text, document_date) : null;
  if (docDateAmbiguity && !deadlineUncertainty.includes(docDateAmbiguity)) reasons.push(`Check the document date: ${docDateAmbiguity}`);
  let issuer = c.issuer?.trim() || null;
  if (issuer && !norm(text).includes(norm(issuer).slice(0, 12))) { reasons.push('Issuer name is an interpretation (not found verbatim)'); confidence -= 0.05; }

  return {
    result: { ...c, category, issuer, document_date, fields, deadlines, tags: [...new Set(c.tags.map((t) => t.toLowerCase().trim()).filter(Boolean))].slice(0, 10), confidence: Math.max(0, Math.round(confidence * 100) / 100) },
    reasons,
    deadlineUncertainty,
  };
}
