/**
 * Finds the words on a page that support an answer, so a citation can point at the exact line.
 * Everything returned is copied from the page. Nothing here is written by the AI.
 */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const STOP = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'you', 'are', 'was', 'not', 'any', 'can', 'does', 'have', 'has', 'which', 'what', 'when', 'until', 'page']);

/** Words and values. Dates written with a month name also count as their ISO form, so "April 1, 2027" meets "2027-04-01". */
function tokens(s: string): Set<string> {
  const low = s.toLowerCase();
  const out = new Set<string>();
  const iso = (y: string, m: number, d: string) => out.add(`${y}-${String(m).padStart(2, '0')}-${d.padStart(2, '0')}`);
  const month = (name: string) => MONTHS.findIndex((m) => m.slice(0, 3) === name.slice(0, 3)) + 1;
  const names = `(${MONTHS.map((m) => `${m}|${m.slice(0, 3)}`).join('|')})`;
  for (const m of low.matchAll(new RegExp(`\\b${names}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`, 'g'))) iso(m[3], month(m[1]), m[2]);
  for (const m of low.matchAll(new RegExp(`\\b(\\d{1,2})\\s+${names}\\.?,?\\s+(\\d{4})`, 'g'))) iso(m[3], month(m[2]), m[1]);
  for (const m of low.matchAll(/\d{4}-\d{2}-\d{2}/g)) out.add(m[0]);
  for (const m of low.matchAll(/\$?\d[\d,]*\.\d{2}\b/g)) out.add(m[0].replace(/[$,]/g, ''));
  for (const m of low.matchAll(/[a-z][a-z'-]{2,}|\d{3,}/g)) if (!STOP.has(m[0])) out.add(m[0]);
  return out;
}
/** A shared amount or full date is worth far more than a shared word. */
const weight = (t: string) => (/^\d{4}-\d{2}-\d{2}$|^\d+\.\d{2}$/.test(t) ? 6 : /\d/.test(t) ? 2 : 1);
const overlap = (a: Set<string>, b: Set<string>) => [...a].reduce((n, t) => n + (b.has(t) ? weight(t) : 0), 0);

/** The line of the page that best matches the claim, or null when nothing on it does. */
export function supportingQuote(pageText: string, claim: string): string | null {
  const want = tokens(claim);
  let best: string | null = null, top = 1;
  for (const raw of pageText.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/)) {
    const line = raw.trim();
    if (!line) continue;
    const s = overlap(want, tokens(line));
    if (s > top) { top = s; best = line; }
  }
  return best && best.slice(0, 240);
}

/** The page that best matches the claim. Used when the evidence was the AI's own summary, which is on no page. */
export function supportingPage<T extends { page: number; text: string }>(pages: T[], claim: string): T | null {
  const want = tokens(claim);
  let best: T | null = null, top = -1;
  for (const p of pages) { const s = overlap(want, tokens(p.text)); if (s > top) { top = s; best = p; } }
  return best;
}

/** The part of an answer that a marker such as [S2] stands behind: its own sentence. */
export function claimFor(answer: string, id: string): string {
  const at = answer.search(new RegExp(`\\b${id}\\b`));
  if (at < 0) return answer;
  const before = answer.slice(0, at);
  // Back to the previous marker or the previous sentence, whichever is nearer. A run of markers shares one claim.
  const clean = before.replace(/(\[[S\d,\s]*\]?)+$/, '');
  const from = Math.max(clean.lastIndexOf(']') + 1, ...[...clean.matchAll(/[.!?]\s+(?=[A-Z])|\n/g)].map((m) => m.index + 1), 0);
  return clean.slice(from).trim() || answer;
}
