# Run Vamira on your own computer

This is the free way to test Vamira before launch. Everything (documents, database, encryption key) stays on your computer. When you're ready to launch, follow [Deploy on Render](Deploy%20on%20Render.md) or another host.

## One-time setup (about 10 minutes)

1. **Install Docker Desktop** from docker.com/products/docker-desktop (Mac or Windows) and open it once so it finishes starting.
2. **Get the code.** Either:
   - Download the ZIP: https://github.com/rosendorangel/vamira-ios/archive/refs/heads/main.zip and unzip it, or
   - With GitHub Desktop: clone `rosendorangel/vamira-ios` (the `main` branch).
3. **Optional, turn on real AI.** In the unzipped folder, create a file named `.env` containing one line:
   ```
   GEMINI_API_KEY=your-key-here
   ```
   A key from aistudio.google.com works on Google's free tier with no card. The free tier is fine for testing with sample documents, but Google may use free-tier content to improve its products, so turn on billing (about $1 a month for a household) before you add real personal documents. Without a key, Vamira runs its simulated engine (labelled in the app), which is fine for trying the flow.
4. **Start it.** Open Terminal (Mac) or PowerShell (Windows) in that folder and run:
   ```
   docker compose up -d --build
   ```
   The first run takes about 5 minutes. After that it starts in seconds and comes back by itself when Docker Desktop starts.
5. Open **http://localhost:8787** and create your account.

Want sample documents to play with? Run `docker compose exec app npx tsx src/scripts/seed.ts`, then sign in as `demo@vamira.local` / `vamira-demo-2026`.

## Use it from your phone (optional, free)

Phone cameras only work on secure (https) pages, so the simplest way is **Tailscale**, a free private network between your own devices:

1. Install Tailscale on your computer and your phone and sign in to both with the same account.
2. On the computer, run: `tailscale serve --bg 8787`
3. It prints an address like `https://your-computer.tail1234.ts.net`. Open that in Safari on your iPhone, tap **Share**, then **Add to Home Screen**. Vamira then opens full screen from its own icon, like an app, with camera scanning. This costs nothing and needs no Apple developer account; the TestFlight app in [iPhone app](iPhone%20app.md) is optional and can wait until launch.

Only devices signed in to your Tailscale account can open it. Your computer needs to be on and awake.

**If the iPhone shows a blank screen:**
1. On the computer, open the same `https://...ts.net` address in Edge or Chrome. If it fails there too, run `tailscale serve status`; it should show `proxy http://127.0.0.1:8787`. If not, run `tailscale serve --bg 8787` again.
2. On the iPhone, open the Tailscale app and check it says **Connected**.
3. Clear Safari's saved copy of the old page: **Settings > Apps > Safari > Advanced > Website Data**, search `ts.net`, swipe to delete. If you added Vamira to the Home Screen, delete that icon and add it again after the page loads in Safari.
4. If the page shows "Loading Vamira..." and stays there, the app's script did not load. Rebuild with `docker compose up -d --build` and refresh.

**Deadline reminders on your phone:** open Vamira through the Tailscale address, go to **Settings > Deadlines in your calendar**, tap **Create calendar link**, then **Add to Apple Calendar**. Expiries and renewals then appear in your calendar with reminders.

## Everyday commands

Run these in the Vamira folder:

| To | Run |
|---|---|
| Stop Vamira | `docker compose stop` |
| Start it again | `docker compose start` |
| Update after I push changes | download the new ZIP (or pull in GitHub Desktop), then `docker compose up -d --build` |
| See what it's doing | `docker compose logs -f app` |

Your documents survive stops, restarts and updates. **Never run `docker compose down -v`**: the `-v` deletes all documents and the database.

## Your data and the encryption key

- Documents are encrypted with a key that Vamira creates on first start and keeps in its data volume.
- **To back up everything on Windows:** double-click **Back up Vamira.cmd** in the Vamira folder. It asks you to choose a passphrase and saves one encrypted file in `C:\Users\<you>\Vamira backups`. Copy that file to an external drive or cloud folder.
- **On a Mac**, run this in the Vamira folder:
  ```
  docker compose exec app npx tsx src/scripts/backup.ts create /data/vamira.vamira-backup
  docker compose cp app:/data/vamira.vamira-backup ~/
  docker compose exec app rm /data/vamira.vamira-backup
  ```
- **Keep the passphrase in your password manager.** Without it the backup can't be opened by anyone, including us.

### Restore a backup

A backup holds every account, document, correction and reminder, and works on a different computer or host. It restores only into a new, empty Vamira (before you create an account), so it can never overwrite documents. In the Vamira folder, with the backup file copied there and renamed `restore.vamira-backup`:

```
docker compose cp restore.vamira-backup app:/data/restore.vamira-backup
docker compose exec app npx tsx src/scripts/backup.ts restore /data/restore.vamira-backup
docker compose exec app rm /data/restore.vamira-backup
```

Then sign in with your usual email and password. To check a backup without restoring it, use `verify` in place of `restore`.
