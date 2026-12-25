<div align="center">

<img src="docs/banner.png" alt="KinoVault: movies, series, and anime in one watchlist" width="1000" />

[**Open Web App →**](https://app.kinovault.workers.dev)

[![Latest Release](https://img.shields.io/github/v/release/xyzleonn/kinovault?label=Release&color=00e054&style=flat-square)](https://github.com/xyzleonn/kinovault/releases/latest)
[![Platform macOS](https://img.shields.io/badge/macOS-Apple%20Silicon%20(arm64)-11161f?style=flat-square&logo=apple)](https://github.com/xyzleonn/kinovault/releases/latest)
[![Platform Windows](https://img.shields.io/badge/Windows-10%20%2F%2011%20(x64)-0078d4?style=flat-square&logo=windows)](https://github.com/xyzleonn/kinovault/releases/latest)
[![Platform Android](https://img.shields.io/badge/Android-APK%20Download-3ddc84?style=flat-square&logo=android)](https://github.com/xyzleonn/kinovault/releases/latest)
[![iPhone PWA](https://img.shields.io/badge/iPhone%20%2F%20Web-Safari%20PWA-00b848?style=flat-square&logo=safari)](https://app.kinovault.workers.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-40bcf4?style=flat-square)](LICENSE)

[**macOS App (.zip)**](https://github.com/xyzleonn/kinovault/releases/latest) ·
[**Windows Setup (.exe)**](https://github.com/xyzleonn/kinovault/releases/latest) ·
[**Android App (.apk)**](https://github.com/xyzleonn/kinovault/releases/latest) ·
[**All Releases**](https://github.com/xyzleonn/kinovault/releases) ·
[**Changelog**](CHANGELOG.md)

</div>

---

## Overview

KinoVault brings your entire **movie, series, and anime watchlist** together in a fast, lightweight interface — available as a native **macOS or Windows desktop app**, an installable **Android app (`.apk`)**, or a **Safari bookmark / PWA on iPhone & iPad** with live QR-code sync.

<p align="center">
  <img src="docs/screenshots/desktop-discover.png" alt="Discover view with spotlight and recommendations" width="880" />
</p>

<p align="center">
  <img src="docs/screenshots/desktop-watchlist.png" alt="Watchlist with ratings and streaming providers" width="880" />
</p>

<p align="center">
  <img src="docs/screenshots/desktop-calendar.png" alt="Release calendar with episode countdowns" width="880" />
</p>

<p align="center">
  <img src="docs/screenshots/mobile-iphone.png" alt="Home screen on iPhone" width="270" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-infinite.png" alt="Title cards on iPhone" width="270" />
</p>

---

## Highlights & Features

- **Letterboxd & AniList Live Sync:** Connect your Letterboxd account (or import your Letterboxd `.zip` export) and your AniList account for movies, series, and anime.
- **Discover with seamless infinite scrolling:** Hero spotlight, quick navigation, and expandable categories (*For You*, *Movies & Series*, *Anime Season*, *Watch Orders & Guides*) — powered by free **JustWatch & AniList live paging**, even without your own API key.
- **Multi-source ratings & production details:** Compare **Letterboxd, IMDb, Rotten Tomatoes, Metacritic, AniList & TMDB** at a glance, including budget, box office, awards, trailers, and German streaming providers (Netflix, Prime, Disney+, Crunchyroll, WOW, Free/Ads, theaters).
- **Anime filler guides & franchise watch orders:** Skippable filler lists (*Naruto, One Piece, Bleach …*) and recommended watch orders (*Neon Genesis Evangelion, Star Wars, MCU …*) synced directly with your library status.
- **Rolly AI, Pick for Me & Stats:** AI quick search (`⌥Space` on macOS), spinner wheel + knockout tournament mode, *KinoVault Wrapped* PNG export, seasonal themes, and a release calendar with episode countdowns.
- **Cross-device cloud sync (Desktop ↔ iPhone & Android):** Sync your watchlist, ratings, episode progress, Top 4, and custom lists via QR code through a Cloudflare Worker (Durable Objects).
- **Built-in in-app updates:** Automatic update checks with changelog (`New`, `Improved`, `Bugfix`), 1-click reload on mobile/web, and a **SHA-256-verified 1-click updater** for macOS & Windows.

---

## Downloads

All packages are attached to the [latest release](https://github.com/xyzleonn/kinovault/releases/latest); `*` stands for the version number.

| Platform | Package | Architecture / Notes | Download |
| :--- | :--- | :--- | :--- |
| **macOS** | `KinoVault-*-arm64.zip` | Apple Silicon · Extract and move app | [**ZIP**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **Windows** | `KinoVault-Setup-*-x64.exe` | Windows 10 / 11 (64-bit) · Setup wizard | [**EXE**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **Windows** | `KinoVault-*-win-x64.zip` | Windows 10 / 11 (64-bit) · Portable ZIP | [**ZIP**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **Android** | `KinoVault-*-android.apk` | Android 8.0+ · Native APK (browser download) | [**APK**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **iPhone / iPad / Web** | Safari browser bookmark / PWA | Install directly via Safari | [**app.kinovault.workers.dev**](https://app.kinovault.workers.dev) |
| **Checksums** | `SHA256SUMS.txt` | SHA-256 hashes of all packages | [**SHA256SUMS.txt**](https://github.com/xyzleonn/kinovault/releases/latest/download/SHA256SUMS.txt) |

---

## Installation & Setup

### 1. Install macOS App (Apple Silicon M1–M4)

1. Download [**`KinoVault-*-arm64.zip`**](https://github.com/xyzleonn/kinovault/releases/latest) and double-click to extract it.
2. Drag **KinoVault.app** into your **Applications** folder. *(If an older version of KinoVault is running in the menu bar, quit it first with `⌘Q`.)*
3. **Important on first launch (macOS Gatekeeper):** Because KinoVault is an open-source release without paid Apple Developer notarization, macOS may show *“App cannot be opened / is damaged”*. Remove the quarantine flag once in **Terminal**:
   ```bash
   xattr -cr /Applications/KinoVault.app
   ```
   After that, KinoVault opens normally from Spotlight, the Dock, or by double-clicking.

> **macOS extras:** In Settings you will find the menu bar tray (`+1 episode` right from the menu bar), the global `⌥Space` shortcut for Rolly, automatic file backups under `~/Library/Application Support/KinoVault/`, and **App Updates & Version** for future 1-click updates.

---

### 2. Install Windows App (Windows 10 / 11 · 64-bit)

1. Download [**`KinoVault-Setup-*-x64.exe`**](https://github.com/xyzleonn/kinovault/releases/latest) (or the portable ZIP version).
2. **SmartScreen notice:** Because open-source builds ship without a paid EV certificate, Windows may display *“Windows protected your PC”* on first run → click **“More info” → “Run anyway”**.
3. Follow the **KinoVault Setup Wizard** (custom install path, optional Desktop and Start Menu shortcuts).
4. **Windows extras:** System tray icon next to the clock, global `Ctrl+Shift+K` shortcut for Rolly quick search, automatic file backups, and a built-in in-app updater.

---

### 3. Install Android App (`.apk` directly from the browser)

1. Open the [latest release](https://github.com/xyzleonn/kinovault/releases/latest) in your Android browser (e.g., Chrome) and download **`KinoVault-*-android.apk`**.
2. Tap **“Open”** after the download finishes (if prompted, allow *“Install from this source”* once) and tap **“Install”**.
3. **Cloud sync & updates:** Under **Settings → Mobile & Cloud Sync**, enter your sync code (`KV-XXXX-...`) or scan the QR code from your desktop app. KinoVault automatically notifies you about new Android releases with a direct `.apk` update link.

---

### 4. Install on iPhone & iPad (Safari browser bookmark / PWA)

1. Open [**`https://app.kinovault.workers.dev`**](https://app.kinovault.workers.dev) in **Safari** on your iPhone/iPad.
2. Tap the **Share** button (`↑`) in the bottom bar.
3. Choose **“Add to Home Screen”** → **“Add”** *(it appears like a regular app on your Home Screen; new web releases load automatically)*.
4. Open KinoVault from your Home Screen, tap **“Remind me”** on an upcoming watchlist entry in the release calendar, and allow notifications when iOS prompts you.

---

### 5. Accounts & optional API keys

KinoVault works **out of the box without API keys** (discovery via JustWatch & AniList, Letterboxd sync, filler and watch-order guides). Optionally, you can add free keys in Settings:
- **TMDB API key / Read Access Token:** richer trailers, cast details, and international catalog data.
- **OMDb API key:** up-to-date IMDb, Rotten Tomatoes, Metacritic, and age-rating values.
- **Google Gemini API key:** enables Rolly's free-form AI recommendations beyond the static vibe catalog.

---

## Local development & self-hosting

### Requirements
- **Node.js 20+** & **npm**

```bash
git clone https://github.com/xyzleonn/kinovault.git
cd kinovault
npm install
```

### Development and build commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the web app including local proxy at `http://localhost:5174` |
| `npm run electron` | Builds the API bundle and launches the macOS desktop app |
| `npm run build` | TypeScript check (`tsc -b`) + Vite production build + `dist/version.json` |
| `npm run mac:build` | Builds icons, web bundle, API bundle, and macOS releases under `release/` |
| `npm run check` | Lint (Biome, errors only), release verification, build, and `npm audit` |
| `npm run lint` | Biome lint with intentionally narrow rules (formatter off, legacy warnings stay warnings) |
| `npm run health-check` | Checks the JustWatch and Letterboxd endpoints; also runs daily via GitHub Actions and opens an issue on failure |
| `npm run bump-version -- <x.y.z>` | Updates the version in `package.json`, lockfile, CHANGELOG, and `releases.json` from one source (fill in TODO placeholders afterwards) |
| `npm run optimize-screenshots` | Compresses doc screenshots locally to WebP (target < 300 KB) and updates README references |

### Web Push reminders

In the web app and Home Screen PWA, the release calendar shows **Remind me** on upcoming
episodes or releases for watchlist titles. Each device only stores the selected date, not
your watchlist or sync code. All scheduled reminders can be removed again from the calendar.
Saved dates are not automatically shifted if upstream source data changes.

For operators: Web Push stays disabled until `PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY`, and
`PUSH_SUBJECT` are set on the Worker. Use a dedicated VAPID key pair per environment and a
reachable `mailto:` address as the contact. Set the keys via Wrangler Secrets (for beta, pass
`--env beta`), never in the repository. On iOS: add to Home Screen first, then enable from the
installed app. Desktop and Android apps are excluded from this Web Push feature.

### Self-hosted Cloudflare Workers deployment

```bash
# 1. Create the KV namespace for cloud sync
npx wrangler kv namespace create KINOVAULT_SYNC

# 2. Copy the example config and fill in the namespace ID
cp wrangler.example.jsonc wrangler.jsonc

# 3. Deploy the web app + Worker
npm run cf:deploy
```

---

## License

Released under the [MIT License](LICENSE).