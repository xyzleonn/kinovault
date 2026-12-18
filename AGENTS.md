# KinoVault – Repository guidelines

React/Vite/TypeScript watchlist, Cloudflare Worker web/PWA, Capacitor Android and Electron desktop. See `docs/agent-reference.md` for architecture, mobile, theming, dependency and release details; consult the relevant sections for the task.

- Run `npm ci` on a fresh checkout and `npm run check` for the build, release metadata, environment separation and production dependency audit. Run `npm run test:e2e` after `npm run build` for guest desktop/mobile regression checks; install Chromium and WebKit with `npx playwright install chromium webkit` first. Also verify affected themes and user flows.
- Keep beta (`app-beta`) and production (`app`) isolated. Preserve existing sync keys and migration behavior. Export a backup before important data migrations. Deploy, publish or migrate live data only with authorization.
- Keep new external sources compatible with the CSP generated in `vite.config.ts`; verify through the Worker when changing security headers. No private credentials in client bundles.
- Preserve German and English UI strings via `tx`/`tr`; release data, catalog and guides stay German. Keep the saved theme, semantic tokens, accessible contrast, reduced motion and keyboard behavior.
- Mobile rules use touch/pointer media queries, safe areas and native dialogs. Keep 44px touch targets, 16px form fonts, `.grid-column-probe` and `.input-action-row`; avoid fixed-width overflow, global scroll hacks and changes to desktop layout. Use shared `AppSelect`, `AppCheckbox` and `AppSwitch` controls.
- Keep dependencies minimal and address production vulnerabilities without forced major downgrades. Maintain data and supported platform behavior.
- Release version must agree across package manifest, lockfile, changelog, release data and tag. Verify all required release assets and the correct deployed `/version.json` after an authorized release. See `docs/agent-reference.md` for details.
