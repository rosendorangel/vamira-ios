# Implementation record

## Session 1 (2026-12-13): VAM-002 Unclear dates need confirmation

**User story.** As someone who photographs a confusing letter, I want Vamira to tell me when a date could be read two ways, keep it out of my reminders until I check it, and let me fix it in one step, so I never miss or chase the wrong deadline.

**Acceptance criteria (Given/When/Then)**

- Given a letter that says only `04/05/2027`, when it is processed, then the deadline is stored as *unconfirmed* with the explanation "could mean April 5, 2027 or May 4, 2027", the document goes to review, and the date does not appear in the calendar feed or upcoming deadlines. (Reference checks D1 to D4)
- Given another date in the same document settles the convention (`03/15/2027`), then `04/05/2027` is not flagged. (unit test)
- Given an AI-inferred date that is not written in the document, then it is also unconfirmed. (unit test)
- Given an unconfirmed date, when the user taps Confirm or changes the date, then it becomes theirs (`source=user`), the note clears, and it appears in reminders and the calendar. (E3, browser click test)
- Given user corrections (title, fields, tags, a date), when the document is reprocessed, then the corrections survive. (E4)
- Given a corrected title or field, then search finds the document by the corrected text. (E5)
- Given an unconfirmed date, when the assistant answers a date question, then the source is labelled UNCONFIRMED and the prompt forbids stating it as fact.

**Changed files**

| Area | File | Change |
|---|---|---|
| Schema | `server/src/db/schema.sql` | `deadlines.uncertainty`; status allows `unconfirmed` (idempotent migration at startup) |
| Validation | `server/src/ai/validate.ts` | `dateAmbiguity()`; inferred or ambiguous deadlines get an uncertainty note; ambiguous date fields marked inferred |
| Pipeline | `server/src/jobs/process.ts` | Unconfirmed deadlines force review; reprocess keeps user-edited columns, fields, tags, deadlines and done/dismissed status; `refreshHeaderChunk()` |
| API | `server/src/routes/workspace.ts` | `PATCH /deadlines/:id` accepts date, kind, description, confirm; `POST /documents/:id/deadlines`; history and audit entries; summary count of dates to confirm |
| Answers | `server/src/search/chat.ts`, `server/src/ai/prompts.ts` | Unconfirmed deadlines passed as UNCONFIRMED sources with a no-guess rule |
| UI | `web/src/pages/DocumentDetail.tsx` | Important dates card: Confirm, Change date, Not a deadline, Add a date, page link |
| UI | `web/src/pages/Tasks.tsx`, `Home.tsx` | "Needs your confirmation" section; "N dates to confirm" on Home; removed stale "calendar sync planned" copy |
| UI | `web/src/styles.css` | Date rows; phone fixes (no horizontal overflow, viewer not pinned on one column, Tasks actions wrap at narrow widths) |
| Tests | `server/test/dates.test.ts`, `server/test/reference.test.ts`, `server/test/reference/scenario.ts`, `server/src/scripts/reference-live.ts` | 6 new tests; scenario harness |

**Compatibility and rollback.** Additive migration: existing deadlines keep their status; old code ignores the new column but would fail on rows with status `unconfirmed` only if it validated statuses (it does not). To roll back, revert the PR, then run `UPDATE deadlines SET status='open' WHERE status='unconfirmed'` before restarting old code so those dates are not hidden. No data is deleted.

**Verification**

| Check | Result |
|---|---|
| Typecheck (server, web) | Passed |
| Automated tests | 54/54 passed (was 48) |
| Reference scenario, offline engine | All product-logic checks pass; 5 model-quality checks are live-only by design |
| Reference scenario, live Gemini 3.5 Flash-Lite | 24/25 passed (baseline 18/24). Cost of the run $0.0093, classify avg 9.4 s, answers avg 3.2 s |
| Visual review | 320, 390, 1440 px for Home, Tasks, document page; no horizontal overflow (`evidence/screens/`) |
| Browser click test | Change date on the unclear letter saved May 4, marked "confirmed by you", and the date entered the calendar feed |
| Independent review | Not done. All reviews this session were self-performed. |

**Unresolved defects.** VAM-007 (OCR reads blurry `$2?.6?` as `$27.67` at 94% page confidence; word confidence does not separate it from clean text, so it cannot be detected from text alone). AI summaries can still repeat an unconfirmed date in prose (VAM-008).

## Session 2 (2026-12-13): blurry photos (VAM-007), workspace calendars (VAM-004)

**Blurry photos.** OCR read a blurry `$2?.6?` as `$27.67` with 94% page confidence, and Tesseract's word confidences did not separate it from clean text (clean `$148.20` scored 50). Text alone cannot catch this, so Vamira now measures the photo itself: the 99.5th percentile of the absolute Laplacian on a 1200 px grayscale copy (`server/src/ingest/image.ts`, `sharpness()`). On synthetic renders: crisp pages 211 to 243, 1.2 px blur 76 to 80, 0.8 px blur 129, a 700 px photo upscaled 141. Threshold 110. **Limit:** calibrated on synthetic photos only; real phone photos (noise, lighting) must be checked before trusting it (VAM-011).

Behaviour: blurry pages send the document to review with a plain reason; amount and date fields on them show "Blurry photo, check the image"; deadlines from them are unconfirmed; retrieved chunks from them are labelled LOW-QUALITY PHOTO and the answer prompt makes the model say so. Live answer after: "You owe a balance of $27.67 ... read from a blurry photo and should be checked against the original."

**Workspace calendars.** `calendar_feeds` gains `workspace_id`; the endpoints take `?workspace=`; the feed is named "Vamira · <workspace>". Legacy rows (no workspace) keep serving all workspaces until the user turns them off in Settings, so no existing subscription breaks.

**Files:** `server/src/ingest/{image,extract,pdfocr}.ts`, `server/src/jobs/process.ts`, `server/src/search/chat.ts`, `server/src/ai/prompts.ts`, `server/src/routes/{calendar,workspace}.ts`, `server/src/db/schema.sql`, `web/src/pages/{DocumentDetail,Settings}.tsx`, `web/src/styles.css`, tests `blur.test.ts`, `calendar.test.ts`, reference checks A8, B5, D6.

**Migrations:** `document_pages.sharpness` (nullable; old pages are simply not flagged); `calendar_feeds.workspace_id` plus unique index on (user, workspace), primary key on user dropped. Rollback: revert; legacy rows still work with old code, but per-workspace rows would then each act as an all-workspace feed, so delete rows with a workspace_id first.

**Verification:** typecheck clean; 57/57 tests; reference scenario 28/28 live with Gemini 3.5 Flash-Lite (`evidence/reference-live-session2.json`, run cost about $0.009); screenshots `evidence/screens/*-doc-d-blurry.png`, `*-settings-calendar.png` at 390 and 1440 px with no horizontal overflow. Self-reviewed only.

## Session 3 (2026-12-28): backup and restore (VAM-013), feedback (VAM-014)

**Backup.** `server/src/backup/{format,service}.ts` and `server/src/scripts/backup.ts` (`create`, `verify`, `restore`) write the whole install to one passphrase-encrypted file. Tables are read from one database snapshot, so it is safe while the app runs. Two-step secrets and documents are re-keyed on restore, so the target has its own master key. Restore needs an empty install and is all or nothing. Sign-in sessions are not included. `create` reads the file back before reporting success. `Back up Vamira.cmd` runs it on Windows.

**Known limits.** If a document is deleted or reprocessed at the exact moment its file is being copied, the backup stops and asks to be run again. There is no schedule and no off-site copy yet. A lost passphrase cannot be recovered.

**Feedback.** Settings has "Email feedback" (opens an email to hello@vamira.app, no document content added).

**Verification.** 6 new tests (`backup.test.ts`): every table covered, row-for-row equality after restore under a different key, sign-in with two-step verification, nothing readable in the file, wrong passphrase, cut-short and altered files, no overwrite. Rehearsal on two real Postgres 17 databases with the demo library: 7 documents and 10 files restored, checksums of documents, files, pages, search chunks, deadlines and categories identical, sign-in and library worked on the copy. **Not tested:** `Back up Vamira.cmd` on Windows, and the command inside the built Docker image. Self-reviewed only.

**Rollback.** Revert the PR. No schema change.

## Session 3 (2026-12-28): external AI switch and masking cover search indexing (VAM-015)

**Defect.** Classification and answers respected "Allow external AI" and masked SSNs, card and account numbers. The embedding calls that build the search index did neither, so with a Gemini key set, unmasked text went to Google, including from workspaces with the switch off. Questions, earlier chat messages and document titles were also unmasked. Ro's PC has no Gemini key, so nothing left it; sandbox live runs used synthetic documents only.

**Fix.** `server/src/ai/access.ts` is now the one place that hands out an AI provider or embedder for a workspace. Turning the switch off rebuilds that workspace's index locally; turning it back on keeps those documents searchable. Three tests in `external-ai.test.ts` record everything that would leave the server; all three fail on the previous code.

**Limit.** Masking is pattern based: US SSN format, valid card numbers, and numbers labelled "account" or "routing". Names, addresses and other identifiers are still sent when external AI is on. A document already being processed when the switch is turned off finishes with the old setting.

**Live check.** Reference scenario with Gemini 3.5 Flash-Lite, three runs: 27/28, 28/28, 28/28. The one miss (D5) was an answer that did warn the amount came from a low-quality photo and may be misread, in words the check does not look for.

## Session 3 (2026-12-28): account deletion (VAM-016)

Settings has "Delete my account". It needs the password and the typed word DELETE, and wrong guesses share the sign-in limit. It removes the account, its sign-ins and calendar links, every workspace only that person belongs to, and all documents, files and activity in them. A workspace with another owner stays, with the deleted person's id and IP address removed. If other members would be left without an owner, it refuses. One anonymous `account.delete` entry is kept.

Also fixed: a document deleted while it was still being read left an encrypted PDF on disk. Processing now removes it.

**Limits.** Older backup files still contain the account. If the server stops between the database delete and the file delete, encrypted files can be left behind with nothing pointing to them. Four tests in `delete-account.test.ts`. No schema change.

## Session 4 (2026-12-29): folder shelf, Inbox, field review (VAM-017 to VAM-019)

**Corrections and revisions.** `server/src/jobs/process.ts` now combines a new reading with the user's corrections inside the save, under a lock, so a correction made during a re-read is kept. The same step checks for another invoice from the same sender with the same number and a different total (`server/src/lib/versions.ts`), using corrected values, and holds it for review. Vamira never chooses between the two. A reminder the user moved no longer comes back on its old date.

**Reviews.** One independent code review (10 findings) and one independent design review (8 findings), both by separate AI reviewers. All were acted on. The motion was not reviewed on its own.

**Limits.** Amounts are compared by number and, when both show one, currency. Matching needs the same sender name and invoice number. All checks used made-up papers and the offline reader; Gemini and a real Postgres server were not run this session.

**Rollback.** Restore from the backup folder named in STATUS.md. No database change.

## Design addendum 01 (2026-12-29)

**Website.** The open folder is deep blue. Hover or keyboard focus tips a cover instead of lifting the whole folder. Files: `site/styles.css`.

**App.** `web/src/components/Filing.tsx` (new) shows one or several uploads from sending to filed. `Scan.tsx` stays on the page instead of jumping to the document, keeps a failed upload and sends it again. `Layout.tsx` has the gliding workspace switch. `main.tsx` turns off router transitions so a switch and the address it clears appear together; before, the old search text could show for a moment. The preview opens at the value in doubt.

**Not changed.** No server code, business rule, dependency or master file.

## Finger slide and waiting pages (2026-12-29, VAM-026)

**Slide.** `useSlide` in `web/src/components/Layout.tsx`. Pointer events, so finger and mouse behave the same. Nothing switches until release. Up and down on the switch still scrolls the page. Tapping and the keyboard work as before.

**Scan.** `web/src/lib/capture.ts` (new) holds pages, a failed upload and one in progress, per workspace and in memory only. Switching or opening another screen loses nothing, and the answer to an upload is shown only in the workspace it was sent to. Signing out drops everything; closing the tab does too.

## Stress test fixes (2026-12-29, VAM-021, 024, 025)

**Files.** One narrow picture (1 by 5000 px) took 3.1 GB of memory and blocked reading; picture size is now bounded both ways. Word and Excel files that unpack to more than 150 MB are refused before unpacking (`unpackedSize` in `server/src/ingest/extract.ts`). Text is read as UTF-8, UTF-16 or Windows letters, NUL characters are dropped, and only the first million characters are indexed, with a reason shown. Damaged, locked and empty files get a plain message and are not tried again. In a batch, bad files are named and the good ones go in.

**Requests.** Impossible dates, broken JSON, blank names, repeated folder names and restoring a file that was added again answer with a reason instead of an error 500. Folder names and search work in any alphabet.

**App.** Pages waiting on Scan survive an expired sign-in for the same person and are dropped for anyone else. Documents has "Show more", up to 2,000. Very long names wrap.

**Limits.** The unpacked size is the one the file declares. A long text file can still pause the server for about a second. After a crash, a document that was being read starts again after about two minutes. Run on the embedded database with the offline reader; not on Postgres, Gemini, Safari, Firefox or a real iPhone. No schema change.

## iPhone connection and return (2026-12-30, VAM-027 to VAM-030)

**Connecting.** The app checks `/api/health` from its own origin. `secureHeaders` marks every answer same-origin only, so the browser blocked the check. That one address can now be read from anywhere; it only says `{"ok":true}`. Nothing else changed.

**Connect screen** (`ios-app/www/`, new build). It checks before opening, says what to look at when there is no answer, retries every 5 seconds and on return, and always offers another address. It reads the reply, because Tailscale answers even when Vamira is stopped. `offline.html` is loaded by Capacitor when any page fails, instead of a blank screen. Pinch to zoom is on.

**App.** Screens reload after 30 seconds or more away. Sign-in shows the address with a way to change it. Calendar and authenticator links open in a new window, which is the only kind Capacitor hands to other apps while `allowNavigation` is `*`. The clock and battery follow Vamira's theme.

**Limits.** Checked in Chromium at iPhone size with the native parts simulated. Not run on a real iPhone or Safari. No schema change.

## iPhone: safe pages, page check, whole PDFs (2026-12-30, VAM-020, VAM-031 to VAM-035)

**Safe pages.** `web/src/lib/keep.ts` (new) stores unsent pages and files in the browser's own storage (IndexedDB), per person. `capture.ts` restores them at start and erases them after upload, on sign-out, on account deletion and when someone else signs in. This replaces the "in memory only" rule of 2026-12-29. They are protected by the phone's lock, not by Vamira's encryption. If the device refuses to store them, Scan says so.

**Page check.** `PageSheet.tsx` (new) shows a page large, with zoom. Retake replaces that page only, and the old photo stays until the new one is taken. `blur.ts` (new) uses the server's measure and limit (110), as a hint only. The camera restarts after an interruption, and the shutter is off while there is no live picture.

**PDFs.** `GET .../files/:fileId/pages/:page` (`server/src/ingest/pdfpage.ts`, new) draws one page as a JPEG, one at a time, at most 10 million pixels. iPhone and iPad show these instead of the frame; other devices are unchanged. Share hands the file to the phone's menu.

**Clock.** A strip the height of the phone's top edge stays above the scrolling page.

**Verification.** 109 of 109 server tests (5 new in `pdf-pages.test.ts`), type checks and web build after combining with the connection work above. Before combining: browser checks with made-up papers in WebKit and Chromium at iPhone size, layout at 320 to 1440 px in light and dark, axe on Scan, the large view and the PDF view.

**Limits.** Not run on a real iPhone: the camera, being closed by iOS, and the share menu. With two tabs open for one person, the last one to change wins in storage. Self-reviewed only. No schema change, no new dependency.

**Rollback.** Restore the files listed above. Pages waiting on a device are then ignored, not sent.
