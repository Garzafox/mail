# 0015. New-version toast

Status: accepted
Date: 2026-12-02

## Context

A browser tab keeps the client bundle that it loaded. A tab left open for days calls the backend with old code. A compat shim for an old client cannot retire while such tabs can exist. A client project built a toast that fixes this. This template takes the same pattern.

## Decision

1. The build sets `VITE_GIT_SHA` to the commit. The client reads it from `clientEnv.gitSha` in `src/global/env.ts`. Code never reads `import.meta.env` directly.
2. The server reports the deployed commit at `GET /healthz` as `sha`. The value `unknown` means no build id. The client treats it as no answer.
3. The feature `src/features/updateToast/` calls `/healthz` when it mounts, every 5 minutes and when the tab becomes visible. It does not check a hidden tab.
4. When the live commit differs from the bundle commit, the feature shows a non-blocking toast with a Reload button. The button calls `location.reload()`.
5. The toast never shows when the bundle has no commit (local development), when `/healthz` fails, or when the reply has no commit.
6. A compat shim for an old client may retire 7 days after the release that replaces its caller. A project may set another number in its own ADR.

```mermaid
flowchart LR
  A[Old tab, bundle SHA A] --> B[GET /healthz every 5 min and when the tab shows]
  B --> C{Live SHA is known and not A?}
  C -- no --> A
  C -- yes --> D[Toast with Reload]
  D --> E[location.reload]
  E --> F[Tab runs SHA B]
```

## Consequences

1. The deploy must pass the commit to the build as `VITE_GIT_SHA`. The server gets the same commit as `SOURCE_COMMIT`. Without `VITE_GIT_SHA` the toast stays off.
2. The toast does not force a reload. A user can ignore it. The 7 days give time to act.
3. A project with i18n translates the two strings. The template has one locale.
4. A project with a lazy-chunk reload (for example a `useChunkReload` hook) keeps its own guard. Both paths end in `location.reload()`.
5. Checks: `src/features/updateToast/version.test.ts`, `src/features/updateToast/UpdateToast.test.tsx` and `src/global/env.test.ts`.
