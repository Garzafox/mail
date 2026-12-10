# 0014. One module owns each table

Status: accepted
Date: 2026-12-02

## Context

In project A, many modules wrote the same table. No document named the module that may do it. A change to a stored field needed a search of the whole `convex/` folder. A later issue in project A showed a conflict: the owner rule asks an early folder to call the owner in a later folder, and the layer rule forbids that import.

## Decision

1. Each table has one owner: one file in `convex/writes/`. Only that file may call `ctx.db.insert`, `ctx.db.patch`, `ctx.db.replace` or `ctx.db.delete` on the table.
2. The owner map is `convex/lib/tableOwners.ts`. Its type is `Record<TableNames, OwnerPath>`. A new table does not compile until it has an owner.
3. Owner modules are small. They hold write functions only. They import `convex/lib` and `convex/_generated` and nothing else.
4. Domain code stays outside `convex/writes/`. It imports the owner functions. Owner modules never import domain code, so the owner rule and the layer rule agree. A later layer order puts `writes` first.
5. Other code reads with `ctx.db.get` and `ctx.db.query`.
6. `scripts/table-owner-scan.ts` (CLI: `scripts/table-owner-scan-cli.ts`) reads types with the TypeScript compiler API. It finds each write on a `DatabaseWriter` and reads the table from the first argument. A GritQL or ESLint rule cannot do this, because it cannot see types.
7. `pnpm run table-owners` runs the scan. `pnpm run check`, CI and `tests/tableOwners.test.ts` run it.
8. A write that breaks the rule fails the scan. The allow-list `tests/tableOwners.allow.json` starts empty. It can only shrink.

```mermaid
flowchart LR
  D[Domain code] -->|calls| W[convex/writes owner module]
  W -->|imports| L[convex/lib and _generated]
  D -. direct db write .-> X[Scan fails]
```

## The allow-list

1. Do not add a write to the allow-list. Call the owner function.
2. When a write moves into its owner, the entry is stale. Run `node scripts/table-owner-scan-cli.ts --update`. It lowers counts and never raises them.
3. Use `--init` once, when you adopt this rule in a project that already has foreign writes.
4. The scan fails when it cannot resolve a table. Pass a typed id, never `any`.
5. The scan counts writes by file, table and operation. It ignores line numbers.
6. The scan skips `*.test.ts` files and `convex/_generated/`.

## Consequences

A reader finds the one module that writes a table. A change to a stored field has a known scope. A new table needs a new owner file. The scan uses the `typescript` package. Check it again when the TypeScript major version changes.
