# 0020. One table for the imports between the top-level areas

Status: accepted
Date: 2026-12-04

## Context

The ESLint plugin `boundaries` guards the layers inside `src` and `convex`. It does not see `server`, `scripts`, `e2e`, `tests`, `tooling`, `eslint-rules` and `.github`. A new import from `server` to `src` passed all checks. A file in a new top-level folder also passed. A client project closed this gap with a scan.

## Decision

1. `scripts/boundary-scan.ts` holds the table `MAY_IMPORT`. It lists, for each area, the areas that it may import. All other imports fail (default disallow).
2. A source file in no area fails the check. A new top-level folder needs an entry in `AREAS`.
3. A file named `*.test.*` or `*.spec.*` belongs to the area `tests`, which may import all areas.
4. `tests/boundaries.test.ts` runs the scan on the repository. It has one canary for each rule: a fake file that imports a forbidden area.
5. `pnpm run boundaries` runs the scan. `pnpm run check` and the `Verify` job run it.
6. Imports that break the table are on the allow-list `tests/boundaries.allow.json`. It starts empty and only shrinks. Run `node scripts/boundary-scan-cli.ts --update` to lower it. Never add an entry.

```mermaid
flowchart LR
  tests --> src
  tests --> convex
  tests --> server
  scripts --> server
  scripts --> e2e
  src --> shared["convex/lib, convex/rules, convex/_generated"]
  e2e --> shared
  convex --> convex
  server --> server
```

## What the scan does not see

1. It reads `import`, `export ... from`, `import()` and `require()` with a regular expression. It does not run the compiler.
2. It reads relative imports and the `#convex/*` alias. It skips packages.
3. The folders inside `src` and `convex` stay guarded by ESLint (ADR 0005).
4. `tooling/lint-canaries/` and `convex/_generated/` are not scanned.
