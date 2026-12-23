# Vamira design: "Sorting room"

*Author: Rosendo Rangel · Chosen 2026-12-12 · Applies to the website (`site/`) and the app (`web/`)*

## The world

A letter arrives, gets read, is sorted into the right slot and is stamped with the date that matters. Vamira's pages are built from that moment. One shape runs the system: the **postmark circle**, which carries a document's deadline. Two colours stand for the two sides of the product: **mint for personal**, **pink for business**. Evergreen, the colour of the original Vamira mark, is kept as the one strong hue.

## Shared tokens

| Role | Value | Where |
|---|---|---|
| Typeface | Bricolage Grotesque (variable, self-hosted) | Everything. Site: `site/fonts/`. App: `@fontsource-variable/bricolage-grotesque` |
| Ground | `#f5f7f4` site, `#f2f5f2` app | Page background, a sage step off white |
| Ink | `#0b0d0c` / `#0f1211` | Text, the app's primary buttons |
| Muted | `#545b56` / `#555c57` | Secondary text, never lighter than 4.5:1 |
| Evergreen | `#1f5f4f` | Site: the action and the big fields. App: data only (confidence, deadline stamps, citations) |
| Mint | `#c3edce` | Personal workspace, the hero postmark, the footer |
| Pink | `#f8c7c9` | Business workspace |
| Mark | "Marked page" (F1): evergreen disc with a bookmark ribbon cut in; mint on dark; small cut below 48 px. Source set: project files `vamira-logo/F1 production/` | `web/public/icon.svg`, `site/icon.svg`, `BrandMark` in `web/src/components/ui.tsx` |

## Website (Persuade)

- Hero: a postmark circle 118vh across, cropped by the right edge, with the deadline set around its ring. The live sorter sits inside it: pick a sample letter and watch it read, named, filed and stamped.
- The circle returns as the round buttons, the stage behind the screenshot in "It shows its work", the rounded ends of the how-it-works bar and the tiles.
- Type: five steps (display, heading, statement, body, small). Headlines two lines at most.
- No eyebrows, no gradients, no shadows at rest (only the product fragments marked `data-ui`), no monospace, no index numbers.
- Motion: one signature move (the index with preview of real app screens), staggered entrances, the slowly turning postmark ring, press feedback on every control. All of it calms down under reduced motion.

## App (Operate, "achromatic ledger")

- Chrome holds no colour. The primary button is near-black; evergreen goes only on data.
- Deadlines are drawn as postmarks (`.date-chip`): an evergreen ring with the month and day. Red ring when overdue, dashed amber when the date is not confirmed; the words beside it say the same.
- A screen that failed to load must say so. It must never look empty or caught up.
- The workspace switcher shows a mint or pink dot, so you always know which drawer you're in.
- Section titles are sentence case at 16px; no tracked uppercase labels.
- Links in running text are evergreen and underlined. They and the focus ring are the only evergreen that is not data.
- Cards are flat (border, no shadow). Only floating things (ask bar, composer, toast) cast a shadow. No blur.
- Dark theme stays true neutral; mint and pink become deep tints.

## Checks

- `design-taste-frontend` inspector: 0 FAIL at 1440, 768 and 390 px for `site/index.html`.
- `impeccable detect`: no findings beyond large-type contrast on the inactive rows of the site's app index (3.6:1, passes for large text).
