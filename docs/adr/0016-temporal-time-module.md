# 0016. Use Temporal for dates and time, in one module

Status: accepted
Date: 2026-12-02

## Context

JavaScript `Date` has known time-zone and calendar problems. Project A proved one time module built on `Temporal`, with a lint ban on `Date`. The template uses ESLint, so the ban is an ESLint rule.

## Decision

1. Put all date and time code in `convex/lib/time.ts`. It uses `Temporal`.
2. Import `Temporal` from `temporal-polyfill`. The package uses the native `Temporal` when the runtime has it. Otherwise it uses its own code.
3. Read the clock with `nowMs()`. It calls `Date.now()`. It is the one place that may do so.
4. Do not use `Temporal.Now`. Convex freezes `Date.now()` for each call, and Vitest fake timers set it. `Temporal.Now` ignores both.
5. Ban `Date` with `no-restricted-globals` and two `no-restricted-syntax` selectors for the types `Date` and `Date.*`. The files `convex/lib/time.ts` and `convex/lib/time.test.ts` are the only exception.
6. The canaries `date-new.ts`, `date-now.ts` and `date-type.ts` prove the ban. `tests/dateBan.test.ts` checks the message and the exception.
7. A function that needs a fixed time takes `now` as an argument. The default is `nowMs()`.

## Consequences

- A project adds a helper to the time module instead of using `Date`.
- A project sets its own zone (for example `America/Mexico_City`) as an argument or as a constant in the time module.
- The ban has no other allow-list. Add no file to `DATE_ALLOWED` in `eslint.config.js`.
