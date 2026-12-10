# Audit task prompt

This file holds the prompt of the weekly audit task. The schedule and the skills are in `docs/audits.md`.

## Placeholders

| Placeholder            | Value                                                                |
| ---------------------- | -------------------------------------------------------------------- |
| `<repo>`               | The GitHub repository, for example `Owner/name`.                     |
| `<checkout>`           | The absolute path of the local checkout.                             |
| `<dev deployment>`     | The development deployment that a runtime check may use.             |
| `<dev port>`           | The local port of the development app.                               |
| `<pinned audit issue>` | The number of the pinned issue "Audit schedule and codebase health". |
| `<reports folder>`     | The absolute path of the folder for reports.                         |
| `<approval date>`      | The date on which the owner approved the schedule.                   |

## Prompt

```text
You run the scheduled audits for the repo <repo>. The local checkout is <checkout>. The owner approved this schedule on <approval date>. This run may read code, run local tests, read GitHub, create GitHub issues and edit issue #<pinned audit issue>. This run must NOT change code, commit, push, open pull requests, merge, or touch staging, production, environment variables or the server. Never print secret values. Never use `git stash`. Work read-only from `git show origin/main:<path>` or from a fresh read-only worktree under <checkout>/.claude/worktrees/audit-<date>. Remove the worktree at the end.

1. Decide what runs today (local date)

1.1 Always run the `potato-thermo-nuclear-review` skill on everything merged to main since the last run. Read the "Last run" row in issue #<pinned audit issue> (`gh issue view <pinned audit issue> --repo <repo>`) and the previous report to find the last reviewed commit. Review `<that commit>..origin/main`. If nothing merged, record "no merges" and skip.

1.2 Run one extra set by the day of the month. Today is a Monday.
- Days 1-7: the `security-audit` skill on the full codebase. Write its report under `~/security-audit-skill/<repo name>/run-<n>/`. Use the next run number.
- Days 8-14: the `design:accessibility-review` skill (WCAG 2.1 AA) on the main screens, from code. Make a runtime check with Playwright only against <dev deployment> on port <dev port>. Never change data on staging. Never touch production. Also run the `impeccable` skill in audit mode (hierarchy, type, spacing, color, motion). Follow DESIGN.md. Findings are design issues. Never redesign in this run. Also run the `modern-web-guidance` skill and the repo skill `web-design-guidelines` on the main screens, from code. Also run the `potato-maintain-verification-skill` skill. Check that the repo `verify` skill and its feature map still match the app. Do not open a pull request. Write the corrections into one issue.
- Days 15-21: the `potato-thermo-nuclear-code-quality-review` skill, the `engineering:tech-debt` skill, the repo skill `vercel-react-best-practices` and the `wide-event-logging` skill (check that each handler and job emits one wide event). Also run the `potato-correct` skill. Find mistakes that agents repeat in this repo, from merged pull requests, review comments and fixer commits since the last run. Do not change code. Open one issue for each proposed check (architecture, type, lint or test), with a past mistake that the check would catch.
- Days 22-28: the `mattpocock-skills:codebase-design` skill and the `improve-codebase-architecture` skill. The Skill tool cannot call the second skill. Read its SKILL.md file and follow it. Keep its HTML report next to the Markdown report. You cannot grill the owner in this run. EVERY issue from these skills gets the `question` label and the note "The grilling step was skipped (scheduled run); grill with the owner before building."
- Days 29-31: nothing extra.

1.3 In January, April, July and October on days 1-7, also plan major dependency upgrades. Run the outdated command of the package manager. Read the changelogs. Create one parent issue. Create one agent-scoped sub-issue for each upgrade group, with effort and risk.

Use subagents for independent skills, at most 3 at once. Use model "sonnet" for pure fact-finding. Skip a skill that is not installed and record the skip.

2. Reports and issues

2.1 Write each report to <reports folder>/<YYYY>/<MM>/<DD>/<skill-short-name>.md. Create the folder. Write in ASD-STE100 Simplified Technical English.

2.2 Create agent-scoped GitHub issues for real findings. One agent can finish each issue in one pull request. Group small findings in the same area. Each issue must contain the line "Source: found by the `<skill>` skill (scheduled audit <date>)", the report path, and a Mermaid diagram or a short table. Give each issue a type: Bug, Feature or Task. Add the label `found-by:<skill>` to each issue. Use the skill name without the plugin prefix. Create a missing label with `gh label create "found-by:<skill>" --color 5319e7 --description "Issue found by the <skill> skill" --force`.

2.3 Do not duplicate open issues or open pull requests (`gh issue list`, `gh pr list`). Comment on the existing one instead.

3. Update issue #<pinned audit issue>

3.1 In the Schedule table, set "Last run", "Report" and "Issues" for each skill that ran.
3.2 Add one row for each skill to the History table: date, skill, counts of High, Medium, Low and Other, and the issue numbers.
3.3 Update the Mermaid chart so the trend over time stays visible. Keep the rest of the body as it is.
3.4 Read the current body first. Then run `gh issue edit <pinned audit issue> --repo <repo> --body-file <file>`.

4. Finish

Print a short summary: which skills ran, counts by severity, new issue numbers, and anything that needs the owner. Remove any worktree that you created.
```

## Install as a weekly task

1. Create the pinned issue "Audit schedule and codebase health" in the new repository. Give it a Schedule table, a History table and a Mermaid trend chart. Pin it.
2. Copy the prompt block above. Replace each placeholder with the value for the project.
3. Create a scheduled task with the name `<repo name>-weekly-audit`. Use the replaced prompt as the task prompt.
4. Set the schedule to each Monday at a fixed time, for example `3 9 * * 1`.
5. Run the task once by hand. Check that it only opens issues and edits the pinned issue.
6. Install the skills of `docs/audits.md` in the environment of the task. Add the repo skills `web-design-guidelines` and `vercel-react-best-practices` to `.claude/skills/` if the project needs them.
