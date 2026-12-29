import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, setup } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { processDocument } from '../src/jobs/process.js';
import { offlineProvider } from '../src/ai/providers.js';
import { money } from '../src/lib/versions.js';

/** The release rows for one fictional invoice: correction, exact copy, revision, and changes of access while it is being read. */
const invoice = (total: string) => Buffer.from(`Northline Studio\nInvoice Number: NL-1048\nInvoice date: 2026-12-12\nBilled to: Avery Consulting LLC\nDesign services\nTotal: $${total}\nPayment due 2027-01-12\nPlease pay by bank transfer.`);
let s: Awaited<ReturnType<typeof setup>>;
let c: ReturnType<typeof client>, wid: string, uid: string, first: string;
let twist: null | ((r: any) => any) = null; // changes what the reader returns, for shapes the offline reader never makes
let during: null | (() => Promise<void>) = null;

beforeAll(async () => {
  // Runs `during` while the document is being read, which is where a real switch, removal or deletion lands.
  s = await setup({ ai: { ...offlineProvider, classify: async (i) => { const f = during; during = null; await f?.(); const r = await offlineProvider.classify(i); return twist ? { ...r, result: twist(r.result) } : r; } } });
  c = client(s.app);
  const me = await c.signup('northline@example.test');
  wid = me.business; uid = me.me.user.id;
  first = (await c.upload(wid, [{ name: 'northline.txt', data: invoice('248.00') }])).data.documents[0].id;
  await drain(s.ctx);
});
afterAll(async () => { await s.ctx.db.close(); });
const doc = async (id: string, w = wid) => (await c.get(`/api/workspaces/${w}/documents/${id}`)).data;
const totals = (d: any) => d.fields.filter((f: any) => f.key === 'total');

describe('one invoice, corrected, copied and revised', () => {
  it('keeps a correction to one value, and the line it came from, through another reading', async () => {
    const before = await doc(first);
    const total = totals(before)[0];
    expect(total.value).toContain('248.00');
    const r = await c.patch(`/api/workspaces/${wid}/documents/${first}`, { fields: [{ id: total.id, key: 'total', value: 'USD 248.00' }] });
    expect(r.status).toBe(200);
    await c.post(`/api/workspaces/${wid}/documents/${first}/reprocess`);
    await drain(s.ctx);
    const after = await doc(first);
    expect(totals(after)).toHaveLength(1);
    expect(totals(after)[0]).toMatchObject({ value: 'USD 248.00', source: 'user', value_type: 'amount', evidence: total.evidence });
    expect(after.fields.map((f: any) => f.key).sort()).toEqual(before.fields.map((f: any) => f.key).sort());
    const stale = await c.patch(`/api/workspaces/${wid}/documents/${first}`, { fields: [{ id: total.id, key: 'total', value: '$1.00' }] });
    expect(stale.status).toBe(409);
    expect(totals(await doc(first))[0].value).toBe('USD 248.00');
  });

  it('keeps one original for the same file and holds a new total for comparison', async () => {
    const again = (await c.upload(wid, [{ name: 'northline copy.txt', data: invoice('248.00') }])).data.documents[0];
    expect(again).toMatchObject({ id: first, duplicate: true });
    const rev = (await c.upload(wid, [{ name: 'northline revised.txt', data: invoice('284.00') }])).data.documents[0].id;
    await drain(s.ctx);
    const d = await doc(rev);
    expect(d.document.status).toBe('needs_review');
    expect(d.document.reviewReasons[0]).toContain('248.00');
    expect(d.total).toContain('284.00');
    expect(d.possibleDuplicates).toEqual([expect.objectContaining({ id: first, kind: 'revised', total: 'USD 248.00' })]);
    expect((await doc(first)).document.status).not.toBe('processing');
    // The other workspace holds the same number and never hears about it.
    const other = (await c.get('/api/auth/me')).data.workspaces.find((w: any) => w.kind === 'personal').id;
    const p = (await c.upload(other, [{ name: 'northline p.txt', data: invoice('299.00') }])).data.documents[0].id;
    await drain(s.ctx);
    expect((await doc(p, other)).possibleDuplicates).toEqual([]);
  });

  it('holds a revision for that reason alone', async () => {
    const text = (n: string) => Buffer.from(`Harborline Print Company\nInvoice\nInvoice Number: HP-5521\nInvoice date: 2026-11-02\nBill to: Avery Consulting LLC\nTotal: $${n}\nPayment terms: Net 30`);
    const status = async (n: string) => { const id = (await c.upload(wid, [{ name: n + '.txt', data: text(n) }])).data.documents[0].id; await drain(s.ctx); return (await doc(id)).document; };
    expect((await status('90.00')).status).toBe('filed');
    const held = await status('95.00');
    expect(held.status).toBe('needs_review');
    expect(held.reviewReasons).toHaveLength(1);
  });

  it('keeps one reminder when the same one is saved twice', async () => {
    const b = { dueDate: '2027-01-12', kind: 'other', description: 'Call the studio' };
    const [x, y] = [await c.post(`/api/workspaces/${wid}/documents/${first}/deadlines`, b), await c.post(`/api/workspaces/${wid}/documents/${first}/deadlines`, b)];
    expect([x.status, y.status]).toEqual([200, 200]);
    expect(y.data.id).toBe(x.data.id);
    const b2 = { ...b, description: 'Call them back' };
    await Promise.all([1, 2, 3].map(() => c.post(`/api/workspaces/${wid}/documents/${first}/deadlines`, b2)));
    const all = (await doc(first)).deadlines.map((d: any) => d.description);
    expect(all.filter((d: string) => d === b.description)).toHaveLength(1);
    expect(all.filter((d: string) => d === b2.description)).toHaveLength(1);
  });

  it('keeps a correction made while the document is being read again', async () => {
    const id = (await c.upload(wid, [{ name: 'mid.txt', data: Buffer.from('Maple Row Print\nInvoice Number: MR-7001\nInvoice date: 2026-10-01\nTotal: $71.00\nPayment due 2027-04-09') }])).data.documents[0].id;
    await drain(s.ctx);
    const total = totals(await doc(id))[0];
    during = async () => { expect((await c.patch(`/api/workspaces/${wid}/documents/${id}`, { title: 'My title', fields: [{ id: total.id, key: 'total', value: '$17.00' }] })).status).toBe(200); };
    await c.post(`/api/workspaces/${wid}/documents/${id}/reprocess`);
    await drain(s.ctx);
    const d = await doc(id);
    expect(totals(d).map((f: any) => f.value)).toEqual(['$17.00']);
    expect(d.document.title).toBe('My title');
    expect((await s.ctx.db.query<any>('SELECT text FROM chunks WHERE document_id=$1 AND chunk_index=-1', [id])).rows[0].text).toContain('$17.00');
  });

  it('corrects one of two values that share a label and leaves the other', async () => {
    twist = (r) => ({ ...r, fields: [...r.fields, { key: 'rider', value: '$10.00', type: 'amount', page: 1, source: 'extracted', evidence: null }, { key: 'rider', value: '$20.00', type: 'amount', page: 1, source: 'extracted', evidence: null }] });
    try {
      const id = (await c.upload(wid, [{ name: 'two.txt', data: Buffer.from('Tidewell Insurance\nPolicy Number: TW-5510\nPremium $10.00 and premium $20.00\nThank you for renewing with us.') }])).data.documents[0].id;
      await drain(s.ctx);
      const premiums = async () => (await doc(id)).fields.filter((f: any) => f.key === 'rider');
      const before = await premiums();
      expect(before).toHaveLength(2);
      await c.patch(`/api/workspaces/${wid}/documents/${id}`, { fields: [{ id: before[0].id, key: 'rider', value: '$11.00' }] });
      expect(await premiums()).toHaveLength(2);
      await c.post(`/api/workspaces/${wid}/documents/${id}/reprocess`);
      await drain(s.ctx);
      expect(await premiums()).toHaveLength(2);
      expect((await premiums()).map((f: any) => f.value)).toContain('$11.00');
    } finally { twist = null; }
  });

  it('judges a revision by the corrected total, not the misread one', async () => {
    const text = (n: string) => Buffer.from(`Harborline Print Company\nInvoice\nInvoice Number: HP-6001\nInvoice date: 2026-11-03\nBill to: Avery Consulting LLC\nTotal: $${n}\nPayment terms: Net 30`);
    const up = async (n: string) => { const id = (await c.upload(wid, [{ name: n + 'x.txt', data: text(n) }])).data.documents[0].id; await drain(s.ctx); return id; };
    await up('50.00'); const id = await up('56.00');
    expect((await doc(id)).document.status).toBe('needs_review');
    await c.patch(`/api/workspaces/${wid}/documents/${id}`, { fields: [{ id: totals(await doc(id))[0].id, key: 'total', value: '$50.00' }] });
    await c.post(`/api/workspaces/${wid}/documents/${id}/reprocess`);
    await drain(s.ctx);
    const d = await doc(id);
    expect(d.document.reviewReasons.join()).not.toContain('different total');
    expect(d.possibleDuplicates[0].kind).toBe('same');
  });

  it('does not bring back the old date after a reminder was moved', async () => {
    const id = (await c.upload(wid, [{ name: 'moved.txt', data: Buffer.from('Elm Court Storage\nInvoice Number: EC-4410\nTotal: $33.00\nPayment due 2027-05-10') }])).data.documents[0].id;
    await drain(s.ctx);
    const dl = (await doc(id)).deadlines[0];
    await c.patch(`/api/workspaces/${wid}/deadlines/${dl.id}`, { dueDate: '2027-05-20', status: 'open' });
    await c.post(`/api/workspaces/${wid}/documents/${id}/reprocess`);
    await drain(s.ctx);
    expect((await doc(id)).deadlines.map((d: any) => d.due_date)).toEqual(['2027-05-20']);
  });

  it('reads amounts the way people write them', () => {
    expect(['USD 1,284.00', '$1284', '1.284,00 €', '$1,284.00.', '1 284,00'].map((v) => money(v)!.cents)).toEqual([128400, 128400, 128400, 128400, 128400]);
    expect(money('1.248,49 €')!.cents).not.toBe(money('1.248,00 €')!.cents);
    expect(money('-$248.00')!.cents).toBe(-24800);
    expect(money('$5')).toEqual({ cents: 500, currency: 'USD' });
    expect(money('see page 2 for the amount'.replace('2', ''))).toBeNull();
  });

  it('counts documents that are not filed, and lists them', async () => {
    const cats = (await c.get(`/api/workspaces/${wid}/categories`)).data;
    expect(cats.total).toBe(cats.unfiled + cats.categories.reduce((n: number, k: any) => n + k.count, 0));
    expect((await c.get(`/api/workspaces/${wid}/documents?category=none`)).data.total).toBe(cats.unfiled);
  });
});

describe('access is checked again before a reading is saved', () => {
  it('throws the reading away when the document went to Trash, and starts again on restore', async () => {
    const id = (await c.upload(wid, [{ name: 't.txt', data: Buffer.from('Harbor Dental\nInvoice Number: HD-9001\nTotal: $61.00\nPayment due 2027-02-02\nThank you for your visit.') }])).data.documents[0].id;
    during = async () => { await c.del(`/api/workspaces/${wid}/documents/${id}`); };
    await drain(s.ctx);
    expect((await s.ctx.db.query('SELECT 1 FROM chunks WHERE document_id=$1', [id])).rows).toHaveLength(0);
    expect((await s.ctx.db.query('SELECT 1 FROM deadlines WHERE document_id=$1', [id])).rows).toHaveLength(0);
    await c.post(`/api/workspaces/${wid}/documents/${id}/restore`);
    await drain(s.ctx);
    const back = await doc(id);
    expect(['filed', 'needs_review']).toContain(back.document.status);
    expect(totals(back)).toHaveLength(1);
  });

  it('gives a removed member nothing, even when their upload finishes afterwards', async () => {
    const b = client(s.app); const m = await b.signup('leaver@example.test'); const leaver = m.me.user.id;
    await s.ctx.db.query('INSERT INTO workspace_members (workspace_id,user_id,role) VALUES ($1,$2,$3)', [wid, leaver, 'editor']);
    const id = (await b.upload(wid, [{ name: 'l.txt', data: Buffer.from('Quarry Lane Garage\nInvoice Number: QL-3307\nTotal: $420.00\nPayment due 2027-03-03\nBrake service.') }])).data.documents[0].id;
    during = async () => { await s.ctx.db.query('DELETE FROM workspace_members WHERE workspace_id=$1 AND user_id=$2', [wid, leaver]); };
    await drain(s.ctx);
    const kept = await doc(id); // the document belongs to the workspace, so the people still in it keep it
    expect(totals(kept)).toHaveLength(1);
    const file = kept.files[0].id;
    for (const u of [`documents/${id}`, `documents/${id}/files/${file}`, 'documents', 'search?q=garage', 'deadlines', 'summary']) expect((await b.get(`/api/workspaces/${wid}/${u}`)).status).toBe(404);
  });

  it('saves nothing for a workspace nobody can open any more', async () => {
    const id = (await c.upload(wid, [{ name: 'n.txt', data: Buffer.from('Copper Kettle Cafe\nReceipt Number: CK-1177\nTotal: $18.20\nPaid in full by card.') }])).data.documents[0].id;
    during = async () => { await s.ctx.db.query('DELETE FROM workspace_members WHERE workspace_id=$1', [wid]); };
    await processDocument(s.ctx, id);
    expect((await s.ctx.db.query('SELECT 1 FROM document_pages WHERE document_id=$1', [id])).rows).toHaveLength(0);
    await s.ctx.db.query('INSERT INTO workspace_members (workspace_id,user_id,role) VALUES ($1,$2,$3)', [wid, uid, 'owner']);
  });
});
