# KinoVault – Architektur, Release und UI-Konventionen

Historische Details aus den bisherigen Agent-Anweisungen. Aktuelle Release-Versionen aus Git und Metadaten ermitteln.

# KinoVault — Agent Knowledge

React 19 + Vite 6 + TypeScript watchlist app (film/series/anime) with Letterboxd/AniList sync.
Targets: Web/PWA (Cloudflare Worker), Capacitor Android, Electron desktop (macOS/Windows).

## Commands

- `npm run build` — `tsc -b && vite build`. **Must pass before any release.** In a fresh
  worktree run `npm ci` first, otherwise `tsc: command not found`.
- `npm run dev` — Vite dev server on port 5174.
- `npm run cf:deploy` — build + `wrangler deploy --env=""` (production worker `app`).
- `npm run android:sync`, `npm run mac:build` — platform builds.
- Verify production deps: `npm audit --omit=dev` must report 0 vulnerabilities.

## Architecture map

- `src/App.tsx` — app shell, topbar, tabs (Discover, Watchlist, Pick, Calendar, Stats,
  Search), mobile bottom nav, lazy-loaded modals, toast, theme effect.
- `src/styles/app.css` — **single global stylesheet (~7000 lines)**, section comments.
  Mobile rules are consolidated in the "iPhone PWA & Mobile Bottom Navigation" block plus
  a few later `@media` blocks. Desktop must stay untouched by mobile changes.
- `src/components/MobileFunctionMenu.tsx` — native `<dialog>` function menu (mobile only).
- `src/components/LetterboxdModal.tsx` — Letterboxd + AniList sync/import dialog.
- `src/components/SettingsModal.tsx`, `DetailModal.tsx`, `AccountModal.tsx`,
  `UpdateModal.tsx`, `RollyMascot.tsx` (AI mascot sheet), `WelcomeAuthScreen.tsx`,
  `OnboardingWizard.tsx`.
- `src/services/storage.ts` — localStorage persistence (`kinovault-*` keys, theme under
  `kinovault-theme`). `src/services/cloudSyncService.ts` — cloud sync; default URL
  `https://app.kinovault.workers.dev`, legacy worker URLs auto-migrate.
  `src/utils/platform.ts` — `REMOTE_API_ORIGIN`.
- `worker/index.ts` + `wrangler.jsonc` — Cloudflare Worker serving `dist/` assets (Workers
  Static Assets, SPA fallback) and `/api/*`. KV binding `KINOVAULT_SYNC`.
- `server/letterboxdProxy.ts` — dev-server/proxy logic mirrored by the worker.

## Deployment targets

| Target | URL | Worker name |
|---|---|---|
| Production | https://app.kinovault.workers.dev | `app` (name in `wrangler.jsonc`) |
| Beta | https://app-beta.kinovault.workers.dev | `app-beta` (`wrangler deploy --env beta`) |

`env.beta` uses its own KV namespace. Both environments
expose the binding as `KINOVAULT_SYNC`. The Beta website keeps account and sync
requests on the Beta origin, including sessions saved with an older cloud URL.
`VAULT` stores synced data in Durable Objects. The production worker imports
existing KV vaults on first access; rolling back to the old worker would read
the old KV state. Export a backup before migrating important data.

## Security headers

`vite.config.ts` (`securityHeadersPlugin`) generates `dist/_headers` incl. the CSP. A new
external script, style, font or iframe source must be added there, otherwise it is blocked
in production only (`npm run dev` sends no CSP; verify with `wrangler dev`). Write rate
limits (`WRITE_LIMIT`, `CREATE_LIMIT`) live in `wrangler.jsonc`.

## Release process (learned the hard way)

Version truth lives in **four places that must move together**:

1. `package.json` `version` (+ `package-lock.json` via `npm install --package-lock-only`)
2. `CHANGELOG.md` — new `## [x.y.z] — YYYY-MM-DD` entry on top, DE + EN sections
3. `src/data/releases.json` — new entry **prepended** (`version`, `date`, `title`,
   `summary`, `highlights[]` with `type: feature|improvement|fix`). `vite.config.ts`
   builds `/version.json` from `package.json` version + `releases.json[0]` metadata —
   this drives the in-app update banner/changelog. A stale first entry = wrong version
   shown on the deployed site.
4. Annotated git tag `vX.Y.Z`

Then push branch + tag and let `.github/workflows/release.yml` do the rest:

```bash
git tag -a v1.7.1 -m "KinoVault v1.7.1"
git push --atomic origin main v1.7.1
```

Workflow behavior encoded in `release.yml`:

- Tag containing `-` (e.g. `v1.6.0-beta.1.4`) → GitHub **prerelease** + deploy to `app-beta`.
- Tag without `-` (e.g. `v1.6.0`) → GitHub **latest release** + deploy to production `app`.
- Jobs: Windows (NSIS `.exe` + portable `.zip`), macOS arm64 (`.zip` for the in-app
  updater, `.dmg` best effort), Android (`.apk`), Cloudflare deploy,
  finalize `SHA256SUMS.txt`. A release is only complete when the release assets contain
  **all of**: `KinoVault-*-arm64.zip` (without it the Mac updater has nothing to
  install), `KinoVault-Setup-*-x64.exe`, `KinoVault-*-win-x64.zip`,
  `KinoVault-*-android.apk`, `SHA256SUMS.txt`.
- Android `versionCode` is computed in `android/app/build.gradle` from the base version
  before `-` (`1.6.0-beta.1.4` → `10600`); `versionName` is the full version string.
  The prerelease suffix must never reach the integer parse.
- Known CI flake: Maven Central `HTTP 429` during the Android build. The Gradle step
  retries 3× (30s apart). If it still fails, `gh run rerun <run-id> --failed` usually fixes it.
- **After every release, verify both sides:**
  `gh release view vX.Y.Z --json isPrerelease,assets` and
  `curl https://<domain>/version.json` (beta domain for betas, production for stable).
  Tag/branch pushes alone do **not** create a visible GitHub Release if the creating job fails.

Determine the current stable/beta versions from release metadata, tags and the corresponding deployed `/version.json`.

## Mobile layout (phases 1–6, shipped in 1.6.0)

- App-shell mobile layout is gated by
  `@media (max-width: 768px) and (hover: none) and (pointer: coarse)` — touch-first, not
  just a narrow desktop window. Inside: `.topbar-actions` and `.nav-tabs` hidden, brand +
  `.mobile-function-menu-trigger` (44px) shown, `.mobile-bottom-nav` shown.
- Media grid is forced to 2 columns on mobile (`--media-grid-forced-columns: 2`). JS column
  measurement uses the permanently mounted `.grid-column-probe` so it never depends on the
  currently mounted view — do not remove it.
- Dialogs become bottom sheets on mobile: `position: fixed; inset: auto 0 0 0`,
  `max-height: calc(100dvh - max(58px, env(safe-area-inset-top) + 18px))`,
  `.dialog-body` scrolls internally with `overscroll-behavior: contain`.
- Safe areas (`viewport-fit=cover` is set): topbar `padding-top: env(safe-area-inset-top)`;
  bottom nav `padding-bottom: calc(0.4rem + env(safe-area-inset-bottom))`;
  `.main-content` bottom clearance `92px + env(...)`; toasts sit above the bottom nav;
  sheets get bottom safe-area padding. Keep them in sync when touching one.
- Phase-5 platform rules (do not regress):
  - `index.html` viewport: `width=device-width, initial-scale=1, viewport-fit=cover,
    interactive-widget=resizes-content`. **Never** add `user-scalable=no`/`maximum-scale=1`.
  - `-webkit-tap-highlight-color: transparent` on `html`; `overscroll-behavior: none` on
    `html,body` (mobile); inner scrollers use `contain`.
  - `touch-action: manipulation` on buttons/links/roles; `user-select: none` **only** on
    controls (never global `body`).
  - Inputs/selects/textareas ≥16px font on mobile (prevents iOS focus zoom).
  - **Every** `:hover` rule must live inside
    `@media (hover: hover) and (pointer: fine)`; touch feedback via `:active` instead.
  - Touch targets ≥44px on mobile (`.btn`, buttons, chips, menu items, dialog icon buttons).
  - `@media (prefers-reduced-motion: reduce)` near the end of the mobile CSS block kills
    animation/transition durations globally — keep information out of pure animation.
- Input+button rows (sync forms, API-key rows): use the `.input-action-row` class
  (`src/styles/app.css`). Root cause of the iPhone overflow bug: flex/grid children with
  default `min-width: auto` refuse to shrink below the input's placeholder width and push
  the button off-screen. The class sets `min-width: 0` and stacks vertically ≤560px.
  Never reintroduce inline `display:flex` rows around `.input` without `min-width: 0`.
- Known test limits: the in-app browser cannot emulate `pointer: coarse` or exact phone
  widths — mobile layout was code-verified + accepted on a real iPhone by the maintainer
  (2026-12-12). Android Chrome hardware check is still outstanding.

## Theming & contrast

- `settings.theme` is `dark | light | system`. `src/App.tsx` sets `data-theme` on `<html>`
  and syncs `color-scheme` + both `theme-color` metas (`#090b10` dark / `#f5f4ef` light);
  the inline script in `index.html` applies the saved/default theme before first paint.
- Tokens: `:root` raw `--*-dark`/`--*-light` vars, mapped via `light-dark()` under
  `@supports`, with plain dark fallbacks above it.
- Contrast is WCAG-AA enforced (Lighthouse Accessibility = 1.0 in both themes, verified
  2026-12-12): `--accent-light` is `#006b27` — do not lighten it back (`#009e3c` was
  3.5:1 and failed). Small text on `--bg-surface` must use `--text-secondary`, not
  `--text-muted` (4.06:1 failure).

## Dependencies & security notes

- `electron-packager` was replaced by `@electron/packager` (named export `{ packager }`;
  used by `scripts/package-win*.cjs/.mjs`). The old package pulled in vulnerable
  `extract-zip` (path traversal).
- `package.json` `overrides.tar = ^8.1.8` pins a patched tar (many CVEs in ≤7.x via
  Capacitor CLI / app-builder-lib).
- `npm audit --omit=dev` = 0 vulnerabilities (required). 11 moderate **dev-only**
  warnings remain inside `electron-builder`'s own dependency tree; the maintainer accepts
  them. Do **not** run `npm audit fix --force` — it downgrades `electron-builder` to an
  old major to chase them.
- No new runtime dependencies without a strong reason.

## Known UI debt (desktop)

Findings + phased fix plan live in the Obsidian vault:
`Projects/KinoVault/Desktop UI Consistency Plan.md`. Headlines: topbar shows two
look-alike username pills (Letterboxd sync `@user` vs. KinoVault login — different
systems, same look, plus a separate quick-refresh button = three sync affordances);
9 native OS `<select>` popups in three styling variants; 11 native checkboxes next to
one custom switch; duplicated CSS blocks (`.source-select-wrap`, `.sort-combo__select`);
English Electron menu in the German UI. Planned order: (1) disentangle sync vs. login
identity in the topbar — DONE 2026-12-12 (`.sync-cluster`: service name + `@user`,
quick-refresh integrated; account pill now has initial avatar, its dot = cloud-sync
status only; gear button now pill-shaped 34×34), (2) custom `AppSelect` listbox
component — DONE 2026-12-12 (all 9 native selects replaced; popup renders in-place so
it works inside `<dialog>` top layers; Escape swallowed in capture phase so dialogs
don't cancel; focus must use `preventScroll` or the scroll-close handler kills the
popup), (3) checkbox/switch/input controls — DONE 2026-12-12 (`AppCheckbox` for dialog
options, `AppSwitch` for immediate settings in SettingsModal; rule: checkbox = option
tied to an action, switch = takes effect instantly; zero native checkboxes left;
`--control-height`/`--control-radius` tokens on `.input` + command search; clear button
32px desktop), (4) button/pill height scale + duplicate CSS cleanup — DONE 2026-12-12
(`--control-h-sm: 34px` on `.btn--sm`/`.sync-cluster`/`.chip`/topbar icon buttons;
dead duplicate select CSS removed; Electron app menu now follows `settings.language`
via `kinovault:set-menu-language` IPC — menu template was already German, the English
menu in older screenshots was Electron's default from an old build),
(5) desktop QA — DONE 2026-12-12 (Lighthouse 1.0 all categories in both themes;
topbar buttons must NOT carry custom `aria-label`s that rephrase the visible text —
axe `label-content-name-mismatch`; avatar initial is CSS `attr()` content, not text.
Remaining: Electron menu runtime check, German-only tray menu). Do not add new native
`<select>` elements — use the planned component.

## Working conventions

- Every new UI string needs German and English: `tx(settings.language, de, en)` or `tr(de, en)`
  from `src/utils/i18n.ts` (never at module level). Release data, catalog and guides stay German.
- Keep diffs minimal and targeted; no drive-by refactors. Never mask layout problems with
  blanket `overflow: hidden`. Mobile changes belong in the mobile media queries; desktop
  layout/interactions stay unchanged.
- No user-agent sniffing. Use `(hover:…)`/`(pointer:…)` media queries and `env()`.
- No `touchmove` + `preventDefault()` scroll hacks — use `overscroll-behavior`.
- Keyboard handling in dialogs relies on native `<dialog>` (`showModal()`, Escape =
  `cancel` event). MobileFunctionMenu preventDefaults `cancel` and closes via `onClose`.
- User language is German — reply in German unless the prompt is English. Be direct and
  factual; push back on flawed plans instead of validating them.
- End-of-task reports should state: what changed, what was tested, build result
  (`npm run build`), and a short "Spotted Issues" list for adjacent problems found.

## Automatisierte Prüfabdeckung (18.12.2026)

Playwright ist eine reine Entwicklungsabhängigkeit für reproduzierbare Browser-Regressionsprüfungen in Chromium und WebKit. Der Gastmodus-Test prüft die Navigation, deutsche und englische Beschriftung, mobile Touch-Ziele, Dialogbedienung und horizontales Überlaufen ohne Live-API-Zugriffe. Der Release-Check prüft Versionsmetadaten, getrennte Worker-Speicher und Pflichtartefakte.

Bei manuellen Release-Wiederholungen wird der ausgewählte Tag einmal verifiziert und sein Commit für alle Jobs festgeschrieben. Die Cloudflare-Bereitstellung erfolgt bei manuellen Wiederholungen nur mit explizit aktiviertem `deploy_worker`. Normale autorisierte Tag-Pushes behalten ihre bisherige Bereitstellung.
