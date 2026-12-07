# Vamira: Design System

*Author: Rosendo Rangel · Tokens live in `web/src/styles.css`*

## Direction

Calm, paper-like and precise: a filing cabinet that feels considered rather than a dashboard. Warm neutral surfaces, one evergreen accent, hairline borders, very little shadow. Information density is moderate; whitespace does the grouping. No gradients, no oversized cards, no decorative illustration.

## Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#faf9f6` | `#111312` | App background (warm paper) |
| `--surface` | `#ffffff` | `#171a19` | Cards, inputs |
| `--surface-2 / -3` | `#f3f2ee / #ebe9e3` | `#1d201f / #252928` | Hover, selected, wells |
| `--border / -strong` | `#e4e2dc / #d2cfc7` | `#2a2e2c / #3a3f3c` | Hairlines, inputs |
| `--text / -2 / -3` | `#1b1d1c / #5b605d / #8a8f8b` | `#eceeed / #a8aeab / #767c79` | Primary, secondary, tertiary text |
| `--accent` | `#1f5f4f` | `#5fb39a` | Primary actions, links, focus |
| `--ok / --warn / --danger / --info` | green / amber / red / blue with `-soft` fills | lighter tints | Status only, never decoration |

Radius 6 / 10 / 14 px. Shadow-1 for resting cards, shadow-2 only for floating elements (ask bar, composer, toasts). Motion 120–180 ms on `cubic-bezier(0.2, 0.7, 0.2, 1)`; respects `prefers-reduced-motion`.

## Typography

System UI stack (SF Pro on Apple devices, Inter or Segoe elsewhere), 14 px base, 1.5 line height. Headings 22 px / 650 weight / −0.02em. Section labels are 12 px uppercase, +0.06em tracking, tertiary colour. Numbers use tabular figures; file names use the monospace stack.

## Components

- **Buttons:** primary (accent fill), default (surface + border), ghost, danger text; 34 px and 28 px sizes; icon-only buttons have `aria-label`.
- **Status badge:** pill with dot. Processing pulses. Colours map 1:1 to status.
- **Confidence meter:** 64 px bar + percentage; shown for filed documents.
- **Provenance chip:** `extracted` (green), `inferred` (blue), `edited` (neutral). This is the visual contract for "facts vs interpretations".
- **Simulated marker:** dashed outline chip wherever output comes from the rule-based engine.
- **Citation chip:** small accent-soft numeral inline in answers; each opens the source at the cited page. Source cards repeat the citation with title, page and snippet.
- **Review banner:** amber well listing every reason, with "Looks right, file it".
- **Date chip:** month (red, uppercase) over day, for deadlines.
- **Ask bar:** the universal entry point on Home; floating shadow; Enter to ask.

## Layout

Desktop: 232 px sidebar (workspace switcher at top, primary nav, settings, theme toggle, AI status), content max 1120 px (1320 px on document detail, two columns: sticky viewer + metadata). Mobile (≤ 860 px): sidebar becomes a bottom tab bar with a raised central Scan button, top bar with brand and workspace switcher, safe-area insets respected.

## Accessibility

Contrast targets WCAG 2.2 AA for text in both themes; visible focus ring on every interactive element; all icon buttons labelled; form fields labelled; status conveyed by text, not colour alone; reduced-motion honoured.

## Screens

See `docs/screenshots/`: Home, Documents (dark), Document detail, Assistant with citations, Mobile home.
