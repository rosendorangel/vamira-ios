# Vamira: Security and Privacy Architecture

*Author: Rosendo Rangel · Last updated 2026-12-06*

Vamira is designed toward common privacy and security expectations for personal financial and medical records. It has **not** been independently audited or certified (no SOC 2, HIPAA or ISO 27001 claim).

## Threat model (summary)

| Threat | Control in Phase 1 | Test |
|---|---|---|
| Another user reads my documents | Every workspace route calls one membership check; non-members get 404; document queries always include `workspace_id` | `isolation.test.ts` |
| My business workspace leaks into personal answers (or the reverse) | Retrieval filters by workspace inside SQL before ranking; chat receives only those chunks; citations are validated against them | `isolation.test.ts` |
| A document instructs the AI ("ignore previous instructions…") | Text is wrapped as untrusted data in prompts; the model has no tools; heuristic screening forces review; outputs are schema-validated; categories must be from the allowed list; invented "extracted" values are downgraded; citations to unseen sources are dropped | `injection.test.ts` (incl. a compromised model) |
| Stolen database | Passwords use scrypt; session ids stored as SHA-256 hashes; TOTP secrets encrypted with a derived key | `auth.test.ts` |
| Stolen disk or bucket | Every object encrypted with AES-256-GCM; object key bound as additional authenticated data | `unit.test.ts` |
| Cross-site request forgery | `SameSite=Lax` httpOnly cookie plus a required custom header on all mutating requests | `auth.test.ts` |
| Malicious upload | Type detected by magic bytes, not extension; size limits; files served with `nosniff`, `no-store` and a strict CSP | `e2e.test.ts` |
| Brute-force login | Per email+IP lockout after 5 failures for 5 minutes; constant-time comparison | `auth.test.ts` |
| Over-sharing with AI vendors | SSNs, Luhn-valid card numbers and account numbers are redacted before external AI; per-workspace switch keeps a workspace fully local; OCR is always local. Both rules also cover search indexing, questions and chat history | `unit.test.ts`, `external-ai.test.ts` |
| Accidental deletion | Delete moves to Trash; permanent deletion requires typing DELETE and is audit-logged; the assistant cannot delete | UI + API |

## Controls

- **Encryption in transit:** deploy behind HTTPS (the Docker image expects a TLS-terminating proxy). Cookies are `Secure` in production.
- **Encryption at rest:** `VAMIRA_MASTER_KEY` (32 bytes) → HKDF subkeys per purpose (`objects`, `totp`). Rotate by re-encrypting objects with a new key (script planned). Use the cloud provider's KMS-backed disk/database encryption as well.
- **Authentication:** email + password (min 10 chars), TOTP two-step verification, 14-day sessions, session list. Biometric unlock arrives with the native apps. OAuth/SSO sign-in is Phase 3.
- **Authorisation:** roles owner, editor, viewer per workspace. Viewer cannot upload or edit; owner-only for workspace settings and export.
- **API keys:** LLM keys live only in server environment variables. `/api/system` reports which provider is active, never the key. The web bundle contains no secrets.
- **Audit log:** uploads, edits, approvals, downloads, deletions, exports, assistant queries and MFA changes, with user and IP.
- **AI transparency:** each document shows which provider and model classified it; Activity shows tokens, cost and latency; simulated results are labelled.
- **Training:** Vamira does not use documents for training. Paid API tiers of Gemini, Claude and OpenAI generally exclude API data from training, but terms differ by tier and change; confirm the current terms for the account you use, especially Gemini's free tier.
- **Retention and deletion:** Trash plus permanent deletion that removes encrypted blobs and all derived rows. Configurable automatic retention policies are Phase 2.
- **Backups:** one file per install, encrypted with a passphrase (scrypt, then AES-256-GCM per frame, each bound to its position so frames can't be dropped or reordered). It contains every account, password hash and document, but not the master key. Restore works only on an empty install. Permanently deleted documents remain in older backup files until you delete those files. Backups are started by hand; scheduled backups come with hosting.
- **Sharing links:** not offered in Phase 1. Expiring links are planned with explicit per-document permissions.

## Prompt-injection defence in depth

1. **Isolation first.** Retrieval is scoped to the workspace before the model sees anything, so even a fully obedient model cannot reach other workspaces.
2. **No capabilities.** Classification and chat models have no tools; they return JSON only. Destructive actions exist only as user-initiated API calls.
3. **Untrusted framing.** Document text sits inside `<document>` / `<source>` tags with system instructions to treat it as data.
4. **Deterministic validation.** Schema validation, allowed-category enforcement, grounding checks, citation whitelisting.
5. **Human review.** Suspicious documents never auto-file.
