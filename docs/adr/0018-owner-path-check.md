# 0018. Check owner paths with a pull_request_target workflow

Status: accepted
Date: 2026-12-04

## Context

The owner reviews each change to a path in `.github/CODEOWNERS`. A pull request that changes such a path must carry the label `owner-merge`. Without a check, an agent can forget the label.

A pull request can also change `.github/CODEOWNERS` or the check itself. The check must not trust code of the pull request.

## Decision

1. The workflow `.github/workflows/owner-path.yml` runs on `pull_request_target`. It runs again when a label changes.
2. The workflow checks out the default branch. It never checks out code of the pull request to run it. It fetches the commits of the pull request as data only.
3. The workflow installs no dependency. It calls the toolchain action with `install: 'false'`. Node runs the script `.github/actions/owner-path-check/check.ts` directly.
4. The script reads CODEOWNERS at the merge base. A pull request cannot remove its own rule.
5. The script fails and names each changed owner path when the label `owner-merge` is missing.
6. `tests/workflows.test.ts` parses each workflow as YAML. It checks pins, permissions, timeouts, `merge_group` and the rules for `owner-path.yml`. Canary workflows in `tests/fixtures/workflow-canary/` prove that each rule can fail.
7. The workflow has no `merge_group` trigger. Before the owner makes `Owner path` a required check, the owner adds a pass for the merge queue.

## Consequences

- The owner decides whether `Owner path` is required. The required-check list in `.github/rulesets/` is an owner path.
- A change to the workflow, the script or the canaries needs the label `owner-merge`.
- The `yaml` package is a dev dependency.
