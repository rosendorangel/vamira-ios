# Vamira launch record

The persistent record for taking Vamira from MVP to launch. Start with [STATUS.md](STATUS.md).

| Document | What it holds |
|---|---|
| [STATUS.md](STATUS.md) | Branch, verdicts, pending approvals, reproduction commands, next task |
| [decision-brief.md](decision-brief.md) | Verdict, primary user, value proposition, risks, priorities, cuts |
| [evidence-register.md](evidence-register.md) | Capability map, scenario results, screens, competitor scan, research |
| [competitor-comparison.md](competitor-comparison.md) | Six-task comparison with BuroBrain, Clerkly, Google Drive |
| [backlog.md](backlog.md) | Prioritized backlog with acceptance tests |
| [implementation-log.md](implementation-log.md) | What changed each session, how it was verified, rollback |
| `evidence/` | JSON reports from live runs and screenshots (synthetic data only) |

## The reference scenario

Run before and after every major change. Synthetic documents in `server/test/reference/scenario.ts`:

- **A** Personal letter, issued March 2, 2027; page 2 says "Pay $148.20 by April 15, 2027."
- **B** Business invoice from the same sender, $1,482 due April 18, 2027.
- **C** Receipt, "Paid in full", purchase date only.
- **D** Clinic statement with a blurry amount and the ambiguous date 04/05/2027.
- Re-import A, correct it, reprocess, delete it; ask an unsupported question.

Checks marked live-only measure model quality and are skipped for the offline engine. Known gaps are reported but not yet required (see `KNOWN_GAPS` in the harness).
