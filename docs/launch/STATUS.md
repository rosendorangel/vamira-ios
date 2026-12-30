# Vamira launch status

_Last updated: 2026-12-30 (session 5). Read this first when resuming._

## Session 5, 2026-12-30: iPhone app

The connection check in the iPhone app was blocked by the server's own security header, so the installed build most likely can't connect until the server is updated. Fixed, with a clear screen when the computer can't be reached, screens that refresh on return, and calendar and authenticator links that open their apps. See `implementation-log.md`. Open iPhone items: the rest of VAM-031 and VAM-033.

**Needs a new TestFlight build:** the "Can't reach your Vamira" screen and pinch to zoom. Everything else arrives with a server update.

**Scan and PDFs, same day.** Unsent pages survive closing the app, one page can be checked and retaken, whole PDFs can be read and shared, and text no longer slides under the clock. 109 of 109 server tests. Not built into the running app, and not tried on a real iPhone.

## Stress test, 2026-12-29

Made-up data only. 100 uploads at once, 5,001 documents, damaged and oversized files, a server killed mid-read, expired sign-in, lost connection, fast swiping and very long names. What broke was fixed; see `implementation-log.md`. 103 of 103 server tests.

## Session 4, 2026-12-29: folder shelf, Inbox and field review

Ro approved the design on 2026-12-29. It was built in a folder without Git and first committed on branch `claude/project-thread-p3kwcj`, together with the finger slide and VAM-026. Merged as PR 17 and published the same day. The newer pictures and recordings (`captures/folders/`, `captures/addendum 01/`) stay on Ro's PC.

| Area | What changed |
|---|---|
| Website | Interactive folder shelf as the first screen, leading into the checked answer |
| App library | Folder shelf, index, files and original page together; returns to the same place |
| Inbox | New screen for everything waiting on a decision, with the reason |
| Field review | Correct one value in place; each value says how it is known; "Check original" when the words can't be found |
| Design addendum 01 | Deep blue open folder and cover lift on the website; gliding workspace switch; upload, read, review and file as separate steps on Scan |
| Finger slide | The workspace indicator follows a finger or mouse and switches on release |
| Scan | Pages not uploaded wait in their workspace (VAM-026) |
| Server | Revised invoices held for review; corrections survive a re-read, even one already running; removed members' readings discarded; real counts beyond 200 documents |

Checks: 97 of 97 server tests, type checks and web build passed. Browser results are in `docs/redesign/QA results.md`. Release verdicts below are unchanged: this work removes none of the blockers.

## Where things are

| Item | Value |
|---|---|
| Base | `main` at `c832965` (PR 11, external AI fix). PRs 1 to 11 are all merged |
| Working branch | `claude/project-thread-ybhb10` (session 3 PR) |
| Live site | https://vamira.app (GitHub Pages from `site/`, deploys on push to `main` via `.github/workflows/pages.yml`) |
| App | Not deployed anywhere. Runs locally only (Docker or `npm run dev`). |
| AI | Gemini 3.5 Flash-Lite default, 3.8 Flash fallback. Free tier, synthetic documents only. |

**Auto-deploy warning:** merging anything that touches `site/` into `main` publishes the website. The session 3 PR does not touch `site/`.

## Release verdicts

| Milestone | Verdict | Strongest evidence | What blocks it |
|---|---|---|---|
| Local demonstration | **Conditional go** (owner and synthetic documents only) | Reference scenario 28/28 live with Gemini (`evidence/reference-live-session2.json`); 70/70 automated tests | App runs only on a dev machine; blur threshold calibrated on synthetic photos only |
| Private beta | **No-go** | | No hosted build, Gemini free tier forbids real documents (VAM-003), no privacy policy or terms for testers, no restore rehearsal on the host |
| Production / public | **No-go** | | All of the above plus monitoring, scheduled backups |

## Completed this session

1. Baseline recorded: typecheck clean, 48/48 tests, web and server builds pass on `7f993c7`.
2. Built the launch reference scenario (25 checks) as a reusable harness: `server/test/reference/scenario.ts`. Offline run in CI (`server/test/reference.test.ts`), live run with `npm run scenario:live --workspace server`.
3. Live baseline with Gemini: **18/24**. Failures: an ambiguous `04/05/2027` was filed automatically, became a live reminder and a calendar event; no way to correct a date; corrections lost on Reprocess.
4. Shipped VAM-002 "Unclear dates need confirmation" (details in `implementation-log.md`). Live after: **24/25**.
5. Fixed phone layout defects found while inspecting: Home overflowed horizontally at 390 px; the document viewer pinned over the details on phones; Tasks rows truncated titles at 320 px.
6. First competitor scan and decision brief (`decision-brief.md`, `evidence-register.md`).

## Completed in session 2

1. VAM-001 closed by Ro: hello@vamira.app forwards to Ro's inbox (Cloudflare rule active).
2. VAM-007 mitigated: photo sharpness measured per page; blurry pages go to review, amounts and dates show "Blurry photo, check the image", their deadlines are unconfirmed, and answers say the number came from a blurry photo.
3. VAM-004 done: one calendar feed per workspace; old combined links keep working until turned off in Settings.
4. VAM-008 mitigated: summary warns when it may repeat a misread number or an unconfirmed date.
5. Six-task competitor comparison (`competitor-comparison.md`): BuroBrain is the direct, live rival; Clerkly is waitlist-only.

## Completed in session 3

1. Merged PR 9 (Ro's design edits) after re-running the tests and build.
2. VAM-013: one-file encrypted backup and restore, rehearsed between two real Postgres databases.
3. VAM-014: "Email feedback" in Settings (PR 10, merged).
4. VAM-015: the external AI switch and number masking now cover search indexing, questions and chat history.
5. VAM-016: people can delete their account and everything in it from Settings.
6. Privacy policy and beta terms drafted, waiting on Ro's review.

## Pending owner decisions (only Ro can do these)

1. **VAM-003: Gemini billing** (about $1 a month at current volumes) before any real document. Needs your approval; costs money.
2. **VAM-006: budget for a hosted beta** (Railway, about $5 to $8 a month at the 2026-12-07 comparison; re-check the price first).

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

Links to the privacy policy and terms at sign-up once Ro approves the draft, then VAM-010 (grow the labeled corpus to 30 documents / 50 questions with a held-out set). Then hands-on BuroBrain comparison and blur calibration on real phone photos, both of which need a phone (VAM-011).
