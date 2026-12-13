# Vamira launch status

_Last updated: 2026-12-13 (session 1). Read this first when resuming._

## Where things are

| Item | Value |
|---|---|
| Base | `main` at `7f993c7` (PR 5, Sorting room design) |
| Working branch | `claude/project-thread-5cmpnb` (PR opened from this branch) |
| Live site | https://vamira.app (GitHub Pages from `site/`, deploys on push to `main` via `.github/workflows/pages.yml`) |
| App | Not deployed anywhere. Runs locally only (Docker or `npm run dev`). |
| AI | Gemini 3.5 Flash-Lite default, 3.8 Flash fallback. Free tier, synthetic documents only. |

**Auto-deploy warning:** merging anything that touches `site/` into `main` publishes the website. This PR does not touch `site/`.

## Release verdicts

| Milestone | Verdict | Strongest evidence | What blocks it |
|---|---|---|---|
| Local demonstration | **Conditional go** (owner and synthetic documents only) | Reference scenario 24/25 live with Gemini (`evidence/reference-live-after.json`); 54/54 automated tests | VAM-007 blurry digits; app runs only on a dev machine |
| Private beta | **No-go** | | Early-access route goes nowhere (VAM-001), no hosted build, Gemini free tier forbids real documents (VAM-003), no feedback channel, no restore rehearsal |
| Production / public | **No-go** | | All of the above plus privacy policy, terms, monitoring, backups |

## Completed this session

1. Baseline recorded: typecheck clean, 48/48 tests, web and server builds pass on `7f993c7`.
2. Built the launch reference scenario (25 checks) as a reusable harness: `server/test/reference/scenario.ts`. Offline run in CI (`server/test/reference.test.ts`), live run with `npm run scenario:live --workspace server`.
3. Live baseline with Gemini: **18/24**. Failures: an ambiguous `04/05/2027` was filed automatically, became a live reminder and a calendar event; no way to correct a date; corrections lost on Reprocess.
4. Shipped VAM-002 "Unclear dates need confirmation" (details in `implementation-log.md`). Live after: **24/25**.
5. Fixed phone layout defects found while inspecting: Home overflowed horizontally at 390 px; the document viewer pinned over the details on phones; Tasks rows truncated titles at 320 px.
6. First competitor scan and decision brief (`decision-brief.md`, `evidence-register.md`).

## Pending owner decisions (only Ro can do these)

1. **VAM-001: choose the inbox for hello@vamira.app.** The site's only call to action ("Request early access") opens an email to this address, and Cloudflare Email Routing has no destination yet, so every request is lost today. One step: tell Claude which inbox, then click Cloudflare's verification email.
2. **VAM-003: Gemini billing** (about $1 a month at current volumes) before any real document. Needs your approval; costs money.
3. Review and merge the session-1 PR.

## Reproduce

```bash
npm ci
npm run typecheck && npm test && npm run build
# Reference scenario, offline engine (CI): part of npm test
# Reference scenario, live Gemini, synthetic documents only:
GEMINI_API_KEY=... npm run scenario:live --workspace server
#   in the Claude sandbox: GEMINI_API_KEY=placeholder NODE_USE_ENV_PROXY=1 (key is proxy-injected)
#   add REPORT_PATH=../docs/launch/evidence/<name>.json to save a report
```

## Next executable task

VAM-004 "Workspace-scoped calendar feeds" or VAM-007 mitigation (show the source crop next to every extracted amount and date, and flag amounts on low-quality photos). Then the first expert walkthrough of capture on a real phone (needs Ro's iPhone: Tailscale + Home Screen app).
