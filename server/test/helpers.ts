import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createContext } from '../src/bootstrap.js';
import { buildApp } from '../src/app.js';
import type { AiProvider } from '../src/ai/providers.js';
import type { Config } from '../src/config.js';

export async function setup(opts: { ai?: AiProvider; cfg?: Partial<Config> } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vamira-test-'));
  const ctx = await createContext({ dataDir, masterKey: crypto.randomBytes(32), aiProvider: 'offline', embeddingsProvider: 'local-hash', ...opts.cfg }, { inMemoryDb: true, ai: opts.ai });
  const app = buildApp(ctx);
  return { ctx, app, dataDir };
}

/** Minimal cookie-jar client around app.request(). */
export function client(app: ReturnType<typeof buildApp>) {
  let cookie = '';
  async function req(method: string, url: string, body?: unknown, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = { 'x-vamira-csrf': '1', ...extra };
    if (cookie) headers.cookie = cookie;
    let payload: any;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) { payload = JSON.stringify(body); headers['content-type'] = 'application/json'; }
    const res = await app.request(url, { method, headers, body: payload });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const ct = res.headers.get('content-type') ?? '';
    const data = ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data: data as any, headers: res.headers };
  }
  return {
    req,
    get: (u: string) => req('GET', u),
    post: (u: string, b?: unknown) => req('POST', u, b ?? {}),
    patch: (u: string, b: unknown) => req('PATCH', u, b),
    del: (u: string, b?: unknown) => req('DELETE', u, b),
    async signup(email: string) {
      const r = await req('POST', '/api/auth/register', { email, password: 'correct horse battery', name: email.split('@')[0] });
      if (r.status !== 200) throw new Error(JSON.stringify(r.data));
      const me = await req('GET', '/api/auth/me');
      const personal = me.data.workspaces.find((w: any) => w.kind === 'personal');
      const business = me.data.workspaces.find((w: any) => w.kind === 'business');
      return { me: me.data, personal: personal.id as string, business: business.id as string };
    },
    async upload(wid: string, files: { name: string; data: Buffer; type?: string }[], combine = false) {
      const fd = new FormData();
      for (const f of files) fd.append('files', new Blob([new Uint8Array(f.data)], { type: f.type ?? 'application/octet-stream' }), f.name);
      if (combine) fd.append('combine', 'true');
      return req('POST', `/api/workspaces/${wid}/documents`, fd);
    },
  };
}
