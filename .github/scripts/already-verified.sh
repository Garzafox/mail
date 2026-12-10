#!/usr/bin/env bash
set -uo pipefail

: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
COMMIT="${COMMIT:-HEAD}"

decide() {
  echo "$2"
  [[ -n "${GITHUB_OUTPUT:-}" ]] && echo "skip=$1" >> "$GITHUB_OUTPUT"
  exit 0
}

sha=$(git rev-parse -q --verify "$COMMIT^{commit}") || decide false "Cannot read the commit: running the checks."

if pr_head=$(git rev-parse -q --verify "$sha^2"); then
  :
else
  pr_head=$(gh api "repos/$GITHUB_REPOSITORY/commits/$sha/pulls" \
    --jq '[.[] | select(.base.ref == "main" and .merged_at != null)] | .[0].head.sha // empty') ||
    decide false "Could not ask GitHub for the pull request of the commit: running the checks."
  [[ "$pr_head" =~ ^[0-9a-f]{40}$ ]] ||
    decide false "No merged pull request into main for this commit: running the checks."
fi

merged_tree=$(git rev-parse "$sha^{tree}") || decide false "Cannot read the tree of the commit: running the checks."
pr_tree=$(git rev-parse -q --verify "$pr_head^{tree}") ||
  decide false "The tree of PR head ${pr_head:0:7} is not in this checkout: running the checks."

[[ "$merged_tree" == "$pr_tree" ]] ||
  decide false "The commit differs from PR head ${pr_head:0:7}: running the checks."

green=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs?head_sha=$pr_head&event=pull_request&status=success&per_page=100" \
  --jq '[.workflow_runs[] | select(.path == ".github/workflows/ci.yml" and any(.pull_requests[]?; .base.ref == "main"))] | length') ||
  decide false "Could not ask GitHub for the runs of the PR head: running the checks."

[[ "$green" =~ ^[0-9]+$ && "$green" -gt 0 ]] ||
  decide false "PR head ${pr_head:0:7} has no green CI run from a pull request into main: running the checks."

decide true "Same tree as PR head ${pr_head:0:7}, which passed CI: skipping the checks."
