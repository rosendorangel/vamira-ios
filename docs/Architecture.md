# Vamira: Technical Architecture

*Author: Rosendo Rangel · Last updated 2026-12-06*

## 1. Stack decision

| Layer | Choice | Why | Alternatives considered |
|---|---|---|---|
| Web and mobile UI | **React + Vite SPA** (TypeScript), responsive, PWA manifest | A static build can be wrapped with Capacitor, reusing the existing `com.vamira.app` iOS project. One codebase serves desktop and mobile web now. | Next.js (adds a server runtime the API already provides); React Native/Expo (better camera edge detection; planned for the native capture app in Phase 2) |
| API | **Hono on Node 22** (TypeScript) | Small, fast, standards-based (`fetch` Request/Response). Runs on any Node host, containers or serverless. | FastAPI (would split the codebase into two languages for little gain in Phase 1) |
| Database | **PostgreSQL + pgvector**. **PGlite** (embedded WASM Postgres) for local development and tests | Same SQL everywhere. Zero-setup local runs; production points `DATABASE_URL` at managed Postgres. | SQLite + separate vector store (two systems, weaker full-text search) |
| Object storage | **Local disk, AES-256-GCM per object** behind an `ObjectStorage` interface | Encrypted at rest from day one; the adapter boundary is where S3-compatible storage plugs in. | S3 first (needs credentials before anyone can try it) |
| OCR | **Tesseract (tesseract.js), English model bundled** | Runs locally, so page images never leave the server for OCR. | Cloud OCR (better on handwriting; optional later) |
| LLM | **Provider adapter**: Gemini (default), Anthropic Claude, OpenAI, any OpenAI-compatible endpoint (Ollama, vLLM), plus a deterministic offline engine | No vendor lock-in; per-workspace switch to stay fully local. | Single-vendor SDK |
| Embeddings | Gemini `gemini-embedding-2` (default when a Gemini key is set), OpenAI, or a local feature-hashing embedder | Semantic search when a key exists, fully local fallback otherwise. | |
| Jobs | **Postgres-backed queue** (`jobs` table, `FOR UPDATE SKIP LOCKED`) with an in-process worker | No extra infrastructure; durable; idempotent; the worker can move to its own process unchanged. | Redis/BullMQ, cloud queues (later, for scale) |

## 2. System diagram

```mermaid
flowchart LR
  subgraph Client
    W[Web / PWA<br/>React] -->|HTTPS + session cookie<br/>CSRF header| API
    M[iOS wrapper<br/>Capacitor, planned] --> API
  end
  subgraph Server[Vamira server - Node]
    API[Hono API<br/>auth · workspaces · documents · search · chat]
    Q[(jobs table)]
    WK[Worker<br/>process_document]
    API -->|enqueue| Q --> WK
  end
  WK --> IMG[Image enhance<br/>sharp]
  WK --> OCR[OCR<br/>Tesseract local]
  WK --> EXT[Text layer<br/>PDF · DOCX · XLSX · TXT]
  WK --> SAFE[Safety<br/>injection + PII]
  WK --> AI[LLM adapter<br/>Gemini · Claude · OpenAI · local]
  WK --> EMB[Embeddings]
  API --> SRCH[Hybrid search<br/>FTS + pgvector + RRF]
  API --> CHAT[Cited answers]
  CHAT --> SRCH
  CHAT --> AI
  API & WK --> PG[(PostgreSQL<br/>+ pgvector)]
  API & WK --> OBJ[(Encrypted object store)]
```

## 3. Processing pipeline

```mermaid
flowchart TD
  A[Camera / upload] --> B[Validate by magic bytes<br/>size limit]
  B --> C{Same bytes already<br/>in this workspace?}
  C -->|yes| C2[Return existing record]
  C -->|no| D[Encrypt + store originals<br/>create document 'processing'<br/>enqueue job, one transaction]
  D --> E[Worker claims job]
  E --> F[Enhance pages: rotate, auto-crop,<br/>normalise, sharpen]
  F --> G[OCR / text extraction per page]
  G --> H[Injection + sensitive-data screening]
  H --> I[Learned preferences<br/>deterministic, no LLM]
  I --> J[LLM classify → JSON schema<br/>redacted if external]
  J --> K[Grounding validation<br/>extracted vs inferred, dates, category]
  K --> L[Optimised PDF · chunks · embeddings]
  L --> M[One transaction: replace derived rows,<br/>set status filed / needs_review]
  E -.error.-> R[Retry with backoff ×3<br/>then 'failed' + Reprocess]
```

Idempotency: every derived row (pages, fields, tags, chunks, deadlines, derivative file) is deleted and rewritten inside one transaction at the end, and a partial unique index allows at most one queued or running job per document. A crash or retry therefore never duplicates data. Stale `running` jobs are re-queued on start-up.

## 4. Data model

```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ workspace_members : joins
  workspaces ||--o{ workspace_members : has
  workspaces ||--o{ categories : defines
  workspaces ||--o{ documents : contains
  workspaces ||--o{ preferences : learns
  documents ||--o{ document_files : "originals + derivative"
  documents ||--o{ document_pages : "text per page"
  documents ||--o{ document_fields : "extracted / inferred / user"
  documents ||--o{ document_tags : tagged
  documents ||--o{ chunks : "search index (tsvector + vector)"
  documents ||--o{ deadlines : obligations
  documents ||--o{ classification_history : audit
  documents ||--o{ jobs : processing
  workspaces ||--o{ ai_usage : "tokens, cost, latency"
  workspaces ||--o{ audit_log : events
```

Full DDL: `server/src/db/schema.sql`. Notable choices:

- `documents (workspace_id, sha256)` is unique for live rows, which makes capture idempotent.
- `chunks.workspace_id` is denormalised so retrieval filters by workspace before ranking.
- `document_fields.source` is `extracted | inferred | user`, the basis of the "never fabricate" UI.
- Categories are per workspace, nestable through `parent_id`. Virtual collections use tags in Phase 1; saved smart collections are Phase 2.
- `workspace_members.role` (owner, editor, viewer) is enforced on every route, ready for collaboration.

## 5. API (summary)

All routes are under `/api`, JSON, cookie session. Mutating requests need the header `x-vamira-csrf: 1`. Workspace routes return 404 to non-members.

| Method & path | Purpose |
|---|---|
| `POST /auth/register` · `POST /auth/login` · `POST /auth/logout` · `GET /auth/me` | Account and session |
| `POST /auth/mfa/enroll` · `POST /auth/mfa/confirm` · `POST /auth/mfa/verify` · `GET /auth/sessions` | TOTP two-step verification, sessions |
| `GET /system` | Active AI provider and model, embeddings, OCR, storage (never keys) |
| `GET /workspaces` · `POST /workspaces` · `PATCH /workspaces/:wid` | List, create, rename, naming rule, external-AI switch |
| `GET /workspaces/:wid/summary` | Home dashboard data |
| `GET·POST /workspaces/:wid/categories` | Categories, custom and nested |
| `GET /workspaces/:wid/documents?status&category&tag&sort&order&trash` | Library |
| `POST /workspaces/:wid/documents` (multipart `files[]`, `combine=true`) | Capture or upload; 202 with ids and `duplicate` flag |
| `GET /workspaces/:wid/documents/:id` | Detail: files, pages, fields, deadlines, history, related, duplicates, job |
| `GET /workspaces/:wid/documents/:id/files/:fileId[?download=1]` | Decrypted original or optimised PDF |
| `PATCH /workspaces/:wid/documents/:id` | Correct metadata; records history and learns preferences |
| `POST …/approve` · `POST …/reprocess` · `POST …/restore` | Review, recovery, restore |
| `DELETE …/documents/:id` · `DELETE …?permanent=1` with `{"confirm":"DELETE"}` | Trash, permanent deletion |
| `GET /workspaces/:wid/search?q&category&from&to` | Hybrid search, one hit per document with page |
| `POST /workspaces/:wid/chat` `{question, documentId?, history?}` | Cited answer: `{answer, citations[{id, documentId, title, page, snippet}], insufficientEvidence, simulated}` |
| `GET /workspaces/:wid/deadlines` · `PATCH …/deadlines/:id` | Tasks |
| `GET /workspaces/:wid/activity` · `GET·DELETE …/preferences` · `GET …/export` | Audit, AI usage, learned preferences, JSON export |

## 6. AI integration details

- **Structured output.** Classification and answers use JSON schemas generated from Zod (`server/src/ai/schema.ts`). Gemini uses `generationConfig.responseFormat` and falls back to the legacy `responseMimeType`/`responseJsonSchema` shape; Claude uses `messages.parse` with `zodOutputFormat`; OpenAI uses `response_format: json_schema`.
- **Avoiding unnecessary calls.** Learned issuer → category preferences are applied deterministically; identical uploads short-circuit; OCR and text extraction are local; workspaces can disable external AI.
- **Metering.** Every call records provider, model, tokens, latency and estimated cost (`ai_usage`), shown in Activity with the share of classifications accepted without correction.
- **Refusals.** A provider refusal falls back to the local engine and the document goes to review; network and 5xx errors retry through the job queue.

## 7. Key limitations (Phase 1)

- Scanned PDFs: pages without a text layer are rendered (pdf.js + @napi-rs/canvas) and OCR'd locally, up to 60 pages per document; pages beyond that are flagged for review.
- HEIC (iPhone) photos are decoded with libheif (WASM) because the prebuilt libvips lacks HEVC; originals are kept as uploaded.
- Edge detection with perspective correction is not automatic yet; auto-rotate, border trim and contrast flattening are.
- English OCR model only. Additional languages are a configuration change.
- The local embedder is lexical, not semantic. Set a Gemini key for semantic search.
- The real Gemini, Claude and OpenAI paths are implemented against current docs but were **not exercised with live keys** in this build; automated tests use the offline engine and stub models.
