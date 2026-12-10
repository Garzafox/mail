# 0006. Convex authorization builders

Status: accepted
Date: 2026-12-01

## Context

One missing authorization check can expose all data of a client. Agents write many endpoints.

## Decision

Code in `convex/` never uses the raw `query`, `mutation` or `action` builders. It uses `publicQuery`, `publicMutation`, `authedQuery` or `authedMutation` from `convex/lib/functions.ts`. A lint rule restricts the raw import. The test `tests/convexAuthz.test.ts` scans all modules. Each public function must be in `convex/lib/publicAllowlist.ts`.

## Consequences

Adding a public function is a visible, reviewed change to a protected path. The template has no auth provider. Each project connects one and keeps the builders.
