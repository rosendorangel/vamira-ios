# Evidence register

_2026-12-13, session 1. Findings link to code, tests, reports or screenshots. Reviews were self-performed; no independent reviewer was available._

## Capability map

| Capability | State | Evidence |
|---|---|---|
| Capture photos, multi-page combine, originals preserved byte for byte | Works | Reference A1; `server/test/e2e.test.ts` |
| HEIC, scanned PDF OCR up to 60 pages | Works (reported by prior sessions, tests pass) | `server/test/heic.test.ts`, `scanned-pdf.test.ts`; not re-run on a phone |
| Issue date vs due date | Works live | Reference A2-A4 |
| Cited answers with page numbers | Works live | A5-A7: answer cites letter A page 2, page text contains $148.20 |
| Workspace separation (search, answers, deadlines) | Works | B1-B4; `server/test/isolation.test.ts` |
| No invented deadline on a paid receipt | Works live | C1-C2 |
| Unclear dates held for confirmation | **Fixed this session** | D1-D4, E3 (baseline failed) |
| Blurry amounts | **Mitigated (session 2)**: flagged and qualified, still read as $27.67 | D5, D6, A8; VAM-007 |
| Duplicate import | Works (exact bytes only; a re-photographed letter is a new document) | E1-E2 |
| Corrections survive reprocess and reach search | **Fixed this session** | E4-E5 (E4 failed at baseline) |
| Delete removes from answers, deadlines and calendar | Works | E6 |
| Abstains on unsupported questions | Works | F1 |
| Calendar feed | Works, one feed per workspace (session 2) | B5; `calendar.test.ts` |
| Website early-access CTA | Works: hello@vamira.app forwards to Ro (session 2) | VAM-001 |
| Hosted app, beta, TestFlight | Missing | STATUS |
| Phone camera, interruption, Safari Home Screen | Unverified this session | Needs Ro's iPhone (VAM-011) |

**Highest-risk trust failure (baseline):** an ambiguous `04/05/2027` was filed automatically and published to the calendar as April 5. Fixed.
**Largest obstacle to first value:** there is no way for a new person to reach the app at all (no hosting, early-access email lost).

## Reference scenario results

| Run | Provider | Passed | Report |
|---|---|---|---|
| Baseline, before changes | Gemini 3.5 Flash-Lite | 18/24 | `evidence/reference-live-baseline.json` |
| After VAM-002 | Gemini 3.5 Flash-Lite | 24/25 (D5 added) | `evidence/reference-live-after.json` |
| Session 2 | Gemini 3.5 Flash-Lite | 28/28 (A8, B5, D6 added) | `evidence/reference-live-session2.json` |
| CI | Offline rule engine | All product-logic checks | `server/test/reference.test.ts` |

Small synthetic sample: directional only, not evidence of real-world reliability.

## Screens (synthetic data, after changes)

`evidence/screens/`: `phone-*.png` (390 px), `phone320-*.png` (320 px), `desktop-*.png` (1440 px) for Home, Tasks and the unclear clinic letter. Before-state defects observed at 390 px: Home scrolled sideways (content 424 px wide); the document viewer stayed pinned and covered the details while scrolling.

## Competitor scan (first pass, US, USD, checked 2026-12-13)

| Product | Type | What it documents | Price (documented) | Source |
|---|---|---|---|---|
| BuroBrain | Phone app (iOS, Android) | Explains letters and bills in plain language, next steps, deadline tracking, sorting by family member; originals stay on device | 5 documents a month free; premium tiers | [burobrain.com](https://burobrain.com/) |
| Clerkly | Web app | Reads bills, tax notices and contracts; extracts deadlines and amounts; "Radar" obligation tracking; multiple entities (LLCs, rentals); email intake | Free; Pro $12/mo; Business $35/mo | [tryclerkly.com](https://tryclerkly.com/) |
| Filex AI | iOS, Android, web | Reads, renames and files documents, ask to find, deadline reminders | Free tier, paid upgrade | [filexai.com](https://filexai.com/) |
| KnowDoc, aScan, Mitletter | Phone apps | Explain any document; aScan on-device; Mitletter for German letters | Unverified | [knowdoc.app](https://www.knowdoc.app/), [app-suite.eu/ascan](https://app-suite.eu/ascan), [mitletter.com](https://www.mitletter.com/en) |
| Google Drive + Gemini | Bundled | Ask Gemini about files and folders, on mobile since June 2026; business and education tiers | Bundled in Workspace tiers | [Workspace Updates](https://workspaceupdates.googleblog.com/2026/06/ask-gemini-in-drive-now-available-on-mobile.html) |
| Adobe Acrobat AI Assistant | Add-on | Q&A over PDFs with citations | Paid add-on (price not re-checked) | [adobe.com](https://www.adobe.com/mini-plans/buy/ai-assistant-acrobat.html) |
| Paperless-ngx + paperless-gpt / paperless-ai | Self-hosted, open source | Archive, OCR, LLM tagging and chat for technical users | Free, self-hosted | [paperless-gpt](https://github.com/icereed/paperless-gpt) |
| Doing nothing / searching email | Substitute | The default for most people | Free | |

Six-task comparison: [competitor-comparison.md](competitor-comparison.md). Not yet compared hands-on. Undocumented features are unknown, not absent. Next pass: the same six tasks (capture a letter, find it without the name, verify a date against the page, correct a mistake, separate business from personal, export and leave) across BuroBrain, Clerkly and Drive.

**Where Vamira can differentiate (inferred):** page-level evidence the user can open; holding unclear facts for confirmation; strict personal/business separation; a self-hosted option. **Match:** free tier, phone capture, deadline reminders. **Skip for now:** email intake, family sharing.

## User research

None conducted. No participants were available this session. Study script: to be written (VAM-012).

## Session 4, 2026-12-29

| Claim | Label | Evidence |
|---|---|---|
| Server tests 97 of 97 | Tests passed | `npm test --workspace server` |
| A correction survives a re-read, including one already running | Tests passed | `server/test/versions.test.ts` |
| Revised invoice held, both totals shown | Tests passed | Same file, and seen in the running app |
| Website works in Chromium, WebKit and Firefox | Tests passed | `docs/redesign/QA results.md` |
| Real iPhone, screen reader, live Gemini, real Postgres | Not run | |
| People find the folder shelf easier | Unverified | No user research has been done |
