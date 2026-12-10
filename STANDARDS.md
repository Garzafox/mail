# Standards

This file holds the standards of every project that starts from this template. Each section has the rule, the check that enforces it, and the reason. A rule without a check is a wish. Add the check in the same pull request as the rule.

Scores come from a comparison of four reference projects on 2026-12-01. Project A scored best overall (28 of 30). Project B scored best on lint (25 of 30). Project D has the strictest lint and types.

Reference implementation: project A (a private repository). When a standard here has no code in the template, use the named file paths as a guide. Copy the pattern, not the product code.

## 1. Lint

|       |                                                                                                                                                                                                                                                                                                                                                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Lint fails on warnings. Type-aware rules are errors: floating promises, misused promises, `any`, non-null assertions, `as` casts, unsafe operations, missing switch cases. Cyclomatic complexity is 10 or less. Cognitive complexity is 15 or less. A function has at most 80 lines, 4 parameters and nesting depth 4. Accessibility rules are errors. Code has no comments. |
| Check | `pnpm run lint` runs `eslint --max-warnings 0` and `prettier --check`. `reportUnusedDisableDirectives` is an error.                                                                                                                                                                                                                                                          |
| Why   | A lint run that exits 0 on a floating promise is a weak check. A lint run that cannot fail does not protect the code.                                                                                                                                                                                                                                                        |

Date ban: lint fails on the global `Date` outside `convex/lib/time.ts`. Use `nowMs()` and the other helpers of the time module (`Temporal`). Check: `tests/dateBan.test.ts` and the canaries `date-*.ts`. See ADR 0016.

Related: ADR 0002, ADR 0003. The lint-disable ratchet (`tests/lintDisableRatchet.test.ts`) lets the count of `eslint-disable`, `@ts-ignore` and `@ts-expect-error` go down and never up. The baseline starts at zero.

## 2. TypeScript

|       |                                                                                         |
| ----- | --------------------------------------------------------------------------------------- |
| Rule  | Use the flags of ADR 0004. Scripts are `.ts` files that Node runs without a build step. |
| Check | `pnpm run typecheck` runs `tsc` for `src` and for `convex`.                             |
| Why   | Flags set late cost much to fix. Set them on day one.                                   |

## 2b. Branded types

|       |                                                                                                                                                                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | A schema field named like `email` or `token` uses a brand validator from `convex/lib/brand.ts`, not a raw `v.string()`. See ADR 0013.                                                                                                  |
| Check | The ESLint rule `project/branded-schema-fields`, the canary `convex/raw-email-field.ts` and `convex/lib/brand.test.ts`.                                                                                                                |
| Args  | A Convex function argument named like an id, email or token uses a brand validator or `v.id('<table>')`. The ESLint rule `project/branded-args` and the canaries `convex/raw-email-list-arg.ts` and `convex/raw-id-arg.ts` check this. |
| Why   | The compiler cannot tell an email from a token when both are strings.                                                                                                                                                                  |

## 3. CI and guardrails

|       |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | CI runs on pull requests, on `main` and in the merge queue (`merge_group`). Each job has a timeout and least privilege. Each external action is pinned by SHA. A docs-only change skips build and tests. Required checks are `Verify`, `E2E smoke (chromium)`, `Secret scan`, `Code scan`, `PR evidence` and `AI review`. `Owner path` fails a pull request that changes a CODEOWNERS path without the label `owner-merge`. The owner may make `Owner path` a required check. A push to `main` skips `Verify` and `E2E smoke` when its tree equals the tree of its green PR head (`.github/scripts/already-verified.sh`). A red run on `main` opens or updates the issue "CI is red on main" (job `main-red`). |
| Check | `tests/workflows.test.ts` parses each workflow and checks pins, permissions, timeouts and `merge_group`. It also checks that `owner-path.yml` runs code of the default branch only. Canary workflows in `tests/fixtures/workflow-canary/` prove each rule. `tests/ownerPathCheck.test.ts` tests the owner path check. `tests/alreadyVerified.test.ts` tests the same-tree skip. Rulesets in `.github/rulesets/` make the checks required. The required-check list is an owner path. See ADR 0018.                                                                                                                                                                                                              |
| Why   | Without an active ruleset, a pull request can merge with red checks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

A pull request gets one coverage comment. It shows the totals and the coverage of the changed files. Each push updates the same comment. The comment reuses the report of the `Verify` job and adds no test run. A pull request from a fork gets no comment. The check is in `tests/workflows.test.ts`.

Other gates: the `Lighthouse` budget (ADR 0019), gitleaks (secret scan), semgrep (code scan), `pnpm audit` (advisory), Dependabot, CODEOWNERS, the AI review (`CLAUDE_CODE_OAUTH_TOKEN`), and the PR evidence gate (`scripts/pr-evidence-gate.ts`). See ADR 0007 for cost design.

## 4. Tests

|       |                                                                                                                                                                                                                                                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Vitest has three projects: `unit`, `components` and `convex`. The global coverage floor is 85 on statements, branches, functions and lines. Domain code has a floor of 95 on each file: `convex/rules/**`, `convex/lib/**` and `src/features/*/domain/**`. Raise a floor when the measured value is higher. Never lower it. |
| Check | `pnpm run test:coverage` fails below a floor. The `thresholds` block in `vitest.config.ts` sets `perFile` for domain globs.                                                                                                                                                                                                 |
| Why   | A global floor lets one good file hide a weak one. Project D uses a per-file floor.                                                                                                                                                                                                                                         |

Add property tests (`fast-check`) for pure rules and a weekly mutation run (Stryker) when a project has money, minors or health data. Both are per-project choices.

## 5. Agent environment

|       |                                                                                                                                                                                                                                                                                                                                                                                     |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | `CLAUDE.md` holds the commands, the rules for agents, the merge rule, the protected paths and the layer table. `.claude/skills/verify` proves a change in the running app. `.env.example` lists each variable. The README has a quick start. `GLOSSARY.md` holds the terms. `.claude/hooks/guard-main.py` blocks a commit, a push or an edit on `main`, `staging` and `production`. |
| Check | `tests/workflows.test.ts` and CODEOWNERS protect the files. `tests/guardMainHook.test.ts` tests the hook. The AI review reads `CLAUDE.md` and reports a broken rule.                                                                                                                                                                                                                |
| Why   | An agent has no memory of the project. The files are its memory.                                                                                                                                                                                                                                                                                                                    |

Weekly audits: see `docs/audits.md` and `docs/audit-task-prompt.md`.

`CLAUDE.md` also holds the process rules that project A proved: issues from skills that skip the owner, where rules live, hooks, pull request evidence, feature flags and the accessibility table. `tests/claudeMd.test.ts` checks that each file it names exists.

## 6. Architecture

|       |                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Four layers with a default of disallow (ADR 0005). Pure rules live in `convex/rules/`. A feature exposes `index.ts` only. |
| Check | `boundaries/dependencies` and `boundaries/no-unknown-files`. Canaries prove that bad imports fail.                        |
| Why   | Project B has the best architecture score because a lint rule enforces the layers.                                        |

The top-level folders have a second table. `scripts/boundary-scan.ts` holds `MAY_IMPORT` for `convex`, `src`, `server`, `scripts`, `e2e`, `tests`, `tooling`, `eslint-rules` and `.github`. `pnpm run boundaries` and `tests/boundaries.test.ts` fail on an import against the table and on a file in an unknown folder. The allow-list `tests/boundaries.allow.json` starts empty and only shrinks. See ADR 0020.

## 6a. Table owners

|       |                                                                                                                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Each Convex table has one owner module in `convex/writes/`. Only the owner calls `ctx.db.insert`, `patch`, `replace` or `delete` on the table. Other code calls an owner function. Owner modules import only `convex/lib` and `_generated`. |
| Check | `convex/lib/tableOwners.ts` does not compile without an owner for a new table. `pnpm run table-owners` and `tests/tableOwners.test.ts` fail on a foreign write. The allow-list `tests/tableOwners.allow.json` only shrinks.                 |
| Why   | Project A had many writers for one table, so a field change needed a search of all code. See ADR 0014.                                                                                                                                      |

## 7. Accessibility

|       |                                                                                                                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Target WCAG 2.2 AA. Text contrast is 4.5:1. UI part contrast is 3:1. Links and buttons are at least 44 px high. The page does not scroll sideways at 375 px.                                                                                      |
| Check | `e2e/a11y.spec.ts` runs `@axe-core/playwright` on each public route in light and dark mode and fails on `serious` and `critical` violations. `tests/contrast.test.ts` checks the token pairs of both themes. `jsx-a11y` strict rules run in lint. |
| Why   | No reference project had an automated accessibility check. Public sites can face complaints.                                                                                                                                                      |

Add each new public route to `ROUTES` in `e2e/a11y.spec.ts`. Add each new token pair to `tests/contrast.test.ts`.

## 8. Security

|       |                                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | OWASP ASVS level 1 is the checklist. Level 2 applies to money, minors and health data. Each Convex function uses an authorization builder. Each response sends the security headers. Secrets stay out of the repo. A route that calls a paid API has a rate limit and a spend cap. |
| Check | `tests/convexAuthz.test.ts`, `tests/serverHeaders.test.ts`, `tests/serverHandler.test.ts`, gitleaks, semgrep, `pnpm audit`.                                                                                                                                                        |
| Why   | One missed authorization check exposes all data of one tenant. Agents write many endpoints.                                                                                                                                                                                        |

Run a threat audit before each release that adds an endpoint. Add a project skill for it.

`docs/asvs.md` maps each ASVS 5.0.0 level 1 requirement to a control. `tests/asvsMap.test.ts` checks it. A change that adds an endpoint updates `docs/asvs.md`. Review the file each quarter and before each release that adds an endpoint.

## 9. Release and deploy safety

|       |                                                                                                                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Flow is `main`, `staging`, `production` with a manual promote. Each deploy runs the health gate. Each risky feature has a flag with a kill switch. A rollback runbook exists. Convex API changes use expand and contract. |
| Check | `.github/scripts/health-gate.sh` fails the deploy workflow when the host does not serve the commit, when the environment is wrong, or when the CSP is missing. `convex/lib/flags.test.ts` tests the kill switch.          |
| Why   | A solo developer has no second person to catch a bad release.                                                                                                                                                             |

### New-version toast

|       |                                                                                                                                                                                                                                                      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | An old tab asks the user to reload. The client compares its build commit (`VITE_GIT_SHA`) with the commit in `/healthz` when it mounts, every 5 minutes and when the tab shows. A compat shim for an old client may retire 7 days after the release. |
| Check | `src/features/updateToast/version.test.ts`, `src/features/updateToast/UpdateToast.test.tsx`, `src/global/env.test.ts`.                                                                                                                               |
| Why   | A tab left open keeps old code. Without a bound on tab age, no compat shim can retire. See ADR 0015.                                                                                                                                                 |

The deploy sets `VITE_GIT_SHA` at build and `SOURCE_COMMIT` at run time to the same commit. Without `VITE_GIT_SHA` the toast stays off.

### Promotion and rollback checks

| Rule                                                                                                                                                           | Check                                                                                                                                                                                                            | Why                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Staging runs the config check. The code holds a list of expected staging problems. The list only shrinks.                                                      | A script reads the config check output and fails on any problem that is not in the list. Project A: `scripts/staging-config-check.ts`. The step that advances `staging` runs it.                                 | A staging env with an empty or wrong variable hides a fault that production then shows.              |
| The staging health page ignores only the expected staging problems.                                                                                            | The health code uses the same list as the config check. A test proves that an unexpected problem still fails. Project A: `EXPECTED_STAGING_PROBLEMS`.                                                            | A health page that ignores all problems cannot fail.                                                 |
| Production runs the config check before the Convex deploy. A failure stops the release.                                                                        | The release workflow runs the config check against the new commit and the production env, then deploys. Project A: `.github/workflows/release.yml`, `scripts/config-precheck.ts`.                                | A bad variable found before the deploy needs no rollback.                                            |
| The release rolls back Convex to the commit of the `production` branch when the config check after the deploy fails. It never rolls back when a migration ran. | A script deploys the old commit and refuses when the migration count is not zero, when the branch has no earlier commit, or when Convex refuses the old schema. Project A: `.github/scripts/convex-rollback.sh`. | The frontend did not move, so both halves return to one commit. Old code may not read migrated data. |

Steps for a failed check: `docs/runbooks/rollback.md`. Write a postmortem for each such incident in `docs/postmortems/`. See its `README.md`.

The template has no deploy workflow, because the host differs by project. Add `promote-staging.yml` and `promote-production.yml` per project and call the health gate. Re-tag the same image for production. Never rebuild.

## 10. Data and privacy

|       |                                                                                                                                                                                                                                                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Keep a personal data inventory. Support ARCO requests (access, rectification, cancellation, opposition). Logs and audit rows hold no personal data. A privacy notice states the facts.                                                                                                             |
| Check | `convex/lib/wideEvent.test.ts` tests the scrubber. `tests/personalData.test.ts` fails when a schema field is not in `convex/lib/personalData.ts` and when the inventory names a field that does not exist. Per project, add: tests for export and erasure, and a test of the privacy notice facts. |
| Why   | Projects hold personal data. Some can hold data of minors.                                                                                                                                                                                                                                         |

Runbooks `docs/runbooks/arco-requests.md` and `docs/runbooks/breach.md` are drafts for counsel. A lawyer must review them before use. This file is not legal advice.

## 11. UI and UX design system

|       |                                                                                                                                                                                                        |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rule  | `DESIGN.md` holds the tokens and the rules. `PRODUCT.md` holds the purpose and the users. Components use tokens only. Each UI pull request shows before and after screenshots at 375, 768 and 1280 px. |
| Check | `tests/contrast.test.ts`, `e2e/a11y.spec.ts`, and the PR evidence gate for UI files.                                                                                                                   |
| Why   | Tokens and a phone check keep agent output consistent.                                                                                                                                                 |

## 12. Domain language (DDD)

|       |                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | `GLOSSARY.md` holds each domain term with an "Avoid" column. `docs/adr/` holds one small file for each decision.                                  |
| Check | Add a test per project: each table in the schema has a term in `GLOSSARY.md`. The AI review reports a term that the glossary lists under "Avoid". |
| Why   | Project B keeps 35 ADRs and a glossary check. One 3 684-line decisions file (project A) is hard to review.                                        |

## 13. Observability

|        |                                                                                                                                                                                                                               |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule   | One wide event for each unit of work, with all fields. The scrubber hides sensitive keys and emails. The server has `/healthz` that reports the commit.                                                                       |
| Check  | `convex/lib/wideEvent.test.ts`, `tests/serverHandler.test.ts`, the health gate.                                                                                                                                               |
| Why    | One rich event answers more questions than many log lines. Skip dashboards and tracing until a project needs them.                                                                                                            |
| Source | [Logging Sucks](https://loggingsucks.com) (Boris Tane). [Canonical log lines](https://stripe.com/blog/canonical-log-lines) (Brandur Leach, Stripe). A mutation or an action emits one event. A query is exempt. See ADR 0012. |

## 14. Internationalization

|       |                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | A per-project choice. If the project has more than one locale, use one library (Paraglide), set `es-MX` as the default for Mexican users, and add `react/jsx-no-literals` to lint. |
| Check | A test that each locale file has the same keys. The template ships with one locale and no library.                                                                                 |
| Why   | Many projects need Spanish. Some projects have one language, so the template does not force a library.                                                                             |

## 15. Performance

|       |                                                                                                                                                                                                                                                                                        |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Public sites only. Budgets at the 75th percentile: LCP 2.5 s, INP 200 ms, CLS 0.1. The template ships starting limits for `/`. They are not these targets: measure first.                                                                                                              |
| Check | The `Lighthouse` job in `ci.yml` (ADR 0019) runs on each pull request, posts one sticky comment and fails below the limits. Each project measures a baseline and adjusts the limits in `scripts/perf/lighthouserc.json`. Cost: about 2 minutes for each pull request, beside `Verify`. |
| Why   | Apps behind a login gain little from a budget. Public sites lose users and search rank.                                                                                                                                                                                                |

## 16. Bug classes and guards

|       |                                                                                                                                                                                                                                                                                                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule  | Each Bug issue names a bug class and a guard. Each bug-fix pull request adds a test that fails before the fix, and fills in "Class and guard" (`none, because ...` is allowed). The guard goes at the highest level that works: architecture, types, a lint whose error names the fix, a test, docs. A monthly review groups the `escaped` bugs by class. |
| Check | `.github/ISSUE_TEMPLATE/bug.yml` and `.github/pull_request_template.md` hold the fields. `docs/bug-classes.md` holds the classes. `tests/bugClasses.test.ts` keeps the template and the table equal. `.github/workflows/bug-class-review.yml` opens the monthly summary issue (no AI call).                                                               |
| Why   | A fix that only repairs one bug lets the same class return. A bug in project A (an empty env in the Convex runtime) came back as a lint rule only because the postmortem asked for one.                                                                                                                                                                   |

Create the `escaped` label in each new project. The method is the `potato-correct` skill.

## Per-project choices

Make these choices in the first issue of each project. Record each one in an ADR.

| Choice                    | Default                   | Change when                                                                                     |
| ------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------- |
| ASVS level                | 1                         | The project handles money, minors or health data: use 2.                                        |
| Performance budget        | Lighthouse job, `/` only  | Measure a baseline. Add the public pages and set the limits.                                    |
| i18n                      | one locale                | The project needs more than one locale.                                                         |
| CSP strictness            | no inline script or style | A third-party script is needed. Widen one directive and add a test.                             |
| Flag provider             | environment variables     | The project needs remote flags (for example PostHog).                                           |
| Privacy notice text       | none                      | The project collects personal data. Write it with counsel.                                      |
| Retention periods         | none                      | The project stores personal data.                                                               |
| Auth provider             | none                      | The project has users. Keep the builders of ADR 0006.                                           |
| Mutation tests            | off                       | The project has money, minors or health data.                                                   |
| Merge rule for agents     | agent merges when green   | The owner wants to merge each pull request. Edit the "Merge rule" in `CLAUDE.md`.               |
| Deploy target             | none                      | Add promote workflows and call the health gate.                                                 |
| Expected staging problems | none                      | Staging lacks a variable that production has. List each problem in code. The list only shrinks. |

## Keep in sync

When a project repo improves a standard, the agent that makes the change also opens a pull request in `Garzafox/project-template`.

1. Open an issue in this repo that names the project repo and the change.
2. Open a pull request here that closes the issue. Update this file, the ADRs and the checks.
3. Link the two pull requests.
4. Watch both pull requests until all checks pass.

A new standard needs its check in the same pull request. Template changes do not flow back to project repos on their own. A project repo pulls a change when its owner decides.

## Not in the template

1. Mutation tests (Stryker) and property tests. Add them per project.
2. Docker image, Dokploy deploy, SOPS secrets, restore drills. These depend on the host.
3. The Convex API expand-and-contract gate. It needs a `production` branch.
4. Paraglide setup and the i18n key parity test.
5. The staging config check, the production config check and the Convex rollback script. They need a deploy workflow. Section 9 states the rules. Project A has the code.
