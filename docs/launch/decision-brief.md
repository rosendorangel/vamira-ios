# Decision brief

_2026-12-13, session 1. Labels: **observed** (seen in this session), **documented** (vendor's own page), **inferred**, **unverified**._

## Verdict

Keep building, but reposition before spending on launch. The core loop works with Gemini on synthetic documents (observed: 24/25 reference checks). The category is no longer empty: several 2026 apps already promise "scan a letter, get a plain-language explanation and the deadline" with free tiers (documented). Vamira should not try to win on "AI explains your letter". It should win on **being provably right**: every answer opens the exact page, unclear facts are held for confirmation instead of guessed, and personal and business stay separate.

## Primary user (hypothesis, not validated)

**Primary: households that get consequential paper mail** (bills, insurance, government and medical letters), especially the person who handles paperwork for others (a parent, partner or relative). Trigger: a letter that asks for money or action by a date. Cost of error: late fees, lapsed coverage. Reason to return: the next letter, and "where is that letter from March?".

**Secondary: sole proprietors and freelancers** separating business receipts and invoices from personal mail at tax time.

Reasoning (inferred): the household case gives a weekly trigger and a sharp cost of error; small business needs exports, multi-user and accounting integrations that compete with Expensify and Dext, which is a larger build.

## Value proposition

> Photograph a letter. Vamira tells you what to do and by when, and shows you exactly where it says so. When a date or amount is unclear, it asks you instead of guessing.

## Top risks

1. **Commodity risk.** BuroBrain (live on iOS and Android; 5 free documents a month, Individual from $10.99, Family from $19.99), Clerkly (waitlist only; free, $12 and $35 a month, multiple entities), Filex AI, KnowDoc, and Gemini inside Google Drive all cover parts of the loop (documented). Cheapest disproof test: five interviews per segment asking about the last paperwork problem, before showing Vamira, and a landing page test with two messages ("explains letters" vs "shows you where it says so").
2. **Availability risk.** Vamira runs on Ro's computer; competitors are in app stores (observed / documented). No beta is possible without hosting (VAM-006) and paid AI (VAM-003).
3. **Trust risk.** Phone OCR can invent digits on a blurry photo (observed, VAM-007). A wrong amount stated confidently would destroy the "provably right" position.
4. ~~Dead funnel~~: fixed by Ro in session 2 (hello@vamira.app now forwards).

## Three priorities

1. **Make "provably right" true end to end:** confirmation for unclear dates (done), then amounts with source crops and retake prompts (VAM-007), workspace-scoped calendars (VAM-004).
2. **Open the funnel safely:** working early-access route (VAM-001), a hosted private beta with paid AI and a restore rehearsal (VAM-003, VAM-006), with Ro's approval of the cost.
3. **Validate the audience and price:** run the interview and usability study; landing-page message test at no cost.

## Explicit cuts and deferrals

- Defer TestFlight and the $99 Apple fee until the web beta shows repeat use (Home Screen web app is enough to test).
- Defer Google Drive / OneDrive / Dropbox sync shown as "Planned Phase 2" on Home: it does not serve the first-value moment.
- Defer Financial Insights and multi-user sharing until the primary segment is confirmed.
- Do not add email intake yet: new privacy and support burden.

## Owner decisions needed

1. Gemini billing before real documents (VAM-003). 2. Budget ceiling for a hosted beta (VAM-006).
