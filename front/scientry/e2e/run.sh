#!/usr/bin/env bash
# One-command e2e: fresh Mongo + Flask (docker), seed fixtures, Next dev server, Playwright. Needs Node >= 20.9 and a root .env.
# Usage: e2e/run.sh [playwright args]      KEEP_STACK=1 keeps the containers; E2E_CHROMIUM_PATH reuses an installed Chromium.
# Stop the development app first: this uses its container names and its ports 3000 and 5010.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(cd ../.. && pwd)"
node -e 'process.exit(+process.versions.node.split(".")[0] >= 20 ? 0 : 1)' || { echo "Node >= 20.9 required"; exit 1; }
set -a; . "$ROOT/.env"; set +a
COMPOSE="docker compose --env-file $ROOT/.env -f $ROOT/docker-compose-E2E.yml"
cleanup() { [ -n "${NEXT_PID:-}" ] && kill "$NEXT_PID" 2>/dev/null || true; [ "${KEEP_STACK:-}" = 1 ] || $COMPOSE down -v; }
trap cleanup EXIT
$COMPOSE up -d --build
until curl -s -o /dev/null localhost:5010/api/lookup; do sleep 2; done
SEED_ADMIN_USER=$DB_USER SEED_ADMIN_PASSWORD=$DB_PASS node e2e/seed.mjs > /dev/null
# not "npm run dev": cleanup would stop npm only, and the website would keep its port
API_PROXY_TARGET=http://localhost:5010 BASE_PATH= node_modules/.bin/next dev -p 3000 > /tmp/scientry-e2e-next.log 2>&1 & NEXT_PID=$!
until curl -s -o /dev/null localhost:3000/login; do sleep 2; done
export E2E_BASE_URL=http://localhost:3000 E2E_REQUIRED=1 E2E_ADMIN_USER=$DB_USER E2E_ADMIN_PASSWORD=$DB_PASS
export E2E_PM_USER=e2e_pm E2E_DM_USER=e2e_dm E2E_RESEARCHER_USER=e2e_researcher E2E_TARGET_USER=e2e_target
export E2E_PM_PASSWORD=e2e-test-password E2E_DM_PASSWORD=e2e-test-password E2E_RESEARCHER_PASSWORD=e2e-test-password
export E2E_PROJECT_ID=e2e_main_1 E2E_OTHER_PROJECT_ID=e2e_other_1 E2E_MODEL_NAME=sample E2E_MULTI_MODEL_NAME=multi
npx playwright test "$@"
