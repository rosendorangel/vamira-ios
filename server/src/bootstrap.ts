import path from 'node:path';
import { loadConfig, type Config } from './config.js';
import { openDb } from './db/index.js';
import { LocalEncryptedStorage } from './storage/index.js';
import { makeProvider, type AiProvider } from './ai/providers.js';
import { makeEmbedder } from './ai/embeddings.js';
import { AuthService } from './auth/service.js';
import type { AppContext } from './context.js';

export async function createContext(overrides: Partial<Config> = {}, opts: { inMemoryDb?: boolean; ai?: AiProvider } = {}): Promise<AppContext> {
  const cfg = loadConfig(overrides);
  const db = await openDb({ databaseUrl: cfg.databaseUrl, dataDir: cfg.dataDir, inMemory: opts.inMemoryDb });
  return {
    cfg, db,
    storage: new LocalEncryptedStorage(path.join(cfg.dataDir, 'objects'), cfg.masterKey),
    ai: opts.ai ?? makeProvider(cfg),
    embedder: makeEmbedder(cfg),
    auth: new AuthService(db, cfg.masterKey),
  };
}
