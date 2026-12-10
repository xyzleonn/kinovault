# Changelog

Alle wichtigen Änderungen an **KinoVault** werden hier dokumentiert.  
Dieses Projekt orientiert sich an [Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12-10

### ✨ Neue Funktionen
- **Integrierte In-App-Update-Funktion:**
  - **macOS Desktop:** Direkte Prüfung gegen GitHub Releases (`xyzleonn/kinovault`), Live-Download-Fortschritt, automatische SHA-256-Verifikation gegen `SHA256SUMS.txt`, Sicherung des lokalen Watchlist-Backups und atomarer App-Austausch mit Neustart (plus `.dmg`-Fallback).
  - **iPhone & Web PWA:** Erkennung neuer Builds via `/version.json` & kontrolliertem Service Worker (`SKIP_WAITING`), Update-Banner und 1-Tap-Reload mit „Was ist neu“-Ansicht.
- **Optimierter Empfehlungen-Tab:** Ausfaltbare Kategorien (*Für dich*, *Filme & Serien*, *Anime-Season*, *Watch-Order & Filler-Guides*), Schnell-Navigation unter dem Hero, kostenlose Live-Pagination über JustWatch & AniList sowie gefühltes Infinite Scrolling mit Auto-Pause.
- **Letterboxd & AniList Sync:** Live-Import aus Letterboxd RSS/Watchlist, ZIP-Import sowie automatischer AniList-Listen-Sync.
- **Multi-Quellen-Bewertungen & Fakten:** Letterboxd, IMDb, Rotten Tomatoes, Metacritic, AniList & TMDB direkt auf Karten und im Detail-Modal – inklusive Budget, Box Office, FSK, Awards, Trailern und JustWatch-Streaming-Anbietern (`DE`, `AT`, `CH`, `US`, `GB`).
- **Anime Filler-Guides & Watch-Order-Guides:** Detaillierte Folgen-Guides (*Naruto*, *One Piece*, *Bleach* …) und Franchise-Reihenfolgen (*Neon Genesis Evangelion*, *Star Wars*, *MCU* …) inklusive Abgleich mit der eigenen Watchlist.
- **Rolly AI, Pick for Me & Stats:** KI-Quicksearch-Maskottchen (`⌥Space` auf macOS), Zufallsrad + KO-Turniermodus, Jahresrückblick *KinoVault Wrapped* mit PNG-Export, saisonale Themes & Cloud-Sync per QR-Code zwischen Mac und iPhone.

### ⚡ Verbesserungen
- Minimalistisches 3-Dot-App-Icon für macOS Dock, Menüleisten-Tray und iOS Home-Screen.
- Native macOS-App mit Menüleisten-Tray (`+1 Folge` direkt aus dem Tray), nativen Benachrichtigungen und atomaren Auto-Backups unter `~/Library/Application Support/KinoVault/`.
- iOS Safari PWA mit Bottom-Tab-Bar, Safe-Area-Spacing und Bottom-Sheet-Dialogen.

### 🐛 Bugfixes
- iPhone-Menü-Schließen (Backdrop-Tap & Scroll-Lock), eingeloggtes Topbar-Spacing (`● @username`), Letterboxd-Poster-Auflösung und Staffel-/Episoden-Zählung stabilisiert.
