#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d node_modules ]; then
  npm ci
fi

npm run lint
node scripts/verify-release.mjs
npm run build
node --test tests/reminders-worker.test.mjs
npm audit --omit=dev --audit-level=low
