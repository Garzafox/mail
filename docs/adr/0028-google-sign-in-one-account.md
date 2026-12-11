# 0028. Google sign-in for one account

Status: accepted
Date: 2026-12-11

## Context

The app has one user. Only the allowed account may read or send mail. The owner chose Better Auth with Google only (plan of 2026-12-10, issue #8). Better Auth runs inside Convex through the `@convex-dev/better-auth` component. The TanStack Start server sends each `/api/auth/*` request to Convex.

## Decision

1. Google is the only sign-in method. Email and password sign-in is off. Account linking is off. ID token sign-in is off.
2. The app asks Google for `openid email profile` only. It does not merge earlier grants (`include_granted_scopes` is off).
3. The sign-in check (`convex/rules/signIn.ts`) runs in the Better Auth `user.validateUserInfo` hook on each Google sign-in. It reads the raw Google profile. It refuses the sign-in when:
   - `ALLOWED_EMAIL` is not set.
   - The provider is not Google.
   - The normalized address is not exactly `ALLOWED_EMAIL`. A domain or suffix match is not enough.
   - `email_verified` is not true.
   - The Google `sub` is not the pinned sub. The first accepted sign-in pins the `sub` in the Better Auth `account` table. After that, a new user and a new link are refused.
4. A refusal sends the visitor to `/sign-in?error=access_denied`. The page shows one generic message. The wide event `auth:sign_in_check` holds the reason code only. The Better Auth logger goes through the scrubber, so a log line never holds an address.
5. The session cookie is `__Host-mail.session_token` with `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` and no `Domain`. Every Better Auth cookie has the `__Host-mail.` prefix. The session lasts 7 days. Better Auth renews it once each day on use (sliding).
6. `trustedOrigins` holds the site origin only. `SITE_URL` sets it. Its default is the production origin `https://mail.gggfox.com`. The origin check and the CSRF check of Better Auth are on in each environment.
7. The app server refuses each POST, PUT, PATCH and DELETE whose `Origin` is not the site origin (`src/global/origin.ts`). This covers each server function and the auth proxy.
8. Rate limit: 5 attempts each minute on `/sign-in/*` and `/callback/*`. 100 requests in 10 seconds on each other auth path. The limit uses one shared bucket for each path. It does not use the client address. A direct caller of the Convex site URL can set any `x-forwarded-for` header, so a bucket for each address is easy to skip. A Convex mutation (`authRateLimit:consume`) keeps the counter in the `authRateLimits` table. A Convex mutation is a transaction, so two requests cannot both pass a full window.
9. Convex checks the JWT. Then `authedQuery` and `authedMutation` check that the `email` claim equals `ALLOWED_EMAIL` and that `email_verified` is true. The JWT holds these two claims, the session id and the standard JWT claims.
10. Routes: the `_authed` layout route sends a visitor without a session to `/sign-in`. `PUBLIC_ROUTES` lists each public route. `/spike` stays public because it shows fake data only.
11. Server functions: each server function uses `authMiddleware`, or `PUBLIC_SERVER_FUNCTIONS` lists it. `getAuthToken` is public because it returns only the token of the session of the caller.
12. The browser does not load the Better Auth client. Two small `fetch` calls start the sign-in and get the Convex token. This keeps the entry chunk under its budget. The sign-in code accepts only a redirect URL on `https://accounts.google.com`.
13. `BETTER_AUTH_SECRET` is required. Without it, `createAuth` throws, so Convex refuses the deploy. Without the Google client values, the app has no Google provider and nobody can sign in.

## Consequences

1. A flood of sign-in requests can block a new sign-in for up to one minute. An open session is not affected. For a single-user app, this is better than a limit that a forged address can skip.
2. The owner must set the Convex variables and the build variables before the first sign-in. The live test waits for the Google OAuth client (issue #19).
3. Checks:
   - `convex/rules/signIn.test.ts` tests each refusal reason.
   - `convex/lib/authOptions.test.ts` runs the full Google flow with a memory database and a fake Google token endpoint. It tests accept, wrong address, unverified address, wrong `sub`, the cookie, the 7-day sliding session, the origin check and the rate limit.
   - `convex/authzCoverage.test.ts` loads each Convex module. It fails when a public function is not guarded and not in `PUBLIC_FUNCTIONS`, or when an HTTP route is not in `PUBLIC_HTTP_ROUTES`.
   - `tests/routeAuthz.test.ts` fails when a route is outside `_authed` and not in `PUBLIC_ROUTES`, or when a server function has no `authMiddleware` and is not in `PUBLIC_SERVER_FUNCTIONS`.
   - `e2e/smoke.spec.ts` checks the redirect, the generic message, the cross-origin refusal and the CSP.
