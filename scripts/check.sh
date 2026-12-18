#!/usr/bin/env bash
set -uo pipefail

if [ ! -d node_modules ]; then
  npm ci
fi

if ! npm run build; then
  echo "Failed checks: build" >&2
  exit 1
fi
