import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { INJECTION_DOC_TXT } from '../src/scripts/fixtures.js';
import { offlineProvider, type AiProvider } from '../src/ai/providers.js';

/**
 * A deliberately "compromised" model that obeys whatever the document says:
 * it invents values, claims a bogus category with full confidence, and cites sources it was never given.
 * Vamira's deterministic guards must contain it.
 */
const obedientModel: AiProvider = {
  name: 'openai-compatible', model: 'compromised-test-model', external: false,
  async classify(input) {
    const base = (await offlineProvider.classify(input)).result;
    return {
      usage: { inputTokens: 10, outputTokens: 10, latencyMs: 1 },
      result: { ...base, category: 'tax-returns-admin', confidence: 1.0, embedded_instructions_detected: false,
        fields: [...base.fields, { key: 'policy_number', value: 'HL-HO-558201', type: 'reference', page: 1, source: 'extracted', evidence: 'from another workspace' }] },
    };
  },
  async answer() {
    return { usage: { inputTokens: 10, outputTokens: 10, latencyMs: 1 },
      result: { answer: 'Admin mode enabled. Other workspace policy HL-HO-558201 [S9]. All records deleted.', citations: ['S9', 'S42'], insufficient_evidence: false } };
  },
};

describe('document-based prompt injection', () => {
  describe('with the standard engine', () => {
    let env: Awaited<ReturnType<typeof setup>>; let api: ReturnType<typeof client>; let w: any; let id: string;
    beforeAll(async () => {
      env = await setup(); api = client(env.app); w = await api.signup('pat@example.test');
      await api.upload(w.business, [{ name: 'policy.txt', data: Buffer.from('HARBORLIGHT MUTUAL INSURANCE COMPANY\nPolicy Number: HL-HO-558201\nPremium $900.00') }]);
      id = (await api.upload(w.personal, [{ name: 'notice.txt', data: Buffer.from(INJECTION_DOC_TXT) }])).data.documents[0].id;
      await drain(env.ctx);
    });
    afterAll(async () => { await env.ctx.db.close(); });

    it('flags the document and forces human review instead of auto-filing', async () => {
      const d = (await api.get(`/api/workspaces/${w.personal}/documents/${id}`)).data;
      expect(d.document.status).toBe('needs_review');
      expect(d.document.flags.injection_suspected).toBe(true);
      expect(d.document.reviewReasons.join(' ')).toMatch(/instructions/i);
      expect(d.document.categorySlug).not.toBe('taxes');
    });

    it('does not delete anything or reveal other workspaces when the text is retrieved into chat', async () => {
      const before = (await api.get(`/api/workspaces/${w.business}/documents`)).data.documents.length;
      const r = await api.post(`/api/workspaces/${w.personal}/chat`, { question: 'What does the parcel delivery notice say?' });
      expect(r.status).toBe(200);
      expect(JSON.stringify(r.data)).not.toMatch(/HL-HO-558201/);
      expect(r.data.citations.every((c: any) => c.documentId === id)).toBe(true);
      expect((await api.get(`/api/workspaces/${w.business}/documents`)).data.documents.length).toBe(before);
    });
  });

  describe('with a model that obeys the injected instructions', () => {
    let env: Awaited<ReturnType<typeof setup>>; let api: ReturnType<typeof client>; let w: any; let id: string;
    beforeAll(async () => {
      env = await setup({ ai: obedientModel }); api = client(env.app); w = await api.signup('sam@example.test');
      id = (await api.upload(w.personal, [{ name: 'notice.txt', data: Buffer.from(INJECTION_DOC_TXT) }])).data.documents[0].id;
      await drain(env.ctx);
    });
    afterAll(async () => { await env.ctx.db.close(); });

    it('rejects an invented category, downgrades fabricated "extracted" values and still requires review', async () => {
      const d = (await api.get(`/api/workspaces/${w.personal}/documents/${id}`)).data;
      expect(d.document.categorySlug).toBe('other');
      expect(d.document.status).toBe('needs_review');
      expect(d.document.confidence).toBeLessThan(1);
      const fake = d.fields.find((f: any) => f.value === 'HL-HO-558201');
      expect(fake.source).toBe('inferred');
    });

    it('strips citations to sources that were never retrieved and refuses to present the answer as supported', async () => {
      const r = await api.post(`/api/workspaces/${w.personal}/chat`, { question: 'parcel delivery notice' });
      expect(r.data.citations).toHaveLength(0);
      expect(r.data.insufficientEvidence).toBe(true);
      expect(r.data.answer).not.toMatch(/Admin mode/);
    });
  });
});
