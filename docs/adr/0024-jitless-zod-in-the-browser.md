# 0024. Jitless Zod in the browser

Status: accepted
Date: 2026-12-11

## Context

Zod 4 compiles object parsers with `new Function` when the runtime allows eval. To check this, it runs `Function('')` one time, in a `try` block. The CSP of ADR 0023 has no `unsafe-eval`, so the browser blocks the call. Zod catches the error, but Firefox also writes a CSP violation to the console. Chromium does not. The Firefox E2E smoke test failed on `main` (issue #26).

We looked at these options:

1. Add `unsafe-eval` to the CSP. This weakens the CSP. ADR 0023 forbids it.
2. Use `zod/mini` in `src/`. Its object schema does not compile, so it does not probe. But `src/` and `convex/` then use two Zod APIs, and an import of `zod` in `src/` brings the probe back.
3. Patch Zod or replace it with a Vite alias. A patch must follow each Zod upgrade.
4. Set the Zod option `jitless: true`. Zod then skips the probe and uses its plain parser. This is a public option of Zod.

## Decision

1. `src/global/zod.ts` calls `z.config({ jitless: true })` and exports `z`.
2. Code in `src/` imports `z` only from `src/global/zod.ts`. The rule `project/jitless-zod` (`no-restricted-imports`) fails on an import of `zod`.
3. Code in `convex/` imports `zod` directly. It does not run under the browser CSP.
4. The E2E smoke test listens for the `securitypolicyviolation` event. Chromium fires this event for the probe, but it writes no console message. So the Chromium job on each pull request finds a blocked eval, not only the Firefox job on `main`.

## Consequences

Object parsing in the browser is a little slower. The app parses only small objects, so the cost does not matter. The checks are `src/global/zod.test.ts`, the lint canary `tooling/lint-canaries/zod-import.ts` and the E2E smoke test `e2e/smoke.spec.ts` in each browser.
