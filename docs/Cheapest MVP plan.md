# Cheapest path to a working Vamira MVP

Decided 2026-12-12: get to a working MVP at the lowest cost, then build from there.

| Piece | Choice for the MVP | Monthly cost | Paid option later |
|---|---|---|---|
| Server and database | Your own computer with Docker Desktop | $0 | Railway Hobby, about $5 to $8 a month, at launch |
| Phone access | Tailscale (free personal plan), https on your own devices | $0 | Same, or a public domain at launch |
| iPhone app | The web app added to the Home Screen from Safari | $0 | Native TestFlight app: Apple Developer Program $99 a year; Codemagic gives 500 free Mac build minutes a month |
| AI for filing and chat | Gemini 3.5 Flash-Lite, 3.8 Flash as overload fallback | $0 on the free tier with sample documents | About $0.15 to $1 a month for a household on the paid tier |
| Search embeddings | gemini-embedding-2 | $0 free tier | A few cents a month paid |
| OCR | Runs locally on your computer (tesseract) | $0 | $0 |
| Code, CI | GitHub and GitHub Actions | $0 | $0 |

**Total for the MVP: $0 a month.** The first money is about $1 a month for Gemini, once real personal documents go in. After that, about $5 to $8 a month for hosting, at launch.

## Why these choices

- **Flash-Lite.** In a live test on 7 sample documents, it filed all 7 correctly, about 30 times faster than 3.8 Flash, for about $0.0014 per document. Google raises 3.8 Flash prices on 2027-01-01. Flash-Lite has no listed increase.
- **Gemini free tier is for testing only.** Google's pricing page says free-tier content is used to improve its products. Use sample documents until billing is on.
- **A Home Screen web app instead of a TestFlight build.** It uses the same screens and camera scanning, needs no Apple fee and no build minutes, and updates the moment the server updates.
- **Free-tier rate limits.** Vamira already retries rate-limited requests and falls back to the second model, so a busy minute slows processing rather than failing it.

## When to spend (each needs Ro's go-ahead)

1. Turn on Gemini billing before filing real personal documents (about $1 a month).
2. Move to a host at launch (Railway Hobby recommended, about $5 to $8 a month).
3. Join the Apple Developer Program only if you want the App Store or TestFlight app ($99 a year).
