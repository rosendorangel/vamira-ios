import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateAmbiguity } from '../src/ai/validate.js';
import { BUSINESS_CATEGORIES, PERSONAL_CATEGORIES } from '../src/lib/categories.js';

// The website's guided example must stay true to its own papers and to the app's rules.
const site = new URL('../../site/', import.meta.url);
const { DOCS, FACTS, LIBRARY, QUESTIONS, pageHTML, pageText, search } = await import(new URL('sample.js', site).href);
const html = readFileSync(new URL('index.html', site), 'utf8');

describe('website sample', () => {
  it('shows every paper exactly as the sample file has it', () => {
    const blocks = [...html.matchAll(/data-page="(\w+):(\d):(\w+)">/g)];
    expect(blocks.length).toBeGreaterThan(2);
    for (const b of blocks) expect(html.startsWith(pageHTML(b[1], Number(b[2]), b[3]), b.index! + b[0].length)).toBe(true);
  });
  it('points every answer at a page that holds the quoted words', () => {
    for (const q of QUESTIONS) { const f = FACTS[q.fact]; expect(pageText(f.doc, f.page)).toContain(f.quote); }
    for (const id of ['due', 'total']) expect(FACTS[id].quote).toContain(FACTS[id].value);
    const cites = [...html.matchAll(/data-open="(\w+)"><b>Page (\d)</g)];
    expect(cites.length).toBeGreaterThan(1);
    for (const c of cites) expect(Number(c[2])).toBe(FACTS[c[1]].page);
  });
  it('adds up, and never mentions credit cards on the invoice', () => {
    const items = [...pageText('invoice', 1).matchAll(/\$([\d.]+)/g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(`$${items.toFixed(2)}`).toBe(FACTS.total.value);
    expect(`${pageText('invoice', 1)} ${pageText('invoice', 2)}`).not.toMatch(/credit card/i);
  });
  it('uses one clear date and one the app itself would question, in the app’s words', () => {
    expect(dateAmbiguity(pageText('invoice', 2), '2027-06-18')).toBeNull();
    const why = dateAmbiguity(pageText('renewal', 1), '2027-04-05');
    expect(why).toBeTruthy();
    expect(html).toContain(why!.replace(/\.$/, ''));
  });
  it('files under categories the app has', () => {
    const names = { Personal: PERSONAL_CATEGORIES, Business: BUSINESS_CATEGORIES } as const;
    for (const ws of ['Personal', 'Business'] as const) for (const d of LIBRARY[ws].docs) expect(names[ws].map((c) => c[1])).toContain(d.category);
    for (const d of Object.values<any>(DOCS)) expect(LIBRARY[d.workspace].docs.map((x: any) => x.title)).toContain(d.title);
  });
  it('never finds a paper from the other workspace', () => {
    const titles = (ws: string) => LIBRARY[ws].docs.map((d: any) => d.title);
    for (const [here, there] of [['Personal', 'Business'], ['Business', 'Personal']])
      for (const t of titles(there)) for (const word of t.split(' ')) for (const hit of search(here, word)) expect(titles(here)).toContain(hit.title);
    expect(search('Personal', 'North Mill')).toEqual([]);
  });
});
