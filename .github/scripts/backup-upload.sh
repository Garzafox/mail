#!/usr/bin/env bash
set -euo pipefail

: "${EXPORT_FILE:?EXPORT_FILE is required}"
: "${BACKUP_S3_BUCKET:?BACKUP_S3_BUCKET is required}"
: "${BACKUP_S3_ENDPOINT:?BACKUP_S3_ENDPOINT is required}"
: "${BACKUP_NAME:?BACKUP_NAME is required}"

SOPS_CONFIG="${SOPS_CONFIG:-.sops.yaml}"
MAX_BYTES="${MAX_BYTES:-2147483648}"
KEEP="${KEEP:-30}"
PREFIX="convex"

cleanup() {
	rm -f "$EXPORT_FILE" "${EXPORT_FILE}.age"
}
trap cleanup EXIT

if ! [[ "$BACKUP_NAME" =~ ^[0-9]{8}T[0-9]{6}Z-[0-9a-f]{7,40}$ ]]; then
	echo "::error title=Backup::BACKUP_NAME must look like 20261211T090000Z-<sha>."
	exit 1
fi
if ! [[ "$KEEP" =~ ^[1-9][0-9]*$ ]] || [ "$KEEP" -gt 90 ]; then
	echo "::error title=Backup::KEEP must be a number from 1 to 90."
	exit 1
fi

recipients=()
for alias in owner offline; do
	key="$(sed -nE "s/^[[:space:]]*-[[:space:]]*&${alias}[[:space:]]+(age1[02-9ac-hj-np-z]{58})[[:space:]]*$/\1/p" "$SOPS_CONFIG")"
	if [ -z "$key" ]; then
		echo "::error title=Backup::$SOPS_CONFIG has no age public key for the alias $alias. No backup was uploaded."
		exit 1
	fi
	recipients+=(-r "$key")
done

if [ ! -s "$EXPORT_FILE" ]; then
	echo "::error title=Backup::The export $EXPORT_FILE is empty or absent. No backup was uploaded."
	exit 1
fi

bytes="$(wc -c <"$EXPORT_FILE" | tr -d ' ')"
if [ "$bytes" -gt "$MAX_BYTES" ]; then
	echo "::error title=Backup too large::The export has $bytes bytes. The limit is $MAX_BYTES bytes. No backup was uploaded. See docs/runbooks/restore.md."
	exit 1
fi

age "${recipients[@]}" -o "${EXPORT_FILE}.age" "$EXPORT_FILE"
rm -f "$EXPORT_FILE"

object="$PREFIX/$BACKUP_NAME.zip.age"
aws s3 cp --no-progress --endpoint-url "$BACKUP_S3_ENDPOINT" "${EXPORT_FILE}.age" "s3://$BACKUP_S3_BUCKET/$object" >/dev/null
echo "Uploaded $object ($bytes bytes before encryption)."

listing="$(aws s3 ls --endpoint-url "$BACKUP_S3_ENDPOINT" "s3://$BACKUP_S3_BUCKET/$PREFIX/" | awk '{print $4}' | grep -E '^[0-9]{8}T[0-9]{6}Z-[0-9a-f]+\.zip\.age$' | sort || true)"
count="$(printf '%s' "$listing" | grep -c . || true)"
removed=0
if [ "$count" -gt "$KEEP" ]; then
	while IFS= read -r old; do
		aws s3 rm --endpoint-url "$BACKUP_S3_ENDPOINT" "s3://$BACKUP_S3_BUCKET/$PREFIX/$old" >/dev/null
		removed=$((removed + 1))
	done < <(printf '%s\n' "$listing" | head -n "$((count - KEEP))")
fi
echo "Kept $((count - removed)) backups. Removed $removed."

if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
	printf '### Backup\n\n| Object | Bytes before encryption | Kept | Removed |\n| --- | --- | --- | --- |\n| %s | %s | %s | %s |\n' \
		"$object" "$bytes" "$((count - removed))" "$removed" >>"$GITHUB_STEP_SUMMARY"
fi
