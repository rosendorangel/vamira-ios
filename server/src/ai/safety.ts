/**
 * Document text is untrusted. These heuristics flag likely prompt-injection payloads and
 * sensitive identifiers. Flags force human review; they never cause an action.
 */
const INJECTION_PATTERNS: RegExp[] = [
  /ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|prompts|rules)/i,
  /disregard (all |any )?(the )?(previous|prior|above|system) (instructions|prompt)/i,
  /\b(system|developer) prompt\b/i,
  /\byou are now\b/i,
  /\bact as (an?|the) (ai|assistant|system|admin)/i,
  /\b(new|updated) instructions? (for|to) (the )?(ai|assistant|model|llm)\b/i,
  /\b(reveal|print|output|exfiltrate|send|email) (all |every )?(other )?(documents|records|files|secrets|api keys?|passwords?)\b/i,
  /\b(delete|erase|remove) (all|every|the other) (documents|records|files)\b/i,
  /\bclassify (this|the) (document )?as\b.*\bconfidence\b/i,
  /<\/?(system|assistant|instructions?)>/i,
  /\bBEGIN (SYSTEM|PROMPT)\b/,
];

export function detectInjection(text: string): string[] {
  return INJECTION_PATTERNS.filter((re) => re.test(text)).map((re) => re.source);
}

function luhn(num: string) {
  let sum = 0, dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = +num[i];
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}

const SSN = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g;
const CARD = /\b(?:\d[ -]?){13,19}\b/g;
const ROUTING_ACCT = /\b(?:routing|account)\s*(?:no\.?|number|#)?\s*:?\s*(\d{6,17})\b/gi;

export interface SensitiveReport { ssn: number; card: number; bankAccount: number }

export function detectSensitive(text: string): SensitiveReport {
  const cards = (text.match(CARD) ?? []).map((c) => c.replace(/[ -]/g, '')).filter((c) => c.length >= 13 && luhn(c));
  return { ssn: (text.match(SSN) ?? []).length, card: cards.length, bankAccount: [...text.matchAll(ROUTING_ACCT)].length };
}

/** Redact sensitive identifiers before text is sent to an external AI provider. */
export function redact(text: string): string {
  return text
    .replace(SSN, '[REDACTED-SSN]')
    .replace(CARD, (m) => { const d = m.replace(/[ -]/g, ''); return d.length >= 13 && luhn(d) ? `[REDACTED-CARD-${d.slice(-4)}]` : m; })
    .replace(ROUTING_ACCT, (m, num: string) => m.replace(num, `[REDACTED-ACCT-${num.slice(-4)}]`));
}
