# 0009. Static server and security headers

Status: superseded by 0023
Date: 2026-12-01

## Context

The template is a single-page app. It needs security headers, a health endpoint that reports the commit, and no server framework.

## Decision

`server/server.ts` serves `dist/` with the Node standard library. `server/headers.ts` builds the headers: CSP, HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` and cross-origin policies. The CSP allows only the origin and the Convex host. The server reads `VITE_CONVEX_URL` at run time to build the CSP. Set the same value that the build used, or the browser blocks the Convex connection. The route `/healthz` returns the commit and the environment. The health gate script reads it after each deploy.

## Consequences

The CSP has no `unsafe-inline` for scripts or styles. A project that needs inline styles or a third-party script must widen the CSP in one place, with a test and an ADR. A project that uses SSR replaces `server/` and keeps the header module and its test.
