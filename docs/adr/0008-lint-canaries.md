# 0008. Lint canaries

Status: accepted
Date: 2026-12-01

## Context

An agent can weaken a lint rule and make a check green. A config edit can also stop a rule from firing by mistake. Project D keeps one bad-code file for each rule.

## Decision

The folder `tooling/lint-canaries/` holds one file of bad code for each guarded rule. The manifest `tooling/lint-canaries/manifest.ts` lists the rules that each file must trigger. The test `tests/lintCanaries.test.ts` lints each file and fails when a rule stops firing. It also fails when a guarded rule has no canary or is not set to error.

## Consequences

Each new custom or boundary rule needs a canary in the same pull request. The folder is a protected path. Normal lint ignores the canaries.
