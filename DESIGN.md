# Vamira design

*Author: Rosendo Rangel · Logo: "Rounded V name" and color theme "Shades of blue with sand", 2026-12-28 · Website: "Folder shelf", 2026-12-29, leading into "Paper to proof", 2026-12-28 · App: "achromatic ledger", 2026-12-12, with the folder shelf added 2026-12-29*

## The world

One paper stays recognisable from the pile to a checked answer. A question gets a value, and the value points back to the words on the page. The logo is the name itself: **its V is a pocket with a page standing in it, followed by "amira"**. Every corner is rounded. Pages have one folded corner (top right).

## Shared tokens

| Role | Value | Where |
|---|---|---|
| Logo | Deep blue V `#27456a`, sky page `#85bcd2`, pale fold `#d3e9f1`, midnight letters; on dark, V and letters are white. Letters are Quicksand Bold (SIL Open Font License), outlined, never typed. In running text the name is typed normally. The V alone is only for square spots. Source set: project files `vamira-logo/Rounded V name/` | `web/src/components/Logo.tsx`, `#logo` in `site/index.html`, `web/public/`, `site/`, `ios-app/` |
| Typeface | Site: Instrument Sans, plus Instrument Serif italic for "See the page." only (`site/fonts/`). App: Bricolage Grotesque | |
| Ground | Ivory `#fcfaf4` on the site, cool paper `#f1f5f8` in the app | Page background |
| Ink | Midnight `#17213b` on the site; in the app, text `#10151d` and buttons `#17213b` | Text, primary buttons |
| Muted | `#505a73` site, `#525b66` app | Secondary text, never lighter than 4.5:1 |
| Deep blue | `#27456a` (`#85bcd2` on dark) | The V, and **the selected source** on the site and in the app |
| Pale sky | `#d6e8ef` | Site only, decorative. Never a status |
| Sand, sky | `#e6d6bb`, `#b7d8e4` | Personal, Business. Always beside the word |
| Folders | Blue `#85bcd2`, coral `#ea9783`, amber `#e9bb63`, each with a darker back and a lighter lip | Kinds of paper, on the site and in the app. Never a workspace, never a status. Blue is the default; insurance, medical and legal are coral; receipts and warranties are amber. Dark theme deepens all three, and the label stays dark ink. On the website the open folder is always deep blue, whatever its kind: it is the one dark anchor on the page |

## Website (Persuade, "Paper to proof")

- The first screen is a shelf of eight folders on a diagonal. One is open, and its paper stands above the cover with one value marked. The index beside it is the real control: every folder is a button there, the drawn shelf is hidden from screen readers, and the action names the open folder and its count.
- The action carries that paper into the story below, which ends on the checked answer. Only one thing moves at a time: the first opening ends before the story can start.
- Order: folder shelf, page to proof, hands-on sample, unclear date, two workspaces, the real app, privacy, questions, one action.
- `site/sample.js` is the only copy of the sample papers. Page numbers and quotes come from where a value sits. It also holds the folders. After changing it, run `npm run site:markup --workspace server` to rewrite the marked blocks in `index.html`; `server/test/site-sample.test.ts` fails when they differ.
- The open folder's tab rises with its paper. In the story the invoice never gets smaller than about a third of its size.
- Pointing at a folder, or reaching its row by keyboard, tips the cover and shows the paper's edge. Only a click, a tap or Enter opens it.
- On phones the action is repeated between the shelf and the index.
- The story from folder to checked answer takes 4.4 seconds and plays once per choice, with Skip and Replay. The markup is its last frame. Timings are in `docs/redesign/Redesign notes.md`.
- Colour owns whole regions, with no gradient fills. Only paper casts a shadow. Headlines two lines at most. No eyebrows, no section numbers.
- App pictures are real, taken with Gemini reading made-up papers. Each has a phone version.
- Claim only what the app does today. Everything else goes under "Not yet".
- `site/sw.js` must stay. The old travel site left a service worker in visitors' browsers that keeps showing its saved page; this file removes it.

## App (Operate, "achromatic ledger")

- Chrome holds no colour. The primary button is midnight; deep blue goes only on data.
- Deadlines are drawn as postmarks (`.date-chip`): a deep blue ring with the month and day. Red ring when overdue, dashed amber when the date is not confirmed; the words beside it say the same.
- A screen that failed to load must say so. It must never look empty or caught up.
- With one Personal and one Business workspace, both names stay visible and a sand or sky indicator glides between them in 150 ms. With more, it is a list with a sand or sky dot. The indicator also follows a finger or mouse: past the middle or a quick flick switches on release, sliding back cancels. Only the indicator moves; documents never animate between workspaces.
- Pages added on Scan wait in the workspace they were added to. The other workspace only says how many are waiting, and moves them when asked.
- Those pages stay on the device until they are uploaded, and signing out erases them. Tapping one shows it large, to zoom, retake or remove. "Blurry?" is a hint and never blocks.
- On iPhone and iPad a PDF is shown as one picture per page, and Share replaces Download.
- Uploading, reading, review and filing are shown as four separate steps. The paper settles into its folder in 240 ms, and the button says "Filed in ...", only after the server confirms it.
- A failed upload keeps what was sent and offers "Try again". Sending the same file twice keeps one copy.
- Section titles are sentence case at 16px; no tracked uppercase labels.
- The library is a shelf of folders above the list. From 1280 px it has three parts: folder index, files, and the original page. The index is the control there and the shelf is a pointer shortcut; below 1280 px the shelf is the control. "Hide folders" is remembered.
- Folders open in 160 ms and never move on their own. With reduced motion they change without moving.
- Leaving a document returns to the same folder, row and height. Switching workspace forgets all three.
- Every value says how it is known: "By you", "Not confirmed" or "Worked out" stands under it, and a corrected value still shows what the page says.
- On phones, status, sort and Trash sit behind one Filter button so the first document stays high on the screen.
- A value either points to its exact words or says "Check original". Nothing is highlighted unless the words are really on that page.
- A source opens with its quote above the page and a way back to the answer. The words are marked solid deep blue in the Text view.
- Where a value came from is said plainly: read, worked out, by you.
- The conversation belongs to one workspace. Switching clears it and drops any reply still on its way.
- Links in running text are deep blue and underlined. They and the focus ring are the only deep blue that is not data.
- Cards are flat (border, no shadow). Only floating things (ask bar, composer, toast) cast a shadow. No blur.
- Dark theme uses blue-black surfaces and sky `#85bcd2` as the accent; sand and sky become deep tints.

The palette starts from combination 167 in the Japanese color book (pale king's blue, ecru, Vandar Poel's blue), adjusted for contrast.

## Checks

- Look at 1920, 1440, 1024, 768, 390 and 320 px. No sideways scroll at any of them.
- Run `impeccable detect` and the design-taste `inspect.mjs` on `site/` after changes.
