# QA results

*Author: Rosendo Rangel · 2026-12-28 · Measured in a cloud container with Chromium. Lab figures, not field data.*

## Automated

| Check | Result |
|---|---|
| Server tests | 82 of 82 passed, 18 files. 12 are new |
| Type checks and web build | Passed. The project has no lint command |
| Lighthouse, site, phone | Performance 100, accessibility 100, best practices 100, SEO 100. LCP 1.7 s, CLS 0, TBT 20 ms |
| Lighthouse, site, desktop | 100 in all four. LCP 0.4 s, CLS 0 |
| axe (WCAG 2.2 AA rules), site | 0 violations in 5 states. It could not judge contrast over clipped paper, so those pairs were calculated: lowest text contrast 5.1 |
| axe, app | 0 violations on 7 screens, in light, dark and phone |
| Console errors, failed requests, broken section links | None on the site |

Lighthouse was measured on a local server. The published site's figures will differ.

## Website by hand

- 320, 375, 390, 768, 1024, 1280, 1440 and 1920 px: no sideways scroll. Headlines are at most two lines.
- Story: ends by itself after 5.05 s, doesn't loop. Replay and Skip work, and the page 2 link opens the invoice at the right words.
- Keyboard: skip link, arrow keys in question and workspace choices, Escape and "Back to the answer" return to the link that opened the page.
- Unclear date: confirm, change, refuse an empty date, not a deadline, start again.
- Workspaces: a search still running when you switch is dropped, also after 12 fast switches.
- Reduced motion, no script, script blocked, 200% zoom width and WCAG text spacing: content stays readable.
- Controls are at least 44 px tall, except the email address inside a sentence.

## App, with separate test accounts and made-up papers

| Case | Result |
|---|---|
| Blurry photo | Held for review, says which page is hard to read |
| Same file twice | Not added again. Opens the one you have |
| Damaged PDF | Marked "Failed", original kept, "Try again" offered |
| 120-character file name | Fits on phone and computer; given a short, dated name |
| Missing details | Shown as "Not set", nothing invented |
| 04/05/27 | Held for review, both readings given, kept out of reminders |
| Source page that doesn't exist | Says so and shows the original |
| Question with no answer in the papers | Says there isn't enough evidence, no source shown |
| Answer arriving after a workspace switch | Dropped |
| 9 fast switches with slowed replies | Never showed the other workspace's papers |
| Browser Back to a paper from the other workspace | "This document isn't here" |
| Another account asking for a document | Refused |

## Not covered

- Safari and Firefox were not available here. Check both, and a real iPhone, before publishing.
- No screen reader was used, only automated checks and keyboard.
- The exact words are marked in the document's **Text** view. The original PDF or photo opens at the right page without a mark drawn on it.
- The PDF view itself could not be seen in this browser.
- The design tools flag Instrument Sans, the ivory background, the serif phrase in the headline and the paper's soft shadow as common choices. The brief asks for the first three; the shadow separates white paper from pale ground.

## Try it

    npm install && npm run build --workspace web && npm start    # app, http://localhost:8787
    npx serve site                                               # website

The signature interaction is the first screen of the website: watch it, then press "Page 2".

## 2026-12-29: folder shelf, Inbox and field review

Measured on the owner's PC against local copies with made-up papers. The WebKit used here is not Safari on a real device.

| Check | Result |
|---|---|
| Server tests | 97 of 97 passed. 15 are new |
| Type checks and web build | Passed |
| Website: story, skip, replay, keyboard, reduced motion, no script, 200% zoom, links, axe | Chromium 24 of 24, WebKit 24 of 24, Firefox 24 of 24 (its no-script check was run separately) |
| Website: 8 folders at 9 sizes, 320 to 1920 px | First two values readable at every size, no sideways scroll, no errors |
| App: folders, corrections, return to place, Inbox, at 1440 px, phone and 200% zoom | Chromium 23 of 23, WebKit 23 of 23, Firefox 24 of 24 |
| App: sideways scroll at 8 widths, axe on 5 pages in light, dark, desktop and phone, return to place | 40 of 40 |
| Lighthouse, website, local | 100 in performance, accessibility, best practices and SEO on phone and desktop. LCP 1.1 s and 0.3 s, CLS 0 |

**Known and accepted:** on small screens some decorative folder tabs shorten long names. The list beside or below them has the full names.

**Not run:** a real iPhone, a screen reader, live Gemini, a real Postgres server, timeouts and an expired session during a task, a separate motion review, a full security review.

Pictures and recordings: `captures/folders/`.

## 2026-12-29: design addendum 01

| Check | Result |
|---|---|
| Failed upload, lost reply, retry, reading, filed, uncertain date, delayed search across a switch, 200% text, at 390, 768 and 1440 px, dark and reduced motion | Chromium 115 of 115, WebKit 46 of 46, Firefox 46 of 46 (390 and 1440 px in the last two) |
| After a switch, no document from the other workspace on screen, checked by document ID | Passed in all three |
| axe on failure, several files and review, light and dark, desktop and phone | 12 of 12 |
| Existing app flows, widths and axe | 49 of 49 |
| Website: story, keyboard, back to folder, reduced motion, no script, zoom, axe | Chromium and WebKit 24 of 24, Firefox 23 of 23 plus the no-script check |

**Not run:** a real iPhone, a screen reader, and an independent design or motion review of this addendum. Before and after pictures and a recording: `captures/addendum 01/`.

## 2026-12-29: finger slide and waiting pages

Chromium only. Touch at 390 px: slide both ways, slide back to cancel, flick, tap, keyboard. Mouse drag at 320, 768 (dark) and 1440 px (reduced motion). Pages waiting, moved, failed, retried, and a switch during a slow upload. No sideways scroll, no console errors. All passed.

**Not run:** a real iPhone, Safari and Firefox.

## 2026-12-29: stress test

Chromium only. 5,001 documents, 60 fast swipes, 200-character names at 320, 390, 768 and 1440 px, refused files, expired sign-in with pages waiting, a different person signing in, and a lost connection. All passed after the fixes, with no page errors.

**Not run:** a real iPhone, Safari and Firefox.
