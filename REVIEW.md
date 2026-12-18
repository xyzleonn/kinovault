# Review instructions

Failure in this repo means losing or corrupting user watchlists during KV/DO cloud sync, breaking production CSP in `vite.config.ts` (`securityHeadersPlugin`), or regressing mobile safe-area/viewport rules (`user-scalable=no` or broken bottom-sheet scrolling). That's always Important.

- A claim about behavior needs a file and a line as evidence.
- If a bug is part of a pattern, say so, so every case gets fixed.
- When releasing or bumping versions, verify `package.json`, `package-lock.json`, `CHANGELOG.md`, and `src/data/releases.json` stay aligned.
- Skip lockfiles, generated code, and anything `scripts/check.sh` (`tsc -b && vite build`) already checks.
- Style and naming are a Nit. Report five of those at most.
