# Changelog

Alle wichtigen Änderungen an **KinoVault** werden hier dokumentiert.  
Dieses Projekt orientiert sich an [Semantic Versioning](https://semver.org/).

## [1.8.0] — 2026-12-19

### 🇩🇪 Deutsch
- **Web / PWA:** Im Release-Kalender kannst du für kommende Watchlist-Termine „Erinnere mich“ wählen.
- Erinnerungen sind pro Gerät, lassen sich wieder entfernen und benötigen kein Konto oder Watchlist-Sync.
- Auf dem iPhone in Safari zum Home-Bildschirm hinzufügen und Push aus der installierten App aktivieren; die nativen Desktop- und Android-Apps erhalten keine Push-Erinnerungen.

### 🇬🇧 English
- **Web / PWA:** Use “Remind me” in the release calendar for upcoming watchlist events.
- Reminders are per device, can be removed, and do not require an account or watchlist sync.
- On iPhone, add the app to the Home Screen in Safari and enable push from the installed app; native desktop and Android apps do not receive these push reminders.

---

## [1.7.5] — 2026-12-17

### 🇩🇪 Deutsch
- **iOS / PWA:** Das bisherige opake `apple-touch-icon` mit dunklem Hintergrund wurde wiederhergestellt.

### 🇬🇧 English
- **iOS / PWA:** Restored the previous opaque `apple-touch-icon` with the dark background.

---

## [1.7.4] — 2026-12-17

### 🇩🇪 Deutsch
- **iOS / PWA:** Das `apple-touch-icon` wird jetzt mit transparentem Hintergrund ausgeliefert, damit iOS in den Homescreen-Modi *Dunkel*, *Klar* und *Eingefärbt* denselben System-Hintergrund wie bei anderen Apps verwendet.
- **PWA:** Manifest-Icons (`192×192`, `512×512`) bleiben für Android/Maskierung vollflächig ohne Alphakanal.

### 🇬🇧 English
- **iOS / PWA:** `apple-touch-icon` is now exported with a transparent background so iOS *Dark*, *Clear*, and *Tinted* Home Screen styles apply the native system icon background matching other apps.
- **PWA:** Manifest icons (`192×192`, `512×512`) remain opaque without an alpha channel for Android/maskable support.

---

## [1.7.3] — 2026-12-16

### 🇩🇪 Deutsch
- Mac: Die App ist jetzt vollständig ad-hoc signiert, damit macOS den Download nicht als beschädigt ablehnt.
- Desktop: Auch bei lange laufender App wird etwa alle sechs Stunden nach Updates gesucht.

### 🇬🇧 English
- Mac: the app is now fully ad-hoc signed so macOS should no longer reject the download as damaged.
- Desktop: a long-running app now checks for updates about every six hours.

---

## [1.7.2] — 2026-12-16

### 🇩🇪 Deutsch
- Mac: Der In-App-Updater findet jetzt eine Mac-Version zum Herunterladen und Installieren.
- Mac: ZIP und DMG (Apple Silicon) werden automatisch mit jedem Release veröffentlicht.

### 🇬🇧 English
- Mac: the in-app updater now finds a Mac build to download and install.
- Mac: ZIP and DMG (Apple Silicon) are now published automatically with every release.

---

## [1.7.1] — 2026-12-16

### 🇩🇪 Deutsch
- **Desktop:** Auch bei belegtem Port `45174` bleiben Watchlist und Anmeldung am bisherigen Standard-Origin verfügbar. KinoVault braucht keinen lokalen Server-Port mehr.
- Daten, die ältere Builds ausschließlich unter einem Zufallsport gespeichert haben, werden nicht automatisch übernommen.

### 🇬🇧 English
- **Desktop:** Your watchlist and sign-in stay available at the original default origin even when port `45174` is in use. KinoVault no longer needs a local server port.
- Data saved only under a random port by an older build is not migrated automatically.

---

## [1.7.0] — 2026-12-16

### 🇩🇪 Deutsch
- **Cloud-Sync:** Gleichzeitige Änderungen von mehreren Geräten werden nacheinander verarbeitet und zusammengeführt.
- **Bestehende Konten:** Die Cloud-Daten werden beim ersten Zugriff automatisch in den neuen Speicher übernommen. Das Token bleibt gleich.

### 🇬🇧 English
- **Cloud sync:** Concurrent changes from multiple devices are processed in sequence and merged.
- **Existing accounts:** Cloud data is migrated to the new storage on first access. Your token stays the same.

---

## [1.6.11] — 2026-12-16

### 🇩🇪 Deutsch
- **Rolly auf Englisch:** Englische Fragen, Vorschläge und Folgefragen werden verstanden; Gemini antwortet in der App-Sprache.
- **Behoben:** Der Vorschlag „Wo kann ich das streamen?“ suchte nach einem falschen Titel.

### 🇬🇧 English
- **Rolly in English:** English questions, suggestions and follow-ups are understood; Gemini answers in the app language.
- **Fixed:** The “Where can I stream that?” suggestion searched for the wrong title.

---

## [1.6.10] — 2026-12-16

### 🇩🇪 Deutsch
- **Schnellerer Start:** Kleineres Hauptpaket; die ZIP-Bibliothek lädt erst beim Import, ungenutztes CSS ist entfernt.
- **Datenschutz:** Schriften kommen jetzt vom eigenen Server, ohne Anfragen an Google.
- **Sicherheit:** OMDb- und TMDB-Keys werden per Header statt in der URL an den KinoVault-Server gesendet.

### 🇬🇧 English
- **Faster start:** Smaller main bundle; the ZIP library only loads on import, unused CSS removed.
- **Privacy:** Fonts are served by KinoVault itself, no requests to Google.
- **Security:** OMDb and TMDB keys are sent to the KinoVault server in headers instead of the URL.

---

## [1.6.9] — 2026-12-16

### 🇩🇪 Deutsch
- **Englisch:** Die App-Oberfläche ist vollständig umschaltbar; Titel, Beschreibungen und Guides bleiben deutsch.
- **Cloud-Sync:** Ein reines Neuladen schreibt nichts mehr; Letterboxd/AniList stempeln nur geänderte Titel.
- **Android:** Der Kalender-Export wird ausgeblendet, da er dort nicht funktioniert.
- **Sicherheit:** Server-Cache und Bild-Proxy gehärtet; der Desktop-Updater verlangt eine Prüfsumme.
- **Kleinigkeiten:** korrektes „gesehen am“-Datum, Warnung bei vollem Speicher, bessere Filmabend-Ansicht auf schmalen Phones.

### 🇬🇧 English
- **English:** The whole app interface can be switched; titles, descriptions and guides stay German.
- **Cloud sync:** Reloading no longer writes anything; Letterboxd/AniList only stamp changed titles.
- **Android:** Calendar export is hidden because it does not work there.
- **Security:** Server cache and image proxy hardened; the desktop updater requires a checksum.
- **Small fixes:** correct watched date, warning when storage is full, better movie night layout on narrow phones.

---

## [1.6.8] — 2026-12-16

### 🇩🇪 Deutsch
- **Filmabend:** Laufende Runden werden nicht mehr zurückgesetzt; ohne gemeinsamen Treffer startet ein Button eine neue Runde.
- **Kalender:** Vergangene Releases verschwinden, heutige zeigen „Heute“; kein erfundener 1. Januar mehr; Export-Beschreibung korrigiert.
- **Englisch:** Pick for Me, Filmabend, Turnier, Kalender und Countdowns sind übersetzt.

### 🇬🇧 English
- **Movie night:** Running rounds are no longer reset; a new round can be started when there is no shared pick.
- **Calendar:** Past releases drop off, today shows “Today”; no more made-up January 1; export description fixed.
- **English:** Pick for Me, movie night, tournament, calendar and countdowns are translated.

---

## [1.6.7] — 2026-12-16

### 🇩🇪 Deutsch
- **Login-Links abgesichert:** Vor einem Wechsel in einen anderen Account fragt KinoVault jetzt nach.
- **Missbrauchsschutz:** Neue Accounts und Cloud-Schreibzugriffe sind pro IP begrenzt.
- **Sicherheits-Header:** Content-Security-Policy, Einbettungsschutz und `nosniff`; API-Antworten werden nie als Seite ausgeführt.
- **Schnellere Ladezeiten:** Build-Dateien werden dauerhaft im Browser-Cache gehalten.

### 🇬🇧 English
- **Safer login links:** KinoVault now asks before switching to a different account.
- **Abuse protection:** New accounts and cloud writes are rate-limited per IP.
- **Security headers:** Content Security Policy, framing protection and `nosniff`; API responses are never executed as pages.
- **Faster loading:** Build files are cached permanently by the browser.

---

## [1.6.6] — 2026-12-16

### 🇩🇪 Deutsch
- **Gelöschtes bleibt gelöscht:** Entfernte Bewertungen und Notizen, gelöschte Listen, geleerte Top 4 und eine zurückgesetzte Bibliothek kommen nicht mehr über den Sync zurück.
- **Rückgängig repariert:** Wiederhergestellte Titel bleiben erhalten, inklusive Listen- und Top-4-Zugehörigkeit.
- **Keine überschriebenen Änderungen:** Was du während eines laufenden Syncs oder Imports änderst, bleibt erhalten.
- **Gelöschte Accounts & ersetzte Tokens:** Andere Geräte melden sich ab, statt den alten Account neu anzulegen.

### 🇬🇧 English
- **Deleted stays deleted:** Removed ratings and notes, deleted lists, an emptied Top 4 and a reset library no longer come back through sync.
- **Undo fixed:** Restored titles stay, including their list and Top 4 membership.
- **No more overwritten edits:** Changes made while a sync or import is running are kept.
- **Deleted accounts & replaced tokens:** Other devices sign out instead of re-creating the old account.

---

## [1.6.5] — 2026-12-16

### 🇩🇪 Deutsch
- **Gastmodus speichert wieder:** Titel, Listen, Top 4 und Einstellungen bleiben nach einem Neuladen erhalten und werden beim Erstellen eines neuen Accounts übernommen.
- **App-Cache repariert:** Fehlende Build-Dateien liefern jetzt 404 und werden nicht mehr als Skript gecacht; alte Tabs laden nach einem Update selbst neu. Der Offline-Start nutzt eine gültige gecachte Startseite.
- **Avengers: Doomsday:** Kinostart auf den 16. Dezember 2026 (Deutschland) korrigiert.

### 🇬🇧 English
- **Guest mode saves again:** Titles, lists, Top 4 and settings survive a reload and are carried over when you create a new account.
- **App cache fixed:** Missing build files now return 404 and are no longer cached as scripts; stale tabs reload after an update. Offline start uses a valid cached start page.
- **Avengers: Doomsday:** Cinema release corrected to December 16, 2026 (Germany).

---

## [1.6.4] — 2026-12-14

### 🇩🇪 Deutsch
- **Upcoming-Releases erweitert:** JustWatch-Discover-Titel werden jetzt im Release-Kalender angezeigt.
- **Avengers: Doomsday:** Der Film ist in Suche und Kalender enthalten, mit dem Kinostart am 15. Dezember 2026.
- **Release-Daten korrigiert:** Ein reines Jahr wird nicht mehr automatisch als 1. Januar interpretiert; vorhandene exakte Daten werden korrekt übernommen.

### 🇬🇧 English
- **Expanded upcoming releases:** JustWatch discover titles are now included in the release calendar.
- **Avengers: Doomsday:** The film is available in search and the calendar, with its cinema release on December 15, 2026.
- **Release dates corrected:** A year-only value is no longer incorrectly interpreted as January 1; available exact dates are preserved.

---

## [1.6.3] — 2026-12-13

### 🇩🇪 Deutsch
- **Cloud-Sync repariert:** Der Sync ist bei großen Bibliotheken (~400 Titel) nicht mehr mit HTTP 503 (Cloudflare-Fehler 1102) abgestürzt. Der Worker reicht Snapshots jetzt roh durch statt sie zu parsen/serialisieren, der Merge läuft indexiert statt quadratisch, und Pull/Push/Account-Prüfung wiederholen transiente 5xx-Fehler automatisch.
- **Skalierung bis Ultrawide:** Alle fluiden Layout-Werte skalieren jetzt durchgehend bis 3440 px statt bei ~1445–2000 px zu pegeln — Karten, Hero-/Section-Titel, Abstände und die Content-Breite wachsen mit (bis max. 3200 px). Unterhalb von 1440 px unverändert.
- **Topbar bei offener Sidebar:** Das Zahnrad wird nicht mehr rechts abgeschnitten. Die Nav-Tabs schrumpfen/scrollen bei Platzmangel statt zu überlaufen, die Topbar bricht bei ≤1600 px auf zwei Reihen um.

### 🇬🇧 English
- **Cloud sync repaired:** Sync no longer fails with HTTP 503 (Cloudflare error 1102) on large libraries (~400 titles). The worker now passes snapshots through raw instead of parsing/re-serializing them, merging is indexed instead of quadratic, and pull/push/account checks automatically retry transient 5xx errors.
- **Scaling up to ultrawide:** All fluid layout values now scale continuously up to 3440px instead of pegging at ~1445–2000px — cards, hero/section titles, spacing and content width grow along (content up to 3200px). Unchanged below 1440px.
- **Top bar with sidebar open:** The settings gear is no longer clipped on the right. Nav tabs shrink/scroll when space is tight instead of overflowing, and the top bar wraps to two rows at ≤1600px.

---

## [1.6.2] — 2026-12-13

### 🇩🇪 Deutsch
- **Dynamisches Scaling & schmale Fenster:** Die Seite passt sich jetzt stufenlos an die verfügbare Breite an (fluide Grid-Token, `clamp()`-Abstände) — mit geöffneter Browser-Sidebar läuft nichts mehr über den Rand. Die Topbar bricht früher auf zwei Reihen um (≤1400px) statt überzustehen.
- **Sticky Topbar repariert:** Die Topbar klebt beim Scrollen wieder oben (eine spätere CSS-Regel hatte `position: sticky` überschrieben) und ein `overflow-x: clip`-Schutz verhindert horizontales Überlaufen.

### 🇬🇧 English
- **Dynamic scaling & narrow windows:** The layout now scales fluidly with the available width (fluid grid tokens, `clamp()` spacing) — with a browser sidebar open nothing overflows anymore. The top bar wraps earlier (≤1400px) instead of overflowing.
- **Sticky top bar repaired:** The top bar sticks to the top again while scrolling (a later CSS rule had overridden `position: sticky`), and an `overflow-x: clip` guard prevents horizontal overflow.

---

## [1.6.1] — 2026-12-12

### 🇩🇪 Deutsch
- **Desktop-UI-Konsistenz:** Topbar zeigt Sync und Login jetzt klar getrennt (Sync-Funktions-Pill mit Service + `@username`, Quick-Refresh integriert; Account mit Avatar-Initiale). Alle Dropdowns durch die eigene `AppSelect`-Komponente ersetzt — keine OS-Select-Popups mehr, volle Tastaturbedienung.
- **Formular-Controls:** Eigene Checkboxen in Dialogen, Schalter für sofort wirksame Einstellungen, einheitliche Höhen (34px Pills / 38px Felder), Pill-Design für den Einstellungen-Button.
- **Barrierefreiheit & Feinschliff:** Label-/Kontrast-Fixes (Lighthouse 1,0 in beiden Themes), Electron-Menü folgt der App-Sprache (DE/EN).

### 🇬🇧 English
- **Desktop UI consistency:** The top bar now clearly separates sync and login (sync function pill with service + `@username`, quick-refresh integrated; account with avatar initial). All dropdowns replaced by the custom `AppSelect` component — no more OS select popups, full keyboard support.
- **Form controls:** Custom checkboxes in dialogs, switches for instant settings, unified heights (34px pills / 38px fields), pill-shaped settings button.
- **Accessibility & polish:** Label/contrast fixes (Lighthouse 1.0 in both themes), Electron menu follows the app language (DE/EN).

---

## [1.6.0] — 2026-12-12

### 🇩🇪 Deutsch
- **Mobiler Layout-Umbau (Phasen 1–6):** Reduzierte Mobile-Topbar mit Funktionsmenü, korrigierte Content-Ausrichtung im 2-spaltigen Grid, konsolidierte Mobile-CSS-Struktur und native Plattformdetails (dynamische Viewport-Höhen, Safe Areas für Notch/Home-Indicator, Overscroll-Verhalten, 16px-Eingabefelder gegen iOS-Autozoom, gegated Hover-Zustände, Reduced Motion).
- **Sync-Dialoge:** Die Buttons „Jetzt syncen“ bei Letterboxd- und AniList-Sync (sowie die API-Key-Zeilen in den Einstellungen) laufen auf schmalen Bildschirmen nicht mehr über den Rand — sie stapeln jetzt volle Breite unter das Eingabefeld.
- **Barrierefreiheit:** Kontraste in Dark- und Light-Mode auf WCAG-AA-Niveau verbessert.

### 🇬🇧 English
- **Mobile layout overhaul (Phases 1–6):** Reduced mobile top bar with function menu, corrected content alignment in the 2-column grid, consolidated mobile CSS structure and native platform details (dynamic viewport heights, safe areas for notch/home indicator, overscroll behavior, 16px form fields against iOS auto-zoom, gated hover states, reduced motion).
- **Sync dialogs:** The “Sync now” buttons for Letterboxd and AniList (and the API-key rows in settings) no longer overflow on narrow screens — they now stack full-width below the input field.
- **Accessibility:** Contrast in dark and light mode improved to WCAG AA level.

---

## [1.6.0-beta.1.5] — 2026-12-12

### 🇩🇪 Deutsch
- **Mobile-Layout Abnahme (Phase 6):** Alle Hauptbereiche auf Overflow, Navigation, Dialoge und Tastaturbedienung geprüft; keine horizontale Seiten-Scrollbar.
- **Barrierefreiheit:** Kontrast im Dark- und Light-Mode auf WCAG-AA-Niveau verbessert (Lighthouse Accessibility: 1,0), gültige `robots.txt` ergänzt.

### 🇬🇧 English
- **Mobile layout acceptance (Phase 6):** All main areas checked for overflow, navigation, dialogs and keyboard use; no horizontal page scrollbar.
- **Accessibility:** Contrast in dark and light mode improved to WCAG AA level (Lighthouse Accessibility: 1.0), valid `robots.txt` added.

---

## [1.6.0-beta.1.4] — 2026-12-12

### 🇩🇪 Deutsch
- **Mobile-Plattformdetails:** Dynamische Viewport-Höhen, Safe Areas, Touch-Feedback, Overscroll-Verhalten und mobile Eingabefelder wurden für iPhone-, Android- und PWA-Nutzung verbessert.
- **Barrierefreiheit & Sicherheit:** Hover-Zustände sind auf präzise Pointer begrenzt, Reduced Motion wird respektiert, Zoom bleibt aktiviert und veraltete Packaging-Abhängigkeiten wurden ersetzt.

### 🇬🇧 English
- **Mobile platform details:** Dynamic viewport heights, safe areas, touch feedback, overscroll behavior and mobile form fields are improved for iPhone, Android and PWA use.
- **Accessibility & security:** Hover states are limited to precise pointers, reduced motion is respected, zoom remains enabled and outdated packaging dependencies were replaced.
## [1.6.0-beta.1.3] — 2026-12-12

### 🇩🇪 Deutsch
- **Mobile Content-Raster:** Hauptinhalt, Hero, Discover-Sections und Media-Grids bleiben auf kleinen Viewports innerhalb der verfügbaren Breite.
- **Robuste Karten und Controls:** Lange Titel, Badges und Filter-Controls sprengen das Zwei-Spalten-Grid nicht mehr; bewusste horizontale Listen bleiben touch-scrollbar.

### 🇬🇧 English
- **Mobile content grid:** Main content, hero, discovery sections and media grids stay within the available width on small viewports.
- **Robust cards and controls:** Long titles, badges and filter controls no longer break the two-column grid; intentional horizontal lists remain touch-scrollable.

---

## [1.6.0-beta.1.2] — 2026-12-12

### 🇩🇪 Deutsch
- **Korrekte Beta-Release-Metadaten:** `/version.json`, Update-Hinweise und In-App-Changelog zeigen jetzt die aktuelle Beta-Version und ihre tatsächlichen Highlights.

### 🇬🇧 English
- **Correct beta release metadata:** `/version.json`, update notices and the in-app changelog now show the current beta version and its actual highlights.

---

## [1.6.0-beta.1.1] — 2026-12-12

### 🇩🇪 Deutsch
- **Mobile Topbar:** Kompakte KinoVault-Topbar mit Branding und einem zentralen Funktionsmenü.
- **Cloud-Sync-Migration:** Veraltete Worker-URLs werden automatisch auf den aktuellen Sync-Endpunkt migriert.

### 🇬🇧 English
- **Mobile top bar:** Compact KinoVault top bar with branding and a central function menu.
- **Cloud sync migration:** Legacy Worker URLs are automatically migrated to the current sync endpoint.

---

## [1.5.2] — 2026-12-12

### 🇩🇪 Deutsch
- **Guide-Karten auf kleinen Bildschirmen:** Die Watch-Order-/Filler-Guides folgen jetzt dem 2-spaltigen Mobile-Grid, statt unter ~480px auf eine volle Breite zu kollabieren. Die Vorschau zeigt zwei vollständige Reihen anhand der tatsächlich gerenderten Spaltenzahl.
- **Einzeilige Badges bei 320px:** Guide-Badges umbrechen nicht mehr zweizeilig. Unter ~400px zeigt das Badge die Kurzform („Watch-Order“ / „Film Order“), bei noch kleineren Karten greift eine Ellipsis-Kürzung.

### 🇬🇧 English
- **Guide cards on small screens:** Watch-order and filler guides now follow the 2-column mobile grid instead of collapsing to a single full-width column below ~480px. The preview shows two complete rows based on the columns actually rendered.
- **Single-line badges at 320px:** Guide badges no longer wrap onto two lines. Below ~400px the badge uses its short label (“Watch-Order” / “Film Order”), with ellipsis truncation as a fallback for even narrower cards.

---

## [1.5.1] — 2026-12-12

### 🇩🇪 Deutsch
- **Vollständige Empfehlungs-Reihen:** Empfehlungen in allen Kategorien enden nicht mehr abrupt mit einer unvollständigen Kartenreihe. Initiale Anzeige, Skeletons und Nachlade-Schritte richten sich nach den tatsächlich sichtbaren Grid-Spalten.
- **Watchlist-Pagination verbessert:** Auch „Meine Liste“ lädt jetzt in vollständigen Kartenreihen nach.
- **Robuste Spaltenmessung:** Eine permanente, unsichtbare Grid-Probe verhindert, dass andere gleichzeitig gemountete Ansichten die Spaltenmessung verfälschen. Gemeinsame CSS-Variablen halten Layout und Messung synchron.

### 🇬🇧 English
- **Complete recommendation rows:** Recommendations across all categories no longer stop abruptly with a partially filled row. Initial results, skeletons, and pagination batches follow the grid columns actually rendered.
- **Improved watchlist pagination:** “My List” now loads complete rows as well.
- **Reliable column measurement:** A permanent, invisible grid probe prevents other simultaneously mounted views from skewing column measurements. Shared CSS variables keep layout and measurements in sync.

---

## [1.3.0] — 2026-12-10

### ⚡ Performance & Architektur
- **Code-Splitting & On-Demand Lazy-Loading:** Sekundäre Tabs (*Meine Liste*, *Pick for Me*, *Kalender*, *Stats*, *Suchen*), alle 5 Modals sowie *Rolly AI* werden per `React.lazy` & Vite `manualChunks` aufgeteilt (`vendor-react`, `vendor-icons`, `vendor-capacitor`, `guides-data`) und per Hover-/Focus-Prefetch blitzschnell nachgeladen.
- **`O(1)`-Watchlist-Matching & Progressive Liste:** Neuer Index-Matcher (`createEntryMatcher`) statt linearer Regex-Scans, `React.memo` auf `MediaCard`, debounced `localStorage`-Persistenz mit `pagehide`-Flush sowie progressives 40er-Rendering in *Meine Liste*.
- **GPU-Entlastung:** Entfernung von `backdrop-filter` auf einzelnen Karten-Pills und gezieltes `content-visibility: auto` ab Karte 9 bzw. für Off-Screen-Guides.

### ✨ Feinschliff & Smoothness
- Preconnect-Resource-Hints (`images.justwatch.com`, `s4.anilist.co`), `decoding="async"` + sanftes Poster-Fade-in, dezente Tab-Einblendung (`prefers-reduced-motion`-respektierend), taktiles Button-Press-Feedback und automatisches Pausieren saisonaler Partikel in Hintergrund-Tabs.

---

## [1.2.1] — 2026-12-10

### 🐛 Bugfixes
- **Film- & Seriensuche repariert (`Inception`, `Interstellar` & tausende weitere Filme):** Apples alte iTunes-Search-API (`itunes.apple.com/search?media=movie`) lieferte plötzlich `0` Ergebnisse zurück. KinoVault nutzt jetzt den neuen `/api/search`-Endpunkt auf Basis von **JustWatch GraphQL + IMDb Suggestions** (mit Fallback für `/api/itunes/search` & `/api/poster`), sodass wieder alle Filme & Serien zuverlässig gefunden werden.

### ⚡ Verbesserungen
- **Relevanz-Ranking:** Exakte Titel-Treffer erscheinen jetzt immer ganz oben vor Genre- oder Teiltreffern — direkt mit deutschen Inhaltsangaben, IMDb-/TMDB-Wertungen, Trailern und deutschen Streaming-Anbietern.

---

## [1.2.0] — 2026-12-10

### ✨ Neue Funktionen
- **Native Android App (`KinoVault-1.2.0-android.apk`):** Ab sofort direkt über GitHub Releases im Browser herunterladbar und als eigenständige Android-App installierbar — inklusive nativem 3-Dot-Launcher-/Adaptive-Icon, dunklem Obsidian-Startbildschirm, nativer Android-Zurück-Navigation (Modals → Fokus-Ansicht → Übersicht) und direktem `.apk`-Update-Check.

### ⚡ Verbesserungen
- **API-CORS & Cloud-Sync für Capacitor Android:** Alle `/api/*`-Endpunkte auf `app.kinovault.workers.dev` unterstützen jetzt Cross-Origin-Requests aus der nativen Android-Shell (inkl. JustWatch/AniList/Letterboxd-Live-Daten & Wrapped-PNG-Export).
- **Klare Plattform-Trennung:** Android erhält den direkten `.apk`-Browser-Download, während iPhone & iPad weiterhin bequem als Safari-Lesezeichen / Home-Bildschirm-PWA laufen.

---

## [1.1.1] — 2026-12-10

### ✨ Neue Funktionen
- **Entdecken Fokus-Ansicht & Sticky Back-Bar:** Beim Tippen auf **„Mehr entdecken“** wechselt die Kategorie in eine dedizierte Fokus-Ansicht mit schwebender Sticky-Leiste (**`← Zurück`**, aktivem Kategorietitel + Titelzähler, **`↑ Oben`**-Button sowie **`Esc`**-Taste und Browser-/Android-Zurück-Geste) und stellt beim Verlassen exakt deine vorherige Scroll-Position wieder her.
- **Android PWA-Unterstützung:** Separates `maskable`-Icon im `manifest.webmanifest`, `mobile-web-app-capable`-Meta-Tag und direkte Installation als native Android-App über Chrome, Edge oder Samsung Internet.

### ⚡ Verbesserungen
- **Tieferes Infinite-Scrolling im Fokus:** Bis zu 12 automatische Nachlade-Batches in der Fokus-Ansicht; ein erneuter Tipp auf **„Entdecken“** in der Navigationsleiste führt direkt zur Übersicht zurück.

---

## [1.1.0] — 2026-12-10

### ✨ Neue Funktionen
- **Windows 10/11 Release (x64):** Offizieller **NSIS Setup-Wizard (`KinoVault-Setup-1.1.0-x64.exe`)** im KinoVault-Dark-Design (inkl. Desktop-/Startmenü-Verknüpfung & Uninstaller) sowie Portable-ZIP, Windows-System-Tray (`Strg+⇧K`) und In-App-Updater.

### ⚡ Verbesserungen
- **Custom macOS DMG-Installationsfenster:** Retina `@2x` Hintergrundgrafik im Obsidian-Design mit Drag-Pfeil in `Programme`, `128px` Icons und eigenem Volume-Icon.

### 🐛 Bugfixes
- **macOS-App Cache- & Single-Instance-Fix:** `Cache-Control: no-store` für lokale HTML-/Versionsdateien, automatisches `clearCache()` bei neuer `buildId` und `requestSingleInstanceLock()`, damit neue Features (wie das Infinite Scrolling im Empfehlungen-Tab) nach Updates sofort sichtbar sind.

---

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
