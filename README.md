# Project template

This is a GitHub template repository. It holds a set of engineering standards. A new project starts from it.

Stack: React, TanStack Router, Convex, Vite, TypeScript, pnpm, Vitest, Playwright.

## Create a project

1. Open the repository on GitHub and select "Use this template".
2. Clone the new repository.
3. Do the steps in "Quick start".
4. Do the steps in "Owner steps".
5. Open the first issue of the project. Make the choices of `STANDARDS.md`, "Per-project choices".

## Quick start

Node 26 or later and pnpm 10 are required.

1. Run `pnpm install`.
2. Run `pnpm run check`. All checks must pass on day one.
3. Run `pnpm exec playwright install --with-deps chromium`.
4. Run `pnpm run e2e`. If the browser download fails, set `E2E_CHROMIUM_PATH` to an installed Chromium or headless shell binary.
5. Copy `.env.example` to `.env.local`. Fill `VITE_CONVEX_URL`.
6. Run `pnpm dev` to start Convex and Vite.

Without `VITE_CONVEX_URL` the app still runs. The home page shows that the backend is offline.

## Files

| Path                                          | Content                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `STANDARDS.md`                                | The rule, the check and the reason for each axis.                                        |
| `CLAUDE.md`                                   | Rules for agents, the merge rule, protected paths.                                       |
| `GLOSSARY.md`                                 | Domain terms.                                                                            |
| `DESIGN.md`, `PRODUCT.md`                     | Design tokens and product purpose.                                                       |
| `docs/adr/`                                   | Decisions.                                                                               |
| `docs/audits.md`, `docs/audit-task-prompt.md` | Weekly audit skill schedule and the scheduled-task prompt.                               |
| `docs/runbooks/`                              | Rollback, ARCO and breach runbooks. The ARCO and breach runbooks are drafts for counsel. |
| `.github/`                                    | Workflows, rulesets, Dependabot, CODEOWNERS, pull request template.                      |
| `.claude/skills/verify/`                      | The skill that proves a change in the running app.                                       |
| `tooling/lint-canaries/`                      | Bad code that proves each lint rule fires.                                               |

CI posts one coverage comment on each pull request. It shows the totals and the coverage of the changed files. Each push updates the same comment. See `STANDARDS.md`, section 3.

## Owner steps

An agent cannot do these steps. Do them once for each new repository.

1. Add the secret `CLAUDE_CODE_OAUTH_TOKEN` in Settings, Secrets and variables, Actions. The AI review skips and shows a warning until you add it.
2. Apply the rulesets. Follow `.github/rulesets/README.md`. A private repository needs a paid plan to enforce rulesets.
3. In `CODEOWNERS`, replace `@Garzafox` if the owner is another account.
4. Edit the merge rule in `CLAUDE.md`.
5. Create the Convex project. Run `pnpm exec convex dev` once and commit the files that Convex generates in `convex/_generated`.
6. Have counsel review `docs/runbooks/arco-requests.md` and `docs/runbooks/breach.md` before use.

## Keep in sync

When a project repo improves a standard, also open a pull request here. See `STANDARDS.md`, "Keep in sync".

## License

This project uses the MIT License. See `LICENSE`.
