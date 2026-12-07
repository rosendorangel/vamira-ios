/** Standardised filenames, e.g. 2026-03-15_Acme-Insurance_Insurance-Policy_Homeowners.pdf (template is per workspace). */
const clean = (s: string | null | undefined, max = 40) =>
  (s ?? '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, max).replace(/-$/, '');

export function buildFilename(template: string, v: { date?: string | null; issuer?: string | null; type?: string | null; description?: string | null }, ext: string) {
  const parts: Record<string, string> = {
    date: v.date ?? 'undated',
    issuer: clean(v.issuer) || 'Unknown',
    type: clean(v.type, 30) || 'Document',
    description: clean(v.description, 50).toLowerCase() === (clean(v.type, 30) || 'Document').toLowerCase() ? '' : clean(v.description, 50),
  };
  const base = template.replace(/\{(date|issuer|type|description)\}/g, (_, k) => parts[k]).replace(/_+$/g, '').replace(/__+/g, '_');
  return `${base || 'document'}.${ext}`;
}
