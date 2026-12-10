#!/usr/bin/env bash
set -euo pipefail

if [ -z "${MONTH:-}" ]; then
  year="$(date -u +%Y)"
  month="$((10#$(date -u +%m) - 1))"
  if [ "$month" -eq 0 ]; then year="$((year - 1))"; month=12; fi
  MONTH="$(printf '%04d-%02d' "$year" "$month")"
fi
[[ "$MONTH" =~ ^[0-9]{4}-(0[1-9]|1[0-2])$ ]] || { echo "MONTH must be YYYY-MM, got: $MONTH" >&2; exit 2; }

year="${MONTH%-*}"
month="$((10#${MONTH#*-}))"
case "$month" in
  4|6|9|11) days=30 ;;
  2) if (( (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 )); then days=29; else days=28; fi ;;
  *) days=31 ;;
esac
first="${MONTH}-01"
last="${MONTH}-${days}"
title="Bug class review ${MONTH}"

if [ "${DRY_RUN:-false}" != "true" ]; then
  existing="$(gh issue list --state all --search "\"${title}\" in:title" --json number,title \
    --jq "[.[] | select(.title == \"${title}\")] | length")"
  if [ "$existing" != "0" ]; then
    echo "The issue \"${title}\" exists. Nothing to do."
    exit 0
  fi
fi

bugs="$(gh issue list --label escaped --state all --limit 200 \
  --search "created:${first}..${last}" --json number,title,state,body)"

rows="$(jq -c '
  def klass: ((.body // "") | (capture("### Bug class\\s*\\n+(?<c>[^\\n]+)") // {c: "unclassified"}) | .c)
    | gsub("^\\s+|\\s+$"; "") | gsub("\""; "")
    | if . == "_No response_" or . == "" then "unclassified" else . end;
  map({number, title, state, class: klass})' <<<"$bugs")"

total="$(jq 'length' <<<"$rows")"

{
  echo "## Escaped bugs of ${MONTH}"
  echo
  if [ "$total" = "0" ]; then
    echo "No bug with the \`escaped\` label was created in this month. Close this issue."
  else
    echo '```mermaid'
    echo "pie title Escaped bugs by class, ${MONTH}"
    jq -r 'group_by(.class) | .[] | "    \"\(.[0].class)\" : \(length)"' <<<"$rows"
    echo '```'
    echo
    echo "| Class | Count | Bugs |"
    echo "| --- | --- | --- |"
    jq -r 'group_by(.class) | sort_by(-length) | .[]
      | "| `\(.[0].class)` | \(length) | \(map("#\(.number)") | join(", ")) |"' <<<"$rows"
    echo
    echo "## Review"
    echo
    echo "Follow \"Monthly review\" in \`docs/bug-classes.md\`."
    echo
    echo "1. Give each \`unclassified\` bug a class."
    echo "2. For each class with two or more bugs, check the guard of the class: is it at the highest level that works?"
    echo "3. Open an issue for each missing or weak guard."
    echo "4. Update the table in \`docs/bug-classes.md\`."
    echo "5. Close this issue with a comment that lists the new issues."
  fi
} > "${TMPDIR:-/tmp}/bug-class-review.md"
body_file="${TMPDIR:-/tmp}/bug-class-review.md"

if [ "${DRY_RUN:-false}" = "true" ]; then
  echo "# ${title}"
  cat "$body_file"
  exit 0
fi

gh api "repos/${GH_REPO}/issues" -f "title=${title}" -f "type=Task" -F "body=@${body_file}" --jq '.html_url'
