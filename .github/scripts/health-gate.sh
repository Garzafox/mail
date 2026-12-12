#!/usr/bin/env bash
set -euo pipefail

: "${HEALTH_BASE_URL:?HEALTH_BASE_URL is required}"
: "${EXPECTED_SHA:?EXPECTED_SHA is required}"
: "${EXPECTED_ENV:?EXPECTED_ENV is required}"

BASE_URL="${HEALTH_BASE_URL%/}"
SMOKE_PATHS="${SMOKE_PATHS:-/sign-in}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-600}"
INTERVAL_SECONDS="${INTERVAL_SECONDS:-10}"
DEADLINE=$((SECONDS + TIMEOUT_SECONDS))

failure="unreachable"
served=""
passed=false

echo "Polling $BASE_URL/healthz for $EXPECTED_ENV at $EXPECTED_SHA"

while [ "$SECONDS" -lt "$DEADLINE" ]; do
	body="$(mktemp)"
	status="$(curl -sS --max-time 10 -o "$body" -w '%{http_code}' "$BASE_URL/healthz")" || status="000"
	if [ "$status" = "200" ]; then
		sha="$(jq -r '.sha // empty' <"$body" 2>/dev/null || true)"
		env_name="$(jq -r '.env // empty' <"$body" 2>/dev/null || true)"
		if [ -n "$env_name" ] && [ "$env_name" != "$EXPECTED_ENV" ]; then
			failure="wrong-env"
			rm -f "$body"
			break
		fi
		if [ "$sha" = "$EXPECTED_SHA" ]; then
			passed=true
			rm -f "$body"
			break
		fi
		failure="stale"
		served="$sha"
	elif [ "$status" = "000" ]; then
		failure="unreachable"
	else
		failure="http-$status"
	fi
	rm -f "$body"
	sleep "$INTERVAL_SECONDS"
done

if [ "$passed" = true ]; then
	failed=false
	for path in $SMOKE_PATHS; do
		code="$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE_URL$path")" || code="000"
		if [ "$code" != "200" ]; then
			echo "::error title=Smoke test::$BASE_URL$path answered $code, expected 200."
			failed=true
		fi
	done
	if ! curl -sS --max-time 20 -D - -o /dev/null "$BASE_URL${SMOKE_PATHS%% *}" | tr -d '\r' | grep -i '^content-security-policy:' >/dev/null; then
		echo "::error title=CSP not enforced::The first smoke path sends no Content-Security-Policy header."
		failed=true
	fi
	[ "$failed" = false ] || exit 1
	echo "Health gate passed."
	exit 0
fi

echo "::error title=Health gate::$BASE_URL never reported $EXPECTED_ENV at $EXPECTED_SHA. Failure mode: $failure. Served sha: ${served:-none}. See docs/runbooks/rollback.md."
exit 1
