import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { setup, client } from './helpers.js';

describe('the check the iPhone app makes before it connects', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => { env = await setup(); });
  afterAll(async () => { await env.ctx.db.close(); });

  it('can be read from the app, and nothing else can', async () => {
    const c = client(env.app);
    const health = await c.get('/api/health');
    expect(health.data).toEqual({ ok: true });
    expect(health.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    expect(health.headers.get('access-control-allow-origin')).toBe('*');
    const me = await c.get('/api/auth/me');
    expect(me.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(me.headers.get('access-control-allow-origin')).toBeNull();
  });
});
