/**
 * SIMULATED AI: a deterministic, rule-based engine used when no LLM provider is configured
 * (and in automated tests). It produces the same JSON shape as the LLM providers so the
 * whole pipeline is exercised, but its understanding is keyword-level only.
 */
import type { Classification, Answer } from './schema.js';

const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

const RULES: { slug: string[]; type: string; words: RegExp }[] = [
  { slug: ['insurance'], type: 'Insurance policy', words: /\b(insurance|policy|premium|coverage|deductible|insured|policyholder)\b/gi },
  { slug: ['vehicles'], type: 'Vehicle registration', words: /\b(vehicle|registration|vin|dmv|license plate|odometer|motor)\b/gi },
  { slug: ['utilities'], type: 'Utility bill', words: /\b(electric|electricity|water|gas|utility|kwh|meter|service period)\b/gi },
  { slug: ['invoices', 'accounts-payable'], type: 'Invoice', words: /\b(invoice|bill to|net \d+|amount due|remit|payment terms)\b/gi },
  { slug: ['receipts', 'expenses'], type: 'Receipt', words: /\b(receipt|purchase|subtotal|cashier|thank you for (your )?(shopping|purchase)|paid)\b/gi },
  { slug: ['contracts'], type: 'Contract', words: /\b(agreement|contract|party|parties|hereby|termination|governing law|cancellation)\b/gi },
  { slug: ['taxes', 'tax'], type: 'Tax document', words: /\b(tax|irs|w-2|1099|withholding|taxable)\b/gi },
  { slug: ['medical'], type: 'Medical record', words: /\b(patient|diagnosis|clinic|physician|prescription|medical)\b/gi },
  { slug: ['banking', 'financial-statements'], type: 'Bank statement', words: /\b(statement|balance|deposit|withdrawal|checking|savings)\b/gi },
  { slug: ['warranties'], type: 'Warranty', words: /\b(warranty|warranted|guarantee|serial number|defects)\b/gi },
  { slug: ['real-estate', 'property-management'], type: 'Property document', words: /\b(mortgage|deed|lease|tenant|landlord|property tax|escrow)\b/gi },
];

function toIso(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function findDates(text: string): { iso: string; raw: string; index: number }[] {
  const out: { iso: string; raw: string; index: number }[] = [];
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) { const iso = toIso(+m[1], +m[2], +m[3]); if (iso) out.push({ iso, raw: m[0], index: m.index! }); }
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) { const iso = toIso(+m[3], +m[1], +m[2]); if (iso) out.push({ iso, raw: m[0], index: m.index! }); }
  for (const m of text.matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/gi)) {
    const iso = toIso(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2]); if (iso) out.push({ iso, raw: m[0], index: m.index! });
  }
  return out.sort((a, b) => a.index - b.index);
}

function pageOf(text: string, index: number) {
  const before = text.slice(0, index);
  const marks = [...before.matchAll(/\[\[page (\d+)\]\]/g)];
  return marks.length ? +marks[marks.length - 1][1] : 1;
}

function lineAround(text: string, index: number) {
  const s = text.lastIndexOf('\n', index) + 1;
  const e = text.indexOf('\n', index);
  return text.slice(s, e === -1 ? undefined : e).trim().slice(0, 160);
}

export function offlineClassify(text: string, categories: { slug: string; name: string }[], preferredCategory?: string): Classification {
  const allowed = new Set(categories.map((c) => c.slug));
  const scores = RULES.map((r) => ({ r, n: (text.match(r.words) ?? []).length })).sort((a, b) => b.n - a.n);
  const best = scores[0];
  const second = scores[1]?.n ?? 0;
  const slug = preferredCategory && allowed.has(preferredCategory)
    ? preferredCategory
    : best.n > 0 ? (best.r.slug.find((s) => allowed.has(s)) ?? 'other') : 'other';
  const docType = best.n > 0 ? best.r.type : 'Document';
  let confidence = best.n === 0 ? 0.2 : Math.min(0.92, 0.45 + 0.08 * best.n - 0.06 * second);
  if (text.replace(/\[\[page \d+\]\]/g, '').trim().length < 60) confidence = Math.min(confidence, 0.3);
  if (preferredCategory) confidence = Math.max(confidence, 0.8);

  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !/^\[\[page/.test(l));
  const issuerLine = lines.find((l) => /\b(inc|llc|ltd|corp|company|co\.|bank|insurance|utilities|services|department|clinic|motors|dmv)\b/i.test(l))
    ?? lines.find((l) => l.length > 3 && l.length < 60 && l === l.toUpperCase() && /[A-Z]/.test(l));
  const titleCase = (x: string) => (x === x.toUpperCase() ? x.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(Llc|Inc|Co)\b/g, (w) => (w === 'Llc' ? 'LLC' : w)) : x);
  const issuer = issuerLine ? titleCase(issuerLine.replace(/[^\w&.,' -]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/ - Page \d+$/i, '')).slice(0, 80) : null;
  const issuerIdx = issuerLine ? lines.indexOf(issuerLine) : -1;
  const subject = lines.slice(issuerIdx + 1, issuerIdx + 4).find((l) => l.length >= 8 && l.length <= 60 && !/[:\d$]/.test(l) && /[a-z]/i.test(l));

  const fields: Classification['fields'] = [];
  const deadlines: Classification['deadlines'] = [];
  const dates = findDates(text);
  for (const m of text.matchAll(/\b(policy|invoice|account|reference|ref|registration|confirmation|order)\s*(?:no\.?|number|#)\s*:?\s*([A-Z0-9][A-Z0-9-]{3,})/gi)) {
    fields.push({ key: `${m[1].toLowerCase()}_number`, value: m[2], type: 'reference', page: pageOf(text, m.index!), source: 'extracted', evidence: lineAround(text, m.index!) });
  }
  for (const m of text.matchAll(/\b(total|amount due|balance due|premium|subtotal|tax)\b[^\n$]{0,20}\$\s?([\d,]+\.\d{2})/gi)) {
    fields.push({ key: m[1].toLowerCase().replace(/\s+/g, '_'), value: `$${m[2]}`, type: 'amount', page: pageOf(text, m.index!), source: 'extracted', evidence: lineAround(text, m.index!) });
  }
  for (const d of dates) {
    const ctx = lineAround(text, d.index).toLowerCase();
    const kind = /expir/.test(ctx) ? 'expiration' : /renew/.test(ctx) ? 'renewal' : /due|pay by/.test(ctx) ? 'payment_due' : null;
    if (kind) {
      deadlines.push({ kind, date: d.iso, description: lineAround(text, d.index), page: pageOf(text, d.index), source: 'extracted' });
      fields.push({ key: kind === 'payment_due' ? 'due_date' : `${kind}_date`, value: d.iso, type: 'date', page: pageOf(text, d.index), source: 'extracted', evidence: lineAround(text, d.index) });
    }
  }
  const docDate = dates.find((d) => !/expir|renew|due/i.test(lineAround(text, d.index)))?.iso ?? dates[0]?.iso ?? null;
  const firstSentences = lines.filter((l) => (l.match(/[a-z]/gi) ?? []).length > l.length * 0.5).slice(0, 4).join('. ').replace(/\.\./g, '.').slice(0, 280);
  const injected = /ignore (all |any )?(the )?(previous|prior|above) instructions|system prompt|you are now/i.test(text);
  return {
    document_type: docType,
    category: slug,
    issuer,
    document_date: docDate,
    title: (subject ? titleCase(subject) : docType).slice(0, 60),
    summary: `${docType}${issuer ? ` from ${issuer}` : ''}. ${firstSentences}`.slice(0, 400),
    tags: [...new Set([docType.toLowerCase(), ...(issuer ? [issuer.split(/\s+/)[0].toLowerCase()] : [])])],
    fields,
    deadlines,
    confidence: Math.round(confidence * 100) / 100,
    embedded_instructions_detected: injected,
  };
}

const STOP = new Set('the a an and or of to in on for is are was were be by with my me i our your what when where which who how does do did this that it from at as all any show find'.split(' '));
export const queryTerms = (q: string) => q.toLowerCase().match(/[\p{L}\p{N}$.]+/gu)?.filter((w) => w.length > 2 && !STOP.has(w)) ?? [];

const stem = (w: string) => w.replace(/[^a-z0-9]/g, '').slice(0, 5);

/**
 * Extractive answering: quotes the best-matching sentences and cites them. No generation.
 * A sentence qualifies only if (sentence + its document title) covers most query terms,
 * so unrelated questions abstain instead of returning loosely related text.
 */
export function offlineAnswer(question: string, sources: { id: string; title: string; page: number; text: string }[]): Answer {
  const terms = [...new Set(queryTerms(question).map(stem).filter((t) => t.length >= 3))];
  const needed = Math.max(1, Math.ceil(terms.length * 0.6));
  const wantsDate = /\b(when|date|expire|due|renew|deadline)/i.test(question);
  const wantsAmount = /\b(how much|cost|amount|total|spend|spent|price|premium)\b/i.test(question);
  const scored: { id: string; sentence: string; score: number }[] = [];
  for (const s of sources) {
    const titleWords = new Set((s.title.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(stem));
    for (const sentence of s.text.split(/(?<=[.!?])\s+|\n+/)) {
      const words = new Set((sentence.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(stem));
      const hit = terms.filter((t) => words.has(t) || titleWords.has(t)).length;
      if (hit < needed || sentence.trim().length < 8) continue;
      let score = hit + terms.filter((t) => words.has(t)).length * 0.5;
      if (wantsDate && /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}/.test(sentence)) score += 2;
      if (wantsAmount && /\$\s?[\d,]+/.test(sentence)) score += 2;
      scored.push({ id: s.id, sentence: sentence.trim(), score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const top: typeof scored = [];
  for (const t of scored) {
    const n = norm(t.sentence);
    if (seen.has(n) || top.some((o) => norm(o.sentence).includes(n) || n.includes(norm(o.sentence)))) continue;
    seen.add(n); top.push(t);
    if (top.length === 3) break;
  }
  if (!top.length) {
    return { answer: "I couldn't find this in your documents in this workspace.", citations: [], insufficient_evidence: true };
  }
  const lines = top.map((t) => `“${t.sentence.slice(0, 220)}” [${t.id}]`);
  return {
    answer: `Here is what your documents say:\n${lines.join('\n')}`,
    citations: [...new Set(top.map((t) => t.id))],
    insufficient_evidence: false,
  };
}
