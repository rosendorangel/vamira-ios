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
  app.use('/*', serveStatic({ root: rel }));
  app.get('*', serveStatic({ path: path.join(rel, 'index.html') }));
}

const stopWorker = startWorker(ctx);
const server = serve({ fetch: app.fetch, port: ctx.cfg.port }, (i) => {
  console.log(`[vamira] API on http://localhost:${i.port}  ai=${ctx.ai.name}${ctx.ai.name === 'offline' ? ' (SIMULATED rule-based engine)' : `:${ctx.ai.model}`}  embeddings=${ctx.embedder.model}  db=${ctx.db.kind}`);
});

const shutdown = async () => { stopWorker(); server.close(); await shutdownOcr(); await ctx.db.close(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
