// The sample papers, made up for this site. One place holds every page, value, answer and highlight:
// a value's page number and position come from where it sits below, so an answer can never point at the wrong page.
// The invoice answers are what the Vamira app returned for that paper; the other folders are guided examples written by hand.
// server/test/site-sample.test.ts checks this file against the app's own rules. After changing it, run: npm run site:markup --workspace server

export const DOCS = {
  invoice: {
    title: 'North Mill Studio Print Invoice', workspace: 'Business', category: 'Invoices',
    pages: [
      [
        { head: 'North Mill Studio' },
        { p: 'Letterpress and print\n88 Mill Race Road, Springfield, OR 97477' },
        { h: 'Invoice NM-2061' },
        { p: 'Billed to: Avery Consulting LLC\nInvoice date: May 19, 2027' },
        { k: 'Business cards, letterpress, 500', v: '$164.00', fact: 'items', whole: true },
        { k: 'Envelopes to match, 250', v: '$66.00' },
        { k: 'Delivery', v: '$18.60' },
        { p: 'Thank you for printing with us. Payment details are on page 2.' },
      ],
      [
        { head: 'North Mill Studio' },
        { h: 'Invoice NM-2061, payment' },
        { p: 'Billed to: Avery Consulting LLC' },
        { k: 'Total due', v: '$248.60', fact: 'total' },
        { k: 'Payment due', v: 'June 18, 2027', fact: 'due' },
        { k: 'Terms', v: 'Net 30' },
        { p: 'Pay by bank transfer and quote NM-2061 so we can match your payment.', fact: 'pay', whole: true },
        { p: 'Questions about this invoice? Write to the studio at the address on page 1.' },
      ],
    ],
  },
  contract: {
    title: 'Master Consulting Agreement', workspace: 'Business', category: 'Contracts & agreements',
    pages: [[
      { head: 'Brightwater Holdings Inc.' },
      { h: 'Master consulting agreement' },
      { p: 'With: Avery Consulting LLC' },
      { k: 'Payment terms', v: 'Net 15', fact: 'contractTerms' },
      { k: 'Agreement ends', v: 'January 14, 2028', fact: 'contractEnd' },
      { k: 'Governing law', v: 'Oregon' },
      { p: 'Either party may end this agreement with 30 days written notice.' },
    ]],
  },
  certificate: {
    title: 'Professional Liability Insurance Certificate', workspace: 'Business', category: 'Insurance',
    pages: [[
      { head: 'Tidewell Insurance Group' },
      { h: 'Certificate of professional liability' },
      { p: 'Insured: Avery Consulting LLC' },
      { k: 'Limit per claim', v: '$1,000,000', fact: 'coverLimit' },
      { k: 'Policy expires', v: 'March 31, 2028', fact: 'coverEnd' },
      { k: 'Certificate', v: 'TW-60318' },
      { p: 'This certificate is a summary. The policy itself sets out the full terms.' },
    ]],
  },
  license: {
    title: 'City Business License', workspace: 'Business', category: 'Licenses & permits',
    pages: [[
      { head: 'City of Springfield' },
      { h: 'Business license BL-20417' },
      { p: 'Issued to: Avery Consulting LLC' },
      { k: 'Fee paid', v: '$85.00', fact: 'licenseFee' },
      { k: 'License expires', v: 'December 31, 2027', fact: 'licenseEnd' },
      { k: 'Activity', v: 'Consulting' },
      { p: 'Display this license where customers can see it.' },
    ]],
  },
  schedule: {
    title: 'Juniper Office Refit Schedule', workspace: 'Business', category: 'Project documentation',
    pages: [[
      { head: 'Juniper Office Refit' },
      { h: 'Project schedule, revision B' },
      { p: 'Prepared by: Avery Consulting LLC' },
      { k: 'Approved budget', v: '$18,400.00', fact: 'projectBudget' },
      { k: 'Final walkthrough', v: 'October 8, 2027', fact: 'projectEnd' },
      { k: 'Site lead', v: 'Jordan Avery' },
      { p: 'Changes to this schedule need written approval from the client.' },
    ]],
  },
  receipt: {
    title: 'Receipt from Pine Street Supply', workspace: 'Business', category: 'Receipts & expenses',
    pages: [[
      { head: 'Pine Street Supply' },
      { h: 'Receipt 30418, June 2, 2027' },
      { k: 'Printer paper', v: '$31.25' },
      { k: 'Shipping boxes', v: '$17.75' },
      { k: 'Total paid', v: '$49.00', fact: 'receiptTotal' },
      { k: 'Status', v: 'Paid in full', fact: 'receiptPaid' },
      { p: 'Keep this receipt for returns within 30 days.' },
    ]],
  },
  voucher: {
    title: 'Third Quarter Estimated Tax Voucher', workspace: 'Business', category: 'Tax documentation',
    pages: [[
      { head: 'Department of Revenue' },
      { h: 'Estimated tax voucher, third quarter' },
      { p: 'Taxpayer: Avery Consulting LLC' },
      { k: 'Estimated payment', v: '$1,150.00', fact: 'taxAmount' },
      { k: 'Payment due', v: 'September 15, 2027', fact: 'taxDue' },
      { k: 'Tax year', v: '2027' },
      { p: 'Send this voucher with your payment.' },
    ]],
  },
  vendor: {
    title: 'Pine Street Supply Price Agreement', workspace: 'Business', category: 'Vendor documentation',
    pages: [[
      { head: 'Pine Street Supply' },
      { h: 'Price agreement, account V-118' },
      { p: 'Customer: Avery Consulting LLC' },
      { k: 'Agreed discount', v: '5%', fact: 'vendorDiscount' },
      { k: 'Prices end', v: 'February 28, 2028', fact: 'vendorEnd' },
      { k: 'Minimum order', v: '$250.00' },
      { p: 'Orders below the minimum are charged at list price.' },
    ]],
  },
  renewal: {
    title: 'Lakeside Swim Club Membership Renewal Notice', workspace: 'Personal', category: 'Other',
    pages: [[
      { head: 'Lakeside Swim Club' },
      { h: 'Membership renewal notice' },
      { k: 'Member', v: 'Jordan Avery' },
      { k: 'Plan', v: 'Household, 12 months' },
      { k: 'Annual fee', v: '$312.00' },
      { p: 'Renew by 04/05/27 to keep your lane times.', fact: 'renew', words: '04/05/27' },
      { p: 'Bring this notice to the front desk or renew by mail.' },
    ]],
  },
};

const words = (l) => l.head ?? l.h ?? l.p ?? `${l.k} ${l.v}`;
/** Every highlightable value, with the page and the words read off the page itself. */
export const FACTS = Object.fromEntries(Object.entries(DOCS).flatMap(([doc, d]) => d.pages.flatMap((lines, i) =>
  lines.filter((l) => l.fact).map((l) => [l.fact, { id: l.fact, doc, page: i + 1, value: l.whole ? words(l) : l.words ?? l.v, quote: words(l) }]))));
export const pageText = (doc, n) => DOCS[doc].pages[n - 1].map(words).join('\n');

export const QUESTIONS = [
  { id: 'due', q: 'When is payment due?', big: () => FACTS.due.value, a: 'The invoice gives this as the payment date.', fact: 'due' },
  { id: 'total', q: 'How much do I owe?', big: () => FACTS.total.value, a: 'That is the total due for invoice NM-2061.', fact: 'total' },
  { id: 'items', q: 'What was it for?', big: () => 'Cards and envelopes', a: '500 letterpress business cards, 250 matching envelopes and delivery.', fact: 'items' },
  { id: 'card', q: 'Can I pay by credit card?', big: () => 'It doesn’t say', a: 'The invoice asks for a bank transfer. It never mentions cards, so Vamira won’t guess.', fact: 'pay', unsure: true },
];

/** Two separate sample sets. Search only ever receives one of them. */
export const LIBRARY = {
  Personal: {
    suggestions: ['warranty', 'policy'],
    docs: [
      { title: 'Refrigerator purchase receipt and warranty', category: 'Receipts & purchases', words: 'coastline appliance refrigerator warranty expires 2028' },
      { title: 'Harborlight Mutual Homeowners Insurance Policy', category: 'Insurance', words: 'home insurance policy harborlight renewal' },
      { title: 'Vehicle Registration Card for Subaru Outback', category: 'Vehicles', words: 'car registration vehicle' },
      { title: 'Lakeside Swim Club Membership Renewal Notice', category: 'Other', words: 'swim club membership renewal', review: true },
    ],
  },
  Business: {
    suggestions: ['invoice', 'agreement'],
    docs: [
      { title: 'North Mill Studio Print Invoice', category: 'Invoices', words: 'north mill invoice print cards' },
      { title: 'Cloud Services Subscription Invoice', category: 'Invoices', words: 'northwind cloud software invoice' },
      { title: 'Master Consulting Agreement', category: 'Contracts & agreements', words: 'brightwater consulting agreement contract' },
      { title: 'Receipt from Pine Street Supply', category: 'Receipts & expenses', words: 'pine street supply receipt paper boxes' },
      { title: 'Consulting Agreement Continuation Letter', category: 'Contracts & agreements', words: 'brightwater letter continues agreement' },
      { title: 'Professional Liability Insurance Certificate', category: 'Insurance', words: 'tidewell insurance liability certificate' },
      { title: 'City Business License', category: 'Licenses & permits', words: 'springfield license permit' },
      { title: 'Juniper Office Refit Schedule', category: 'Project documentation', words: 'juniper refit project schedule walkthrough' },
      { title: 'Third Quarter Estimated Tax Voucher', category: 'Tax documentation', words: 'revenue estimated tax voucher' },
      { title: 'Pine Street Supply Price Agreement', category: 'Vendor documentation', words: 'pine street supply vendor prices discount' },
    ],
  },
};
export const search = (workspace, q) => {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  return LIBRARY[workspace].docs.filter((d) => terms.every((t) => `${d.title} ${d.category} ${d.words}`.toLowerCase().includes(t)));
};

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** One page as HTML. `on` is the selected source on it. */
export function pageHTML(doc, n, on = '') {
  const mark = (id, text, kind = '') => `<span class="fact${kind}${id === on ? ' is-on' : ''}" data-fact="${id}">${esc(text)}</span>`;
  return DOCS[doc].pages[n - 1].map((l) => {
    if (l.head) return `<p class="pg-head">${esc(l.head)}</p>`;
    if (l.h) return `<p class="pg-title">${esc(l.h)}</p>`;
    if (l.p) return `<p>${l.fact ? (l.words ? esc(l.p).replace(esc(l.words), mark(l.fact, l.words, ' fact--word')) : mark(l.fact, l.p)) : esc(l.p).replace(/\n/g, '<br>')}</p>`;
    const row = `<span>${esc(l.k)}</span> <span>${l.fact && !l.whole ? mark(l.fact, l.v) : esc(l.v)}</span>`;
    return l.whole ? `<p class="pg-row fact${l.fact === on ? ' is-on' : ''}" data-fact="${l.fact}">${row}</p>` : `<p class="pg-row">${row}</p>`;
  }).join('');
}

/**
 * The shelf: one folder for each category in the Business sample set, in the order they stand. The id is the app's own category id. It ties
 * together the folder, its index row, the action and the sample viewer. `pick` is the value marked on the sheet, `ask` the answer's source.
 */
export const FOLDERS = [
  { id: 'contracts', name: 'Contracts & agreements', verb: 'contracts', tone: 'blue', doc: 'contract', pick: 'contractTerms', ask: 'contractEnd', q: 'When does the agreement end?', due: 'Expires' },
  { id: 'insurance', name: 'Insurance', verb: 'insurance', tone: 'coral', doc: 'certificate', pick: 'coverLimit', ask: 'coverEnd', q: 'When does the policy expire?', due: 'Expires' },
  { id: 'invoices', name: 'Invoices', verb: 'invoices', tone: 'blue', doc: 'invoice', pick: 'total', ask: 'due', q: 'When is payment due?', due: 'Payment due' },
  { id: 'licenses', name: 'Licenses & permits', verb: 'licenses', tone: 'blue', doc: 'license', pick: 'licenseFee', ask: 'licenseEnd', q: 'When does the license expire?', due: 'Expires' },
  { id: 'projects', name: 'Project documentation', verb: 'projects', tone: 'blue', doc: 'schedule', pick: 'projectBudget', ask: 'projectEnd', q: 'When is the final walkthrough?', due: 'Final walkthrough' },
  { id: 'expenses', name: 'Receipts & expenses', verb: 'receipts', tone: 'amber', doc: 'receipt', pick: 'receiptTotal', ask: 'receiptPaid', q: 'Is anything still owed?', due: null },
  { id: 'tax', name: 'Tax documentation', verb: 'tax papers', tone: 'blue', doc: 'voucher', pick: 'taxAmount', ask: 'taxDue', q: 'When is payment due?', due: 'Payment due' },
  { id: 'vendors', name: 'Vendor documentation', verb: 'vendor papers', tone: 'blue', doc: 'vendor', pick: 'vendorDiscount', ask: 'vendorEnd', q: 'How long do these prices last?', due: 'Expires' },
].map((f) => ({ ...f, count: LIBRARY.Business.docs.filter((d) => d.category === f.name).length, page: FACTS[f.pick].page }));
export const START = 'invoices';
export const folder = (id) => FOLDERS.find((f) => f.id === id);
export const papers = (n) => `${n} ${n === 1 ? 'paper' : 'papers'}`;
const label = (id) => FACTS[id].quote.slice(0, -FACTS[id].value.length).trim();

/** Everything below is also written into index.html (npm run site:markup), so the page is complete before any script runs. */
export const sheetHTML = (f, on) => `<div class="pg" data-page="${f.doc}:${f.page}:${on}">${pageHTML(f.doc, f.page, on)}</div>`;
export const shelfHTML = () => FOLDERS.map((f, i) => `
      <div class="fold fold--${f.tone}${f.id === START ? ' is-open' : ''}" data-folder="${f.id}" style="--n:${i}"><i class="fold__shade"></i><div class="fold__in"><div class="fold__back"><svg><use href="#fold-back"/></svg><b>${esc(f.name)}</b></div>${f.count > 1 ? '<i class="fold__leaf"></i>' : ''}<div class="fold__clip"><div class="fold__sheet sheet"><b class="fold__tab">${esc(f.name)}</b><div class="paper">${sheetHTML(f, f.pick)}</div></div></div><div class="fold__front"><svg><use href="#fold-front"/></svg><p><b>${esc(f.name)}</b> ${papers(f.count)}</p></div></div></div>`).join('') + '\n    ';
export const indexHTML = () => FOLDERS.map((f) => `
        <li><button type="button" data-folder="${f.id}" aria-pressed="${f.id === START}"><svg class="glyph fold--${f.tone}" aria-hidden="true"><use href="#fold-back"/></svg><span>${esc(f.name)}</span> <span class="index__n">${f.count}<span class="sr-only"> ${f.count === 1 ? 'paper' : 'papers'}</span></span></button></li>`).join('') + '\n      ';
/** Two other papers from the same workspace, to stand beside the chosen one when they are filed. */
export const others = (f) => ['expenses', 'contracts', 'invoices'].filter((id) => id !== f.id).slice(0, 2).map(folder);
export const filedHTML = (f) => [f, ...others(f)].map((x, i) => `<li><i class="thumb" data-slot="${'abc'[i]}"></i><span><b>${esc(DOCS[x.doc].title)}</b>${esc(x.name)}</span>${i ? '' : `<span class="filed__v"><b data-from="pick">${esc(FACTS[f.pick].value)}</b><span data-from="ask">${esc(FACTS[f.ask].value)}</span></span>`}</li>`).join('');
export const proofHTML = (f) => {
  const ask = FACTS[f.ask], pick = FACTS[f.pick], [month, day] = ask.value.split(/[ ,]+/);
  return `<p class="bubble">${esc(f.q)}</p><div class="answer"><p class="answer__big">${esc(ask.value)}</p><p class="answer__src">“${esc(ask.quote)}”</p><button class="cite" type="button" data-open="${ask.id}"><b>Page ${ask.page}</b> Open the original page</button></div>`
    + `<button class="factline" type="button" data-show aria-pressed="false"><span>${esc(label(f.pick))}</span> <b>${esc(pick.value)}</b> <span class="how">Show on page ${pick.page}</span></button>`
    + (f.due ? `<div class="reminder"><span class="stamp" aria-hidden="true">${month.slice(0, 3)}<b>${day}</b></span><p><b>${f.due}</b><span>Reminder preview, ${esc(ask.value)}</span></p></div>`
      : '<div class="reminder"><p><b>No reminder</b><span>This paper has no due date, so none is made.</span></p></div>');
};
