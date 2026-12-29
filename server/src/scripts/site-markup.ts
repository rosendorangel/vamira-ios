/** Writes the shelf, its index and the first sample from site/sample.js into site/index.html, so the page is complete without a script. */
import { readFileSync, writeFileSync } from 'node:fs';

const site = new URL('../../../site/', import.meta.url);
const m = await import(new URL('sample.js', site).href);
const file = new URL('index.html', site);
let html = readFileSync(file, 'utf8');
const first = m.folder(m.START);
const parts: Record<string, string> = { shelf: m.shelfHTML(), index: m.indexHTML(), filed: m.filedHTML(first), sheet: m.sheetHTML(first, first.ask), proof: m.proofHTML(first) };
for (const [name, body] of Object.entries(parts)) {
  const open = `<!-- ${name} -->`, close = `<!-- /${name} -->`;
  const a = html.indexOf(open), b = html.indexOf(close);
  if (a < 0 || b < a) throw new Error(`index.html has no ${open} … ${close}`);
  html = html.slice(0, a + open.length) + body + html.slice(b);
}
writeFileSync(file, html);
console.log(`Wrote ${Object.keys(parts).join(', ')} into site/index.html`);
