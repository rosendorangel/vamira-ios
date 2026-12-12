/** Standardised filenames, e.g. 2026-03-15_Acme-Insurance_Insurance-Policy_Homeowners.pdf (template is per workspace). */
const STOP = new Set(['a', 'an', 'and', 'the', 'for', 'from', 'of', 'to', 'with', 'between', 'by', 'on', 'in']);
const ACRONYM = /^(LLC|LLP|LP|INC|CO|LTD|PLC|USA|US|DMV|IRS|HOA|PC|NA|NV|AG|SA|GMBH)$/i;

/** "STATE DEPARTMENT OF MOTOR VEHICLES" -> "State Department of Motor Vehicles"; mixed-case names are left alone. */
function tidyCase(s: string) {
  if (/[a-z]/.test(s)) return s;
  return s.toLowerCase().split(/(\s+)/).map((w, i) => {
    if (ACRONYM.test(w.replace(/\W/g, ''))) return w.toUpperCase();
    if (i > 0 && STOP.has(w)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join('');
}

/** Slug a value, cutting at a word boundary so names never end mid-word. */
const clean = (s: string | null | undefined, max = 40) => {
  const slug = tidyCase((s ?? '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim()).replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (slug.length <= max) return slug;
  const cut = slug.slice(0, max + 1);
  const at = cut.lastIndexOf('-');
  return (at > max / 2 ? cut.slice(0, at) : slug.slice(0, max)).replace(/-$/, '');
};

const words = (s: string | null | undefined) => (s ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Drop words from the description that the issuer or type already say, so names don't repeat themselves. */
function distinctDescription(description: string | null | undefined, issuer: string | null | undefined, type: string | null | undefined) {
  const seen = new Set([...words(issuer), ...words(type)]);
  const kept = (description ?? '').split(/\s+/).filter((w) => {
    const k = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    return k && !seen.has(k) && !STOP.has(k);
  });
  return kept.join(' ');
}

export function buildFilename(template: string, v: { date?: string | null; issuer?: string | null; type?: string | null; description?: string | null }, ext: string) {
  const parts: Record<string, string> = {
    date: v.date ?? 'undated',
    issuer: clean(v.issuer) || 'Unknown',
    type: clean(v.type, 30) || 'Document',
    description: clean(distinctDescription(v.description, v.issuer, v.type), 50),
  };
  const base = template.replace(/\{(date|issuer|type|description)\}/g, (_, k) => parts[k]).replace(/_+$/g, '').replace(/__+/g, '_');
  return `${base || 'document'}.${ext}`;
}
