# ASVS 5.0.0 level 1 map

This file maps each level 1 requirement of the OWASP Application Security Verification Standard (ASVS) 5.0.0 to a control in this repository. Each project that starts from the template fills it.

> **Limits.** This is a checklist for the team. It is not a certification. A self-assessment is not proof for a client. It is not legal advice.

Fill mode: project

## Source

- Standard: OWASP ASVS 5.0.0, from `github.com/OWASP/ASVS`, tag `v5.0.0_release` (commit `5cf9b03`), file `5.0/docs_en/OWASP_Application_Security_Verification_Standard_5.0.0_en.flat.json`.
- The requirement ids are the ids of that file. The requirement text in the table is a short summary in our own words. Read the standard for the full text.
- Level: 1. The table has one row for each level 1 requirement.

## Status

Each row has one status:

- `met`: A control exists. "Proof" names the test or file that shows it.
- `gap`: The control is missing. "Proof" names the follow-up issue, for example `#12`.
- `not applicable`: The requirement does not apply. "Control or reason" says why.
- `to fill`: The project has not filled the row. Only the template allows this status.

This file has no count of rows for each status. Run `pnpm asvs:counts` to get the counts from the rows.

## How a project fills this file

1. Change the line `Fill mode: template` to `Fill mode: project`.
2. Set each `to fill` row to `met`, `gap` or `not applicable`.
3. For `met`, name the control and put each test or file in backticks in "Proof".
4. For `gap`, open one follow-up issue for each chapter and put its number in "Proof".
5. For `not applicable`, write the reason in "Control or reason".
6. Run `pnpm vitest run tests/asvsMap.test.ts`. The test fails when a row has no control and no reason.

`tests/asvsMap.test.ts` fails when:

1. A row has no control and no `not applicable` reason.
2. A `met` row names no file, or names a file that does not exist.
3. A `gap` row names no issue.
4. An id is missing, repeated, or not in ASVS 5.0.0 level 1.
5. A row has `to fill` while the mode is `project`.

## Upgrade to level 2

1. Add one row for each level 2 requirement of ASVS 5.0.0. Take the ids from the same JSON file, where `L` is `2`.
2. Add a `Level` column and set it to 1 or 2 for each row.
3. Replace `tests/asvsIds.json` with the level 1 and level 2 ids.
4. Record the choice in an ADR. `STANDARDS.md`, "Per-project choices", names the cases for level 2.

## Other controls of the template

These controls support many rows. They have no row of their own.

| Control                             | File                                                         | Test                                                            |
| ----------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| Secret scan                         | `.gitleaks.toml`, `.github/workflows/ci.yml`                 | CI job `Secret scan`                                            |
| Code scan                           | `.github/workflows/ci.yml`                                   | CI job `Code scan`                                              |
| Typed environment                   | `convex/lib/env.ts`, `server/config.ts`, `src/global/env.ts` | `convex/lib/env.test.ts`, `tests/serverConfig.test.ts`          |
| Feature flags with a kill switch    | `convex/lib/flags.ts`                                        | `convex/lib/flags.test.ts`                                      |
| Sign-in check (Google, one account) | `convex/rules/signIn.ts`, `convex/lib/authOptions.ts`        | `convex/rules/signIn.test.ts`, `convex/lib/authOptions.test.ts` |
| Wide events with a scrubber         | `convex/lib/wideEvent.ts`                                    | `convex/lib/wideEvent.test.ts`                                  |
| Send limits and the send flag       | `convex/rules/sendQuota.ts`, `convex/lib/flags.ts`           | `convex/rules/sendQuota.test.ts`, `convex/compose.test.ts`      |
| Protected paths                     | `.github/CODEOWNERS`                                         | `tests/workflows.test.ts`                                       |
| Required checks                     | `.github/rulesets/require-pr.json`                           | `tests/workflows.test.ts`                                       |

## Endpoints

| Endpoint                                                                                       | Method       | Guard                                                                                                                                    | Proof                                                                               |
| ---------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `/sign-in`                                                                                     | GET          | Public page. It shows a generic message after a refusal                                                                                  | `e2e/smoke.spec.ts`                                                                 |
| `/api/auth/*` (app)                                                                            | GET, POST    | Proxy to Better Auth in Convex. Origin check on POST                                                                                     | `src/global/authServer.ts`, `src/global/origin.test.ts`                             |
| `/api/auth/*` (Convex)                                                                         | GET, POST    | Better Auth: sign-in check, rate limit, `trustedOrigins`                                                                                 | `convex/http.ts`, `convex/lib/authOptions.test.ts`                                  |
| `/api/auth/fake-login` (Convex, local and CI only)                                             | POST         | Absent unless `E2E_FAKE_LOGIN=1`, a local `APP_ENV` and a loopback `SITE_URL`. Auth setup throws on any other mix. ADR 0034              | `convex/lib/fakeLogin.test.ts`, `tests/fakeLoginBuild.test.ts`, `e2e/smoke.spec.ts` |
| `/.well-known/openid-configuration` (Convex)                                                   | GET          | Public metadata for the Convex JWT                                                                                                       | `convex/authzCoverage.test.ts`                                                      |
| `getAuthToken` server function                                                                 | GET          | Public. It returns only the token of the session of the caller                                                                           | `tests/routeAuthz.test.ts`                                                          |
| Each route under `/_authed`                                                                    | GET          | Route guard, then the Convex builders                                                                                                    | `src/router.test.tsx`                                                               |
| `/resend/webhook` (Convex)                                                                     | POST         | Kill switch, 256 KiB body limit, Svix signature with a 5 minute window, replay guard by `svix-id`, rate limit                            | `convex/inbound.test.ts`, `convex/rules/svixSignature.test.ts`                      |
| `/compose`                                                                                     | GET          | Guarded route. The send uses `compose.send`                                                                                              | `e2e/smoke.spec.ts`                                                                 |
| `compose.send`, `compose.generateUploadUrl` (Convex)                                           | mutation     | `authedMutation`, flag `mail.send`, send limits, send key                                                                                | `convex/compose.test.ts`                                                            |
| `compose.replyDraft`, `compose.sendStatus` (Convex)                                            | query        | `authedQuery`                                                                                                                            | `convex/compose.test.ts`                                                            |
| Resend `POST /emails` (outgoing)                                                               | POST         | Internal action only. `Idempotency-Key`, 5 attempts, kill switch                                                                         | `convex/lib/resendSend.test.ts`, `convex/compose.test.ts`                           |
| `/attachment` (Convex)                                                                         | GET, OPTIONS | Session token, allowed and verified account, CORS for `SITE_URL` only. Answers `application/octet-stream`, `nosniff`, sandbox CSP        | `convex/http.test.ts`, `convex/rules/attachmentResponse.test.ts`                    |
| `/body` (Convex)                                                                               | GET, OPTIONS | Session token, allowed and verified account, CORS for `SITE_URL` only. Answers `text/plain`, `nosniff`, sandbox CSP, `private, no-store` | `convex/http.test.ts`, `convex/rules/attachmentResponse.test.ts`                    |
| `mail.listFolder`, `mail.getThread` (Convex)                                                   | query        | `allowedQuery`, page limit. `getThread` returns no file URL. A large body loads from `/body`                                             | `convex/mail.test.ts`                                                               |
| `mail.markThreadRead`, `mail.archiveThread`, `mail.trashThread`, `mail.restoreThread` (Convex) | mutation     | `allowedMutation`                                                                                                                        | `convex/mail.test.ts`                                                               |
| `/mail/$folder/$threadId`                                                                      | GET          | Guarded route under `/_authed`. The URL holds no subject and no address                                                                  | `src/router.test.tsx`                                                               |
| `/sample/mail/$folder/$threadId`                                                               | GET          | Public page with fixed sample data only. It calls no Convex function. `noindex`                                                          | `src/routes/sample.mail.$folder.{-$threadId}.tsx`                                   |
| `/healthz`                                                                                     | GET          | Public. It returns the environment name and the commit only                                                                              | `server/routes/healthz.ts`                                                          |

The template has no branded ids and no table owner map yet. A project that adds them lists them here and in the rows they support.

## Keep this file true

1. Review this file each quarter.
2. When a change adds an endpoint, an HTTP route, an auth route or an external service, update the rows it touches in the same pull request.
3. When a follow-up issue closes, set its rows to `met` and name the proof.

## V1 Encoding and Sanitization

| ID     | Requirement                                                | Status         | Control or reason                                                                                                                               | Proof                                                                            |
| ------ | ---------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| V1.2.1 | Encode HTTP, HTML and XML output for its context.          | met            | React escapes text. Received mail HTML goes through DOMPurify, then into an iframe with `sandbox` (no scripts, no same origin) and a strict CSP | `src/features/mail/sanitizeHtml.test.ts`, `src/features/mail/HtmlFrame.test.tsx` |
| V1.2.2 | Encode untrusted data in dynamically built URLs.           | met            | The sanitizer keeps only `https`, `http`, `mailto` and `tel` links. It drops relative, fragment, `data` and `javascript` links                  | `src/features/mail/sanitizeHtml.ts`, `src/features/mail/sanitizeHtml.test.ts`    |
| V1.2.3 | Encode data when you build JavaScript or JSON.             | not applicable | The app builds no JavaScript and no JSON text from untrusted data. It only calls `JSON.stringify` on its own objects                            | -                                                                                |
| V1.2.4 | Use parameterized queries for database access.             | not applicable | Convex has no SQL. The code reads data through typed `withIndex` queries                                                                        | -                                                                                |
| V1.2.5 | Prevent OS command injection.                              | not applicable | The app code runs no operating system command                                                                                                   | -                                                                                |
| V1.3.1 | Sanitize HTML from rich text editors with a known library. | met            | The app has no rich text editor. Received mail HTML goes through DOMPurify with an allowlist of tags and attributes                             | `src/features/mail/sanitizeHtml.ts`, `src/features/mail/sanitizeHtml.test.ts`    |
| V1.3.2 | Do not use `eval()` or other dynamic code execution.       | met            | The CSP sets `script-src 'self'`, so the browser runs no `eval`. Semgrep scans the code in CI                                                   | `server/headers.ts`, `tests/serverHeaders.test.ts`, `.github/workflows/ci.yml`   |
| V1.5.1 | Configure XML parsers without external entities.           | not applicable | The template parses no XML. A project that parses XML sets this row to `to fill`                                                                | -                                                                                |

## V2 Validation and Business Logic

| ID     | Requirement                                         | Status | Control or reason                                                                                                                                                                                                                                                                                                                                         | Proof                                                                                                                                                                                |
| ------ | --------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V2.1.1 | Document input validation rules for each data item. | met    | `docs/mail-data-model.md` lists the limit of each data item. `convex/lib/mailLimits.ts` holds the values. ADR 0029 lists the checks of the webhook. ADR 0033 lists each rule of a sent mail: recipients, subject, body, files, send key and limits                                                                                                        | `docs/mail-data-model.md`, `convex/lib/mailLimits.test.ts`, `docs/adr/0029-resend-inbound-webhook.md`, `docs/adr/0033-compose-and-send.md`                                           |
| V2.2.1 | Validate input against business expectations.       | met    | Branded types and the limits check each value. Zod schemas check each webhook and Resend field. A write over a limit stores nothing. `compose.send` checks each address, at least one recipient, 50 for each field, subject and body size, 20 files and 20 MiB in total, and the send limits                                                              | `convex/lib/brand.test.ts`, `convex/lib/mailLimits.test.ts`, `convex/ingest.test.ts`, `convex/rules/resendPayload.test.ts`, `convex/rules/compose.test.ts`, `convex/compose.test.ts` |
| V2.2.2 | Validate input at a trusted service layer.          | met    | The Convex write modules and the webhook check each input on the server. The browser is not trusted. `compose.send` checks each value again. The sender, the threading headers and the file sizes come from the server, not from the form                                                                                                                 | `convex/ingest.test.ts`, `convex/schema.test.ts`, `convex/inbound.test.ts`, `convex/compose.test.ts`                                                                                 |
| V2.3.1 | Process flow steps in order, without skips.         | met    | Better Auth checks the OAuth `state`. The webhook checks size, then signature, then payload, then the replay guard. A failed step stops the request. The send flow lands in #12. A send goes `queued`, then `sent`, then a delivery event. The deliver action sends only a `queued` message without a Resend id. A late event never moves the status back | `convex/inbound.ts`, `convex/inbound.test.ts`, `convex/delivery.ts`, `convex/rules/delivery.ts`                                                                                      |

## V3 Web Frontend Security

| ID     | Requirement                                                                  | Status         | Control or reason                                                                                                                                         | Proof                                                                    |
| ------ | ---------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| V3.2.1 | Stop browsers rendering responses in the wrong context.                      | met            | `X-Content-Type-Options: nosniff` on every response                                                                                                       | `server/headers.ts`, `tests/serverHeaders.test.ts`                       |
| V3.2.2 | Render text as text, not as HTML.                                            | met            | React renders subject, sender and plain text bodies as text. A test puts markup in a text body and finds no element                                       | `src/features/mail/MessageBody.test.tsx`                                 |
| V3.3.1 | Set `Secure` on cookies and use a `__Secure-` or `__Host-` prefix.           | met            | Better Auth cookies use the `__Host-mail.` prefix with `Secure`, `HttpOnly`, `SameSite=Lax` and `Path=/`                                                  | `convex/lib/authOptions.ts`, `convex/lib/authOptions.test.ts`            |
| V3.4.1 | Send HSTS on all responses, max-age at least one year.                       | met            | `Strict-Transport-Security` with `max-age` of two years on every response                                                                                 | `server/headers.ts`, `tests/serverHeaders.test.ts`                       |
| V3.4.2 | Use a fixed CORS origin or an allowlist.                                     | met            | The server sends no `Access-Control-Allow-Origin` header and sets `Cross-Origin-Resource-Policy: same-origin`                                             | `server/headers.ts`, `tests/serverHeaders.test.ts`                       |
| V3.5.1 | Without CORS preflight, stop cross-origin use of sensitive functions (CSRF). | met            | A request middleware refuses each POST, PUT, PATCH and DELETE whose `Origin` is not the site origin. Better Auth checks `Origin` against `trustedOrigins` | `src/global/origin.ts`, `src/global/origin.test.ts`, `e2e/smoke.spec.ts` |
| V3.5.2 | If you rely on CORS preflight, make sure a simple request cannot skip it.    | not applicable | The app does not rely on a CORS preflight. It checks `Origin` on each state-changing request (V3.5.1)                                                     | -                                                                        |
| V3.5.3 | Use POST, PUT, PATCH or DELETE for sensitive functions.                      | met            | Sign-in starts with POST. Each server function that changes state uses POST and the auth middleware                                                       | `src/global/authClient.ts`, `tests/routeAuthz.test.ts`                   |

## V4 API and Web Service

| ID     | Requirement                                                 | Status | Control or reason                                               | Proof                                              |
| ------ | ----------------------------------------------------------- | ------ | --------------------------------------------------------------- | -------------------------------------------------- |
| V4.1.1 | Send a `Content-Type` with a charset that matches the body. | met    | Nitro sets a `Content-Type` with `charset=utf-8` for text types | `vite.config.ts`, `e2e/smoke.spec.ts`              |
| V4.4.1 | Use WSS for all WebSocket connections.                      | met    | The CSP `connect-src` allows `wss://` only for the Convex host  | `server/headers.ts`, `tests/serverHeaders.test.ts` |

## V5 File Handling

| ID     | Requirement                                              | Status | Control or reason                                                                                                                                                                                                                                                         | Proof                                                                                                   |
| ------ | -------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| V5.2.1 | Accept only files of a size the app can process.         | met    | The app takes files only from Resend. It refuses a webhook body over 256 KiB and an attachment over 20 MiB, and stops a download at the limit. Outgoing uploads: the server reads each size from file storage and refuses more than 20 MiB in total or more than 20 files | `convex/lib/resendApi.test.ts`, `convex/inbound.test.ts`, `convex/compose.ts`, `convex/compose.test.ts` |
| V5.2.2 | Check that the extension matches the content type.       | met    | The send keeps the stored type only when it matches the extension. Otherwise it sends `application/octet-stream`                                                                                                                                                          | `convex/rules/uploadType.ts`, `convex/rules/uploadType.test.ts`                                         |
| V5.3.1 | Do not execute uploaded files as server code.            | met    | Uploads stay in Convex file storage. The app only sends them to Resend as Base64 attachments. No server runs them                                                                                                                                                         | `convex/delivery.ts`, `convex/compose.test.ts`                                                          |
| V5.3.2 | Build file paths from trusted data, not user file names. | met    | Nitro serves static files only from `.output/public` and refuses a path outside it                                                                                                                                                                                        | `vite.config.ts`, `e2e/smoke.spec.ts`                                                                   |

## V6 Authentication

| ID     | Requirement                                                  | Status         | Control or reason                                                                                                                                                                | Proof                                                                                       |
| ------ | ------------------------------------------------------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| V6.1.1 | Document rate limits and anti-automation for authentication. | met            | ADR 0028 documents the limits: 5 sign-in attempts each minute on `/sign-in/*` and `/callback/*`, 100 requests in 10 seconds on other auth paths, one shared bucket for each path | `docs/adr/0028-google-sign-in-one-account.md`, `convex/rules/authRateLimit.ts`              |
| V6.2.1 | Passwords have at least 8 characters.                        | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.2.2 | Users can change their password.                             | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.2.3 | Password change asks for the current and new password.       | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.2.4 | Check new passwords against the top 3000 passwords.          | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.2.5 | Allow passwords of any composition.                          | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.2.6 | Mask password fields with `type=password`.                   | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.2.7 | Allow paste and password managers.                           | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.2.8 | Verify the password exactly as entered.                      | not applicable | The app has no password. Google is the only sign-in method (ADR 0028)                                                                                                            | -                                                                                           |
| V6.3.1 | Stop credential stuffing and brute force.                    | met            | The sign-in path allows 5 attempts each minute in an atomic Convex counter. The client address does not change the bucket                                                        | `convex/authRateLimit.ts`, `convex/authRateLimit.test.ts`, `convex/lib/authOptions.test.ts` |
| V6.3.2 | Remove or disable default accounts.                          | met            | No default account exists. Email and password sign-in is off. Only the allowed account can sign in. The fake login of ADR 0034 cannot load outside a local or CI backend         | `convex/lib/authOptions.ts`, `convex/rules/signIn.test.ts`                                  |
| V6.4.1 | Generate initial codes randomly and expire them.             | not applicable | The app issues no initial code or password. Google handles the account                                                                                                           | -                                                                                           |
| V6.4.2 | Do not use password hints or secret questions.               | not applicable | The app has no password hint and no secret question                                                                                                                              | -                                                                                           |

## V7 Session Management

| ID     | Requirement                                                 | Status | Control or reason                                                                                                      | Proof                                                          |
| ------ | ----------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| V7.2.1 | Verify session tokens in a trusted backend.                 | met    | Better Auth checks the session in Convex. Convex checks the JWT, then each guarded function checks the allowed address | `convex/lib/functions.ts`, `convex/hello.test.ts`              |
| V7.2.2 | Use dynamic session tokens, not static secrets.             | met    | Better Auth makes a random session token for each sign-in                                                              | `convex/lib/authOptions.test.ts`                               |
| V7.2.3 | Make reference session tokens unique and random (128 bits). | met    | Better Auth makes a random session token of 32 characters for each session                                             | `convex/lib/authOptions.ts`                                    |
| V7.2.4 | Issue a new session token at each authentication.           | met    | Each Google sign-in makes a new session and a new cookie                                                               | `convex/lib/authOptions.test.ts`                               |
| V7.4.1 | After logout or expiry, refuse the session.                 | met    | Better Auth refuses an expired session. The session lasts 7 days and renews each day on use                            | `convex/lib/authOptions.test.ts`                               |
| V7.4.2 | End all sessions when an account is disabled or deleted.    | met    | Each function checks the session email against `ALLOWED_EMAIL`. A removed or changed address stops all access at once  | `convex/lib/allowedAccount.test.ts`, `convex/lib/functions.ts` |

## V8 Authorization

| ID     | Requirement                                                  | Status | Control or reason                                                                                                                                                                                                                                            | Proof                                                                                                                                                          |
| ------ | ------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V8.1.1 | Document function-level and data-level access rules.         | met    | ADR 0006 and ADR 0028 state the rule. `PUBLIC_FUNCTIONS`, `PUBLIC_HTTP_ROUTES`, `PUBLIC_ROUTES` and `PUBLIC_SERVER_FUNCTIONS` list each public entry                                                                                                         | `docs/adr/0006-convex-authorization-builders.md`, `docs/adr/0028-google-sign-in-one-account.md`, `convex/lib/publicAllowlist.ts`, `src/global/publicRoutes.ts` |
| V8.2.1 | Restrict functions to users with explicit permission.        | met    | Each Convex function uses a builder. `authedQuery` and `authedMutation` need the allowed, verified address. Two tests fail on an entry without a guard. `/attachment` and `/body` check the session, the allowed account and `emailVerified` on each request | `convex/authzCoverage.test.ts`, `convex/http.test.ts`, `convex/mail.test.ts`                                                                                   |
| V8.2.2 | Restrict data to users with permission for that item (IDOR). | met    | One allowed account owns all data. The app has no per-user record id. Each function checks that account                                                                                                                                                      | `convex/authzCoverage.test.ts`, `convex/lib/allowedAccount.test.ts`                                                                                            |
| V8.3.1 | Enforce authorization in a trusted service layer.            | met    | The builders check the identity and the allowed address in the Convex function. The `_authed` route guard is a second layer                                                                                                                                  | `convex/lib/functions.ts`, `src/routes/_authed.tsx`, `convex/authzCoverage.test.ts`                                                                            |

## V9 Self-contained Tokens

| ID     | Requirement                                            | Status | Control or reason                                                                                                                                | Proof                                                     |
| ------ | ------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| V9.1.1 | Validate self-contained token signatures before use.   | met    | Convex checks the signature of the JWT with the key set of the Better Auth provider. This is a platform control. The repo only sets the provider | `convex/auth.config.ts`                                   |
| V9.1.2 | Allow only listed algorithms for tokens.               | met    | Convex accepts only the algorithms of the configured provider. This is a platform control                                                        | `convex/auth.config.ts`                                   |
| V9.1.3 | Take token keys only from trusted, configured sources. | met    | The key source is the provider in the auth config, not a value from the token                                                                    | `convex/auth.config.ts`                                   |
| V9.2.1 | Accept a token only inside its validity time.          | met    | Convex checks `exp` and `nbf` of the JWT. The session lasts 7 days                                                                               | `convex/auth.config.ts`, `convex/lib/authOptions.test.ts` |

## V10 OAuth and OIDC

| ID      | Requirement                                           | Status         | Control or reason                                                                                        | Proof |
| ------- | ----------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------- | ----- |
| V10.4.1 | AS: match redirect URIs exactly against an allowlist. | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.2 | AS: use each authorization code once.                 | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.3 | AS: make authorization codes short-lived.             | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.4 | AS: allow each client only the grants it needs.       | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.5 | AS: stop refresh token replay for public clients.     | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |

## V11 Cryptography

| ID      | Requirement                                           | Status         | Control or reason                                                                                         | Proof                                                                 |
| ------- | ----------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| V11.3.1 | Do not use ECB or weak padding.                       | not applicable | The app code encrypts no data. Convex encrypts at rest. SOPS uses age                                     | -                                                                     |
| V11.3.2 | Use only approved ciphers and modes, such as AES-GCM. | not applicable | The app code uses no cipher. The libraries and the platform choose the modes                              | -                                                                     |
| V11.4.1 | Use only approved hash functions.                     | met            | The webhook signature uses HMAC-SHA256 through Web Crypto. Better Auth and Convex choose their own hashes | `convex/rules/svixSignature.ts`, `convex/rules/svixSignature.test.ts` |

## V12 Secure Communication

| ID      | Requirement                                               | Status | Control or reason                                                                                                                                                                           | Proof                                              |
| ------- | --------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| V12.1.1 | Enable only TLS 1.2 and 1.3.                              | met    | Traefik on Dokploy ends TLS. The `TLS` check of `pnpm run smoke:check` fails when TLS 1.0 or 1.1 connects or TLS 1.2 does not connect                                                       | `scripts/smoke-check.test.ts`                      |
| V12.2.1 | Use TLS for all external HTTP services, with no fallback. | met    | `convexHost` accepts `https` URLs only. The CSP allows no `http` host                                                                                                                       | `server/headers.ts`, `tests/serverHeaders.test.ts` |
| V12.2.2 | Use publicly trusted certificates.                        | met    | Traefik gets a Let's Encrypt certificate. The `TLS` check of `pnpm run smoke:check` fails when the Node CA store does not trust it or when it expires within `--min-cert-days` (default 14) | `scripts/smoke-check.test.ts`                      |

## V13 Configuration

| ID      | Requirement                                         | Status | Control or reason                                                       | Proof                                                      |
| ------- | --------------------------------------------------- | ------ | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| V13.4.1 | Deploy without `.git` or other source control data. | met    | `.dockerignore` removes `.git`. The runtime image copies only `.output` | `.dockerignore`, `Dockerfile`, `tests/dockerImage.test.ts` |

## V14 Data Protection

| ID      | Requirement                                            | Status | Control or reason                                                                                                                                                                                                  | Proof                                                                                                            |
| ------- | ------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| V14.2.1 | Keep sensitive data out of URLs and query strings.     | met    | A mail URL holds the folder and the thread key (the root `Message-ID`). It holds no subject and no address. `Referrer-Policy` sends only the origin to another site. The sanitizer adds `noreferrer` to mail links | `src/routes/_authed/mail.$folder.{-$threadId}.tsx`, `convex/lib/threadId.test.ts`, `tests/serverHeaders.test.ts` |
| V14.3.1 | Clear authenticated data from the client after logout. | met    | The mail layout has a Sign out button. It posts to `/api/auth/sign-out` through the app proxy, then loads `/sign-in`. The page load drops the Convex client and its query cache                                    | `src/global/authClient.test.ts`, `src/features/mail/SignOutButton.test.tsx`, `e2e/mail.spec.ts`                  |

## V15 Secure Coding and Architecture

| ID      | Requirement                                                 | Status | Control or reason                                                                                                                                             | Proof                                                |
| ------- | ----------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| V15.1.1 | Document remediation time frames for vulnerable components. | met    | `docs/audits.md` sets fix times for vulnerable components. Dependabot opens the updates                                                                       | `docs/audits.md`, `.github/dependabot.yml`           |
| V15.2.1 | Keep components inside the remediation time frames.         | met    | `pnpm audit --audit-level=high` runs in CI. Dependabot opens update pull requests                                                                             | `.github/workflows/ci.yml`, `.github/dependabot.yml` |
| V15.3.1 | Return only the needed fields of a data object.             | met    | `mail.listFolder` returns the list without `bodyText`, `bodyHtml` and `bcc`. `mail.getThread` and `/attachment` do not return the storage id of an attachment | `convex/mail.ts`, `convex/mail.test.ts`              |
