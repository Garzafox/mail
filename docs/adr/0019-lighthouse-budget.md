# 0019. Lighthouse budget and pull request comment

Status: accepted
Date: 2026-12-04

## Context

No check fails when a change makes a public page slower or heavier. Real-user data arrives only after a release. Project A added a Lighthouse job and a pull request comment. The template had no job to copy.

## Decision

1. The `Lighthouse` job in `.github/workflows/ci.yml` runs on pull requests only. It runs beside `Verify` and needs no other job.
2. The job builds the app, starts `.output/server/index.mjs` on port 3611 and runs `pnpm run perf:lighthouse`. That script runs `@lhci/cli` through `pnpm dlx` with a pinned version. The package is not in `pnpm-lock.yaml`, because its dependencies have high advisories.
3. `scripts/perf/lighthouserc.json` holds the page list and the limits. It uses the mobile preset, the `performance` category and the median of 3 runs. The template tests the page `/`, which needs no data.
4. The starting limits are: performance score at least 0.8, LCP at most 4500 ms, CLS at most 0.02 and total bytes at most 520000. They are starting values. Each project measures a baseline on its own public pages and sets the limits just over it. Record the baseline in a new ADR.
5. `scripts/perf/lighthouse-report.ts` turns the median runs into one table for each page. The table goes to the step summary and to one sticky comment on the pull request. The comment action is `marocchino/sticky-pull-request-comment`, pinned by SHA. Each push updates the same comment.
6. The comment step runs only for a pull request from the same repository, because a fork token is read-only. The report step never fails the job. Only the budget step can fail it.
7. The job uploads `.lighthouseci/` as the artifact `lighthouse-reports` for 14 days.

## Consequences

1. A pull request that makes the page slower or heavier fails the `Lighthouse` job and shows the numbers in the comment.
2. The job costs about 2 minutes of runner time for each pull request. It runs beside `Verify`, so the main path takes no longer.
3. CI timing varies. A limit on LCP or score can fail with no change. Byte weight does not vary. Re-run the job once before you change a limit.
4. The `Lighthouse` job is not a required check until the owner adds it to the ruleset. Add it after a baseline exists.
5. Checks: `scripts/perf/lighthouse-report.test.ts` checks the report and that the table reads the limits from the config. `tests/lighthouseWorkflow.test.ts` checks the job shape. `tests/workflows.test.ts` checks the pin, the permissions and the timeout.
