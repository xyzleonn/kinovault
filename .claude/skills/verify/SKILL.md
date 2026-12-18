---
name: verify
description: Use after changing KinoVault code and before calling the work done, committing or releasing - starts the local dev server, exercises the changed part on desktop and mobile widths, tries one case that must fail, and shows the output.
---

# Verify a KinoVault change

## 1. Checks
- `scripts/check.sh` runs `tsc -b && vite build` (the repo's Stop hook runs it). In a fresh worktree run `npm ci` first.
- For dependency changes also run `npm audit --omit=dev` (must report 0 vulnerabilities).

## 2. Start the app
- `npm run dev` serves http://localhost:5174. It sends no CSP; to check CSP, use `wrangler dev`, never production.
- Never run `cf:deploy` or push a release tag without asking.

## 3. Exercise the change
- Open the app in the browser pane and go through the changed flow; take a screenshot.
- UI change: check a desktop width and a phone width (375 px). Mobile rules live in the "iPhone PWA & Mobile Bottom Navigation" block of `src/styles/app.css`; desktop must stay unchanged. The browser pane cannot emulate `pointer: coarse`, so say when a touch-only behavior is unverified.
- Sync or storage change: add, edit and remove a watchlist entry and reload; nothing may be lost or duplicated.

## 4. Try one thing that must fail
For example an invalid import file, a failed sync request (offline), or an empty search. Show that the app reports it without losing data.

## 5. Report
Say what changed, what you tested (with output or screenshots) and the build result, and say plainly what you could not verify.
