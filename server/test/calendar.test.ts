import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setup, client } from './helpers.js';
import { drain } from '../src/jobs/worker.js';
import { shutdownOcr } from '../src/ingest/ocr.js';
import { buildCalendar } from '../src/lib/ical.js';

const WARRANTY = 'ACME WARRANTY SERVICES\nWarranty for refrigerator serial number RF-2209. Warranty expires 2028-06-30.';

describe('calendar feed for deadlines', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  let alice: ReturnType<typeof client>;
  let bob: ReturnType<typeof client>;
  let aws: { personal: string; business: string };
  let bws: { personal: string; business: string };

  beforeAll(async () => {
    env = await setup();
    alice = client(env.app); bob = client(env.app);
    aws = await alice.signup('alice-cal@example.test');
    bws = await bob.signup('bob-cal@example.test');
    await alice.upload(aws.personal, [{ name: 'warranty.txt', data: Buffer.from(WARRANTY) }]);
    await bob.upload(bws.business, [{ name: 'bob.txt', data: Buffer.from('BOB SECRET SUPPLIES\nService contract renewal due 2027-09-01 for account 4417.') }]);
    await drain(env.ctx);
  });
  afterAll(async () => { await shutdownOcr(); await env.ctx.db.close(); });

  const pathOf = (url: string) => new URL(url).pathname;
  const F = () => `/api/calendar/feed?workspace=${aws.personal}`;

  it('serves only the owner\'s open deadlines with reminders', async () => {
    expect((await alice.get(F())).data.enabled).toBe(false);
    const { url } = (await alice.post(F())).data;
    expect(url).toMatch(/\/api\/calendar\/feeds\/[A-Za-z0-9_-]+\.ics$/);
    const anon = client(env.app);
    const r = await anon.get(pathOf(url));
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/text\/calendar/);
    const ics = r.data.toString('utf8');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20280630');
    expect(ics).toContain('TRIGGER:-P7D');
    expect(ics).not.toContain('BOB SECRET');
    expect((await alice.get(F())).data.enabled).toBe(true);
  });

  it('a new link replaces the old one, and turning it off revokes it', async () => {
    const first = (await alice.post(F())).data.url;
    const second = (await alice.post(F())).data.url;
    const anon = client(env.app);
    expect((await anon.get(pathOf(first))).status).toBe(404);
    expect((await anon.get(pathOf(second))).status).toBe(200);
    await alice.del(F());
    expect((await anon.get(pathOf(second))).status).toBe(404);
    expect((await anon.get('/api/calendar/feeds/not-a-real-token-at-all-xx.ics')).status).toBe(404);
  });

  it('keeps each workspace in its own calendar', async () => {
    await alice.upload(aws.business, [{ name: 'lease.txt', data: Buffer.from('HARBOR OFFICE LEASING\nOffice lease renewal due 2027-11-15 for suite 210.') }]);
    await drain(env.ctx);
    const anon = client(env.app);
    const personal = (await anon.get(pathOf((await alice.post(F())).data.url))).data.toString('utf8');
    const business = (await anon.get(pathOf((await alice.post(`/api/calendar/feed?workspace=${aws.business}`)).data.url))).data.toString('utf8');
    expect(personal).toContain('20280630');
    expect(personal).not.toMatch(/HARBOR|20271115/);
    expect(business).toContain('20271115');
    expect(business).not.toContain('20280630');
    expect(personal).toContain('X-WR-CALNAME:Vamira · ');
  });

  it('a legacy all-workspace link keeps working until turned off', async () => {
    const token = 'legacy-token-abcdefghijklmnop';
    const { sha256 } = await import('../src/lib/util.js');
    const me = (await alice.get('/api/auth/me')).data;
    await env.ctx.db.query('INSERT INTO calendar_feeds (user_id, token_hash) VALUES ($1,$2)', [me.user?.id ?? me.id, sha256(token)]);
    expect((await alice.get(F())).data.legacyAllWorkspaces).toBe(true);
    const anon = client(env.app);
    expect((await anon.get(`/api/calendar/feeds/${token}.ics`)).data.toString('utf8')).toContain('20271115');
    await alice.del(`${F()}&legacy=1`);
    expect((await anon.get(`/api/calendar/feeds/${token}.ics`)).status).toBe(404);
  });

  it('requires sign-in to manage the link', async () => {
    expect((await client(env.app).post(F())).status).toBe(401);
    expect((await bob.post(F())).status).toBe(404);
  });

  it('writes valid, folded iCalendar text', () => {
    const ics = buildCalendar('Test', [{ uid: 'a@vamira', date: '2027-01-31', summary: 'Renewal: ' + 'Long title, with; commas '.repeat(6), description: 'Line one\nLine two', alarmsDaysBefore: [1] }]);
    const lines = ics.split('\r\n');
    expect(lines.every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(ics).toContain('DTEND;VALUE=DATE:20270201');
    expect(ics).toContain('Line one\\nLine two');
    expect(ics).toContain('with\; commas');
  });
});
