# Competitor comparison: six tasks

_Checked 2026-12-13, US, USD. Sources are the vendors' own pages. **D** = documented by the vendor, **O** = observed hands-on, **?** = not documented (unknown, not absent). No competitor was tested hands-on yet: BuroBrain needs a phone install, Clerkly is waitlist-only, Drive's Ask Gemini needs a paid plan. Vamira column is observed in this repo with synthetic documents._

| Task | Vamira (O) | BuroBrain | Clerkly | Google Drive + Gemini |
|---|---|---|---|---|
| Availability | Runs on a dev machine only; not public | Live on iOS and Android (D) | **Waitlist only** (D) | Live; "Ask Gemini in Drive" on business and education tiers, on mobile since June 2026 (D); consumer plans via Google AI Plus (D, feature split ?) |
| 1. Capture a letter | Photo, multi-page, HEIC, PDF; local OCR; blurry photos flagged | Photo, multi-letter stack scan, PDF (D) | Photo, upload, email forwarding (D) | Drive scan / upload (D) |
| 2. Find it without the filename | Hybrid keyword + meaning search; ask a question | Search by title, sender, person; ask the assistant (D) | "Advanced search" on Pro (D) | Drive search; ask Gemini about files (D) |
| 3. Verify a date against the page | Answer cites the page; date chips link to the page; unclear dates held for confirmation (O) | Deadlines detected and placed in its calendar (D); page-level evidence ? | Deadlines extracted to "Radar" (D); evidence ? | Gemini answers about a file (D); page citations ? |
| 4. Correct a mistake | Edit fields, dates, category; corrections survive reprocess; learns sender filing (O) | "Review and re-assign family documents" on Family (D); field edits ? | ? | Not applicable (no structured fields) |
| 5. Separate business from personal | Separate workspaces; separate calendar feeds; isolation tested (O) | Categories incl. Business; sorting by family member (D) | Multiple entities on Business plan, auto-routed (D) | Separate accounts or folders (inferred) |
| 6. Export and leave | Workspace export (O, not re-tested this session) | Share any document as PDF (D); bulk export ? | Export everything as PDF and CSV (D) | Files are already in Drive (D) |
| Price | Not set | Free 5 docs/mo; Individual from $10.99/mo; Family (8 people) from $19.99/mo (D) | Free 5 scans/mo; Pro $12/mo; Business $35/mo (D) | Bundled in paid Google plans (D, exact consumer tier ?) |
| Privacy claim | Originals encrypted on your own server; text sent to Gemini (free tier may be used by Google until billing is on) | Originals stay on device; page sent to their AI service; extracted text saved (D) | AES-256 at rest, TLS 1.3, "never sells" (D) | Google Workspace data protections (D) |

Sources: [burobrain.com](https://burobrain.com/), [tryclerkly.com](https://tryclerkly.com/), [Workspace Updates, June 30 2026](https://workspaceupdates.googleblog.com/2026/06/ask-gemini-in-drive-now-available-on-mobile.html), [Google AI Plus help](https://support.google.com/googleone/answer/16548195?hl=en).

## What this means

- **The direct rival is BuroBrain**, not Clerkly. It is live, native, free for 5 letters a month, and aimed at the same households (families, caregivers, immigrants). It already does "explain, next step, deadline, calendar".
- **Clerkly** targets landlords and multi-LLC operators and is not yet available. Its email intake and multi-entity routing set the bar for Vamira's secondary (small business) segment.
- **Nothing documented by these rivals shows the exact page behind a date or amount, or holds unclear dates for confirmation.** That is Vamira's opening, and it is now implemented and tested. It must be tested hands-on against BuroBrain before we claim it on the website.
- **Match:** free tier of about 5 documents a month, phone capture of a stack, PDF share. **Differentiate:** page evidence, confirmation of unclear facts, strict workspace separation, self-hosting. **Skip for now:** 8-language explanations, family-member sorting, predicted obligations.

## Next step

Hands-on run of the six tasks on BuroBrain's free plan with the synthetic letters (needs a phone; Ro or a test device). Record taps, time, and whether a wrong or unclear date is caught.
