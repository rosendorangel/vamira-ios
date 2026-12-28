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
