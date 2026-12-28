// The sample papers, made up for this site. One place holds every page, value, answer and highlight:
// a value's page number and position come from where it sits below, so an answer can never point at the wrong page.
// The answers are what the Vamira app returned for these same papers. server/test/site-sample.test.ts checks this file against the app's own rules.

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
