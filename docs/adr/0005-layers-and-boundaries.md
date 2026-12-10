# 0005. Layers and boundaries

Status: accepted
Date: 2026-12-01

## Context

Project B enforces layers with `eslint-plugin-boundaries` and has the best architecture score. Small apps drift without a check.

## Decision

The code has four layers: `src/global`, `src/features/<name>`, `src/routes` and `convex`. `CLAUDE.md` holds the table of allowed imports. The default is disallow. A feature imports another feature only through a new decision. Each file under `src` and `convex` must belong to a layer.

## Consequences

A new folder under `src` fails lint until it gets a layer in `eslint.config.js`. Canaries prove that a bad import fails.
