# 0004. Strict TypeScript and no casts

Status: accepted
Date: 2026-12-01

## Context

Project A has the strictest flag set of the reference projects. Project D adds `exactOptionalPropertyTypes` and a lint ban on type assertions. No reference project has both.

## Decision

Use `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedSideEffectImports`, `verbatimModuleSyntax` and `erasableSyntaxOnly`. Ban `as` casts and non-null assertions with lint. Ban `any`.

## Consequences

Some library code needs a type guard instead of a cast. Node runs `.ts` scripts without a build step because of `erasableSyntaxOnly`. An unavoidable cast needs a lint directive with a reason, and the disable ratchet counts it.
