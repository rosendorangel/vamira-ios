-- Vamira schema (PostgreSQL 15+ with pgvector). Applied idempotently at startup.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  totp_secret_enc text,
  mfa_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,                 -- sha256 of the opaque session token
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mfa_pending boolean NOT NULL DEFAULT false,
  user_agent text,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS workspaces (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('personal','business')),
  naming_template text NOT NULL DEFAULT '{date}_{issuer}_{type}_{description}',
  allow_external_ai boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','editor','viewer')),
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  slug text NOT NULL,
  name text NOT NULL,
  is_system boolean NOT NULL DEFAULT false,
  UNIQUE (workspace_id, slug)
);

CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('processing','needs_review','filed','failed')),
  title text,
  filename text,
  original_filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL,
  page_count int NOT NULL DEFAULT 1,
  sha256 text NOT NULL,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  doc_type text,
  issuer text,
  doc_date date,
  summary text,
  confidence real,
  review_reasons jsonb NOT NULL DEFAULT '[]',
  flags jsonb NOT NULL DEFAULT '{}',
  ai_provider text,
  ai_model text,
  last_error text,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
-- Same bytes uploaded twice into one workspace resolve to one record (idempotent capture).
CREATE UNIQUE INDEX IF NOT EXISTS documents_ws_sha_live ON documents (workspace_id, sha256) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS documents_ws_status ON documents (workspace_id, status);

CREATE TABLE IF NOT EXISTS document_files (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('original','original_page','derivative_pdf','page_image')),
  page_no int,
  storage_key text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL,
  sha256 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS document_pages (
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  page_no int NOT NULL,
  text text NOT NULL,
  ocr_engine text NOT NULL,
  ocr_confidence real,
  PRIMARY KEY (document_id, page_no)
);

CREATE TABLE IF NOT EXISTS document_fields (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  key text NOT NULL,
  value text NOT NULL,
  value_type text NOT NULL,
  page_no int,
  source text NOT NULL CHECK (source IN ('extracted','inferred','user')),
  confidence real,
  evidence text
);

CREATE TABLE IF NOT EXISTS document_tags (
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  tag text NOT NULL,
  PRIMARY KEY (document_id, tag)
);

CREATE TABLE IF NOT EXISTS chunks (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  page_no int NOT NULL,
  chunk_index int NOT NULL,
  text text NOT NULL,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', text)) STORED,
  embedding vector,
  embedding_model text
);
CREATE INDEX IF NOT EXISTS chunks_ws ON chunks (workspace_id);
CREATE INDEX IF NOT EXISTS chunks_tsv ON chunks USING gin (tsv);

CREATE TABLE IF NOT EXISTS deadlines (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL,
  due_date date NOT NULL,
  description text NOT NULL,
  page_no int,
  source text NOT NULL CHECK (source IN ('extracted','inferred','user')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dismissed'))
);

-- Migration (2026-12-13): dates Vamira could not confirm (ambiguous like 04/05, or inferred) are stored
-- as 'unconfirmed' and stay out of reminders and the calendar until the user confirms or corrects them.
ALTER TABLE deadlines ADD COLUMN IF NOT EXISTS uncertainty text;
-- Migration (2026-12-13, session 2): photo sharpness per page, so blurry photos can be flagged.
ALTER TABLE document_pages ADD COLUMN IF NOT EXISTS sharpness real;
ALTER TABLE deadlines DROP CONSTRAINT IF EXISTS deadlines_status_check;
ALTER TABLE deadlines ADD CONSTRAINT deadlines_status_check CHECK (status IN ('open','done','dismissed','unconfirmed'));

CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  document_id uuid REFERENCES documents(id) ON DELETE CASCADE,
  type text NOT NULL,
  status text NOT NULL CHECK (status IN ('queued','running','succeeded','failed')),
  attempts int NOT NULL DEFAULT 0,
  max_attempts int NOT NULL DEFAULT 3,
  run_after timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- At most one active processing job per document, so retries never fork duplicate work.
CREATE UNIQUE INDEX IF NOT EXISTS jobs_one_active ON jobs (document_id, type) WHERE status IN ('queued','running');

CREATE TABLE IF NOT EXISTS classification_history (
  id uuid PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  actor text NOT NULL,
  user_id uuid,
  changes jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS preferences (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL,
  match_key text NOT NULL,
  value jsonb NOT NULL,
  hits int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, kind, match_key)
);

CREATE TABLE IF NOT EXISTS ai_usage (
  id uuid PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  document_id uuid,
  operation text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  input_tokens int NOT NULL DEFAULT 0,
  output_tokens int NOT NULL DEFAULT 0,
  cost_usd numeric(12,6) NOT NULL DEFAULT 0,
  latency_ms int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id uuid PRIMARY KEY,
  user_id uuid,
  workspace_id uuid,
  action text NOT NULL,
  target_type text,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}',
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_ws ON audit_log (workspace_id, created_at DESC);

-- Private calendar subscription (iCalendar feed of open deadlines). Only a hash of the token is stored.
CREATE TABLE IF NOT EXISTS calendar_feeds (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Migration (2026-12-13, session 2): one calendar feed per workspace, so business deadlines never land in a
-- personal calendar. Legacy rows (workspace_id NULL) keep serving every workspace until replaced or turned off.
ALTER TABLE calendar_feeds ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE calendar_feeds DROP CONSTRAINT IF EXISTS calendar_feeds_pkey;
CREATE UNIQUE INDEX IF NOT EXISTS calendar_feeds_user_ws ON calendar_feeds (user_id, workspace_id);
