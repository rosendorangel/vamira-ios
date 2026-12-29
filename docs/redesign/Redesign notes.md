# Redesign notes: from paperwork to proof

*Author: Rosendo Rangel · 2026-12-28 · Status: built on a branch, not published*

## Audit

| Where | What was found | What changed |
|---|---|---|
| Site | "Opened mail" explained filing well, but the promise that answers can be checked arrived late and only as a video | The first screen now shows the answer and the page it came from. Visitors can try it themselves |
| Site | Nothing on the site was tested against the app's own rules | `site/sample.js` holds the only copy of the sample papers. `server/test/site-sample.test.ts` checks it against the app |
| App | Opening a source left the conversation; coming back lost it | The conversation stays until you switch workspace, sign out or start a new one |
| App | A source link opened a page but not the words | Each source shows its quote. "Show the words" marks it in the document's text |
| App | An answer drawn from the AI summary was labelled page 1 even when the value was on page 2 | The page is now found from the document itself (`server/src/search/quote.ts`) |
| App | "Extracted", "inferred" and OCR percentages were jargon | "Read", "worked out", "by you", and plain sentences |
| App | An open document stayed in the address after switching workspace | Switching goes to that workspace's document list |

### Where the brief and the project differ
- The brief describes "Sorting room". That design was already gone: the site became "Opened mail" earlier the same day. This redesign replaces it.
- The logo is "Page in the V", approved the same day. Ro then asked for rounder edges, the V used as the V of the name, and colors that suit blue. Ro chose Quicksand lettering and "Shades of blue with sand" from three options each, seen on the real page.
- The app keeps its quiet layout and Bricolage Grotesque, and takes the same blues.
- Email forwarding, cloud import, shared workspaces, payment tracking and an App Store app don't exist, so the site lists them as "Not yet". Reminders go to Tasks and a private calendar link only.

## Creative decision

One invoice stays recognisable from paper to checked answer. The folded corner and the deep blue source mark are the only recurring details.

Three studies used the same words (`captures/hero study 1–3.webp`):
1. **Type-led.** One-line headline over a wide stage. Clearest at every size. Chosen as the base.
2. **Motion-led.** Papers fan out. Lively, but the promise was hard to read when still. Its opening was kept.
3. **Interface-led.** The answer beside the page. Best proof, weakest opening. Its ending was kept.

One lesson from each benchmark site:
- **Notion** puts the working product right under a short headline.
- **Dropbox** gives one action and one plain sentence about files.
- **Apple** leads with one large, recognisable object and gives playback a visible control.

## Tokens (website)

| Role | Value | Contrast of text on it |
|---|---|---|
| Midnight: ink, buttons, sample section | `#17213b` | white 15.9 |
| Ivory: page | `#fcfaf4` | ink 15.3, muted 6.6 |
| Pale sky: stage, start (decorative only) | `#d6e8ef` | ink 12.6 |
| Deep blue: the selected source, privacy section | `#27456a` | white 9.8 |
| Sand: Personal, always beside the word | `#e6d6bb` | ink 11.2 |
| Sky: Business, always beside the word | `#b7d8e4` | ink 10.6 |
| Amber: needs review | `#8f5a00` on `#fbf0dc` | 5.1 |

Type: Instrument Sans for everything, Instrument Serif italic only for "See the page." Both are self-hosted under the Open Font License. Rows of numbers use tabular figures.

## Motion: "From paperwork to proof"

Five seconds, one timeline, in `site/main.js`. The page's own markup is the last frame, so stopping early is always safe.

| Seconds | What happens |
|---|---|
| 0–1.0 | Three papers fan out and the invoice comes forward |
| 1.0–1.6 | It is read; the total and due date get a pale mark |
| 1.6–2.3 | The papers settle into named rows |
| 2.3–3.1 | The due date becomes a reminder |
| 3.1–3.9 | The total becomes a fact and the invoice opens again |
| 3.9–5.0 | The question is asked, the answer arrives and its source turns solid deep blue |

- Plays once when it comes into view and pauses off screen. The button says "Skip" while playing, then "Replay".
- Touching the example, using the keyboard in it, resizing, or pressing "Try a sample document" ends it at once.
- On phones the invoice stays put and the filing step is left out.
- With reduced motion, or without the script, the finished example shows straight away. If the script fails to load it appears after 2.5 seconds.
- Easing `cubic-bezier(.2, .7, .2, 1)`. Everything else on the site moves for 180 ms or less, apart from the 300 ms workspace colour change.

## Update, 2026-12-29: folder shelf

The first screen is now an interactive shelf of eight folders. "Paper to proof" follows it and starts from the paper in the open folder.

| Part | What it does |
|---|---|
| Shelf | Folders stand on a diagonal. The chosen one comes forward, its cover tips open and its paper rises. Movement takes 360 ms |
| Index | Eight buttons with counts. This is the control for keyboards and screen readers |
| Action | Names the open folder and its count, for example "Explore invoices, 2 papers" |
| Story | 4.4 seconds from the folder's paper to the marked source. Skip, Replay and "Back to the folders" |
| App | The same folder shapes, small, above the document list. Movement takes 160 ms |

Drawn with CSS 3D transforms and SVG. No animation library, no new dependency and no outside assets were added.

Pictures and two short recordings are in `captures/folders/`: the four website frames, the first screen before the change, and the app in light and dark, each for desktop and phone.
