# 0034. Local fake login and the E2E mail flow

Status: accepted
Date: 2026-12-12

## Context

The main mail flow needs a signed-in owner. Google sign-in cannot run in a test. Unit tests with a memory database did not find a runtime difference: the Better Auth JWT carries `email_verified`, and Convex does not map it to `emailVerified`. Each authed query refused the owner. A test against a real Convex backend finds this class of bug. A fake login is dangerous if it can run on staging or production.

## Decision

1. The fake login is a Better Auth endpoint, `POST /api/auth/fake-login` (`convex/lib/fakeLogin.ts`). It signs in the allowed account with a verified address. It does not create a Google account row, so it does not pin a `sub`.
2. Convex adds the endpoint only when all of these are true (`convex/rules/fakeLogin.ts`):
   - `E2E_FAKE_LOGIN` is `1`.
   - `APP_ENV` is `development`, `local`, `ci` or `test`.
   - `SITE_URL` is on a loopback host (`localhost`, `127.0.0.1` or `[::1]`).
3. When `E2E_FAKE_LOGIN` is set and a condition is false, `createAuth` throws `FakeLoginConfigError`. Convex runs `createAuth` when it loads `http.ts`, so the deploy fails.
4. The sign-in page shows the fake login button only when the build has `VITE_FAKE_LOGIN=1`. The Vite plugin `fakeLoginGuard` in `vite.config.ts` stops the build when `VITE_FAKE_LOGIN` is set and one of these is true (`src/global/fakeLoginGuard.ts`):
   - `APP_ENV` is `staging` or `production`.
   - `VITE_CONVEX_URL` or `VITE_CONVEX_SITE_URL` is not on a loopback host.
   - `VITE_SITE_URL` is set and is not on a loopback host.
5. The CSP allows plain `http` and `ws` to the Convex URL only when that URL is on a loopback host. A deployed build uses `https` Convex URLs, so its CSP does not change.
6. The local seed (`e2eSeed:seed`) is an internal action. It stores one fake thread for the allowed account. It returns `false` and writes nothing when the fake login is off.
7. `scripts/e2e-flow.sh` runs the E2E mail flow (`pnpm run e2e:flow`). It starts an anonymous local Convex backend (`CONVEX_AGENT_MODE=anonymous`), sets the local env, runs the seed, builds the app with `VITE_FAKE_LOGIN=1` and runs `e2e/flow/` with `playwright.flow.config.ts`. It refuses to run when `.env.local` points at a cloud deployment, or when the Convex URLs are not on a loopback host. It never uses a staging or production deployment.
8. The allowed account check accepts the verified address from `emailVerified` or from the `email_verified` claim (`EMAIL_VERIFIED_CLAIM`). `convex/auth.ts` writes the claim with the same constant.

## Consequences

1. An agent can prove the signed-in flow on a laptop with no Google client and no cloud deployment.
2. The CI job `e2e-flow` in `.github/workflows/ci.yml` runs the flow on each code change. It has a job limit of 15 minutes and a step limit of 10 minutes. It caches the Convex backend binary and the Chromium browser. The `main-red` job watches it.
3. A deployed environment cannot turn the fake login on by one mistake. It needs a local `APP_ENV`, a loopback `SITE_URL` and the variable at the same time, and a deployed `SITE_URL` is never a loopback host.
4. Checks:
   - `convex/rules/fakeLogin.test.ts` tests each mode of the rule.
   - `convex/lib/fakeLogin.test.ts` signs in with a memory database, and proves that the route is absent without the variable and that the setup throws on staging and production.
   - `tests/fakeLoginBuild.test.ts` loads `vite.config.ts` and proves that a staging, production or cloud build with `VITE_FAKE_LOGIN` fails.
   - `e2e/smoke.spec.ts` proves that the CI build has no fake login button and that `POST /api/auth/fake-login` answers 404.
   - `convex/lib/allowedAccount.test.ts` tests the `email_verified` claim.
   - `tests/e2eFlowWorkflow.test.ts` checks the limits, the caches and the pinned actions of the CI job.
   - `e2e/flow/mailFlow.spec.ts` signs in, opens the seeded thread and tries to send while `mail.send` is off.
