import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import { bodyLimit } from 'hono/body-limit';
import { ZodError } from 'zod';
import type { AppContext } from './context.js';
import type { Env } from './routes/helpers.js';
import { authRoutes, SESSION_COOKIE } from './routes/auth.js';
import { workspaceRoutes } from './routes/workspace.js';
import { calendarRoutes } from './routes/calendar.js';
import { HttpError } from './lib/util.js';

export function buildApp(ctx: AppContext) {
  const app = new Hono<Env>();
  // Registered first so it has the last word over secureHeaders.
  app.use('/api/health', async (c, next) => { await next(); c.res.headers.set('cross-origin-resource-policy', 'cross-origin'); });
  app.use('*', secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], imgSrc: ["'self'", 'blob:', 'data:'], frameSrc: ["'self'", 'blob:'], objectSrc: ["'self'", 'blob:'],
      styleSrc: ["'self'", "'unsafe-inline'"], scriptSrc: ["'self'"], connectSrc: ["'self'"], frameAncestors: ["'self'"], mediaSrc: ["'self'", 'blob:'],
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: 'no-referrer',
  }));
  app.use('/api/*', async (c, next) => {
    c.set('ctx', ctx);
    // CSRF: state-changing requests must carry a custom header, which browsers will not attach cross-site without CORS approval.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.req.header('x-vamira-csrf') !== '1') {
      return c.json({ error: 'Missing CSRF header' }, 403);
    }
    const u = await ctx.auth.resolve(getCookie(c, SESSION_COOKIE));
    if (u) c.set('user', u);
    await next();
  });
  app.use('/api/workspaces/:wid/documents', bodyLimit({ maxSize: ctx.cfg.maxUploadBytes * 10, onError: (c) => c.json({ error: 'Upload too large' }, 413) }));

  // The iPhone app checks this address from its own origin before opening it. Nothing private is in the answer,
  // and without these two headers the browser hides it and the app says the server can't be reached.
  app.get('/api/health', (c) => { c.header('access-control-allow-origin', '*'); return c.json({ ok: true }); });
  app.get('/api/system', (c) => {
    if (!c.get('user')) return c.json({ error: 'Sign in required' }, 401);
    return c.json({
      ai: { provider: ctx.ai.name, model: ctx.ai.model, external: ctx.ai.external, simulated: ctx.ai.name === 'offline' },
      embeddings: { model: ctx.embedder.model, semantic: !ctx.embedder.model.startsWith('local-hash') },
      ocr: { engine: 'tesseract (local)', languages: ['eng'] },
      storage: { adapter: ctx.storage.name, encryptedAtRest: true },
      database: ctx.db.kind,
      reviewThreshold: ctx.cfg.reviewThreshold,
      redactBeforeExternalAi: ctx.cfg.redactBeforeExternalAi,
    });
  });
  app.route('/api/auth', authRoutes());
  app.route('/api/workspaces', workspaceRoutes());
  app.route('/api/calendar', calendarRoutes());

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status as any);
    if (err instanceof ZodError) return c.json({ error: 'Invalid request', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    if (err instanceof SyntaxError) return c.json({ error: 'Invalid request' }, 400);
    // Values the database refuses (class 22: impossible dates, numbers out of range, NUL characters) are the request's fault.
    const code = String((err as { code?: unknown }).code ?? '');
    if (/^22[0-9A-Z]{3}$/.test(code)) return c.json({ error: "That value can't be saved. Check dates, numbers and special characters." }, 400);
    console.error('[vamira] unhandled', err);
    return c.json({ error: 'Something went wrong' }, 500);
  });
  return app;
}
