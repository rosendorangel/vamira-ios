# Vamira: Design System

*Author: Rosendo Rangel · Tokens live in `web/src/styles.css`*

## Direction

"Sorting room" (chosen by Ro, 2026-12-12; full record in `DESIGN.md` at the repo root). The colors changed to "Shades of blue with sand" on 2026-12-28. The app is a quiet ledger: the primary button is midnight, and deep blue marks data only (confidence, citations, deadline postmarks). Workspaces are coded sand (personal) and sky (business). Flat cards with one hairline border, no gradients, no blur, shadows only on floating elements.

## Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f1f5f8` | `#0f131b` | App background (cool paper) |
| `--surface` | `#ffffff` | `#161b25` | Cards, inputs |
| `--surface-2 / -3` | `#ecf1f5 / #e0e7ee` | `#1c222e / #252d3b` | Hover, selected, wells |
| `--border / -strong` | `#dde4ea / #c7d1da` | `#2a3240 / #3b4555` | Hairlines, button edges |
| `--control-border` | `#7a8590` | `#717c8d` | The edge of every field. At least 3:1, so a field is visible as a field |
| `--text / -2 / -3` | `#10151d / #525b66 / #5c6671` | `#ebeff4 / #a7b0bd / #929dac` | Primary, secondary, tertiary text. All pass 4.5:1 |
| `--primary` | `#17213b` | `#ebeff4` | Primary buttons, scan button |
| `--accent` | `#27456a` | `#85bcd2` | Data: confidence, deadline stamps, citations. Also text links and focus |
| `--personal / --business` | `#e6d6bb / #b7d8e4` | `#554a35 / #2a4c5b` | Personal / business workspace identity |
| `--ok / --warn / --danger / --info` | green / amber / red / blue with `-soft` fills | lighter tints | Status only, never decoration |
| `--fs-xs … --fs-xl` | 12, 13, 15, 16, 22, 26 px | same | The type scale. 12 is for short labels, never for a sentence someone must act on |
| `--s1 … --s8` | 4, 8, 12, 16, 20, 24, 32 px | same | Spacing, on a 4 px grid |
| `--ctl / --ctl-sm` | 36 / 32 px, both 44 px at 860 px and below | same | Control height. Touch layouts change here, not per component |
| `--dur` | 150 ms | same | State changes. Things that appear take 180 ms |

Radius 6 / 8 px, pills for status and the ask bar. Shadow only on floating elements (ask bar, composer, toast, dialog). `prefers-reduced-motion` turns all motion off.

## Typography

Bricolage Grotesque (variable, bundled with the app), 15 px base, 1.5 line height. Page titles 26 px / 620 / −0.03em. Section titles 16 px / 620, sentence case. Two sizes sit outside the scale on purpose: 11 px inside the postmark and the file icon, 17 px for the wordmark and the day in the postmark. Numbers use tabular figures; file names use the monospace stack.

## Components

All in `web/src/components/`. Use these before writing new markup.

| Component | File | What it guarantees |
|---|---|---|
| `PageHead` | `ui.tsx` | One `h1`, the browser tab title, a sub line, and the page's main action |
| `Field` | `ui.tsx` | A visible label tied to its input, plus a hint tied by `aria-describedby` |
| `Segmented` | `ui.tsx` | A labelled group of buttons with `aria-pressed` |
| `DocRow` | `ui.tsx` | One document in any list: title, sender, category, date, and either its status or how sure the reading is |
| `DeadlineRow`, `DateChip` | `ui.tsx` | One deadline. The whole row opens the document; buttons sit above that link |
| `StatusBadge`, `Confidence`, `Simulated` | `ui.tsx` | Status in words with a colour, "92% sure", and the dashed marker for rule-based output |
| `Dialog`, `ConfirmDialog` | `Dialog.tsx` | A native `<dialog>`: focus stays inside, Escape closes, focus returns to the button that opened it. `sheet` docks it to the bottom on phones. `ConfirmDialog` can require a typed word |
| `SkeletonList`, `ErrorState`, `StaleNotice`, `Empty` | `states.tsx` | The four states below |
| `I.*` | `icons.tsx` | One stroke icon set. Decorative icons are `aria-hidden`; icon-only buttons have a label |

**Postmark.** Solid deep blue ring: a confirmed deadline. Red ring: overdue. Dashed amber ring: the date is not confirmed. The row always says the same thing in words.

**Provenance chip.** `extracted` (green), `inferred` (blue), `edited` (neutral). This is the visual contract for "facts vs interpretations".

**Citation chip.** A small accent-soft numeral in an answer. It opens the source at the cited page.

**Buttons.** One near-black primary per view or task. Default is surface plus border. `danger` is red text for an action that can be undone; `danger-solid` is only used inside a confirmation.

## States

Every screen that loads data uses `useResource` (`state.tsx`) and shows exactly one of these:

1. **Loading:** a skeleton in the shape of the list, never a zero or "nothing here".
2. **Error:** what could not be loaded, that documents are not affected, and Try again. A failed load must never look like an empty account.
3. **Stale:** if a refresh fails but older data is on screen, keep the data and say it may be out of date.
4. **Empty:** says which kind of empty it is (first use, no filter match, nothing in Trash) and offers the next step.

A lost session returns to sign-in. An unreachable server says so instead of showing the sign-in form.

## Interaction patterns

- **Undo before confirm.** Reversible actions (Done, Dismiss) happen at once and offer Undo in the toast. Moving to Trash asks once. Permanent deletion needs a typed word.
- **Review.** One decision at a time, with its evidence. An unclear date is settled first (Confirm, See it on page 1, Change date); until then, filing is a secondary button that says what it skips. Then "Looks right, file it" or "Correct the details". When other documents wait, offer "Next to review".
- **Dates.** Always show how long is left. After 60 days, also show the full date with its year. An unconfirmed date never counts as a deadline until someone confirms it.
- **Errors stay next to the thing that failed.** Toasts are for results, not for problems someone must fix.
- **An all-clear must be earned.** Home says "Nothing needs you right now" only after the full list of deadlines has loaded.
- **Plain words.** Engine names, thresholds and model ids go under "Technical details" in Settings.
- **Navigation moves focus** to the new page's content and scrolls to the top.

## Layout

Desktop: 232 px sidebar, content max 1120 px (820 px for reading pages, 1320 px on document detail with a sticky viewer beside the metadata). At 980 px Home becomes one column; at 1100 px document detail does.

Phone (860 px and below): bottom tab bar with a raised, labelled Scan button; the header has the brand, the workspace switcher and Menu, which holds Activity, Insights, Workspaces, Settings, theme and sign out. Inputs are 16 px so Safari does not zoom. Below 600 px, titles wrap to two lines rather than being cut, and row actions move under the text. Safe-area insets are respected.

## Accessibility

Target: WCAG 2.2 AA in both themes. Text passes 4.5:1 and field edges and focus rings pass 3:1. There is a skip link, a visible focus ring on every stop, labelled controls and dialogs, and status is always in words as well as colour. Checked with axe and a keyboard pass; the full audit write-up is kept privately, outside the repo.

## Screens

The images in `docs/screenshots/` are from 2026-12-15 and show the earlier design.
