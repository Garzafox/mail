# 0021. Personal data inventory with a coverage test

Status: accepted
Date: 2026-12-06

## Context

Section 10 of `STANDARDS.md` asks each project to keep a personal data inventory. A list in a document goes stale when a developer adds a field. Nothing failed when a new field held personal data.

## Decision

1. `convex/lib/personalData.ts` holds the inventory. Each key is `table.field`.
2. A nested object field uses a dotted path. An array element uses `[]`. A record value uses `{}`. A union adds the paths of all its members.
3. Each entry is `{ pii: false }` or `{ pii: true, category, retention, erasure }`. The erasure value is `delete`, `anonymize` or `{ retain: reason }`.
4. `convex/lib/schemaFields.ts` lists the leaf fields of a schema from its validators. It skips the system fields `_id` and `_creationTime`.
5. `tests/personalData.test.ts` fails when a schema field has no entry. It also fails when an entry names a field that does not exist.
6. The same test file runs the check on a fake schema. This canary proves that the check can fail.
7. A project that stores personal data adds an entry for each field. It also adds tests for export and erasure.

```mermaid
flowchart LR
  S[convex/schema.ts] --> W[schemaFields]
  W --> T{personalData test}
  I[PERSONAL_DATA] --> T
  T -->|missing or stale entry| F[Fail]
  T -->|match| P[Pass]
```

## Consequences

A developer must classify each new field in the same pull request. Review of the entry is the place to question the retention and the erasure handling. A table with a field type that Convex adds later needs no change, because the walker treats each unknown kind as a leaf.
