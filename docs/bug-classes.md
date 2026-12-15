# Bug classes and guards

A bug fix must make the same bug impossible. The fix alone is not enough. Each bug gets a class and a guard.

```mermaid
flowchart LR
  A[Bug] --> B[Fix and a test that fails before the fix]
  B --> C[Class: a row of the table below]
  C --> D[Guard at the highest level that works]
  D --> E[Monthly review: escaped bugs grouped by class]
  E -->|a class repeats| D
```

## Terms

- **Bug class**: the kind of mistake behind a bug. One class holds many bugs.
- **Escaped bug**: a Bug issue with the `escaped` label. A user, PostHog error tracking or an alert found it in production.
- **Guard**: a check or a design that makes the class impossible, or that fails with an error that names the fix.

## Guard order

Choose the first level that works. Write down why a higher level did not work.

1. **Architecture.** One owner for each piece of state. One supported way for each task. A wrong import fails.
2. **Types.** The bad state cannot be written.
3. **A lint whose error names the fix.** Use it when bad code still compiles. If the pattern is common, fail only when a change adds more.
4. **A test of the behavior.** Run it in the real runtime when the bug came from a runtime difference.
5. **Docs.** Only for a judgment call. Nothing fails when an agent skips docs.

## Rules for a bug fix

1. Fill in the "Bug class" and "Guard" fields of the Bug issue.
2. Add a test that fails before the fix.
3. Fill in "Class and guard" in the pull request. Name the file of the guard.
4. Add a row to the table below when the class is new.
5. If no guard is possible, write "none, because ..." and the reason.

The names in the dropdown of `.github/ISSUE_TEMPLATE/bug.yml` must match the first column of the table. `tests/bugClasses.test.ts` checks this.

## Known classes

The table starts with the classes found in reference projects. Add a row when a bug fits no class. Bug numbers are in the repository that had the bug.

| Class                      | Meaning                                                                                       | Bugs                                                         | Guard (level)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `runtime-mismatch`         | Tests or code assume a model of the runtime that production does not follow.                  | project A, mail #26, mail #69, mail #74, mail #78, mail #104 | Types: an env helper accepts only known names. Lint: a rule forbids enumerating `process.env` in `convex/`. Test: a Proxy with no own keys. Architecture: `src/global/zod.ts` owns the Zod config, and a lint forbids a direct `zod` import in `src/`. Test: the E2E smoke test reports each `securitypolicyviolation` event, so Chromium also fails on a blocked eval. Test: the origin check behind a TLS proxy, and the security headers on a `fetch` response with immutable headers. Test: the JWT claim name `email_verified` in `convex/lib/allowedAccount.test.ts`, and a real sign-in in `e2e/flow/mailFlow.spec.ts`. Test: `src/features/mail/format.test.ts` stubs an engine that joins date and time with "at". Test: `tests/workflowScriptDeps.test.ts` fails when a job that skips the dependency install runs a script that imports a package. |
| `timing-and-retry`         | A hard limit is tighter than the drift of its scheduler, or one network call has one attempt. | project A, mail #72                                          | Test: the retry and the limit with margin. Test: each E2E keyboard test waits for `html[data-hydrated]` before it acts.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `unguarded-destructive-op` | A cleanup deletes a shared resource without a check that something uses it.                   | project A                                                    | Test: a stub of the tool that deletes. Docs: what the cleanup keeps.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `client-only-rule`         | The client enforces a rule that the server does not, or one fact has two owners.              | project A                                                    | Architecture: the server sets the value.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

A bug that fits no row gets the class `other`. The monthly review then names a new class.

## Monthly review

The workflow `.github/workflows/bug-class-review.yml` opens one issue on the 1st of each month. Its title is "Bug class review YYYY-MM". It lists the `escaped` bugs created in the month before, grouped by the "Bug class" field. It makes no AI call. A bug with no class shows as `unclassified`.

An agent or the owner does the review. The method is the `potato-correct` skill: find the mistakes that repeat, then make each one impossible.

1. Open the issue "Bug class review YYYY-MM".
2. Give each `unclassified` bug a class. Edit its "Bug class" field.
3. For each class with two or more bugs in the table, ask: did the guard exist? If yes, why did it not stop the bug?
4. For each class, check the guard against the order above. Try a higher level first: architecture, then types, then a lint, then a test. Docs come last.
5. Prove each new check. It must fail on a real past bug of the class.
6. Open one issue for each missing or weak guard. Give each issue a visual and a type.
7. Update the table above: new classes, bug numbers, guard state.
8. Show the result in the quality section of the standards board (if the project has one): the count by class and the open guard issues.
9. Close the review issue with a comment that lists the new issues.

To run the workflow by hand: `gh workflow run bug-class-review.yml -f month=2026-12 -f dry_run=true`. A dry run prints the issue and opens nothing.
