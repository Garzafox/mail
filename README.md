# Mail

A single-user mail app for mail.gggfox.com. It receives mail through Resend, stores it in Convex and sends mail through Resend. One Google account may sign in.

Stack: React, TanStack Start, Convex, TypeScript, pnpm, Vitest, Playwright. Style: plain CSS modules.

The work is tracked in issue #2. Rules for agents are in `CLAUDE.md`. Rules and checks are in `STANDARDS.md`.

## Quick start

Node 26 or later and pnpm 10 are required.

1. Run `pnpm install`.
2. Run `pnpm run check`.
3. Run `pnpm exec playwright install --with-deps chromium`.
4. Run `pnpm run e2e`.
5. Copy `.env.example` to `.env.local`. Fill `VITE_CONVEX_URL`.
6. Run `pnpm dev`.

## Files

| Path                                          | Content                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `STANDARDS.md`                                | The rule, the check and the reason for each axis.                                        |
| `CLAUDE.md`                                   | Rules for agents, the merge rule, protected paths.                                       |
| `GLOSSARY.md`                                 | Domain terms.                                                                            |
| `DESIGN.md`, `PRODUCT.md`                     | Design tokens and product purpose.                                                       |
| `docs/adr/`                                   | Decisions.                                                                               |
| `docs/mail-data-model.md`                     | Mail tables, data flow, indexes and limits.                                              |
| `docs/audits.md`, `docs/audit-task-prompt.md` | Weekly audit skill schedule and the scheduled-task prompt.                               |
| `docs/runbooks/`                              | Rollback, ARCO and breach runbooks. The ARCO and breach runbooks are drafts for counsel. |
| `.github/`                                    | Workflows, rulesets, Dependabot, CODEOWNERS, pull request template.                      |
| `.claude/skills/verify/`                      | The skill that proves a change in the running app.                                       |
| `tooling/lint-canaries/`                      | Bad code that proves each lint rule fires.                                               |

CI posts one coverage comment on each pull request. It shows the totals and the coverage of the changed files. Each push updates the same comment. See `STANDARDS.md`, section 3.

## Owner steps

The owner issues of #2 list the steps that only the owner can do. They carry the labels `owner` and `ready-for-human`.

## Keep in sync

When a project repo improves a standard, also open a pull request here. See `STANDARDS.md`, "Keep in sync".

## License

This project uses the MIT License. See `LICENSE`.
