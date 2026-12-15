import './env.js';
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createContext } from './bootstrap.js';
import { buildApp } from './app.js';
import { startWorker } from './jobs/worker.js';
import { shutdownOcr } from './ingest/ocr.js';

const ctx = await createContext();
const app = buildApp(ctx);

// Serve the built web app (single origin in production).
const webDist = ctx.cfg.webDist ?? path.resolve(process.cwd(), '../web/dist');
if (fs.existsSync(webDist)) {
  const rel = path.relative(process.cwd(), webDist);
  // Cache rules matter on iPhone: Safari (and home-screen web apps especially) keeps an old
  // index.html for a long time when it has no Cache-Control. After a rebuild that old page
  // points at script files that no longer exist, and the app shows only a blank screen.
  // So the page itself is always re-checked, and only the hashed files under /assets are cached.
  app.use('/*', serveStatic({
    root: rel,
    onFound: (p, c) => {
      c.header('Cache-Control', p.includes(`${path.sep}assets${path.sep}`) || p.includes('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache');
    },
  }));
  // A missing script, style or image must be a real 404, never the app page (which a browser
  // would try to run as a script and fail on, leaving a blank screen).
  app.get('*', (c, next) => {
    if (c.req.path.startsWith('/assets/') || /\.[a-z0-9]{1,8}$/i.test(c.req.path)) return c.text('Not found', 404);
    return next();
  });
  app.get('*', serveStatic({ path: path.join(rel, 'index.html'), onFound: (_p, c) => { c.header('Cache-Control', 'no-cache'); } }));
}

const stopWorker = startWorker(ctx);
const server = serve({ fetch: app.fetch, port: ctx.cfg.port }, (i) => {
  console.log(`[vamira] API on http://localhost:${i.port}  ai=${ctx.ai.name}${ctx.ai.name === 'offline' ? ' (SIMULATED rule-based engine)' : `:${ctx.ai.model}`}  embeddings=${ctx.embedder.model}  db=${ctx.db.kind}`);
});

const shutdown = async () => { stopWorker(); server.close(); await shutdownOcr(); await ctx.db.close(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
