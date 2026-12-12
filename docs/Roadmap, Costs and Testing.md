# Vamira: Roadmap, Costs, Testing and Deployment

*Author: Rosendo Rangel · Last updated 2026-12-06*

## Roadmap

**Phase 1: MVP (built on branch `vamira-docs-mvp`).** Accounts with two-step verification, personal and business workspaces, multi-page capture and upload, preserved originals and optimised PDF, local OCR, LLM classification with review queue, automatic naming and filing with learned preferences, hybrid search, cited assistant, deadline detection, audit log, AI cost tracking.

**Phase 1.5: make it daily-usable (next 2–4 weeks).**
1. Run with a live Gemini key on synthetic documents and tune prompts and the review threshold against a small labelled set.
2. Deploy to a hosted environment with managed Postgres and HTTPS.
3. ~~Scanned-PDF OCR~~ and ~~HEIC photos~~ (done).
4. ~~Wrap the web app with Capacitor for TestFlight~~ (shell and Codemagic workflow ready; first Mac build pending).

**Phase 2: intelligent automation.** Native capture with edge detection and perspective correction; reminders (email, push, calendar); entity graph (vehicles, properties, people, projects); near-duplicate detection; email-forward import; Google Drive / OneDrive / Dropbox import; natural-language filing rules with approval; financial dashboards and CSV/Excel export; S3-compatible storage adapter; retention policies; version history.

**Phase 3: platform.** Shared workspaces and invitations, advanced automation, QuickBooks / Xero, cross-document analytics, packaged local AI, subscriptions and entitlements, admin console, SSO.

## Cost estimates (verify before budgeting)

AI prices are from Google's Gemini API pricing page as read on 2026-12-06 (standard paid tier, per 1M tokens). Google lists an increase for the Flash models from 2027-01-01.

| Item | Assumption | Gemini 3.8 Flash now ($0.75 in / $3.75 out) | Same model from 2027-01-01 ($1.50 / $7.50) | Gemini 3.5 Flash-Lite ($0.30 / $2.50) |
|---|---|---|---|---|
| Classify one document | ~3,000 input + ~800 output tokens | ≈ $0.005 | ≈ $0.011 | ≈ $0.003 |
| One assistant question | ~4,000 input + ~400 output | ≈ $0.0045 | ≈ $0.009 | ≈ $0.002 |
| Embeddings (gemini-embedding-2, $0.20/1M) | ~3,000 tokens per document | ≈ $0.0006 | same | same |

**Measured live (2026-12-12, 7 synthetic documents):** Flash-Lite filed all 7 correctly, found all 6 deadlines and flagged the prompt-injection notice for review, at about **$0.0014 per document** and **~2 seconds** each. 3.8 Flash with low thinking got the same results at about $0.002 per document but took 5 to 150 seconds during Google's high-demand periods. So Flash-Lite is now the default, and 3.8 Flash is the automatic fallback when Flash-Lite is overloaded.

**Example:** a household filing 100 documents and asking 200 questions a month costs roughly **$1.50 / month** on 3.8 Flash at today's price (about $2.90 after the January increase, about $0.80 on Flash-Lite). Switch models with `GEMINI_MODEL`; Activity shows actual tokens and estimated cost per call.

**Infrastructure (single user to small team):** a small container host ($5–25/month), managed Postgres with pgvector ($0–25/month on starter tiers), and storage at a few cents per GB. OCR runs on the server CPU, so no OCR fees. A realistic starting budget is **$10–50/month** plus AI usage. These are typical market ranges, not quotes.

## Testing strategy

| Layer | What | Where |
|---|---|---|
| Unit | Injection and PII detection, redaction, grounding validation, naming, magic-byte detection, encryption, date parsing, chunking | `server/test/unit.test.ts` |
| End-to-end (API) | Multi-page capture → original preserved → OCR → classification → fields with page → deadline → search → cited answer → abstention → correction → learned preference | `server/test/e2e.test.ts` |
| Isolation | Cross-workspace and cross-user access on every route, search and chat leakage | `server/test/isolation.test.ts` |
| Prompt injection | Standard engine and a deliberately compromised model | `server/test/injection.test.ts` |
| Recovery | Transient failure retry, max attempts → failed → reprocess, double-click reprocess, stale job recovery, idempotent re-upload | `server/test/recovery.test.ts` |
| Auth | Sign-up workspaces, weak passwords, CSRF, hashed secrets, TOTP enforcement, lockout | `server/test/auth.test.ts` |
| Browser | Real headless Chrome: register → scan two pages → processed and filed → correct category → ask about the document → citation | run manually during this build; automate with Playwright in CI next |

Run: `npm test` (45 tests, about 25 seconds, no network or API keys needed). All test documents are synthetic.

**Next:** a labelled evaluation set (50–100 synthetic documents) that measures category accuracy, field precision and citation correctness per model, run before changing prompts or models.

## Deployment

1. Build the image: `docker build -t vamira .` (multi-stage; builds the web app and runs the API, which serves the web build).
2. Provide Postgres with pgvector (`DATABASE_URL`), a persistent volume for `VAMIRA_DATA_DIR`, `VAMIRA_MASTER_KEY` (`openssl rand -base64 32`), `GEMINI_API_KEY`, `NODE_ENV=production`.
3. Put it behind HTTPS (the platform's TLS or a reverse proxy).
4. `docker compose up` runs the same thing locally with a pgvector Postgres container.

Back up both the database and the object volume; **losing `VAMIRA_MASTER_KEY` makes stored files unreadable**, so keep it in a secrets manager.
