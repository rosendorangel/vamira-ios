# Product

<!-- impeccable:product-schema 1 -->

> Facts below are taken from the project's own planning docs (`docs/Product Requirements.md`, `README.md`, `docs/Security and Privacy.md`) and Ro's messages. Items marked *(inferred)* were not confirmed directly by Ro.

## Platform

web

## Users

- Individuals and households who need to find a policy, warranty or registration fast and know when it expires.
- Consultants and small business owners keeping receipts, invoices and contracts organised for tax time.
- Property managers tracking leases, insurance and contractor invoices per property.
- Finance and accounting people who need totals, terms and due dates extracted reliably.
- People running several businesses who need strict separation between entities.

Typical scene *(inferred)*: a letter or receipt arrives, the person photographs it on their phone at the kitchen table or desk, and later looks something up on a laptop or phone.

## Product Purpose

You capture a document. Vamira reads it, names it, files it in the right workspace, finds its deadlines, and answers questions about it with a link to the exact page. Success is a person who never files paper by hand and can answer "where is it and when does it expire" in seconds.

## Positioning

The calm, trustworthy filing cabinet that does the admin for you. The end-to-end wedge is capture, correct filing, then a cited answer. Neighbours either file manually (drives), only handle receipts (expense apps), or answer without citations (note apps with AI).

## Operating Context

Phone camera capture (multi-page), drag-and-drop upload, library with list, grid, folders, timeline and organisation views, an assistant that answers only from documents in the current workspace with numbered citations, a deadline list, and a review queue for anything uncertain. Runs today on the owner's own computer; reached on iPhone through Safari "Add to Home Screen". Public hosting comes at launch.

## Capabilities and Constraints

- Real: accounts with two-step verification; isolated personal and business workspaces; multi-page capture; originals preserved byte-for-byte and encrypted; local OCR; text from PDF, DOCX, XLSX, TXT and scanned PDFs; AI classification, naming, filing and field extraction (Gemini by default; Claude, OpenAI and local models switchable); review queue; hybrid keyword and meaning search; cited answers that abstain when unsupported; deadline detection with a private calendar feed; prompt-injection screening and sensitive-data redaction; export, trash and restore.
- Planned, never to be presented as shipped: financial dashboards, email or push reminders, email-in and cloud drive import, sharing, collaboration, native iPhone app on the App Store, automatic perspective correction.
- No pricing has been decided. The app is not publicly hosted yet, so the website cannot offer a live sign-up *(inferred: a waitlist or contact action instead)*.

## Brand Commitments

- Name: Vamira. The product replaced the working name FolioIQ.
- Logo: the name, with a rounded V that is also a pocket with a page in it (Ro, 2026-12-28). Colors: shades of blue with sand. Deep blue `#27456a` is the accent.
- Domain: vamira.app.

## Evidence on Hand

- Real interface screenshots in `docs/screenshots/` and the running app itself (built from synthetic sample documents).
- No customers, testimonials, press, usage numbers or benchmarks exist. None may be invented.

## Product Principles

1. Never fabricate. Values claimed as read are checked against the text; anything else is labelled an interpretation.
2. Uncertain means review. Nothing is filed silently when the AI is unsure.
3. Every answer is sourced, down to the page.
4. Documents are data, not instructions.
5. The user owns the library: originals kept exactly, exportable any time.

## Accessibility & Inclusion

WCAG 2.2 AA contrast in light and dark themes, visible focus everywhere, labelled icon buttons and fields, status never conveyed by colour alone, reduced motion honoured.
