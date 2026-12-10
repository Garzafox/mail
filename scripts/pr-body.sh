#!/usr/bin/env bash
set -euo pipefail

usage() {
  echo "Usage:"
  echo "  scripts/pr-body.sh dir                  Print a new temporary folder for your own files."
  echo "  scripts/pr-body.sh edit <PR> <file>     Set the body of pull request <PR> from <file>."
  exit 2
}

[ $# -ge 1 ] || usage

case "$1" in
  dir)
    mktemp -d "${TMPDIR:-/tmp}/agent-pr.XXXXXX"
    ;;
  edit)
    [ $# -eq 3 ] || usage
    pr="$2"
    file="$3"
    [ -f "$file" ] || { echo "ERROR: $file does not exist." >&2; exit 1; }
    parent="$(cd "$(dirname "$file")" && pwd -P)"
    tmp_root="$(cd "${TMPDIR:-/tmp}" 2>/dev/null && pwd -P || echo /tmp)"
    case "$parent" in
      /tmp | /private/tmp | /var/tmp | "$tmp_root")
        echo "ERROR: $file is in a shared folder. Use the folder from 'scripts/pr-body.sh dir'." >&2
        exit 1
        ;;
    esac
    own="$(gh pr view --json number --jq .number 2>/dev/null || true)"
    if [ -z "$own" ]; then
      echo "ERROR: the current branch has no pull request. Run this command in your own worktree." >&2
      exit 1
    fi
    if [ "$own" != "$pr" ]; then
      echo "ERROR: the pull request of this branch is #$own, not #$pr. Another agent owns #$pr." >&2
      exit 1
    fi
    gh pr edit "$pr" --body-file "$file"
    ;;
  *)
    usage
    ;;
esac
