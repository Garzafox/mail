#!/usr/bin/env bash
set -euo pipefail

OUTPUT="${GITHUB_OUTPUT:-/dev/stdout}"
SECRETS_FILE="${SECRETS_FILE:-secrets/prod.ci.enc.yaml}"

skip() {
	echo "::notice title=Backup skipped::$1 No export was taken. See docs/runbooks/restore.md, section Owner setup."
	if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
		printf '### Backup skipped\n\n%s\n' "$1" >>"$GITHUB_STEP_SUMMARY"
	fi
	echo "ready=false" >>"$OUTPUT"
	exit 0
}

missing=""
for name in SOPS_AGE_KEY BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY BACKUP_S3_ENDPOINT BACKUP_S3_BUCKET; do
	if [ -z "${!name:-}" ]; then
		missing="$missing $name"
	fi
done
if [ -n "$missing" ]; then
	skip "The GitHub Environment production has no value for:$missing."
fi

if [ ! -f "$SECRETS_FILE" ]; then
	skip "The file $SECRETS_FILE does not exist."
fi

if ! key="$(sops decrypt --extract '["CONVEX_DEPLOY_KEY"]' "$SECRETS_FILE")"; then
	echo "::error title=Backup preflight::SOPS_AGE_KEY cannot decrypt $SECRETS_FILE. No export was taken."
	exit 1
fi
if [ -z "$key" ] || [ "$key" = "PLACEHOLDER" ]; then
	unset key
	skip "$SECRETS_FILE has no real value for CONVEX_DEPLOY_KEY."
fi
unset key

echo "ready=true" >>"$OUTPUT"
echo "Backup preflight passed."
