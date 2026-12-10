# 0002. Use ESLint, not Biome

Status: accepted
Date: 2026-12-01

## Context

The reference repos use three linters. Project A uses Biome. Project B uses ESLint. Projects C and D use oxlint.

The template needs these checks: layer boundaries with a default of disallow, type-aware rules, a ban on `as` casts, a no-comments rule with a baseline, accessibility rules, and complexity limits. Biome cannot write a custom rule that reads comments, and it has no layer-boundary plugin. oxlint has no custom rule support that fits this need.

TypeScript 7 is the latest version. The `typescript-eslint` package supports TypeScript below 6.1. The template pins TypeScript to `~6.0.3` until `typescript-eslint` supports TypeScript 7.

## Decision

Use ESLint 9 with flat config, `typescript-eslint` strict type-checked rules, `eslint-plugin-boundaries`, `eslint-plugin-jsx-a11y`, `eslint-plugin-sonarjs` and one custom rule. Use Prettier for format.

## Consequences

The lint run is slower than Biome. The template gets every check above in one tool. Lint canaries prove that each rule fires (ADR 0008). Review this ADR when `typescript-eslint` supports TypeScript 7 or when Biome supports custom rules and boundaries.
