import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';

export type AiProviderName = 'offline' | 'anthropic' | 'openai' | 'gemini' | 'openai-compatible';

export interface Config {
  port: number;
  dataDir: string;
  databaseUrl?: string;
  masterKey: Buffer;
  aiProvider: AiProviderName;
  anthropicApiKey?: string;
  anthropicModel: string;
  openaiApiKey?: string;
  openaiModel: string;
  openaiBaseUrl: string;
  geminiApiKey?: string;
  geminiModel: string;
  geminiFallbackModel: string;
  geminiThinkingLevel: string;
  embeddingsProvider: 'local-hash' | 'openai' | 'gemini';
  reviewThreshold: number;
  redactBeforeExternalAi: boolean;
  cookieSecure: boolean;
  maxUploadBytes: number;
  corsOrigin?: string;
  webDist?: string;
}

function loadMasterKey(dataDir: string): Buffer {
  const env = process.env.VAMIRA_MASTER_KEY;
  if (env) {
    const key = Buffer.from(env, 'base64');
    if (key.length !== 32) throw new Error('VAMIRA_MASTER_KEY must be 32 bytes, base64-encoded');
    return key;
  }
  const autoKey = process.env.VAMIRA_AUTO_MASTER_KEY === 'true';
  if (process.env.NODE_ENV === 'production' && !autoKey) {
    throw new Error('VAMIRA_MASTER_KEY is required in production (or set VAMIRA_AUTO_MASTER_KEY=true for a self-hosted test install)');
  }
  // Local / self-hosted convenience: generate a key once and keep it in the data folder.
  // Hosted deployments should set VAMIRA_MASTER_KEY from a secret store instead.
  fs.mkdirSync(dataDir, { recursive: true });
  const legacy = path.join(dataDir, 'dev-master.key');
  const keyFile = fs.existsSync(legacy) ? legacy : path.join(dataDir, 'master.key');
  if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'base64');
}

export function loadConfig(overrides: Partial<Config> = {}): Config {
  const dataDir = overrides.dataDir ?? path.resolve(process.env.VAMIRA_DATA_DIR || path.join(process.cwd(), '.data'));
  const provider = (process.env.AI_PROVIDER || (process.env.GEMINI_API_KEY ? 'gemini' : 'offline')) as AiProviderName;
  const cfg: Config = {
    port: Number(process.env.PORT || 8787),
    dataDir,
    databaseUrl: process.env.DATABASE_URL || undefined,
    masterKey: overrides.masterKey ?? loadMasterKey(dataDir),
    aiProvider: provider,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5',
    openaiApiKey: process.env.OPENAI_API_KEY,
    openaiModel: process.env.OPENAI_MODEL || '',
    openaiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    geminiApiKey: process.env.GEMINI_API_KEY,
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.8-flash',
    geminiThinkingLevel: process.env.GEMINI_THINKING_LEVEL || 'low',
    embeddingsProvider: (process.env.EMBEDDINGS_PROVIDER || (process.env.GEMINI_API_KEY ? 'gemini' : 'local-hash')) as Config['embeddingsProvider'],
    reviewThreshold: Number(process.env.REVIEW_CONFIDENCE_THRESHOLD || 0.75),
    redactBeforeExternalAi: (process.env.REDACT_BEFORE_EXTERNAL_AI || 'true') !== 'false',
    cookieSecure: (process.env.COOKIE_SECURE || (process.env.NODE_ENV === 'production' ? 'true' : 'false')) === 'true',
    maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 25) * 1024 * 1024,
    corsOrigin: process.env.CORS_ORIGIN,
    webDist: process.env.WEB_DIST,
    ...overrides,
  };
  return cfg;
}
