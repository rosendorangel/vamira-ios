# Vamira iOS — build & submit (no Mac needed)

This is a Capacitor wrapper around the Vamira web app. It's ready to be compiled
into an iOS app by a **cloud Mac build service**, then submitted to the App Store.

- **App name:** Vamira
- **Bundle ID:** com.vamira.app
- **Web app lives in:** `www/` (and copied into `ios/App/App/public/`)

## What's already done
- ✅ Apple Developer Program enrollment (activating)
- ✅ Capacitor iOS project generated (`ios/App/App.xcworkspace`)
- ✅ App icon + web assets bundled

## Remaining steps
1. **Put this project in a GitHub repo** (free GitHub account). Cloud builders read from Git.
2. **Create a Codemagic account** (codemagic.io — free tier includes iOS builds). Connect the GitHub repo.
3. **Connect Apple** in Codemagic: add an App Store Connect API key (created in App Store Connect → Users and Access → Integrations). Codemagic handles signing certificates automatically.
4. **Create the app record** in App Store Connect (name “Vamira”, bundle ID com.vamira.app).
5. **Run the build** in Codemagic → it produces the `.ipa` and can upload it straight to TestFlight / App Store Connect.
6. **Add store assets**: screenshots, description, privacy policy URL.
7. **Submit for review** → live in ~1–3 days.

## Notes
- A free Codemagic tier exists; heavy use may incur cost — confirm before relying on paid minutes.
- The hosted backend (real accounts/login + forward-to-an-address parsing) is a separate
  track and is required for the “forward your email” feature to work in production.
