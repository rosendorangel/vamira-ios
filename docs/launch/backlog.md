# Prioritized backlog

Severity: S1 blocks safe use or launch, S2 harms a core task, S3 friction. Status as of 2026-12-28. Correctness, privacy and data-loss items are ranked above scored work.

| ID | Item | Evidence | Who it affects | Sev | Effort | Owner role | Acceptance test | Status |
|---|---|---|---|---|---|---|---|---|
| VAM-001 | Early-access requests go nowhere: the site's only CTA mails hello@vamira.app, which has no forwarding destination | `site/main.js:168`; Cloudflare Email Routing has no rule (project notes 2026-12-12) | Every prospective user | S1 | 5 min for Ro | Owner | A test email to hello@vamira.app arrives in Ro's inbox | **Done (Ro, session 2)** |
| VAM-002 | Ambiguous or inferred dates became live reminders and calendar events; no date correction; corrections lost on reprocess | Live baseline D1-D4, E3, E4 failed (`evidence/reference-live-baseline.json`) | Anyone with numeric dates | S1 | M | Full-stack | Reference D1-D4, E3-E5 pass live | **Done (session 1)** |
| VAM-003 | Real documents need paid Gemini (free tier content may be used by Google) | Handoff overview; Gemini terms | Beta users | S1 | Ro approval, ~$1/mo | Owner | Billing on, terms re-verified and dated | Waiting on Ro |
| VAM-004 | Calendar feed is per user and mixes personal and business events (labelled, but not scoped) | `server/src/routes/calendar.ts:58-66` | Users sharing a phone calendar | S2 | S | Full-stack | Feed per workspace; business events absent from a personal feed | **Done (session 2)**: `calendar.test.ts`, reference B5 |
| VAM-005 | 60-page OCR limit is only explained after processing | `server/src/jobs/process.ts` review reason | Large scanned PDFs | S2 | S | Full-stack | Upload screen states the limit; 61-page test warns before upload | **Partly done**: upload screen states the limit (PR 9). No page count check before upload yet |
| VAM-006 | No hosted build, so no beta is possible | STATUS | All testers | S1 for beta | M + money | Owner + release | Staging deploy with restore rehearsal | Blocked on cost approval. Backup and restore exist and were rehearsed locally (VAM-013) |
| VAM-007 | OCR invents digits on blurry photos (`$2?.6?` read as `$27.67`, page confidence 94%) | Live D5; word confidences in implementation log | Phone captures | S2 | M | OCR/AI lead | Blurry pages flagged, amounts marked for checking, answers qualified (D5, D6, A8) | **Mitigated (session 2)**; retake hint at capture added 2026-12-30; still open: source crops, calibration on real phone photos |
| VAM-008 | AI summary can state an unconfirmed date as fact | Screenshot `evidence/screens/desktop-doc-d.png` | Review users | S3 | S | AI lead | Summary omits or qualifies unconfirmed dates | **Mitigated (session 2)**: UI warning under the summary |
| VAM-009 | Website claims and screenshots not yet checked against the build | `site/index.html` | Visitors | S2 | S | Product + QA | Every claim maps to a passing check | Open |
| VAM-010 | Labeled corpus is 4 documents / 25 checks; target 30 docs / 50 questions with held-out set | `server/test/reference/` | Quality claims | S2 | M | AI evaluation | Report by class and format, held-out separate | Open |
| VAM-011 | Interrupted upload, cancellation and provider outage paths not tested on a phone | Not run | Phone users | S2 | M | QA | Scenario run on Ro's iPhone over Tailscale | Needs Ro's phone |
| VAM-012 | Positioning: crowded "explain my letter" category (see decision brief) | `evidence-register.md` | Strategy | S2 | M | Product | 5 interviews per segment using the study script; hands-on BuroBrain run | Open (`competitor-comparison.md` done) |
| VAM-013 | No usable backup: the old steps left the database unencrypted beside its key, and were never restored | `docs/Run on my computer.md` before session 3 | Anyone storing real documents | S1 for beta | M | Full-stack | A backup restores onto an empty install with a different key, rows and files identical | **Done (session 3)**; still open: first run on Ro's PC, scheduled backups on the host |
| VAM-014 | No way for a tester to report a problem from the app | STATUS, private beta blockers | Beta users | S2 | S | Product | Settings has a feedback action that reaches Ro | **Done (session 3)**: email link to hello@vamira.app |
| VAM-015 | With a Gemini key set, search indexing sent document text to Google unmasked and even when a workspace had external AI off; questions and chat history were also unmasked | Found while drafting the privacy policy; `external-ai.test.ts` fails on `e681e80` | Anyone using Gemini | S1 | S | Full-stack | Nothing leaves the server when the switch is off; SSNs, cards and account numbers are masked everywhere | **Done (session 3)** |
| VAM-016 | No way to delete an account and everything in it | Privacy policy draft | Beta users | S1 for beta | S | Full-stack | A person can delete their account; rows and files are gone | **Done (session 3)**: Settings, Delete account |

### Added 2026-12-29 (session 4)

| ID | Item | Evidence | Sev | Status |
|---|---|---|---|---|
| VAM-017 | A revised invoice (same sender and number, new total) could be filed as if it were unrelated | `server/test/versions.test.ts` | S2 | **Done**: held for review, both totals shown |
| VAM-018 | A correction made while the document was being re-read brought the wrong value back | Independent code review; test "keeps a correction made while..." | S1 | **Done** |
| VAM-019 | Corrected and unconfirmed dates looked as if they were read from the page | Independent design review | S1 | **Done**: marked "By you" or "Not confirmed" |
| VAM-020 | Capture: no preview of page order or single-page retake before sending | Brief | S2 | **Done** 2026-12-30: tap a page to see it large, retake or remove just that one |
| VAM-021 | Timeouts and an expired session in the middle of a task not exercised end to end | Not run | S2 | **Done** in the browser: expired sign-in and lost connection with pages waiting, 2026-12-29. Not on a real iPhone |
| VAM-022 | Unreadable scan: the full path from failure to a successful retake not exercised | Not run | S2 | Open |
| VAM-023 | No measurement plan for a private beta | Brief | S3 | Open |
| VAM-024 | Security findings from `npm audit` not reviewed | Not run | S2 | **Reviewed** 2026-12-29: hono updated. Two remain through exceljs (unzipper, uuid) with no safe update yet; Vamira never unpacks to disk |
| VAM-025 | An empty (0-byte) file is accepted and stored as a document that needs review | Found while testing uploads, 2026-12-29 | S3 | **Done**: empty files are refused by name, 2026-12-29 |
| VAM-026 | Switching workspace on Scan drops pages not yet uploaded. The screen says to switch first, but nothing asks | Read in the code, 2026-12-29 | S2 | **Done**: pages and failed files wait in their own workspace, with a notice and "Move to" in the other |

### Added 2026-12-30 (session 5, iPhone)

| ID | Item | Evidence | Sev | Status |
|---|---|---|---|---|
| VAM-027 | The iPhone app could not connect: the server's own security header blocked the app's connection check | Reproduced in Chromium; `server/test/health.test.ts` | S1 | **Done** on the server. Needs the PC updated, not a new build. Not yet confirmed on a real iPhone |
| VAM-028 | With the computer or Tailscale off, the iPhone app opened a blank screen with no way out | Read in `ios-app/www/index.html` and Capacitor's source | S1 | **Done**, needs a new TestFlight build |
| VAM-029 | "Add to Apple Calendar" and "Open in authenticator app" did nothing in the iPhone app | Read in Capacitor's source | S2 | **Done**, not yet confirmed on a real iPhone |
| VAM-030 | Screens kept old information after returning to the app | Browser check | S2 | **Done**. Still open: a time limit on slow loading |
| VAM-031 | Download links replace the iPhone app with the file, with no way back | Read in Capacitor's source | S1 | **Partly done** in the browser: on iPhone and iPad, Share replaces the document download links. Still open: "Export metadata (JSON)" in Settings. The real share menu is not tested on an iPhone |
| VAM-032 | iPhones show only the first page of a PDF in the document view | Reported WebKit behavior | S2 | **Done** in the browser: every page is shown as a picture. Not yet confirmed on a real iPhone |
| VAM-033 | On a phone the shutter button sits below the fold, and the camera can stay on if the person leaves before allowing it | Seen at 390 px; read in the code | S2 | **Partly done**: the camera stops if the person leaves before allowing it. Still open: the shutter below the fold |
| VAM-034 | Pages not uploaded yet were lost when the phone closed the app | Read in the code | S2 | **Done** in the browser: kept on the device until uploaded, erased on sign-out. Not yet confirmed on a real iPhone |
| VAM-035 | Page text slid under the iPhone clock while scrolling | Read in the code | S3 | **Done** with simulated screen edges |
