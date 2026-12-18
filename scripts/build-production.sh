#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v pnpm >/dev/null 2>&1 || [ "$(pnpm --version)" != "12.26.0" ]; then
  pnpm() { npm exec --yes --package=pnpm@12.26.0 -- pnpm "$@"; }
fi
test "$(pnpm --version)" = "12.26.0"
pnpm install --frozen-lockfile --prod=false
DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build pnpm --dir apps/api exec prisma generate --config prisma7.config.ts
pnpm --dir apps/api build
VITE_API_URL='' VITE_RESERVATIONS_ENABLED=true VITE_SANDBOX_PAYMENTS=true VITE_DEPARTURE_ENABLED=true pnpm --dir apps/web build
test -f apps/api/dist/main.js
test -f apps/web/dist/index.html
