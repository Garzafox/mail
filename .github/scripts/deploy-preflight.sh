#!/usr/bin/env bash
set -euo pipefail

: "${DEPLOY_ENV:?DEPLOY_ENV is required}"
OUTPUT="${GITHUB_OUTPUT:-/dev/stdout}"
REQUIRED_NAMES="CONVEX_DEPLOY_KEY DOKPLOY_API_KEY DOKPLOY_APP_ID"

case "$DEPLOY_ENV" in
production) secrets_file="secrets/prod.ci.enc.yaml" ;;
staging) secrets_file="secrets/staging.ci.enc.yaml" ;;
*)
	echo "::error title=Deploy preflight::Unknown environment '$DEPLOY_ENV'. Use staging or production."
	exit 1
	;;
esac

fail() {
	echo "::error title=Deploy preflight::$1 Nothing was built or deployed. See docs/runbooks/rollback.md, section Owner setup."
	if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
		printf '### Deploy to %s failed\n\n%s\n' "$DEPLOY_ENV" "$1" >>"$GITHUB_STEP_SUMMARY"
	fi
	echo "ready=false" >>"$OUTPUT"
	exit 1
}

if [ -z "${SOPS_AGE_KEY:-}" ]; then
	fail "The GitHub Environment $DEPLOY_ENV has no SOPS_AGE_KEY secret."
fi

if [ ! -f "$secrets_file" ]; then
	fail "The file $secrets_file does not exist."
fi

if [ -z "${VITE_CONVEX_URL:-}" ]; then
	fail "The GitHub Environment $DEPLOY_ENV has no VITE_CONVEX_URL variable."
fi

if [ -z "${VITE_CONVEX_SITE_URL:-}" ]; then
	fail "The GitHub Environment $DEPLOY_ENV has no VITE_CONVEX_SITE_URL variable."
fi

if ! json="$(sops decrypt --output-type json "$secrets_file")"; then
	echo "::error title=Deploy preflight::SOPS_AGE_KEY cannot decrypt $secrets_file. Nothing was deployed."
	exit 1
fi

missing=""
for name in $REQUIRED_NAMES; do
	value="$(printf '%s' "$json" | jq -r --arg name "$name" '.[$name] // empty')"
	if [ -z "$value" ] || [ "$value" = "PLACEHOLDER" ]; then
		missing="$missing $name"
	fi
done
unset json value

if [ -n "$missing" ]; then
	fail "$secrets_file has no real value for:$missing."
fi

echo "ready=true" >>"$OUTPUT"
echo "secrets-file=$secrets_file" >>"$OUTPUT"
echo "Deploy preflight passed for $DEPLOY_ENV."
