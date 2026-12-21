<div align="center">

<img src="docs/banner.png" alt="KinoVault: Filme, Serien und Anime in einer Watchlist" width="1000" />

[**Web-App öffnen →**](https://app.kinovault.workers.dev)

[![Latest Release](https://img.shields.io/github/v/release/xyzleonn/kinovault?label=Release&color=00e054&style=flat-square)](https://github.com/xyzleonn/kinovault/releases/latest)
[![Platform macOS](https://img.shields.io/badge/macOS-Apple%20Silicon%20(arm64)-11161f?style=flat-square&logo=apple)](https://github.com/xyzleonn/kinovault/releases/latest)
[![Platform Windows](https://img.shields.io/badge/Windows-10%20%2F%2011%20(x64)-0078d4?style=flat-square&logo=windows)](https://github.com/xyzleonn/kinovault/releases/latest)
[![Platform Android](https://img.shields.io/badge/Android-APK%20Download-3ddc84?style=flat-square&logo=android)](https://github.com/xyzleonn/kinovault/releases/latest)
[![iPhone PWA](https://img.shields.io/badge/iPhone%20%2F%20Web-Safari%20PWA-00b848?style=flat-square&logo=safari)](https://app.kinovault.workers.dev)
[![License: MIT](https://img.shields.io/badge/License-MIT-40bcf4?style=flat-square)](LICENSE)

[**macOS App (.zip)**](https://github.com/xyzleonn/kinovault/releases/latest) ·
[**Windows Setup (.exe)**](https://github.com/xyzleonn/kinovault/releases/latest) ·
[**Android App (.apk)**](https://github.com/xyzleonn/kinovault/releases/latest) ·
[**Alle Releases**](https://github.com/xyzleonn/kinovault/releases) ·
[**Changelog**](CHANGELOG.md)

</div>

---

## Überblick

KinoVault vereint deine komplette **Film-, Serien- und Anime-Watchlist** in einer schnellen, datensparsamen Oberfläche — wahlweise als native **macOS- oder Windows-Desktop-App**, als installierbare **Android-App (`.apk`)** oder auf **iPhone & iPad als Safari-Lesezeichen / PWA** mit Live-Synchronisation per QR-Code.

<p align="center">
  <img src="docs/screenshots/desktop-discover.png" alt="Entdecken mit Spotlight und Empfehlungen" width="880" />
</p>

<p align="center">
  <img src="docs/screenshots/desktop-watchlist.png" alt="Meine Liste mit Bewertungen und Streaming-Anbietern" width="880" />
</p>

<p align="center">
  <img src="docs/screenshots/desktop-calendar.png" alt="Release-Kalender mit Episoden-Countdowns" width="880" />
</p>

<p align="center">
  <img src="docs/screenshots/mobile-iphone.png" alt="Startseite auf dem iPhone" width="270" />
  &nbsp;&nbsp;&nbsp;
  <img src="docs/screenshots/mobile-infinite.png" alt="Titelkarten auf dem iPhone" width="270" />
</p>

---

## Highlights & Features

- **Letterboxd & AniList Live-Sync:** Verbinde deinen Letterboxd-Account (oder importiere dein Letterboxd-`.zip`-Exportarchiv) sowie deinen AniList-Account für Filme, Serien und Anime.
- **Entdecken mit gefühltem Infinite Scrolling:** Hero-Spotlight, Schnell-Navigation und ausfaltbare Kategorien (*Für dich*, *Filme & Serien*, *Anime-Season*, *Watch-Order & Guides*) — dank kostenlosem **JustWatch- & AniList-Live-Paging** auch komplett ohne eigenen API-Key.
- **Multi-Quellen-Bewertungen & Produktionsdaten:** Vergleiche **Letterboxd, IMDb, Rotten Tomatoes, Metacritic, AniList & TMDB** auf einen Blick, inkl. Budget, Box Office, Awards, Trailern und deutschen Streaming-Anbietern (Netflix, Prime, Disney+, Crunchyroll, WOW, Free/Ads, Kino).
- **Anime Filler-Guides & Franchise Watch-Order:** Skipbare Filler-Listen (*Naruto, One Piece, Bleach …*) und empfohlene Watch-Orders (*Neon Genesis Evangelion, Star Wars, MCU …*) mit direktem Status-Abgleich deiner Bibliothek.
- **Rolly AI, Pick for Me & Stats:** KI-Quicksearch (`⌥Space` auf macOS), Zufallsrad + KO-Turniermodus, *KinoVault Wrapped* PNG-Export, saisonale Themes und Release-Kalender mit Episoden-Countdowns.
- **Cross-Device Cloud-Sync (Desktop ↔ iPhone & Android):** Synchronisiere Watchlist, Bewertungen, Folgen-Fortschritt, Top-4 und eigene Listen per QR-Code über einen Cloudflare Worker (Durable Objects).
- **Integrierte In-App-Updates:** Automatische Update-Prüfung mit Changelog (`Neu`, `Optimiert`, `Bugfix`), 1-Klick-Reload für Smartphone/Web und **SHA-256-verifizierter 1-Klick-Updater** für macOS & Windows.

---

## Downloads

Alle Pakete liegen beim [neuesten Release](https://github.com/xyzleonn/kinovault/releases/latest); `*` steht für die Versionsnummer.

| Plattform | Paket | Architektur / Hinweis | Download |
| :--- | :--- | :--- | :--- |
| **macOS** | `KinoVault-*-arm64.zip` | Apple Silicon · App zum Entpacken | [**ZIP**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **Windows** | `KinoVault-Setup-*-x64.exe` | Windows 10 / 11 (64-Bit) · Setup-Wizard | [**EXE**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **Windows** | `KinoVault-*-win-x64.zip` | Windows 10 / 11 (64-Bit) · Portable ZIP | [**ZIP**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **Android** | `KinoVault-*-android.apk` | Android 8.0+ · Native APK (Browser-Download) | [**APK**](https://github.com/xyzleonn/kinovault/releases/latest) |
| **iPhone / iPad / Web** | Safari Browser-Bookmark / PWA | Direkt über Safari installierbar | [**app.kinovault.workers.dev**](https://app.kinovault.workers.dev) |
| **Prüfsummen** | `SHA256SUMS.txt` | SHA-256 Hashes aller Pakete | [**SHA256SUMS.txt**](https://github.com/xyzleonn/kinovault/releases/latest/download/SHA256SUMS.txt) |

---

## Installation & Einrichtung

### 1. macOS App installieren (Apple Silicon M1–M4)

1. Lade [**`KinoVault-*-arm64.zip`**](https://github.com/xyzleonn/kinovault/releases/latest) herunter und entpacke das ZIP per Doppelklick.
2. Ziehe **KinoVault.app** in den Ordner **Programme** (`Applications`). *(Falls noch eine ältere Version von KinoVault in der Menüleiste läuft, bitte vorher mit `⌘Q` beenden.)*
3. **Wichtig beim ersten Start (macOS Gatekeeper):** Da KinoVault ein Open-Source-Release ohne kostenpflichtige Apple-Developer-Notarisierung ist, meldet macOS beim ersten Öffnen unter Umständen *„App kann nicht geöffnet werden / beschädigt“*. Entferne die Quarantäne-Markierung einmalig im **Terminal**:
   ```bash
   xattr -cr /Applications/KinoVault.app
   ```
   Danach lässt sich KinoVault ganz normal über Spotlight, Dock oder Doppelklick öffnen.

> **macOS Extras:** In den Einstellungen findest du das Menüleisten-Tray (`+1 Folge` direkt oben in der Menüleiste), den globalen Shortcut `⌥Space` für Rolly, automatische Datei-Backups unter `~/Library/Application Support/KinoVault/` sowie **App-Updates & Version** für spätere 1-Klick-Updates.

---

### 2. Windows App installieren (Windows 10 / 11 · 64-Bit)

1. Lade [**`KinoVault-Setup-*-x64.exe`**](https://github.com/xyzleonn/kinovault/releases/latest) herunter (alternativ die portable ZIP-Version).
2. **SmartScreen-Hinweis:** Da Open-Source-Builds ohne kostenpflichtiges EV-Zertifikat ausgeliefert werden, zeigt Windows beim ersten Start ggf. *„Der Computer wurde durch Windows geschützt“* an → auf **„Weitere Informationen“ → „Trotzdem ausführen“** klicken.
3. Folge dem **KinoVault Setup-Wizard** (Installationspfad wählbar, Desktop- & Startmenü-Verknüpfung werden optional angelegt).
4. **Windows Extras:** System-Tray neben der Uhr, globaler Shortcut `Strg+⇧K` für Rolly Quicksearch, automatische Datei-Backups und integrierter In-App-Updater.

---

### 3. Android App installieren (`.apk` direkt aus dem Browser)

1. Öffne im Android-Browser (z. B. Chrome) das [neueste Release](https://github.com/xyzleonn/kinovault/releases/latest) und lade **`KinoVault-*-android.apk`** herunter.
2. Tippe nach dem Download auf **„Öffnen“** (falls Android fragt, einmalig *„Aus dieser Quelle zulassen“* aktivieren) und bestätige **„Installieren“**.
3. **Cloud-Sync & Updates:** In den **Einstellungen → Handy & Cloud-Sync** kannst du deinen Sync-Code (`KV-XXXX-...`) eingeben oder den QR-Code deiner Desktop-App nutzen. Neue Android-Releases meldet KinoVault automatisch mit direktem `.apk`-Update-Link.

---

### 4. iPhone & iPad installieren (Safari Browser-Bookmark / PWA)

1. Öffne [**`https://app.kinovault.workers.dev`**](https://app.kinovault.workers.dev) in **Safari** auf dem iPhone/iPad.
2. Tippe unten in der Leiste auf das **Teilen-Symbol** (`↑`).
3. Wähle **„Zum Home-Bildschirm“** → **„Hinzufügen“** *(erscheint wie eine normale App auf dem Home-Bildschirm; neue Web-Releases laden automatisch nach)*.
4. Öffne KinoVault vom Home-Bildschirm, tippe im Release-Kalender bei einem kommenden Watchlist-Termin auf **„Erinnere mich“** und erlaube Mitteilungen, wenn iOS danach fragt.

---

### 5. Accounts & optionale API-Keys

KinoVault funktioniert **direkt ohne API-Keys** (Discovery über JustWatch & AniList, Letterboxd-Sync, Filler- & Watch-Order-Guides). Optional kannst du in den Einstellungen kostenlose Keys ergänzen:
- **TMDB API-Key / Read Access Token:** noch tiefere Trailer-, Besetzungs- und internationale Katalog-Daten.
- **OMDb API-Key:** tagesaktuelle IMDb-, Rotten-Tomatoes-, Metacritic- & FSK-Werte.
- **Google Gemini API-Key:** aktiviert Rollys freie KI-Beratung über den statischen Vibe-Katalog hinaus.

---

## Lokal starten & selbst hosten (Entwickler)

### Voraussetzungen
- **Node.js 20+** & **npm**

```bash
git clone https://github.com/xyzleonn/kinovault.git
cd kinovault
npm install
```

### Entwicklungs- und Build-Befehle

| Befehl | Beschreibung |
| :--- | :--- |
| `npm run dev` | Startet die Web-App inkl. lokalem Proxy auf `http://localhost:5174` |
| `npm run electron` | Baut das API-Bundle und startet die macOS Desktop-App |
| `npm run build` | TypeScript-Check (`tsc -b`) + Vite-Produktions-Build + `dist/version.json` |
| `npm run mac:build` | Erstellt Icons, Web-Bundle, API-Bundle und macOS-Releases unter `release/` |
| `npm run check` | Lint (Biome, nur Fehler), Release-Verifikation, Build und `npm audit` |
| `npm run lint` | Biome-Lint mit bewusst schmalen Regeln (Formatter aus, Bestandswarnungen bleiben Warnungen) |
| `npm run health-check` | Prüft die JustWatch- und Letterboxd-Endpunkte; läuft zusätzlich täglich per GitHub Actions und öffnet bei Fehlern ein Issue |
| `npm run bump-version -- <x.y.z>` | Setzt die Version in `package.json`, Lockfile, CHANGELOG und `releases.json` aus einer Quelle (TODO-Platzhalter danach ausfüllen) |
| `npm run optimize-screenshots` | Komprimiert Doku-Screenshots lokal zu WebP (Ziel < 300 KB) und passt README-Referenzen an |

### Web-Push-Erinnerungen

In der Web-App und Home-Screen-PWA zeigt der Release-Kalender bei einem zukünftigen
Termin eines Watchlist-Titels **Erinnere mich**. Pro Gerät wird nur der ausgewählte
Termin gespeichert, nicht die Watchlist oder der Sync-Code. Alle geplanten
Erinnerungen lassen sich im Kalender wieder entfernen. Der gespeicherte Termin
wird bei Änderungen der Quelldaten nicht automatisch verschoben.

Für Betreiber: Web Push bleibt aus, bis auf dem Worker `PUSH_PUBLIC_KEY`,
`PUSH_PRIVATE_KEY` und `PUSH_SUBJECT` gesetzt sind. Verwende ein eigenes
VAPID-Schlüsselpaar je Umgebung und eine erreichbare `mailto:`-Adresse als
Kontakt. Setze die Schlüssel über Wrangler Secrets (für Beta mit `--env beta`),
nicht im Repository. Auf iOS: zuerst zum Home-Bildschirm hinzufügen, dann
aus der installierten App einschalten. Die Desktop- und Android-Apps sind
von dieser Web-Push-Funktion ausgenommen.

### Eigenes Cloudflare Workers Deployment

```bash
# 1. KV-Namespace für Cloud-Sync anlegen
npx wrangler kv namespace create KINOVAULT_SYNC

# 2. Beispielkonfiguration kopieren & Namespace-ID eintragen
cp wrangler.example.jsonc wrangler.jsonc

# 3. Web-App + Worker deployen
npm run cf:deploy
```

---

## Lizenz

Veröffentlicht unter der [MIT License](LICENSE).
