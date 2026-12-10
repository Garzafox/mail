# 0013. Branded types for semantic strings

Status: accepted
Date: 2026-12-02

## Context

An email, a user subject and a token are all strings. The compiler cannot tell them apart. A function can take a token where it needs an email. Project A fixed this with branded types.

## Decision

1. `convex/lib/brand.ts` holds the brand validators (`vEmail`, `vUserSubject`, `vSessionToken`). It also holds the constructors (`emailOf`, `userSubjectOf`, `sessionTokenOf`). A constructor parses unknown input and returns the branded value or `null`. Code uses no cast.
2. The ESLint rule `project/branded-schema-fields` fails on a raw `v.string()` for a field whose name matches `email` or `token`. It also fails on `v.optional`, `v.array` and the two combined. The name pattern is `BRANDED_FIELD_NAME` in `eslint-rules/branded-schema-fields.ts`.
3. The rule runs on `convex/**/*.ts`. It skips tests and `convex/lib/brand.ts`.
4. The canary `tooling/lint-canaries/convex/raw-email-field.ts` proves the rule fires (ADR 0008).

## Consequences

A new branded type needs a validator and a constructor in `brand.ts`. A project that needs more field names edits `BRANDED_FIELD_NAME`. The template schema has no matching field today. The `IsoDate` brand needs the time module of ADR 0012 and is out of scope here.

## Update: branded function arguments

1. The ESLint rule `project/branded-args` fails on a raw `v.string()` for a property inside an `args` object. The property name must match `BRANDED_FIELD_NAME` (`email` or `token`), or be `id`, or end with `Id` or `Ids`. The rule also fails on `v.optional`, `v.array` and the two combined.
2. The rule reuses `isRawStringValidator` from `eslint-rules/branded-schema-fields.ts`. It runs on `convex/**/*.ts` and skips tests and `convex/lib/brand.ts`.
3. The canaries `raw-email-list-arg.ts` and `raw-id-arg.ts` prove the rule fires. The file `branded-args-ok.ts` proves that brand validators and `v.id` stay clean (ADR 0008).
4. Project A wrote this rule as a Biome plugin. The template uses ESLint (ADR 0002).
