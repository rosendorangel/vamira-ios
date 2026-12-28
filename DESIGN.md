# Vamira design

*Author: Rosendo Rangel · Logo and website: "Opened mail", chosen 2026-12-28 · App: "achromatic ledger", 2026-12-12*

## The world

An envelope is opened, the letter inside is read, and the envelope becomes its record. One form runs the brand: **a pocket cut in a V with a page standing in it**. It is the logo, the hero, the month row and the small V arrows. Pages have one cut corner (top right). The insides of envelopes carry a printed **security tint**: small Vs for personal papers, waves for business.

## Shared tokens

| Role | Value | Where |
|---|---|---|
| Mark | "Page in the V": evergreen V `#1f5f4f`, leaf page `#62c08c`; on dark, white V and mint page. Small cut (wider gap) at 48 px and below. Source set: project files `vamira-logo/Page in the V/` | `BrandMark` in `web/src/components/ui.tsx`, `web/public/`, `site/`, `ios-app/` |
| Typeface | Familjen Grotesk (site and wordmark, self-hosted in `site/fonts/`). Bricolage Grotesque (app, `@fontsource-variable/bricolage-grotesque`) | |
| Ground | White on the site, `#f2f5f2` in the app | Page background |
| Ink | `#0f1211` | Text, the app's primary buttons |
| Muted | `#4f5852` site, `#555c57` app | Secondary text, never lighter than 4.5:1 |
| Deep green | `#123f35` | Site: hero and trust fields |
| Evergreen | `#1f5f4f` | The mark; selected states on the site; data in the app |
| Mint | `#c3edce` | Personal |
| Pink, wine | `#f8c7c9`, `#7d2430` | Business |

## Website (Persuade)

- Hero: the logo at full scale. A letter rises out of an envelope; its key values are highlighted; the envelope front carries the name, folder and date. Choosing another letter drops this one back in and brings the next out. Business letters turn the envelope pink.
- Colour owns whole regions: deep green, pink, white, mint. No region uses a gradient.
- Type: one family, 650 weight for headings. Seven sizes (16, 18, 22, 28, 36, 61, 96 px at desktop). Headlines two lines at most. No eyebrows, no monospace, no section numbers.
- Buttons are 6 px rectangles. Paper has the cut corner; buttons do not.
- No shadows and no thin divider lines. Things separate by space, by a pale tint (`--pale`) or by a whole field of colour. The one rule is the letterhead line on the sample letter.
- Motion: things rise out of pockets. The hero letter leads; the phone and the month pages repeat it as you scroll; other parts settle into place once. The assistant recording plays only on screen and has a Pause button. Under reduced motion nothing moves and nothing is hidden. The early-access form never animates.
- App screens are real, taken from the seeded demo account with Gemini reading the documents. Each has a phone version (`*-phone.webp`) so the text stays readable. `site/img/ask.mp4` is a real recording of one question.
- `site/sw.js` must stay. The old travel site left a service worker in visitors' browsers that keeps showing its saved page; this file removes it.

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

- Look at 1440, 820, 390 and 320 px. No sideways scroll at any of them.
- Run `impeccable detect` and the design-taste `inspect.mjs` on `site/` after changes.
