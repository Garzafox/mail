# 0003. No code comments

Status: accepted
Date: 2026-12-01

## Context

Comments become wrong when code changes. Agents add comments that repeat the code. A decision belongs in a place that a reader can review and date.

## Decision

Code has no comments. The rule `project/no-comments` fails on each comment in `ts` and `tsx` files. A tool directive is allowed when it has a reason of 10 characters or more. A baseline file, `eslint-rules/commentBaseline.json`, lists the allowed comment count of each file. The baseline starts empty. A test fails when a YAML or shell file has a comment, except the version note after a pinned action.

## Consequences

Write a clear name or a small function instead of a comment. Write an ADR for a decision. A project that adopts the template late can start with a non-empty baseline and pay it down. The baseline must never grow.
