# Prioritized backlog

Severity: S1 blocks safe use or launch, S2 harms a core task, S3 friction. Status as of 2026-12-13. Correctness, privacy and data-loss items are ranked above scored work.

| ID | Item | Evidence | Who it affects | Sev | Effort | Owner role | Acceptance test | Status |
|---|---|---|---|---|---|---|---|---|
| VAM-001 | Early-access requests go nowhere: the site's only CTA mails hello@vamira.app, which has no forwarding destination | `site/main.js:168`; Cloudflare Email Routing has no rule (project notes 2026-12-12) | Every prospective user | S1 | 5 min for Ro | Owner | A test email to hello@vamira.app arrives in Ro's inbox | **Done (Ro, session 2)** |
| VAM-002 | Ambiguous or inferred dates became live reminders and calendar events; no date correction; corrections lost on reprocess | Live baseline D1-D4, E3, E4 failed (`evidence/reference-live-baseline.json`) | Anyone with numeric dates | S1 | M | Full-stack | Reference D1-D4, E3-E5 pass live | **Done (session 1)** |
| VAM-003 | Real documents need paid Gemini (free tier content may be used by Google) | Handoff overview; Gemini terms | Beta users | S1 | Ro approval, ~$1/mo | Owner | Billing on, terms re-verified and dated | Waiting on Ro |
| VAM-004 | Calendar feed is per user and mixes personal and business events (labelled, but not scoped) | `server/src/routes/calendar.ts:58-66` | Users sharing a phone calendar | S2 | S | Full-stack | Feed per workspace; business events absent from a personal feed | **Done (session 2)**: `calendar.test.ts`, reference B5 |
| VAM-005 | 60-page OCR limit is only explained after processing | `server/src/jobs/process.ts` review reason | Large scanned PDFs | S2 | S | Full-stack | Upload screen states the limit; 61-page test warns before upload | Proposed |
| VAM-006 | No hosted build, so no beta is possible | STATUS | All testers | S1 for beta | M + money | Owner + release | Staging deploy with restore rehearsal | Blocked on cost approval |
| VAM-007 | OCR invents digits on blurry photos (`$2?.6?` read as `$27.67`, page confidence 94%) | Live D5; word confidences in implementation log | Phone captures | S2 | M | OCR/AI lead | Blurry pages flagged, amounts marked for checking, answers qualified (D5, D6, A8) | **Mitigated (session 2)**; still open: source crops, retake prompt at capture, calibration on real phone photos |
| VAM-008 | AI summary can state an unconfirmed date as fact | Screenshot `evidence/screens/desktop-doc-d.png` | Review users | S3 | S | AI lead | Summary omits or qualifies unconfirmed dates | **Mitigated (session 2)**: UI warning under the summary |
| VAM-009 | Website claims and screenshots not yet checked against the build | `site/index.html` | Visitors | S2 | S | Product + QA | Every claim maps to a passing check | Open |
| VAM-010 | Labeled corpus is 4 documents / 25 checks; target 30 docs / 50 questions with held-out set | `server/test/reference/` | Quality claims | S2 | M | AI evaluation | Report by class and format, held-out separate | Open |
| VAM-011 | Interrupted upload, cancellation and provider outage paths not tested on a phone | Not run | Phone users | S2 | M | QA | Scenario run on Ro's iPhone over Tailscale | Needs Ro's phone |
| VAM-012 | Positioning: crowded "explain my letter" category (see decision brief) | `evidence-register.md` | Strategy | S2 | M | Product | 5 interviews per segment using the study script; hands-on BuroBrain run | Open (`competitor-comparison.md` done) |
