# CLAUDE.md

This repository is the mail app for mail.gggfox.com. It is a single-user web app. This file tells an agent how to work in this repository. Read `STANDARDS.md` for the rules and `GLOSSARY.md` for the terms.

## Commands

| Command                  | Use                                             |
| ------------------------ | ----------------------------------------------- |
| `pnpm install`           | Install the locked dependencies.                |
| `pnpm dev`               | Start Convex and Vite.                          |
| `pnpm run lint`          | ESLint with zero warnings, then Prettier check. |
| `pnpm run typecheck`     | `tsc` for `src` and for `convex`.               |
| `pnpm run test:coverage` | Vitest with the coverage floors.                |
| `pnpm run e2e`           | Playwright smoke and accessibility tests.       |
| `pnpm run check`         | Lint, typecheck and coverage.                   |

## Rules for agents

1. Write no code comment. Put a decision in an ADR under `docs/adr/`. The lint rule `project/no-comments` fails on a comment.
2. Write docs, commits and pull request text in ASD-STE100 Simplified Technical English. Use the terms of `GLOSSARY.md`.
3. Open one issue for each unit of work. One pull request closes one issue. Put `Closes #<n>` in the description.
4. Never push to `main`, `staging` or `production`. Work on a feature branch or in a worktree under `.claude/worktrees/<name>`.
5. After you open a pull request, watch its checks. Fix each failure. Resolve each conflict. Do not report the pull request as done while a check is red or running.
6. Do not weaken a guardrail to make a check pass. This includes a lint rule, a lint canary, a coverage floor, a test, a workflow and a ruleset. Fix the cause.
7. Do not add `eslint-disable`, `@ts-ignore` or `as` casts. The lint-disable ratchet and the lint rules fail on them.
8. Each public Convex function uses a builder from `convex/lib/functions.ts`. A public function needs an entry in `convex/lib/publicAllowlist.ts`.
9. Put a risky feature behind a flag with a kill switch (`convex/lib/flags.ts`).
10. Log with one wide event for each unit of work (`convex/lib/wideEvent.ts`). Never log personal data.
11. Read env only in a config module: `server/config.ts`, `convex/lib/env.ts` or `src/global/env.ts`. Import the typed config object. The lint rule `no-restricted-syntax` bans `process.env` and `import.meta.env` elsewhere. Never copy or loop over `process.env`: the Convex runtime gives it no keys. Read each name from `CONVEX_ENV_NAMES`. See ADR 0011.
12. A bug fix names the bug class and the guard in the issue and in the pull request. Add a row to `docs/bug-classes.md` for a new class. See `STANDARDS.md`, section 16.
13. When a change improves a standard, also open a pull request in `Garzafox/project-template`. See `STANDARDS.md`, "Keep in sync".

## Mail app rules

1. The app has one allowed account. Read its address from `ALLOWED_EMAIL` in the typed env module. Never write a real address in a file, an issue or a pull request. Use `example.test` addresses in fixtures.
2. Store secrets only as SOPS ciphertext in `secrets/`. Never read, print or create a real secret or an age private key. If a step needs one, open an issue for the owner.
3. Use plain CSS modules. Do not use Tailwind. Use React Aria Components only for hard widgets: dialog, menu, combobox, select, tooltip and list.
4. Use GitHub-hosted runners only. Never use a self-hosted runner. Never use `pull_request_target`.
5. The app has one production environment. See `docs/adr/0022-one-production-environment.md`.
6. Never log an address, a subject or a message body.

## Agent merges

An agent may squash-merge its own pull request when all these conditions are true:

1. All checks are green. Do not merge while a check runs or fails.
2. The pull request closes its issue (`Closes #<n>`).
3. Each `AI review` finding and each review comment has a fix or a reply.
4. No changed file is an owner path.
5. The pull request has no `owner-merge` label.

Run `gh pr merge <number> --squash --delete-branch`. Do not use `--admin`. Do not use a merge queue.

The `AI review` check does not run until the owner sets the repo secret `CLAUDE_CODE_OAUTH_TOKEN`. Until then the check shows a warning and no review comment appears. Rule 3 then applies to human review comments only.

These paths are owner paths. `.github/CODEOWNERS` lists them. A pull request that changes one gets the `owner-merge` label. Do not merge it. The owner merges it.

| Change                      | Paths                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- |
| CI, rulesets and dependabot | `.github/workflows/`, `.github/actions/`, `.github/rulesets/`, `.github/CODEOWNERS`, `.github/dependabot.yml` |
| Agent rules and standards   | `CLAUDE.md`, `STANDARDS.md`                                                                                   |
| Lint, type and test config  | `eslint.config.js`, `eslint-rules/`, `tooling/lint-canaries/`, `tsconfig.json`, `vitest.config.ts`            |
| Agent tooling               | `.claude/hooks/`, `.claude/settings.json`                                                                     |
| Schema, auth guards, server | `convex/schema.ts`, `convex/lib/functions.ts`, `convex/lib/publicAllowlist.ts`, `server/`                     |
| Runbooks and secrets        | `docs/runbooks/`, `.sops.yaml`, `secrets/`, `docs/secrets.md`                                                 |

The full agent brief and the loop limits are in `docs/inner-loop.md` of `Garzafox/project-template`.

## Convex plan

Projects made from this template use the Convex Professional (Pro) plan. Do not ask the owner which plan is in use.

1. Professional includes 250 GB-hours each month of Node action compute. After that, the price is $0.30 for each GB-hour. Source: https://www.convex.dev/pricing.
2. Convex bills Node action compute at the memory that `node.defaultMemoryMb` sets.

## Issues from skills that skip the owner

Some skills ask the owner questions before they settle a design. Examples: the grilling step in `codebase-design`, `grilling` and `potato-architect`. A background agent can run such a skill without the owner.

1. Give each issue that the run creates the `question` label.
2. Write this note in each issue: "The grilling step was skipped."

An issue with the `question` label needs a round of exploration with the owner before an agent builds it. Use the `grilling` skill. After the exploration, split the issue into agent-scoped sub-issues.

## Where rules live

| Topic                                      | File                  |
| ------------------------------------------ | --------------------- |
| Rules, checks and reasons                  | `STANDARDS.md`        |
| Domain terms and "Avoid" words             | `GLOSSARY.md`         |
| Purpose and users                          | `PRODUCT.md`          |
| Design tokens and components               | `DESIGN.md`           |
| One decision for each file                 | `docs/adr/`           |
| Bug classes, guards and the monthly review | `docs/bug-classes.md` |
| Postmortems                                | `docs/postmortems/`   |
| Security requirement map                   | `docs/asvs.md`        |
| Steps for incidents and requests           | `docs/runbooks/`      |

Use the terms of `GLOSSARY.md`. Add a term there before you use it in code.

## Hooks

The Claude `PreToolUse` hook `.claude/hooks/guard-main.py` blocks `git commit` and `git push` on `main`, `staging` and `production`. It also blocks `Edit` and `Write` while one of them is checked out. Work on a branch in a worktree. `tests/guardMainHook.test.ts` tests the hook.

## Pull requests

The description shows the reviewer what changed. The `PR evidence` check refuses a pull request without that evidence. `scripts/pr-evidence-gate.ts` holds the rule and the lists of files.

1. A change to the UI shows a screenshot of the changed screen in Evidence. If no screen changes, write `no-visual-change: <reason>` on a line.
2. A change to `convex/` shows the changed flow as a Mermaid diagram in Summary. If no flow changes, write `no-flow-change: <reason>` on a line.
3. A bug-fix pull request fills in "Class and guard" (`docs/bug-classes.md`). Name the bug class and the file of the guard, or write `none, because ...`.
4. Copy the headings of `.github/pull_request_template.md`. `gh pr create --body` does not apply the template.
5. Use test accounts and development data in a screenshot. Never show real personal data.
6. If a screen changes and you cannot capture it, stop and ask the user. A sentence that you did not see the screen is not evidence.
7. Run `pnpm run pr:asset <image>...` to upload an image. It prints the Markdown lines for Evidence. Run `pnpm run pr:clip <video> <out.gif>` to turn a WebM video into a GIF of 1 MB or less. `ffmpeg` must be installed.

## Feature flags

A feature flag is a kill switch. The owner turns a risky feature off with an environment variable, and it stops after a restart. The module is `convex/lib/flags.ts`.

Add a flag for each new feature that can hurt people or data: it deletes or changes data, sends email or money, or changes who can see data. A flag is not for a small UI change.

### Add a flag

1. Add the name to `FLAGS` in `convex/lib/flags.ts`. Use the form `area.name`. Write what the flag switches off in `description`.
2. Set `defaultValue`. A new risky feature has `defaultValue: false`. A feature that already ships has `defaultValue: true`.
3. Set `killSwitch: true` for a feature that the owner must be able to stop.
4. Check the flag with `resolveFlag(name, env)` on the server, where the harm happens. A hidden button stops nobody.
5. Test both values in `convex/lib/flags.test.ts`.
6. In the pull request, write the variables that the owner sets: `FLAG_KILL_<NAME>` and `FLAG_SET_<NAME>`. Do not set a production variable yourself.

### Kill a feature

1. Set `FLAG_KILL_<NAME>=1` in the environment of the deployment.
2. Restart the deployment and wait until `/healthz` answers.
3. Check the wide event. It has `flag.source: kill_switch`.
4. Open an issue to fix the feature. Remove the variable only after the fix.

## Accessibility

A test or a lint rule enforces each rule below. A rule that nothing enforces is not in this table.

| Rule                                                   | What enforces it                       |
| ------------------------------------------------------ | -------------------------------------- |
| Text contrast of the tokens is 4.5:1                   | `tests/contrast.test.ts`               |
| No serious or critical axe violation on a public route | `e2e/a11y.spec.ts`                     |
| Names, labels, roles and alt text in JSX               | `jsx-a11y` rules in `eslint.config.js` |

Add a route to `ROUTES` in `e2e/a11y.spec.ts` when you add a public screen.

## Agent work rules

These rules apply to each agent. They hold even when your prompt does not repeat them.

1. Create a worktree only under `.claude/worktrees/<name>` in this checkout. Never create it next to the checkout, for example `git worktree add ../<name>`.
2. Put temporary files (PR bodies, comment bodies, notes) only in a folder that no other agent uses. Run `scripts/pr-body.sh dir` to get one. Never use a fixed shared path such as `/tmp/pr-body.md`. Other agents run at the same time and overwrite it.
3. Change a PR description with `scripts/pr-body.sh edit <PR> <file>`. The script refuses a file in a shared folder. It also refuses a PR number that is not the PR of your current branch.
4. After you open a PR, watch it until it is merged or until it waits for the owner. Fix each failed check and each conflict. Read the `AI review` comment and each review comment after every push. Fix each finding, or reply on the PR with the reason. Do not report the PR as done while a check runs or fails.
5. Other agents work in this repo at the same time. If `main` changes, rebase your branch and fix the conflicts.
6. Do not push to `main`, `staging` or `production`. Do not use `--admin`.
7. Staging and production are read-only for an agent.
   - Do not write data to staging or production.
   - Do not run a seed or reset command against them.
   - Do not read the environment or the secrets of a deployed application on the host.
8. A change to a path in "Protected paths" waits for the owner. Add the label `owner-merge`. See "The `owner-merge` label".

## Merge rule

An agent may merge its own pull request. Follow these rules:

1. Merge only when all checks are green, every review finding is fixed or answered, and the pull request has no `owner-merge` label.
2. Use a normal merge. Never use `--admin`. Never bypass a check.
3. Retarget a stacked pull request to `main` before you merge it.
4. A red check is not done, even when the failure comes from `main` or from another pull request. Rebase after the fix lands and watch CI again.
5. The orchestrator starts a babysitter agent for any pull request that stays red.

See `docs/adr/0017-merge-trust.md` (option A). The `.claude/hooks/guard-main.py` hook blocks an agent write to `main`, `staging` and `production`.

## Protected paths

The owner reviews each change to these paths. The AI review reports a change here as `high`. `.github/CODEOWNERS` lists the same paths. `tests/codeowners.test.ts` fails when the table and `CODEOWNERS` differ.

| Change                                  | Paths                                                                                              |
| --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| CI/CD, rulesets, CODEOWNERS, Dependabot | `.github/`                                                                                         |
| Lint, type and test configuration       | `eslint.config.js`, `eslint-rules/`, `tooling/lint-canaries/`, `tsconfig.json`, `vitest.config.ts` |
| Convex schema, builders and allowlist   | `convex/schema.ts`, `convex/lib/functions.ts`, `convex/lib/publicAllowlist.ts`                     |
| Headers and static server               | `server/`                                                                                          |
| Runbooks                                | `docs/runbooks/`                                                                                   |
| Secrets and their rules                 | `.sops.yaml`, `secrets/`, `docs/secrets.md`                                                        |
| Rules for agents and standards          | `CLAUDE.md`, `STANDARDS.md`                                                                        |
| Agent hooks and settings                | `.claude/hooks/`, `.claude/settings.json`                                                          |

### The `owner-merge` label

A pull request that changes a protected path waits for the owner. Follow these steps:

1. Add the label `owner-merge` to the pull request.
2. Keep all other checks green. Fix every finding of the AI review.
3. Do not merge the pull request. Do not add it to the merge queue.
4. Tell the owner that the pull request is ready.

With the label, the `AI review` check turns each `protected-path` finding into a note ("Owner merges: <file>"). The check still fails on a serious finding of any other category (`bug`, `security`, `personal-data`, `guardrail`, `claude-md`). Without the label, a `protected-path` finding fails the check.

Adding or removing the label runs the check again. It reuses the stored review of the same head commit and does not call the model again.

The owner merges the pull request through the merge queue. The owner does not use the admin bypass. A hook on the machine of the owner blocks an agent from merging a pull request that has this label.

## Layers

| Folder                | May import                               |
| --------------------- | ---------------------------------------- |
| `src/global`          | `src/global`                             |
| `src/features/<name>` | `src/global`, `convex`, the same feature |
| `src/routes`          | `src/global`, `src/features`, `convex`   |
| `convex`              | `convex`                                 |

Each feature exposes its API through `index.ts`. The lint rule `boundaries/dependencies` enforces this table.

## Verify a change

Use the skill `.claude/skills/verify/SKILL.md` to run the app and prove a change before you write the pull request evidence.
