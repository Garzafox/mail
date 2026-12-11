# 0023. TanStack Start on Nitro with a nonce CSP

Status: accepted
Date: 2026-12-10

## Context

The app needs server rendering, server functions and one Node process in a Docker image. ADR 0009 served a static `dist/` folder with the Node standard library. That server cannot render pages.

## Decision

1. TanStack Start renders the pages. The Nitro Vite plugin (`nitro/vite`, preset `node-server`) builds `.output/`. `node .output/server/index.mjs` starts the server.
2. Nitro scans `server/`. `server/routes/healthz.ts` answers `/healthz` with `status`, `sha` and `env`. `sha` is `SOURCE_COMMIT`. `server/config.ts` reads it.
3. The Nitro route rules in `server/headers.ts` add the fixed security headers to each response, static files included. Built files under `/assets/` are immutable.
4. A Start request middleware (`src/global/security.ts`) makes a new nonce for each request. It sets the CSP with that nonce and `Cache-Control: private, no-store`. The router gives the nonce to Start (`ssr.nonce`). Each inline script of Start carries it.
5. The CSP has no `unsafe-eval` and no `unsafe-inline`. Scripts need `'self'` or the nonce. Styles come from files of the same origin.
6. The CSP reads the Convex host from `VITE_CONVEX_URL` at build time. The browser bundle uses the same value, so the two cannot differ.
7. The header module cannot live in `server/` for the CSP. The layer rule forbids `src` to import `server`. The middleware must run inside Start. The fixed headers stay in `server/`.

## Consequences

Nitro 3 is a release candidate. Pin the version and read its release notes before an upgrade. A page that needs an inline style or a third-party script must change the CSP in `src/global/security.ts`, with a test and an ADR. The CSP is built into the image with the Convex URL. Change the URL, rebuild the image.
