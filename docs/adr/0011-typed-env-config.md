# 0011. Typed env config modules

Status: accepted
Date: 2026-12-02

## Context

Code that reads `process.env` or `import.meta.env` in many files has three problems. A missing variable fails late, in the middle of a request. A typo in a name returns `undefined` with no error. A secret can reach the client bundle by mistake.

## Decision

Each runtime has one module that reads the environment. The module validates the values with `zod`. It exports a frozen, typed object. All other code imports that object.

| Runtime | Module              | When it reads                 | Variables                      |
| ------- | ------------------- | ----------------------------- | ------------------------------ |
| Node    | `server/config.ts`  | Once, at startup              | Server secrets and public ones |
| Client  | `src/global/env.ts` | Once, when the bundle loads   | `VITE_*` only                  |
| Convex  | `convex/lib/env.ts` | At call time, in each request | Convex deployment variables    |

Each module has a pure `parse*` function. A test gives it a plain object. The `load*` or `convexEnv` function passes the real environment to it.

### Node module

`server/server.ts` calls `loadServerConfig()` before it opens a port. A bad value stops the process with exit code 1. The message lists every problem. The message has variable names and reasons. It never has a value.

### Convex module

Convex runs your module code to analyze it at deploy time. The deployment variables are not always present then. The Convex module must not validate when it loads. A function calls `convexEnv()` when it runs. The accessor reads `process.env` on each call and validates it. A missing variable fails that call with one error that lists every problem.

The Convex V8 runtime gives `process.env` no enumerable keys. A spread, `Object.keys`, `Object.entries` or a `for...in` loop returns an empty result there. `convexEnv()` calls `rawConvexEnv()`. This function reads `process.env[name]` for each name in `CONVEX_ENV_NAMES` and for each flag name from `flagEnvNames()`. Add each new Convex variable to `CONVEX_ENV_NAMES`.

Set Convex variables with `npx convex env set`. A `.env` file does not reach the Convex runtime.

### Client module

Vite exposes only `VITE_*` variables to the client. The client schema lists only `VITE_*` names. `parseClientEnv` drops every other key. The test `tests/envLint.test.ts` fails when a file in `src/` imports `server/` or `convex/lib/env`.

### Lint ban

The rule `no-restricted-syntax` in `eslint.config.js` fails on `process.env` and `import.meta.env`. The allow-list holds `server/config.ts`, `convex/lib/env.ts`, `src/global/env.ts`, `*.config.{ts,js,mjs}` and `.github/actions/**`. The canaries `tooling/lint-canaries/env-process.ts` and `env-import-meta.ts` prove that the rule fires.

The same rule refuses the enumeration of `process.env` in all files, also in the allow-list. The canary `tooling/lint-canaries/convex/env-enumerate.ts` and the test `tests/envLint.test.ts` prove it. The test `convex/lib/env.test.ts` stubs `process.env` with a Proxy that has values and no own keys.

## Add a variable

1. Add the name to the schema of the module for the runtime.
2. Add the field to the exported object.
3. Add the name to `.env.example`.
4. Read the field from the config object. Never read the environment.

## Consequences

A bad deploy fails at startup, not in a request. A new variable needs a schema entry. Tests give a plain object to `parse*`, so they never change the real environment. The three modules repeat a small error class. This is on purpose: each runtime builds as a separate bundle.
