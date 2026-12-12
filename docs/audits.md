# Weekly audits

Each project that starts from this template runs the same weekly audit schedule. A scheduled task runs the audit skills and opens issues for the findings. The prompt of the task is in `docs/audit-task-prompt.md`.

## Run rules

1. The run is read-only. It reads code, runs local tests and reads GitHub.
2. The run only opens issues, comments on issues and edits the `<pinned audit issue>`.
3. The run never changes code. It never commits, pushes, opens a pull request or merges.
4. The run never changes `<dev deployment>` data. It never touches staging, production, environment variables or the server.
5. The run never prints a secret value.
6. The run works from `git show origin/main:<path>` or from a read-only worktree under `<repo>/.claude/worktrees/audit-<date>`. It removes the worktree at the end.

## Every week

| Skill                          | Source        | What it checks                                                                                          |
| ------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------- |
| `potato-thermo-nuclear-review` | Potato plugin | Bugs, breaking changes and security issues in all work merged to `main` since the last reviewed commit. |

The run reads the "Last run" row of the `<pinned audit issue>` to find the last reviewed commit. If nothing merged, the run records "no merges".

## Extra set by day of the month

The task runs each Monday. The day of the month selects one extra set.

| Days  | Skills                                                                                                                                         | Focus                                                                                |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1-7   | `security-audit`                                                                                                                               | Full security audit of the codebase.                                                 |
| 8-14  | `design:accessibility-review`, `impeccable` (audit mode), `modern-web-guidance`, `web-design-guidelines`, `potato-maintain-verification-skill` | WCAG 2.1 AA, design quality, web standards, drift of the verify skill.               |
| 15-21 | `potato-thermo-nuclear-code-quality-review`, `engineering:tech-debt`, `vercel-react-best-practices`, `wide-event-logging`, `potato-correct`    | Maintainability, tech debt, React performance, logging, mistakes that agents repeat. |
| 22-28 | `mattpocock-skills:codebase-design`, `improve-codebase-architecture`                                                                           | Architecture. Each issue gets the `question` label.                                  |
| 29-31 | None                                                                                                                                           | Only the weekly skill runs.                                                          |

In January, April, July and October, the run also plans major dependency upgrades on days 1-7. It makes one parent issue and one sub-issue for each upgrade group, with effort and risk.

## Skills

| Skill                                       | Source                                                                          | What it checks                                                                                                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `potato-thermo-nuclear-review`              | Potato plugin                                                                   | Bugs, breaking changes, security, developer experience and feature-flag leaks in a diff.                                                                       |
| `security-audit`                            | Security audit skill (user skill)                                               | Security review of the whole codebase. Writes its report under `~/security-audit-skill/<repo>/run-<n>/`.                                                       |
| `design:accessibility-review`               | Design plugin                                                                   | WCAG 2.1 AA: color contrast, keyboard use, touch targets, screen readers. Reads code. A runtime check uses Playwright against `<dev deployment>` only.         |
| `impeccable`                                | Impeccable plugin                                                               | Design quality in audit mode: hierarchy, type, spacing, color, motion. Follows `DESIGN.md`. The run never redesigns.                                           |
| `modern-web-guidance`                       | Web guidance plugin                                                             | Web standards: forms, dialogs, Core Web Vitals, security, modern HTML and CSS.                                                                                 |
| `web-design-guidelines`                     | Repo skill (`.claude/skills/web-design-guidelines`)                             | The Vercel Web Interface Guidelines on the main screens. Add the skill to the repo if it is missing.                                                           |
| `potato-maintain-verification-skill`        | Potato plugin                                                                   | The repo `verify` skill and its feature map still match the app. The run writes the corrections into one issue and opens no pull request.                      |
| `potato-thermo-nuclear-code-quality-review` | Potato plugin                                                                   | Strict maintainability review: abstractions, giant files, growth of conditions.                                                                                |
| `engineering:tech-debt`                     | Engineering plugin                                                              | Technical debt, sorted by priority.                                                                                                                            |
| `vercel-react-best-practices`               | Repo skill (`.claude/skills/vercel-react-best-practices`)                       | React performance. Add the skill to the repo if it is missing.                                                                                                 |
| `wide-event-logging`                        | User skill                                                                      | Each handler and job emits one wide event. See `STANDARDS.md`, "Observability".                                                                                |
| `potato-correct`                            | Potato plugin                                                                   | Mistakes that agents repeat, from merged pull requests, review comments and fixer commits since the last run. The run opens one issue for each proposed check. |
| `mattpocock-skills:codebase-design`         | Matt Pocock skills plugin                                                       | Deep modules, seams and testability.                                                                                                                           |
| `improve-codebase-architecture`             | Matt Pocock skills, `skills/engineering/improve-codebase-architecture/SKILL.md` | Architecture review. The Skill tool cannot call it. The run reads the `SKILL.md` file and follows it. It keeps its HTML report next to the Markdown report.    |

A skill that is not installed in the environment of the task is skipped. The run records the skip in the report.

## Output

1. The run writes one report for each skill in `<reports folder>/YYYY/MM/DD/<skill-short-name>.md`.
2. The run opens agent-scoped issues for real findings. One agent can finish each issue in one pull request. Small findings in the same area share one issue.
3. Each issue has the line "Source: found by the `<skill>` skill (scheduled audit `<date>`)", the report path and a Mermaid diagram or a short table.
   Each issue also gets the label `found-by:<skill>`. Use the skill name without the plugin prefix (for example `found-by:accessibility-review`). Create a missing label with `gh label create "found-by:<skill>" --color 5319e7 --description "Issue found by the <skill> skill" --force`. The labels show the fix rate and the noise of each skill.
4. The run does not duplicate an open issue or an open pull request. It comments on the existing one.
5. Issues from the architecture skills get the `question` label and the note "The grilling step was skipped (scheduled run); grill with the owner before building."
6. The run updates the `<pinned audit issue>`: the "Last run", "Report" and "Issues" cells, one History row for each skill, and the trend chart.

## Fix times for vulnerable components

Dependabot opens the updates (`.github/dependabot.yml`). The owner or an agent merges them in these times.

| Severity | Fix time                   |
| -------- | -------------------------- |
| Critical | 2 days                     |
| High     | 7 days                     |
| Medium   | 30 days                    |
| Low      | The next scheduled upgrade |

If no fixed version exists, record the risk in an issue and add a compensating control.

## Threat audit

Run the threat audit before each release that adds an endpoint, an HTTP route, an auth route or an external service. Run it also after a breach. The run is read-only. It follows the run rules above.

Give this prompt to the agent. Replace `<change>` with the pull request or the list of changed files.

```text
Audit the threats of <change> in the mail app. Work read-only.

1. List each entry point that the change adds or touches: server functions, Convex functions, HTTP routes, webhooks and external calls. Compare the list with the Endpoints table in docs/asvs.md.
2. For each entry point, answer these questions. Cite a file and a test for each answer.
   1. Who may call it? Does it check the allowed account on the server?
   2. What does it accept? Is each input validated, with a limit?
   3. Can a request from another origin change state?
   4. Can a caller replay it, flood it or make it send mail?
   5. What does it write to a log? Does a log line hold an address, a subject or a body?
3. Check the mail threats:
   1. Hostile mail HTML: script, remote image, tracking pixel, form, meta refresh.
   2. A forged webhook, an old webhook and a duplicate webhook.
   3. An attachment that the browser could run.
   4. A reply that goes to the wrong address or splits the thread.
   5. Use of the allowed account by another Google identity.
4. Check the secrets: no secret in code, logs, fixtures or CI output; no new secret without a row in docs/secrets.md.
5. Check that docs/asvs.md is true. Report each row that the change makes false.
6. For each finding, give the severity, the evidence and the smallest fix. Write "no finding worth doing" when you find none.
7. Open one agent-scoped issue for each real finding. Add a Mermaid diagram or a table. Label it found-by:threat-audit.
```

### Threat audit log

Add one row for each run. Put the full findings in the issues.

| Date       | Scope                                           | Commit    | Findings                                                                                                                                    |
| ---------- | ----------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-12 | All entry points after #10, #11, #12, #41 (#63) | `0b82a41` | #60 (low): a large body loads from a Convex file URL with no check on each request. #61: no sign-out control. #62: no repeatable TLS check. |

The run of 2026-12-12 also checked these threats and found no finding worth doing:

1. Hostile mail HTML: DOMPurify, an iframe with `sandbox` and a strict CSP (`src/features/mail/sanitizeHtml.test.ts`, `src/features/mail/HtmlFrame.test.tsx`).
2. A forged, old or duplicate webhook: Svix signature, 5 minute window, replay guard by `svix-id` (`convex/inbound.test.ts`, `convex/rules/svixSignature.test.ts`).
3. An attachment that the browser could run: `application/octet-stream`, `nosniff`, sandbox CSP (`convex/http.test.ts`).
4. A send that floods: kill switch, send limits, send key (`convex/compose.test.ts`, `convex/rules/sendQuota.test.ts`).
5. Another Google identity: the sign-in check refuses an unverified or other address (`convex/rules/signIn.test.ts`).
6. The thread key in the URL is the root `Message-ID`. It can hold the domain of the sender. `Referrer-Policy` keeps the path inside the app, so this is accepted.
