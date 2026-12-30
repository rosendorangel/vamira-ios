# Vamira on iPhone (TestFlight)

The iPhone app is a thin native shell (Capacitor 9) around the Vamira web app. Your documents stay on your Vamira server (your computer for now, a host at launch); the app just opens it full screen with camera access.

## What's in the repo

- `ios-app/`: the shell. `www/index.html` is a small "connect to your server" screen; `capacitor.config.json` keeps the existing bundle id `com.vamira.app`.
- `codemagic.yaml`: builds the app on Codemagic and uploads it to TestFlight with your existing App Store Connect integration (`VamiraASC`). The Xcode project is generated fresh on each build, so nothing Mac-specific lives in the repo.
- The old travel app's iOS project is untouched in `legacy/itinerary-app`. The new build reuses the same bundle id, so it replaces the old app in TestFlight. Version 2.0, with build numbers that keep rising.

## Build and install

1. In Codemagic, open the Vamira app and start the **Vamira iOS (TestFlight)** workflow on the `main` branch. It takes about 15 minutes.
2. When it finishes, Apple processes the build for a few minutes. Your Apple ID must be in an internal testing group for the app in App Store Connect; internal testers need no Apple review. Then open TestFlight on your iPhone and install Vamira.
3. On first launch, enter your Vamira address: your Tailscale address from [Run on my computer](Run%20on%20my%20computer.md), such as `https://your-computer.tail1234.ts.net`. Tailscale must be on on the phone.
4. To point the app at a different server later (for example after launch), go to **Settings > iPhone app > Switch server**.

## If it can't connect

Check that Tailscale is on, on the phone, that the computer is awake, and that Docker Desktop is running. The server must include the 2026-12-30 fix (VAM-027); older servers block the app's connection check.

## Notes

- Codemagic's free allowance for a personal account is 250 Mac minutes a month (checked 2026-12-29).
- The workflow uses the distribution certificate and App Store profile stored in Codemagic under Code signing identities. It does not create them.
- Scanning uses the phone camera inside the app. iOS asks for camera permission the first time.
- An app that only wraps a website can be rejected in App Store review. TestFlight is fine for testing; before a public App Store release we'd add native capture (edge detection, Phase 2) and offline touches.
