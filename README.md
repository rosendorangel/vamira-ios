# Vamira

Vamira is an AI-native document manager. Snap or upload a document. Vamira keeps the original, reads it with OCR, classifies it, names and files it, picks out key dates, and lets you ask questions that are answered **only from your documents, with citations**. Personal and business workspaces are fully isolated.

This branch (`vamira-docs-mvp`) is the Phase 1 MVP. The previous Vamira travel-itinerary app is preserved unchanged in [`legacy/itinerary-app`](legacy/itinerary-app).

![Home](docs/screenshots/Home.png)

## Website

The marketing site for **vamira.app** lives in [`site/`](site) (plain HTML, CSS and JS, no build step). It deploys to GitHub Pages from `main` through `.github/workflows/pages.yml`. Preview it locally with `cd site && python3 -m http.server`. The design is recorded in [DESIGN.md](DESIGN.md).

## Quick start (local, no accounts or keys needed)

Requires Node 22+.

```bash
npm install
npm run seed     # optional: demo account with 7 synthetic documents
npm run dev      # API on :8787, web app on :5173
```

Open http://localhost:5173 and sign in with `demo@vamira.local` / `vamira-demo-2026`, or create your own account.

Local runs use an embedded Postgres (PGlite with pgvector) and encrypted file storage under `./.data`. Nothing needs to be installed beyond Node.

### Turn on real AI (Gemini)

Without an API key, Vamira runs a **simulated** rule-based engine so everything works offline. To use Gemini:

```bash
cp .env.example .env
# then set GEMINI_API_KEY=... in .env (server side only, never in the web app)
```

Gemini 3.5 Flash-Lite is the default model, with 3.8 Flash as the fallback. Claude, OpenAI and any OpenAI-compatible endpoint (for example Ollama) can be selected with `AI_PROVIDER`. See [Roadmap, Costs and Testing](docs/Roadmap,%20Costs%20and%20Testing.md) for cost estimates.

## What is real, simulated and planned

| Area | Status | Notes |
|---|---|---|
| Accounts, sessions, TOTP two-step, login lockout | **Real** | scrypt passwords, httpOnly cookies, CSRF header |
| Personal and business workspaces, members and roles | **Real** | Every query is workspace-scoped; outsiders get 404 |
| Multi-page capture (camera or upload), drag and drop, page reorder | **Real** | Pages combine into one PDF |
| Original preserved, encrypted at rest | **Real** | AES-256-GCM per object, SHA-256 duplicate detection |
| Scan enhancement (rotate, trim, contrast, sharpen) | **Real** | No automatic perspective correction yet |
| OCR for images | **Real** | tesseract.js, English, runs locally |
| Text from PDF, DOCX, XLSX, TXT, including scanned PDFs | **Real** | Pages without a text layer are rendered and OCR'd locally (first 60 pages) |
| Classification, fields, dates, naming and filing | **Real with Gemini / Claude / OpenAI**, **Simulated offline** | Gemini has been run live on made-up documents only. Claude and OpenAI have not been run against real keys |
| Review queue for low confidence or suspicious documents | **Real** | Threshold `REVIEW_CONFIDENCE_THRESHOLD` |
| Learning from corrections | **Real (simple)** | Issuer-to-category preferences per workspace |
| Hybrid search (keywords + meaning) | **Real** | Postgres full text + pgvector. The offline embedder is lexical only |
| Ask questions with citations | **Real with an AI provider**, **Simulated offline** | Answers abstain when the documents don't support them |
| Deadlines and expiry detection | **Real** | Shown on Home and Tasks |
| Deadline reminders in your calendar | **Real** | Private iCalendar feed (Settings), reminders 7 days and 1 day before |
| Recoverable processing (retries, crash recovery, reprocess) | **Real** | Postgres job queue |
| Prompt-injection defences and sensitive-data redaction | **Real** | See [Security and Privacy](docs/Security%20and%20Privacy.md) |
| Same invoice number with a different total | **Real** | Held for review with both totals shown. Vamira never picks one |
| Export a workspace, trash and restore | **Real** | |
| Financial insights and dashboards | **Planned (Phase 2)** | Placeholder page |
| Reminders by email or push | **Planned (Phase 2)** | Calendar reminders already work |
| Email-in, Drive/Dropbox import, sharing links | **Planned (Phase 2–3)** | |
| iPhone app (TestFlight) | **Ready to build** | Capacitor 9 shell in `ios-app/`, Codemagic workflow in `codemagic.yaml`; see [iPhone app](docs/iPhone%20app.md). Not yet built on a Mac |

## Environment variables

All variables are listed with comments in [`.env.example`](.env.example). The important ones:

| Variable | Purpose |
|---|---|
| `VAMIRA_MASTER_KEY` | 32 random bytes, base64 (`openssl rand -base64 32`). **Required in production.** Losing it makes stored documents unreadable. Locally, and in `docker compose` (`VAMIRA_AUTO_MASTER_KEY=true`), a key is generated once and kept in the data folder. |
| `DATABASE_URL` | Postgres 15+ with pgvector. Leave empty for embedded PGlite. |
| `VAMIRA_DATA_DIR` | Where encrypted document files are stored. |
| `AI_PROVIDER` | `gemini`, `anthropic`, `openai`, `openai-compatible` or `offline`. Defaults to Gemini when `GEMINI_API_KEY` is set. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini key and model (default `gemini-3.5-flash-lite`). |
| `GEMINI_FALLBACK_MODEL` | Used when the main model is overloaded (default `gemini-3.8-flash`). |
| `GEMINI_THINKING_LEVEL` | `low` (default), `medium`, `high`, or `default` to leave it to Google. |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL` | Alternative providers. |
| `EMBEDDINGS_PROVIDER` | `gemini`, `openai` or `local-hash`. |
| `REDACT_BEFORE_EXTERNAL_AI` | Masks SSNs, card and account numbers before text leaves the server (default `true`). |
| `COOKIE_SECURE` | Set `true` behind HTTPS (default in production). |

Each workspace also has an "Allow external AI" switch. When it is off, that workspace never sends text to an AI provider.

## Testing

```bash
npm test           # 45 tests: end-to-end flow, workspace isolation, extraction, search, recovery, auth, prompt injection
npm run typecheck
```

Tests use only synthetic documents and the offline engine, so they need no keys or network.

## Deployment

Vamira is one Node service (API, background worker and web app on one origin) plus Postgres with pgvector.

**On your own computer (free, for testing):** install Docker Desktop, then run `docker compose up -d --build` and open http://localhost:8787. An encryption key is generated on first start. Phone access over HTTPS works through Tailscale. Full steps: [Run on my computer](docs/Run%20on%20my%20computer.md).

**Hosted (recommended): Render.** The included [`render.yaml`](render.yaml) Blueprint creates the service, a 5 GB document disk and Postgres with pgvector for about $16 a month. Follow [Deploy on Render](docs/Deploy%20on%20Render.md).

Any other container host works the same way: deploy the `Dockerfile`, attach Postgres with the `vector` extension, mount a persistent volume at `/data`, and set the variables above as secrets.

## Known limitations

- OCR is English only.
- No automatic perspective correction for photos taken at an angle.
- Offline mode uses a rule-based classifier and lexical search. It is useful for development and demos, not as a replacement for a real model.
- The live Gemini, Claude and OpenAI paths have not yet been exercised with real keys.
- Document files live on a local volume. Object storage (S3 or similar) is planned.

## Documentation

- [Product Requirements](docs/Product%20Requirements.md): users, competitive positioning, prioritisation, journeys, information architecture, acceptance criteria
- [Architecture](docs/Architecture.md): stack decision, system diagram, pipeline, data model, API
- [Security and Privacy](docs/Security%20and%20Privacy.md): threat model, controls, prompt-injection defences
- [Design System](docs/Design%20System.md): tokens, typography, components, accessibility
- [Roadmap, Costs and Testing](docs/Roadmap,%20Costs%20and%20Testing.md): phases, AI cost estimates, test strategy, deployment
- [Run on my computer](docs/Run%20on%20my%20computer.md): free local setup with Docker Desktop, phone access via Tailscale
- [iPhone app](docs/iPhone%20app.md): TestFlight build with Codemagic
- [Deploy on Render](docs/Deploy%20on%20Render.md): step-by-step hosting setup and monthly cost

## Project layout

```
server/   Hono API, job worker, AI adapters, search, tests
web/      React + Vite app (mobile-first)
docs/     Planning documents and screenshots
legacy/   The previous Vamira itinerary app, kept for reference
```
