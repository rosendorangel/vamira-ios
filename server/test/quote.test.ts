import { describe, expect, it } from 'vitest';
import { claimFor, supportingPage, supportingQuote } from '../src/search/quote.js';
import { setup, client } from './helpers.js';
import { ingestDocument } from '../src/ingest/service.js';
import { drain } from '../src/jobs/worker.js';
import type { AiProvider } from '../src/ai/providers.js';
import { offlineProvider } from '../src/ai/providers.js';

const P1 = 'North Mill Studio\nInvoice NM-2061\nInvoice date: May 19, 2027\nBusiness cards, letterpress, 500 $164.00\nPayment details are on page 2.';
const P2 = 'North Mill Studio\nInvoice NM-2061, payment\nTotal due $248.60\nPayment due June 18, 2027\nTerms Net 30\nPay by bank transfer.';

describe('supporting quote', () => {
  it('returns the exact line that holds the value', () => {
    expect(supportingQuote(P2, 'Payment is due on June 18, 2027')).toBe('Payment due June 18, 2027');
    expect(supportingQuote(P2, 'You owe $248.60 for Invoice NM-2061')).toBe('Total due $248.60');
  });
  it('matches a date written another way', () => {
    expect(supportingQuote('Policy period 2026\nThis policy expires on 2027-04-01 unless renewed.', 'It runs out on April 1, 2027.')).toContain('2027-04-01');
  });
  it('returns nothing when the page does not support the claim', () => { expect(supportingQuote(P2, 'Dental cleaning twice yearly')).toBeNull(); });
  it('picks the page that holds the value', () => {
    expect(supportingPage([{ page: 1, text: P1 }, { page: 2, text: P2 }], 'You owe North Mill Studio $248.60')!.page).toBe(2);
  });
  it('reads the sentence each marker belongs to', () => {
    const a = 'The invoice is due on June 18, 2027 [S1][S2]. The policy ends April 1, 2027 [S3].';
    expect(claimFor(a, 'S2')).toBe('The invoice is due on June 18, 2027');
    expect(claimFor(a, 'S3')).toBe('The policy ends April 1, 2027');
  });
});

it('never cites the AI summary as page 1 when the value is on page 2', async () => {
  // Answers from the summary entry only, as a live model sometimes does.
  const ai: AiProvider = { ...offlineProvider, answer: async ({ sources }) => {
    const s = sources.find((x) => !x.text.includes('Payment due June')) ?? sources[0];
    return { result: { answer: `You owe $248.60 [${s.id}].`, citations: [s.id], insufficient_evidence: false }, usage: { inputTokens: 0, outputTokens: 0, latencyMs: 0 } } as any;
  } };
  const { ctx, app } = await setup({ ai });
  const c = client(app);
  const { business, me } = await c.signup('quote@example.com');
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const pdf = await PDFDocument.create(); const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const text of [P1, P2]) { const page = pdf.addPage(); text.split('\n').forEach((l, i) => page.drawText(l, { x: 50, y: 700 - i * 24, size: 14, font })); }
  await ingestDocument(ctx, business, me.user.id, [{ name: 'invoice.pdf', data: Buffer.from(await pdf.save()) }], false);
  await drain(ctx);
  const r = (await c.post(`/api/workspaces/${business}/chat`, { question: 'How much do I owe North Mill Studio?' })).data;
  expect(r.citations).toHaveLength(1);
  expect(r.citations[0].page).toBe(2);
  expect(r.citations[0].quote).toContain('$248.60');
});
