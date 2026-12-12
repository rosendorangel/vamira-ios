# Vamira: Design System

*Author: Rosendo Rangel · Tokens live in `web/src/styles.css`*

## Direction

"Sorting room" (chosen by Ro, 2026-12-12; full record in `DESIGN.md` at the repo root). The app is an achromatic ledger: the chrome holds no colour, the primary button is near-black, and evergreen marks data only (confidence, citations, deadline postmarks). Workspaces are coded mint (personal) and pink (business). Flat cards with one hairline border, no gradients, no blur, shadows only on floating elements.

## Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f2f5f2` | `#111312` | App background (sage) |
| `--surface` | `#ffffff` | `#171a19` | Cards, inputs |
| `--surface-2 / -3` | `#eef1ee / #e4e9e4` | `#1d201f / #252928` | Hover, selected, wells |
| `--border / -strong` | `#e1e6e1 / #cdd4cd` | `#2a2e2c / #3a3f3c` | Hairlines, inputs |
| `--text / -2 / -3` | `#0f1211 / #555c57 / #6b726d` | `#eceeed / #a8aeab / #8a908c` | Primary, secondary, tertiary text |
| `--primary` | `#121514` | `#eceeed` | Primary buttons, scan button |
| `--accent` | `#1f5f4f` | `#5fb39a` | Data: confidence, deadline stamps, citations, focus |
| `--mint / --pink` | `#c3edce / #f8c7c9` | `#2c4a35 / #4d2f31` | Personal / business workspace identity |
| `--ok / --warn / --danger / --info` | green / amber / red / blue with `-soft` fills | lighter tints | Status only, never decoration |

Radius 6 / 8 px. Shadow only on floating elements (ask bar, composer, toasts). Motion 120–180 ms on `cubic-bezier(0.2, 0.7, 0.2, 1)`; respects `prefers-reduced-motion`.

## Typography

Bricolage Grotesque (variable, bundled with the app), 14.5 px base, 1.5 line height. Page titles 26 px / 620 / −0.03em. Section titles 15 px / 620, sentence case. Numbers use tabular figures; file names use the monospace stack.

## Components

- **Buttons:** primary (accent fill), default (surface + border), ghost, danger text; 34 px and 28 px sizes; icon-only buttons have `aria-label`.
- **Status badge:** pill with dot. Processing pulses. Colours map 1:1 to status.
- **Confidence meter:** 64 px bar + percentage; shown for filed documents.
- **Provenance chip:** `extracted` (green), `inferred` (blue), `edited` (neutral). This is the visual contract for "facts vs interpretations".
- **Simulated marker:** dashed outline chip wherever output comes from the rule-based engine.
- **Citation chip:** small accent-soft numeral inline in answers; each opens the source at the cited page. Source cards repeat the citation with title, page and snippet.
- **Review banner:** amber well listing every reason, with "Looks right, file it".
- **Date chip (postmark):** evergreen ring with the month over the day, for deadlines. The same circle is the website's motif.
- **Ask bar:** the universal entry point on Home; floating shadow; Enter to ask.

## Layout

Desktop: 232 px sidebar (workspace switcher at top, primary nav, settings, theme toggle, AI status), content max 1120 px (1320 px on document detail, two columns: sticky viewer + metadata). Mobile (≤ 860 px): sidebar becomes a bottom tab bar with a raised central Scan button, top bar with brand and workspace switcher, safe-area insets respected.

## Accessibility

Contrast targets WCAG 2.2 AA for text in both themes; visible focus ring on every interactive element; all icon buttons labelled; form fields labelled; status conveyed by text, not colour alone; reduced-motion honoured.

## Screens

See `docs/screenshots/`: Home, Documents (dark), Document detail, Assistant with citations, Mobile home.
