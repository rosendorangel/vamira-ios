import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateAmbiguity } from '../src/ai/validate.js';
import { BUSINESS_CATEGORIES, PERSONAL_CATEGORIES } from '../src/lib/categories.js';

// The website's guided example must stay true to its own papers and to the app's rules.
const site = new URL('../../site/', import.meta.url);
const { DOCS, FACTS, FOLDERS, LIBRARY, QUESTIONS, START, filedHTML, folder, indexHTML, others, pageHTML, pageText, proofHTML, search, sheetHTML, shelfHTML } = await import(new URL('sample.js', site).href);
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
  it('keeps the folder, its index row, the action and the sample on one folder id', () => {
    const first = folder(START);
    for (const part of [shelfHTML(), indexHTML(), filedHTML(first), proofHTML(first), sheetHTML(first, first.ask)]) expect(html).toContain(part);
    const ids = (box: string) => [...html.split(box)[1].split('<!-- /')[0].matchAll(/data-folder="([\w-]+)"/g)].map((m) => m[1]);
    expect(ids('<!-- shelf -->')).toEqual(FOLDERS.map((f: any) => f.id));
    expect(ids('<!-- index -->')).toEqual(FOLDERS.map((f: any) => f.id));
    expect(html).toContain(`Explore ${first.verb}</span> <span class="btn__n" id="explore-n">${first.count} papers`);
    expect(html.match(/fold--\w+ is-open/g)).toHaveLength(1);
  });
  it('gives every folder a real count, an app category id and a sheet that holds its values', () => {
    const app = Object.fromEntries(BUSINESS_CATEGORIES);
    for (const f of FOLDERS) {
      expect(app[f.id]).toBe(f.name);
      expect(f.count).toBe(LIBRARY.Business.docs.filter((d: any) => d.category === f.name).length);
      expect(f.count).toBeGreaterThan(0);
      expect(DOCS[f.doc]).toMatchObject({ workspace: 'Business', category: f.name });
      for (const id of [f.pick, f.ask]) {
        expect(FACTS[id]).toMatchObject({ doc: f.doc, page: f.page });
        expect(pageText(f.doc, f.page)).toContain(FACTS[id].quote);
        expect(sheetHTML(f, id)).toContain(`is-on" data-fact="${id}">`);
      }
      expect(others(f).map((o: any) => o.id)).not.toContain(f.id);
      // A reminder is only shown for a clear, real date.
      const iso = new Date(`${FACTS[f.ask].value} UTC`);
      if (f.due) expect(dateAmbiguity(pageText(f.doc, f.page), iso.toISOString().slice(0, 10))).toBeNull();
      else expect(proofHTML(f)).toContain('No reminder');
    }
    expect(LIBRARY.Business.docs.length).toBe(FOLDERS.reduce((n: number, f: any) => n + f.count, 0));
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
