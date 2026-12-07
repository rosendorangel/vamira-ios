import type { PageText } from '../ingest/extract.js';

/** Page-aware chunking (~900 chars, 150 overlap) so every chunk cites a single page. */
export function chunkPages(pages: PageText[], size = 900, overlap = 150) {
  const out: { page: number; text: string }[] = [];
  for (const p of pages) {
    const text = p.text.replace(/[ \t]+/g, ' ').trim();
    if (!text) continue;
    for (let start = 0; start < text.length; start += size - overlap) {
      let end = Math.min(text.length, start + size);
      if (end < text.length) { const cut = text.lastIndexOf(' ', end); if (cut > start + size / 2) end = cut; }
      out.push({ page: p.page, text: text.slice(start, end) });
      if (end >= text.length) break;
    }
  }
  return out;
}
