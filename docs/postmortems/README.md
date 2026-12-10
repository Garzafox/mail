# Postmortems

A postmortem records one incident. It explains the cause, the recovery and the changes that stop a repeat.

## When to write one

1. Write a postmortem for each incident that reached production and hurt users or data.
2. Write one for a release that you rolled back.
3. Write one for a near miss that a lucky event stopped.

## Rules

1. Name the file `YYYY-MM-DD-short-title.md`. Copy `TEMPLATE.md`.
2. Be blameless. Name the system and the step that failed. Do not name a person as the cause.
3. Show the cause in a Mermaid diagram.
4. Write all times in UTC in a timeline table.
5. Write the section "Why we did not find it before production". Name the check that was missing or too weak.
6. Write the recovery steps in numbered form. A reader must be able to repeat them.
7. Give each action item one issue. Link the issue in the table. An action item without an issue does not count.
8. Add a test or a check for the root cause. See `STANDARDS.md` section 9.
9. Do not put secrets, personal data or client content in a postmortem.

## Flow

```mermaid
flowchart LR
  I[Incident] --> R[Recover]
  R --> P[Write the postmortem]
  P --> A[Open one issue for each action item]
  A --> C[Add the missing check]
  C --> N[Link the postmortem from the runbook]
```

## Index

| Date | Title | Issue |
| ---- | ----- | ----- |
|      |       |       |

Add one row for each postmortem. Keep the newest row last.

## Related

- Rollback steps: `docs/runbooks/rollback.md`.
- Release and deploy rules: `STANDARDS.md` section 9.
