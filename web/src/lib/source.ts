/** Finds the quoted words in a page's text, whatever the line breaks. */
export function findQuote(text: string, quote?: string | null): [number, number] | null {
  const words = quote?.trim().split(/\s+/).filter(Boolean);
  if (!words?.length) return null;
  const m = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i').exec(text);
  return m && [m.index, m.index + m[0].length];
}

/** How a value is known, when it is anything other than plainly read from the page. A date nobody has confirmed always says so. */
export function standing(f: { value: string; source: string; value_type: string }, deadlines: { due_date: string; status: string }[]): string | null {
  if (f.source === 'user') return 'By you';
  if (f.value_type === 'date' && deadlines.some((d) => d.status === 'unconfirmed' && d.due_date === f.value)) return 'Not confirmed';
  return f.source === 'inferred' ? 'Worked out' : null;
}

/** Where a value was read. `quote` is set only when those words really are on that page; otherwise the reader is asked to check the original. */
export function sourceOf(f: { page_no: number | null; evidence: string | null }, pages: { page_no: number; text: string | null }[]): { page: number; quote: string | null } {
  const has = (p?: { text: string | null }) => !!p && !!findQuote(p.text ?? '', f.evidence);
  const page = pages.find((p) => p.page_no === f.page_no);
  if (has(page)) return { page: page!.page_no, quote: f.evidence };
  const only = f.page_no ? undefined : pages.filter(has);
  return only?.length === 1 ? { page: only[0].page_no, quote: f.evidence } : { page: page?.page_no ?? 1, quote: null };
}
