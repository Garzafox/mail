# 0001. Record decisions as ADRs

Status: accepted
Date: 2026-12-01

## Context

Agents write most of the code. An agent cannot ask the author why a choice exists. One large decisions file is hard to read and hard to review.

## Decision

Each decision gets one small file in `docs/adr/`. The file follows `0000-template.md`. The pull request that makes the decision adds the file.

## Consequences

A reader finds one decision in one place. Code stays free of comments. Review of a decision is a review of one small file.
