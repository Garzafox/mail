# 0017. Merge trust: who merges a pull request

Status: proposed
Date: 2026-12-04

## Context

Agents write most pull requests. The owner is the only human reviewer. A required approval stops each pull request until the owner has time. The owner then may use the admin bypass, and the bypass skips all checks.

The `guard-main` hook stops an agent from writing to `main`, `staging` or `production`. The hook does not decide who merges. This record states that choice.

## Decision

Each project picks one option and writes it in the "Merge rule" section of `CLAUDE.md`. The owner decides. Until the owner decides, option B applies.

| Option | Approvals               | Who merges                           | Limit                                                             |
| ------ | ----------------------- | ------------------------------------ | ----------------------------------------------------------------- |
| A      | 0, with required checks | An agent merges its own pull request | All required checks are green. The pull request closes its issue. |
| B      | 0 or 1                  | The owner                            | An agent never merges.                                            |

These rules apply to both options:

1. A change to a protected path waits for the owner. The pull request carries the label `owner-merge`.
2. An agent never uses `--admin`.
3. An agent never pushes to `main`, `staging` or `production`. The `guard-main` hook blocks these writes.
4. The owner does not use the admin bypass.

## Choose option A only when

1. The ruleset requires the checks that matter: verify, tests, coverage, secret scan, code scan and the AI review.
2. The list of required checks is in this record. A change to the list changes this decision.
3. CODEOWNERS lists each protected path.

## Consequences

- Option A trusts the required checks. A missing check is a gap in the trust.
- Option B is slower. It needs no extra setting.
- With a second human reviewer, require 1 approval and a code owner review. Then review this record.
- The hook protects the checkout of the agent. It does not replace the ruleset on the host.
