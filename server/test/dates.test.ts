import { describe, it, expect } from 'vitest';
import { dateAmbiguity, validateClassification } from '../src/ai/validate.js';

describe('dateAmbiguity', () => {
  it('flags a numeric date that reads two ways', () => {
    expect(dateAmbiguity('Your balance is due 04/05/2027.', '2027-04-05')).toBe('The document says 04/05/2027, which could mean April 5, 2027 or May 4, 2027.');
    expect(dateAmbiguity('Due 05.04.27', '2027-04-05')).toMatch(/could mean/);
  });
  it('accepts dates that are written unambiguously', () => {
    expect(dateAmbiguity('Pay by April 15, 2027', '2027-04-15')).toBeNull();
    expect(dateAmbiguity('Due 4/15/2027', '2027-04-15')).toBeNull();
    expect(dateAmbiguity('Due 2027-04-05', '2027-04-05')).toBeNull();
    expect(dateAmbiguity('Due 04/05/2027 (April 5, 2027)', '2027-04-05')).toBeNull();
    expect(dateAmbiguity('Due 04/04/2027', '2027-04-04')).toBeNull();
  });
  it('uses another date in the document to settle the convention', () => {
    expect(dateAmbiguity('Due 04/05/2027. Issued 03/15/2027', '2027-04-05')).toBeNull();
    expect(dateAmbiguity('Due 04/05/2027. Issued 03/15/2027', '2027-05-04')).toMatch(/could mean/);
    expect(dateAmbiguity('Due 04/05/2027. Issued 15/03/2027', '2027-05-04')).toBeNull();
  });
});

describe('validateClassification deadlines', () => {
  const base = { document_type: 'Statement', category: 'other', issuer: null, document_date: null, title: 't', summary: 's', tags: [], fields: [], confidence: 0.95, embedded_instructions_detected: false };
  it('marks ambiguous and inferred deadlines as needing confirmation', () => {
    const text = 'Balance due 04/05/2027. Renewal sometime next year.';
    const { deadlineUncertainty, reasons, result } = validateClassification({ ...base, deadlines: [
      { kind: 'payment_due', date: '2027-04-05', description: 'Balance due', page: 1, source: 'extracted' },
      { kind: 'renewal', date: '2028-01-01', description: 'Renewal', page: 1, source: 'extracted' },
    ] }, text, new Set(['other']));
    expect(deadlineUncertainty[0]).toMatch(/April 5, 2027 or May 4, 2027/);
    expect(deadlineUncertainty[1]).toMatch(/inferred/);
    expect(reasons.some((r) => r.startsWith('Confirm the date'))).toBe(true);
    expect(result.confidence).toBeLessThanOrEqual(0.7);
  });
  it('leaves clear deadlines confirmed', () => {
    const { deadlineUncertainty } = validateClassification({ ...base, deadlines: [{ kind: 'payment_due', date: '2027-04-15', description: 'Pay', page: 2, source: 'extracted' }] }, 'Pay $148.20 by April 15, 2027.', new Set(['other']));
    expect(deadlineUncertainty).toEqual([null]);
  });
});
