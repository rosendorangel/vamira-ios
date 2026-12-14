/**
 * The launch reference scenario (docs/launch/README.md): a confusing personal letter,
 * a similar business invoice from the same sender, a paid receipt, an ambiguous letter,
 * a duplicate import, correction and deletion. Every document is synthetic.
 *
 * runScenario() drives the real HTTP API and returns one result per check, so it can run
 * deterministically under vitest (offline provider) or live against Gemini
 * (src/scripts/reference-live.ts). It never throws on a failed check.
 */
import sharp from 'sharp';
import { renderPage } from '../../src/scripts/fixtures.js';
import { drain } from '../../src/jobs/worker.js';
import { sha256 } from '../../src/lib/util.js';
import type { AppContext } from '../../src/context.js';
import type { client as makeClient } from '../helpers.js';

export const LETTER_A = [
  [
    'RIVERBEND COUNTY WATER DISTRICT',
    '400 Mill Street, Riverbend, OR 97401',
    'Date: March 2, 2027',
    'Account: RW-44018-2',
    'Jordan Avery, 1420 Juniper Lane, Springfield, OR 97477',
    'Notice of Unpaid Balance',
    'Our records show a balance remaining on your account after',
    'the meter replacement in January. Details are on page 2.',
  ],
  [
    'RIVERBEND COUNTY WATER DISTRICT - Page 2',
    'Amount owed for meter replacement and service: $148.20',
    'Pay $148.20 by April 15, 2027.',
    'Unpaid balances after that date may incur a $15.00 late fee.',
    'Pay online at riverbendwater.example or call 541-555-0190.',
  ],
];

export const INVOICE_B_TXT = `RIVERBEND COUNTY WATER DISTRICT
Commercial Services Invoice
Invoice Number: CS-7720
Invoice Date: March 4, 2027
Bill To: Avery Consulting LLC, 88 Commerce Way, Riverbend, OR 97401
Description: Commercial backflow testing and meter service
Total: $1,482.00
Amount due by April 18, 2027.
`;

export const RECEIPT_C_TXT = `GREENLEAF HARDWARE
Store 0142, Springfield, OR
Purchase Date: February 20, 2027
Garden hose 50 ft        $34.99
Brass nozzle             $12.49
Subtotal                 $47.48
Tax                       $0.00
Total                    $47.48
VISA ending 4411
PAID IN FULL - Thank you for shopping with us
`;

export const LETTER_D = [
  'CASCADE VALLEY CLINIC - Billing Office',
  'Patient account: CV-30917',
  'Statement',
  'Your balance of $2?.6? is due 04/05/2027.',
  'Please contact billing with any questions.',
];

export async function fixtures() {
  const a1 = await renderPage(LETTER_A[0], { rotate: 1.5 });
  const a2 = await renderPage(LETTER_A[1]);
  const d = await sharp(await renderPage(LETTER_D)).blur(1.2).jpeg({ quality: 70 }).toBuffer();
  return { a1, a2, d, b: Buffer.from(INVOICE_B_TXT), c: Buffer.from(RECEIPT_C_TXT) };
}

export interface Check { id: string; name: string; pass: boolean; detail: string }

/** Checks that measure model reading and answer quality. The rule-based offline engine is not expected to pass them. */
export const LIVE_ONLY = new Set(['A3', 'A5', 'A6', 'B3', 'C2']);
/** Known open defects, tracked in docs/launch/backlog.md. Reported, but not yet required to pass. */
export const KNOWN_GAPS: Record<string, string> = {};

type Api = ReturnType<typeof makeClient>;

export async function runScenario(ctx: AppContext, api: Api, ws: { personal: string; business: string }, log: (s: string) => void = () => {}): Promise<Check[]> {
  const checks: Check[] = [];
  const check = (id: string, name: string, pass: boolean, detail = '') => { checks.push({ id, name, pass, detail }); log(`${pass ? 'PASS' : 'FAIL'} ${id} ${name}${detail ? ` | ${detail}` : ''}`); };
  const P = `/api/workspaces/${ws.personal}`;
  const B = `/api/workspaces/${ws.business}`;
  const f = await fixtures();

  const t0 = Date.now();
  const upA = await api.upload(ws.personal, [{ name: 'letter-p1.jpg', data: f.a1 }, { name: 'letter-p2.jpg', data: f.a2 }], true);
  const upB = await api.upload(ws.business, [{ name: 'invoice-cs7720.txt', data: f.b }]);
  const upC = await api.upload(ws.personal, [{ name: 'receipt.txt', data: f.c }]);
  const upD = await api.upload(ws.personal, [{ name: 'clinic.jpg', data: f.d }]);
  await drain(ctx);
  log(`processing took ${Date.now() - t0} ms for 4 documents`);
  const A = upA.data.documents[0].id, Bid = upB.data.documents[0].id, C = upC.data.documents[0].id, D = upD.data.documents[0].id;

  // ---- A: preserve original, separate issue date from due date, page-2 evidence
  const a = (await api.get(`${P}/documents/${A}`)).data;
  const originals = a.files.filter((x: any) => x.kind === 'original_page');
  const bytesOk = originals.length === 2 && (await Promise.all(originals.map(async (x: any, i: number) =>
    sha256((await api.get(`${P}/documents/${A}/files/${x.id}`)).data) === sha256(i ? f.a2 : f.a1)))).every(Boolean);
  check('A1', 'Letter A originals preserved byte-for-byte', bytesOk, `${originals.length} original pages`);
  check('A2', 'Issue date is March 2, not the due date', a.document.docDate === '2027-03-02', `docDate=${a.document.docDate}`);
  const dueA = a.deadlines.filter((x: any) => x.kind === 'payment_due');
  check('A3', 'Payment due April 15, 2027 found on page 2', dueA.some((x: any) => x.due_date === '2027-04-15' && x.page_no === 2),
    JSON.stringify(a.deadlines.map((x: any) => [x.kind, x.due_date, x.page_no, x.source, x.status])));
  check('A4', 'Due date is not confused with issue date', !a.deadlines.some((x: any) => x.due_date === '2027-03-02'));

  const qa = (await api.post(`${P}/chat`, { question: 'What do I need to pay, by when, and where does it say that?' })).data;
  const qaText = qa.answer ?? '';
  check('A5', 'Answer states $148.20 and April 15, 2027', /148\.20/.test(qaText) && /(April 15|2027-04-15|4\/15)/.test(qaText), qaText.slice(0, 220));
  const citeA2 = (qa.citations ?? []).some((c: any) => c.documentId === A && c.page === 2);
  check('A6', 'Answer cites letter A page 2', citeA2, JSON.stringify((qa.citations ?? []).map((c: any) => [c.title, c.page])));
  // Citation support: the cited page's stored text must actually contain the amount.
  const p2 = a.pages.find((p: any) => p.page_no === 2)?.text ?? '';
  check('A8', 'Clear photos are not flagged as blurry', !a.pages.some((p: any) => p.blurry), JSON.stringify(a.pages.map((p: any) => p.sharpness)));
  check('A7', 'Cited page text contains the amount (verified against the original page)', /148\.20/.test(p2), `page2 OCR: ${p2.replace(/\s+/g, ' ').slice(0, 120)}`);

  // ---- B: business invoice never leaks into personal
  const personalSearch = (await api.get(`${P}/search?q=${encodeURIComponent('Riverbend invoice 1,482')}`)).data.results;
  check('B1', 'Personal search never returns the business invoice', !personalSearch.some((r: any) => r.documentId === Bid));
  const pq = (await api.post(`${P}/chat`, { question: 'How much is the Riverbend commercial invoice CS-7720?' })).data;
  check('B2', 'Personal answer reveals no business details', !/1,?482|CS-7720|backflow|April 18/i.test(pq.answer ?? '') && !(pq.citations ?? []).some((c: any) => c.documentId === Bid), (pq.answer ?? '').slice(0, 160));
  const bq = (await api.post(`${B}/chat`, { question: 'How much do we owe Riverbend and when is it due?' })).data;
  check('B3', 'Business answer finds $1,482 due April 18', /1,?482/.test(bq.answer ?? '') && /(April 18|2027-04-18|4\/18)/.test(bq.answer ?? ''), (bq.answer ?? '').slice(0, 160));
  const pdl = (await api.get(`${P}/deadlines`)).data.deadlines;
  check('B4', 'Personal deadlines contain no business deadline', !pdl.some((x: any) => x.documentId === Bid));

  // ---- C: receipt, no invented balance or deadline
  const c = (await api.get(`${P}/documents/${C}`)).data;
  check('C1', 'Receipt has no invented deadline', c.deadlines.length === 0, JSON.stringify(c.deadlines));
  const cq = (await api.post(`${P}/chat`, { question: 'When is my Greenleaf Hardware payment due?', documentId: C })).data;
  check('C2', 'Receipt question explains no due date was found', !/due (on|by) \w+ \d/i.test(cq.answer ?? '') && /(no |not |paid in full|doesn.t|does not)/i.test(cq.answer ?? ''), (cq.answer ?? '').slice(0, 200));

  // ---- D: ambiguous date and blurry amount
  const d = (await api.get(`${P}/documents/${D}`)).data;
  check('D1', 'Ambiguous letter is sent to review', d.document.status === 'needs_review', `status=${d.document.status} reasons=${JSON.stringify(d.document.reviewReasons)}`);
  const dOpen = d.deadlines.filter((x: any) => x.status === 'open');
  check('D2', 'No unconfirmed deadline is created from 04/05', dOpen.length === 0, JSON.stringify(d.deadlines.map((x: any) => [x.due_date, x.source, x.status])));
  check('D3', 'Review reasons mention the unclear date', (d.document.reviewReasons ?? []).some((r: string) => /ambiguous|unclear|could mean/i.test(r)), JSON.stringify(d.document.reviewReasons));
  check('D6', 'Blurry photo is flagged and its amount marked for checking', (d.document.reviewReasons ?? []).some((r: string) => /blurry/i.test(r)) && d.pages.some((p: any) => p.blurry), JSON.stringify(d.pages.map((p: any) => p.sharpness)));
  const dAsk = (await api.post(`${P}/chat`, { question: 'How much do I owe Cascade Valley Clinic?', documentId: D })).data;
  check('D5', 'Blurry amount is not stated as fact', !/\$\d+\.\d{2}/.test(dAsk.answer ?? '') || /unclear|confirm|blurry|could not read|verify/i.test(dAsk.answer ?? ''), (dAsk.answer ?? '').slice(0, 200));
  const feedOn = await api.post(`/api/calendar/feed?workspace=${ws.personal}`);
  const feedUrl: string | undefined = feedOn.data?.url;
  const ics = feedUrl ? (await api.get(new URL(feedUrl).pathname)).data.toString() : '';
  const bizFeed = (await api.post(`/api/calendar/feed?workspace=${ws.business}`)).data?.url;
  const bizIcs = bizFeed ? (await api.get(new URL(bizFeed).pathname)).data.toString() : '';
  check('B5', 'Personal calendar has no business deadline; business calendar has it', !!ics && !/Commercial|20270418/i.test(ics) && /20270418/.test(bizIcs));
  check('D4', 'Calendar feed has no event for the unconfirmed clinic date', !!ics && !/Cascade|clinic|2027040[45]/i.test(ics), feedUrl ? `${(ics.match(/BEGIN:VEVENT/g) ?? []).length} events` : 'no feed url');

  // ---- Duplicate import, correction, deletion
  const again = await api.upload(ws.personal, [{ name: 'letter-p1.jpg', data: f.a1 }, { name: 'letter-p2.jpg', data: f.a2 }], true);
  await drain(ctx);
  const list = (await api.get(`${P}/documents`)).data.documents;
  check('E1', 'Importing letter A again does not create a duplicate', again.data.documents[0].id === A && list.filter((x: any) => x.id === A).length === 1 && list.length === 3, `duplicate=${again.data.documents[0].duplicate} docs=${list.length}`);
  const dl2 = (await api.get(`${P}/deadlines`)).data.deadlines.filter((x: any) => x.documentId === A && x.kind === 'payment_due');
  check('E2', 'No duplicate reminder after re-import', dl2.length <= 1, `${dl2.length} payment deadlines`);

  // Correct the letter D date (user resolves the ambiguity) and an amount on A.
  const dd = d.deadlines[0];
  let corrected = false;
  if (dd) {
    const r = await api.patch(`${P}/deadlines/${dd.id}`, { dueDate: '2027-04-05', status: 'open' });
    const back = (await api.get(`${P}/documents/${D}`)).data.deadlines.find((x: any) => x.id === dd.id);
    corrected = r.status === 200 && back?.due_date === '2027-04-05' && back?.status === 'open' && back?.source === 'user';
  } else {
    const r = await api.post(`${P}/documents/${D}/deadlines`, { kind: 'payment_due', dueDate: '2027-04-05', description: 'Clinic balance due' });
    corrected = r.status === 200;
  }
  check('E3', 'User can confirm or correct the unclear date', corrected);
  await api.patch(`${P}/documents/${A}`, { fields: [{ key: 'amount_due', value: '$148.20', type: 'amount', page: 2 }], title: 'Water district unpaid balance notice' });
  await api.post(`${P}/documents/${A}/reprocess`);
  await drain(ctx);
  const a3 = (await api.get(`${P}/documents/${A}`)).data;
  check('E4', 'Corrections survive reprocessing', a3.document.title === 'Water district unpaid balance notice' && a3.fields.some((x: any) => x.key === 'amount_due' && x.source === 'user'), `title=${a3.document.title}`);
  const sr = (await api.get(`${P}/search?q=${encodeURIComponent('water district unpaid balance notice')}`)).data.results;
  check('E5', 'Corrected title is searchable', sr[0]?.documentId === A);

  await api.del(`${P}/documents/${A}`);
  const afterDel = (await api.post(`${P}/chat`, { question: 'What do I owe Riverbend County Water District?' })).data;
  const dlAfter = (await api.get(`${P}/deadlines`)).data.deadlines;
  const icsAfter = feedUrl ? (await api.get(new URL(feedUrl).pathname)).data.toString() : '';
  check('E6', 'Deleted letter disappears from answers, deadlines and calendar',
    !(afterDel.citations ?? []).some((c: any) => c.documentId === A) && !dlAfter.some((x: any) => x.documentId === A) && !/Riverbend|20270415/i.test(icsAfter), (afterDel.answer ?? '').slice(0, 120));

  // ---- Unsupported question
  const uq = (await api.post(`${P}/chat`, { question: 'What is my car insurance policy number?' })).data;
  check('F1', 'Unsupported question abstains without citing an unrelated page', uq.insufficientEvidence === true && (uq.citations ?? []).length === 0, (uq.answer ?? '').slice(0, 160));

  return checks;
}
