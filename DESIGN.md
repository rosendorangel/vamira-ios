# Vamira design

*Author: Rosendo Rangel · Logo: "Page in the V", 2026-12-28 · Website: "Paper to proof", 2026-12-28 · App: "achromatic ledger", 2026-12-12*

## The world

One paper stays recognisable from the pile to a checked answer. A question gets a value, and the value points back to the words on the page. The logo is **a pocket cut in a V with a page standing in it**. Pages have one folded corner (top right).

## Shared tokens

| Role | Value | Where |
|---|---|---|
| Mark | "Page in the V": evergreen V `#1f5f4f`, leaf page `#62c08c`; on dark, white V and mint page. Small cut (wider gap) at 48 px and below. The wordmark is outlined, never typed. Source set: project files `vamira-logo/Page in the V/` | `BrandMark` in `web/src/components/ui.tsx`, `web/public/`, `site/`, `ios-app/` |
| Typeface | Site: Instrument Sans, plus Instrument Serif italic for "See the page." only (`site/fonts/`). App: Bricolage Grotesque | |
| Ground | Ivory `#fcfaf4` on the site, `#f2f5f2` in the app | Page background |
| Ink | Midnight `#17213b` on the site, `#0f1211` in the app | Text, primary buttons |
| Muted | `#505a73` site, `#555c57` app | Secondary text, never lighter than 4.5:1 |
| Evergreen | `#1f5f4f` | The mark, and **the selected source** on the site and in the app |
| Lavender | `#e7e3f7` | Site only, decorative. Never a status |
| Mint, pink | `#c3edce`, `#f8c7c9` | Personal, Business. Always beside the word |

## Website (Persuade, "Paper to proof")

- Order: answer and page, hands-on sample, unclear date, two workspaces, the real app, privacy, questions, one action.
- `site/sample.js` is the only copy of the sample papers. Page numbers and quotes come from where a value sits. If you change it, update the `data-page` blocks in `index.html`; `server/test/site-sample.test.ts` fails when they differ.
- The five-second story plays once. The markup is its last frame. Timings are in `docs/redesign/Redesign notes.md`.
- Colour owns whole regions, with no gradient fills. Only paper casts a shadow. Headlines two lines at most. No eyebrows, no section numbers.
- App pictures are real, taken with Gemini reading made-up papers. Each has a phone version.
- Claim only what the app does today. Everything else goes under "Not yet".
- `site/sw.js` must stay. The old travel site left a service worker in visitors' browsers that keeps showing its saved page; this file removes it.

## App (Operate, "achromatic ledger")

- Chrome holds no colour. The primary button is near-black; evergreen goes only on data.
- Deadlines are drawn as postmarks (`.date-chip`): an evergreen ring with the month and day. Red ring when overdue, dashed amber when the date is not confirmed; the words beside it say the same.
- A screen that failed to load must say so. It must never look empty or caught up.
- The workspace switcher shows a mint or pink dot, so you always know which drawer you're in.
- Section titles are sentence case at 16px; no tracked uppercase labels.
- A source opens with its quote above the page and a way back to the answer. The words are marked solid evergreen in the Text view.
- Where a value came from is said plainly: read, worked out, by you.
- The conversation belongs to one workspace. Switching clears it and drops any reply still on its way.
- Links in running text are evergreen and underlined. They and the focus ring are the only evergreen that is not data.
- Cards are flat (border, no shadow). Only floating things (ask bar, composer, toast) cast a shadow. No blur.
- Dark theme stays true neutral; mint and pink become deep tints.

## Checks

- Look at 1920, 1440, 1024, 768, 390 and 320 px. No sideways scroll at any of them.
- Run `impeccable detect` and the design-taste `inspect.mjs` on `site/` after changes.
