# Deploy Vamira on Render

Vamira runs as one Docker service (API, background worker and web app on one URL) plus a managed Postgres database. The repo includes a Render Blueprint, [`render.yaml`](../render.yaml), that creates both.

## What it creates and costs

Prices from render.com/pricing, checked 7 December 2026. Check again before you commit.

| Resource | Plan | Monthly |
|---|---|---|
| Web service `vamira` | 0.5 CPU, 512 MB | $7 |
| Disk for documents | 5 GB | $1.25 |
| Postgres `vamira-db` | 0.1 CPU, 256 MB, 5 GB storage | about $7.50 |
| Render workspace | Hobby | $0 |
| **Total** | | **about $16** plus Gemini usage |

The free plans don't fit: free web services can't have a disk, and free Postgres is deleted after 30 days.

## Steps

1. Sign in at dashboard.render.com and connect GitHub so Render can see `rosendorangel/vamira-ios`.
2. Choose **New > Blueprint**, pick the repo, and choose the branch (`vamira-docs-mvp` now, or `main` once the PR is merged).
3. Render asks for `GEMINI_API_KEY`. Paste your key there, or leave it empty to start with the simulated engine. Add it later under the service's **Environment** tab.
4. Click **Apply**. The first build takes about 5 minutes. When the service shows **Live**, open its `onrender.com` URL and create your account.
5. **Back up the master key.** Open the `vamira` service, **Environment**, copy `VAMIRA_MASTER_KEY` and store it in your password manager. Without it, stored documents cannot be decrypted.

Optional:

- **Custom domain:** service **Settings > Custom Domains**. HTTPS is automatic.
- **Demo data:** service **Shell**, then run `npx tsx src/scripts/seed.ts`. This creates `demo@vamira.local` / `vamira-demo-2026`. Delete that account before you share the URL.

## Good to know

- Every push to the deployed branch redeploys. Documents that were mid-processing during a deploy are picked up again automatically within about two minutes.
- A service with a disk runs as a single instance, which is fine for this stage. Moving document files to S3-compatible storage (planned) removes that limit.
- If the logs show the service restarting during large photo uploads, change the plan to `1c-2g` ($25/mo).
- Postgres on paid plans has point-in-time recovery (3 days on Hobby). The document disk has daily snapshots.
