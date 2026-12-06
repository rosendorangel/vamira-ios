import type { Config } from './config.js';
import type { Db } from './db/index.js';
import type { ObjectStorage } from './storage/index.js';
import type { AiProvider } from './ai/providers.js';
import type { Embedder } from './ai/embeddings.js';
import type { AuthService } from './auth/service.js';

export interface AppContext {
  cfg: Config;
  db: Db;
  storage: ObjectStorage;
  ai: AiProvider;
  embedder: Embedder;
  auth: AuthService;
}
