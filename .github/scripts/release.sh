#!/usr/bin/env bash
set -euo pipefail

: "${DEPLOY_ENV:?DEPLOY_ENV is required}"
: "${HEALTH_BASE_URL:?HEALTH_BASE_URL is required}"
: "${NEW_SHA:?NEW_SHA is required}"
: "${NEW_IMAGE:?NEW_IMAGE is required}"
: "${DOKPLOY_API_KEY:?DOKPLOY_API_KEY is required}"
: "${DOKPLOY_APP_ID:?DOKPLOY_APP_ID is required}"

API_URL="${DOKPLOY_API_URL:-https://dokploy.gggfox.com/api}"
IMAGE_REPO="${IMAGE_REPO:-ghcr.io/garzafox/mail}"
PREVIOUS_SHA="${PREVIOUS_SHA:-}"
PREVIOUS_IMAGE="${PREVIOUS_IMAGE:-}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

pinned() {
	[[ "$1" =~ ^${IMAGE_REPO//./\\.}@sha256:[0-9a-f]{64}$ ]]
}

if ! pinned "$NEW_IMAGE"; then
	echo "::error title=Release::The image must be $IMAGE_REPO@sha256:<64 hex>. Nothing was deployed."
	exit 1
fi
if [ -n "$PREVIOUS_IMAGE" ] && ! pinned "$PREVIOUS_IMAGE"; then
	echo "::error title=Release::The previous image must be $IMAGE_REPO@sha256:<64 hex>. Nothing was deployed."
	exit 1
fi

headers="$(umask 077 && mktemp)"
trap 'rm -f "$headers"' EXIT
printf 'x-api-key: %s\n' "$DOKPLOY_API_KEY" >"$headers"
unset DOKPLOY_API_KEY

deploy() {
	local image="$1"
	if ! jq -nc --arg id "$DOKPLOY_APP_ID" --arg image "$image" '{applicationId: $id, dockerImage: $image}' |
		curl -fsS --retry 3 --max-time 30 -o /dev/null -H @"$headers" -H 'content-type: application/json' --data @- "$API_URL/application.update"; then
		echo "::error title=Dokploy::application.update failed for $image."
		return 1
	fi
	if ! jq -nc --arg id "$DOKPLOY_APP_ID" '{applicationId: $id}' |
		curl -fsS --max-time 30 -o /dev/null -H @"$headers" -H 'content-type: application/json' --data @- "$API_URL/application.deploy"; then
		echo "::error title=Dokploy::application.deploy failed for $image."
		return 1
	fi
	echo "Dokploy deploy queued for $image."
}

gate() {
	EXPECTED_SHA="$1" EXPECTED_ENV="$DEPLOY_ENV" HEALTH_BASE_URL="$HEALTH_BASE_URL" bash "$HERE/health-gate.sh"
}

rollback() {
	if [ -z "$PREVIOUS_SHA" ] || [ -z "$PREVIOUS_IMAGE" ]; then
		echo "::error title=Rollback::No previous release is known. Follow docs/runbooks/rollback.md."
		exit 1
	fi
	echo "Rolling back $DEPLOY_ENV to $PREVIOUS_SHA."
	if deploy "$PREVIOUS_IMAGE" && gate "$PREVIOUS_SHA"; then
		echo "::error title=Rolled back::$DEPLOY_ENV serves $PREVIOUS_SHA again. The release of $NEW_SHA failed."
	else
		echo "::error title=Rollback failed::$DEPLOY_ENV does not serve $PREVIOUS_SHA. Follow docs/runbooks/rollback.md now."
	fi
	exit 1
}

deploy "$NEW_IMAGE" || rollback

if gate "$NEW_SHA"; then
	echo "Release of $NEW_SHA to $DEPLOY_ENV passed."
	exit 0
fi

rollback
