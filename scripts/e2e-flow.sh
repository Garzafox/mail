#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

PORT="${E2E_FLOW_PORT:-4174}"
SITE="http://localhost:${PORT}"
OWNER="owner@example.test"
LOG_DIR=".e2e-flow"
SEED_TRIES=60

export CONVEX_AGENT_MODE=anonymous
unset CONVEX_DEPLOY_KEY CONVEX_SELF_HOSTED_URL CONVEX_SELF_HOSTED_ADMIN_KEY CONVEX_DEPLOYMENT

refuse() {
  echo "e2e-flow: $1" >&2
  exit 1
}

if [ -f .env.local ] && grep -q '^CONVEX_DEPLOYMENT=' .env.local &&
  ! grep -q '^CONVEX_DEPLOYMENT=anonymous:' .env.local; then
  refuse ".env.local points at a cloud deployment. Move it away first. This script runs only on a local backend."
fi

convex() { ./node_modules/.bin/convex "$@"; }

KEEP_ENV_LOCAL=""
[ -f .env.local ] && KEEP_ENV_LOCAL="yes"
forget_env_local() {
  [ -n "$KEEP_ENV_LOCAL" ] || rm -f .env.local
}
trap forget_env_local EXIT

local_url() {
  grep "^$1=" .env.local | head -n 1 | cut -d= -f2-
}

is_loopback() {
  case "$1" in
  http://127.0.0.1:* | http://localhost:*) return 0 ;;
  *) return 1 ;;
  esac
}

mkdir -p "$LOG_DIR"
convex dev --once --typecheck disable >"$LOG_DIR/configure.log" 2>&1 || true

CONVEX_URL="$(local_url VITE_CONVEX_URL)"
CONVEX_SITE_URL="$(local_url VITE_CONVEX_SITE_URL)"
is_loopback "$CONVEX_URL" || refuse "the Convex URL is not on a loopback host"
is_loopback "$CONVEX_SITE_URL" || refuse "the Convex site URL is not on a loopback host"

env_has() {
  convex env list 2>/dev/null | cut -d= -f1 | grep -qx "$1"
}

set_env() {
  for _ in 1 2 3 4 5; do
    convex env set "$1" "$2" >/dev/null 2>&1 || true
    env_has "$1" && return 0
    sleep 2
  done
  refuse "the Convex env name $1 did not persist"
}

env_has BETTER_AUTH_SECRET || set_env BETTER_AUTH_SECRET "$(openssl rand -hex 32)"
set_env APP_ENV ci
set_env SITE_URL "$SITE"
set_env ALLOWED_EMAIL "$OWNER"
set_env MAIL_FROM "mail@example.test"
set_env E2E_FAKE_LOGIN 1
convex env list 2>/dev/null | cut -d= -f1 | sort >"$LOG_DIR/env-names.log" || true

convex dev --typecheck disable --tail-logs disable >"$LOG_DIR/convex.log" 2>&1 &
CONVEX_PID=$!
stop_convex() {
  pkill -TERM -P "$CONVEX_PID" 2>/dev/null || true
  kill "$CONVEX_PID" 2>/dev/null || true
  for pid in $(lsof -ti "tcp:${CONVEX_URL##*:}" -sTCP:LISTEN 2>/dev/null || true); do
    case "$(ps -o comm= -p "$pid")" in
    *convex-local-backend) kill "$pid" 2>/dev/null || true ;;
    esac
  done
}
trap 'stop_convex; forget_env_local' EXIT

READY_TRIES=90
ready=""
for _ in $(seq "$READY_TRIES"); do
  if grep -q "Convex functions ready" "$LOG_DIR/convex.log" 2>/dev/null; then
    ready="yes"
    break
  fi
  kill -0 "$CONVEX_PID" 2>/dev/null || break
  sleep 2
done
[ -n "$ready" ] || refuse "the Convex push did not finish. See $LOG_DIR/convex.log."

seeded=""
for _ in $(seq "$SEED_TRIES"); do
  if [ "$(convex run e2eSeed:seed 2>/dev/null | tail -n 1)" = "true" ]; then
    seeded="yes"
    break
  fi
  sleep 2
done
[ -n "$seeded" ] || refuse "the seed did not run. See $LOG_DIR/convex.log."

if [ -z "${E2E_NO_BUILD:-}" ]; then
  VITE_FAKE_LOGIN=1 VITE_CONVEX_URL="$CONVEX_URL" VITE_CONVEX_SITE_URL="$CONVEX_SITE_URL" \
    VITE_SITE_URL="$SITE" pnpm run build
fi

E2E_FLOW_PORT="$PORT" pnpm exec playwright test --config playwright.flow.config.ts "$@"
