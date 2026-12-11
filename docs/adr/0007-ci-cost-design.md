# 0007. CI cost design

Status: accepted
Date: 2026-12-01

## Context

CI minutes cost money. Project D cut cost with a path filter, one build and a small browser matrix on pull requests. Project A has the best set of checks.

## Decision

1. A `Changes` job reads the diff. A docs-only pull request skips build, tests and e2e. A skipped job counts as passed for a required check.
2. One `Verify` job runs lint, typecheck, tests, coverage and build. It uploads `.output/`.
3. The `e2e` job downloads `.output/` and never builds again.
4. A pull request and a merge queue entry run the `chromium` project. A push to `main` runs `chromium`, `firefox` and `webkit`.
5. Each workflow sets `concurrency`, `permissions: contents: read` and `timeout-minutes`. Each external action is pinned by SHA. A test enforces this.
6. Secret scan and code scan always run. They are fast and they guard the history.

## Consequences

A browser-specific bug can reach `main` and fail after the merge. The failure shows on `main` at once. Required checks are `Verify`, `E2E smoke (chromium)`, `Secret scan`, `Code scan`, `PR evidence` and `AI review`.
