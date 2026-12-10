# ASVS 5.0.0 level 1 map

This file maps each level 1 requirement of the OWASP Application Security Verification Standard (ASVS) 5.0.0 to a control in this repository. Each project that starts from the template fills it.

> **Limits.** This is a checklist for the team. It is not a certification. A self-assessment is not proof for a client. It is not legal advice.

Fill mode: template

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

| Control                          | File                                                         | Test                                                   |
| -------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------ |
| Secret scan                      | `.gitleaks.toml`, `.github/workflows/ci.yml`                 | CI job `Secret scan`                                   |
| Code scan                        | `.github/workflows/ci.yml`                                   | CI job `Code scan`                                     |
| Typed environment                | `convex/lib/env.ts`, `server/config.ts`, `src/global/env.ts` | `convex/lib/env.test.ts`, `tests/serverConfig.test.ts` |
| Feature flags with a kill switch | `convex/lib/flags.ts`                                        | `convex/lib/flags.test.ts`                             |
| Wide events with a scrubber      | `convex/lib/wideEvent.ts`                                    | `convex/lib/wideEvent.test.ts`                         |
| Protected paths                  | `.github/CODEOWNERS`                                         | `tests/workflows.test.ts`                              |
| Required checks                  | `.github/rulesets/require-pr.json`                           | `tests/workflows.test.ts`                              |

The template has no branded ids and no table owner map yet. A project that adds them lists them here and in the rows they support.

## Keep this file true

1. Review this file each quarter.
2. When a change adds an endpoint, an HTTP route, an auth route or an external service, update the rows it touches in the same pull request.
3. When a follow-up issue closes, set its rows to `met` and name the proof.

## V1 Encoding and Sanitization

| ID     | Requirement                                                | Status         | Control or reason                                                                             | Proof                                                                          |
| ------ | ---------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| V1.2.1 | Encode HTTP, HTML and XML output for its context.          | to fill        | to fill                                                                                       | -                                                                              |
| V1.2.2 | Encode untrusted data in dynamically built URLs.           | to fill        | to fill                                                                                       | -                                                                              |
| V1.2.3 | Encode data when you build JavaScript or JSON.             | to fill        | to fill                                                                                       | -                                                                              |
| V1.2.4 | Use parameterized queries for database access.             | to fill        | to fill                                                                                       | -                                                                              |
| V1.2.5 | Prevent OS command injection.                              | to fill        | to fill                                                                                       | -                                                                              |
| V1.3.1 | Sanitize HTML from rich text editors with a known library. | to fill        | to fill                                                                                       | -                                                                              |
| V1.3.2 | Do not use `eval()` or other dynamic code execution.       | met            | The CSP sets `script-src 'self'`, so the browser runs no `eval`. Semgrep scans the code in CI | `server/headers.ts`, `tests/serverHeaders.test.ts`, `.github/workflows/ci.yml` |
| V1.5.1 | Configure XML parsers without external entities.           | not applicable | The template parses no XML. A project that parses XML sets this row to `to fill`              | -                                                                              |

## V2 Validation and Business Logic

| ID     | Requirement                                         | Status  | Control or reason | Proof |
| ------ | --------------------------------------------------- | ------- | ----------------- | ----- |
| V2.1.1 | Document input validation rules for each data item. | to fill | to fill           | -     |
| V2.2.1 | Validate input against business expectations.       | to fill | to fill           | -     |
| V2.2.2 | Validate input at a trusted service layer.          | to fill | to fill           | -     |
| V2.3.1 | Process flow steps in order, without skips.         | to fill | to fill           | -     |

## V3 Web Frontend Security

| ID     | Requirement                                                                  | Status  | Control or reason                                                                                             | Proof                                              |
| ------ | ---------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| V3.2.1 | Stop browsers rendering responses in the wrong context.                      | met     | `X-Content-Type-Options: nosniff` on every response                                                           | `server/headers.ts`, `tests/serverHeaders.test.ts` |
| V3.2.2 | Render text as text, not as HTML.                                            | to fill | to fill                                                                                                       | -                                                  |
| V3.3.1 | Set `Secure` on cookies and use a `__Secure-` or `__Host-` prefix.           | to fill | to fill                                                                                                       | -                                                  |
| V3.4.1 | Send HSTS on all responses, max-age at least one year.                       | met     | `Strict-Transport-Security` with `max-age` of two years on every response                                     | `server/headers.ts`, `tests/serverHeaders.test.ts` |
| V3.4.2 | Use a fixed CORS origin or an allowlist.                                     | met     | The server sends no `Access-Control-Allow-Origin` header and sets `Cross-Origin-Resource-Policy: same-origin` | `server/headers.ts`, `tests/serverHeaders.test.ts` |
| V3.5.1 | Without CORS preflight, stop cross-origin use of sensitive functions (CSRF). | to fill | to fill                                                                                                       | -                                                  |
| V3.5.2 | If you rely on CORS preflight, make sure a simple request cannot skip it.    | to fill | to fill                                                                                                       | -                                                  |
| V3.5.3 | Use POST, PUT, PATCH or DELETE for sensitive functions.                      | to fill | to fill                                                                                                       | -                                                  |

## V4 API and Web Service

| ID     | Requirement                                                 | Status | Control or reason                                                           | Proof                                              |
| ------ | ----------------------------------------------------------- | ------ | --------------------------------------------------------------------------- | -------------------------------------------------- |
| V4.1.1 | Send a `Content-Type` with a charset that matches the body. | met    | The static server sets a `Content-Type` with `charset=utf-8` for text types | `server/handler.ts`, `tests/serverHandler.test.ts` |
| V4.4.1 | Use WSS for all WebSocket connections.                      | met    | The CSP `connect-src` allows `wss://` only for the Convex host              | `server/headers.ts`, `tests/serverHeaders.test.ts` |

## V5 File Handling

| ID     | Requirement                                              | Status         | Control or reason                                                                             | Proof                                              |
| ------ | -------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| V5.2.1 | Accept only files of a size the app can process.         | not applicable | The template has no file upload. A project that adds uploads sets this row to `to fill`       | -                                                  |
| V5.2.2 | Check that the extension matches the content type.       | not applicable | The template has no file upload. A project that adds uploads sets this row to `to fill`       | -                                                  |
| V5.3.1 | Do not execute uploaded files as server code.            | not applicable | The template has no file upload. A project that adds uploads sets this row to `to fill`       | -                                                  |
| V5.3.2 | Build file paths from trusted data, not user file names. | met            | The static server builds file paths from the request path and refuses a path outside the root | `server/handler.ts`, `tests/serverHandler.test.ts` |

## V6 Authentication

| ID     | Requirement                                                  | Status  | Control or reason | Proof |
| ------ | ------------------------------------------------------------ | ------- | ----------------- | ----- |
| V6.1.1 | Document rate limits and anti-automation for authentication. | to fill | to fill           | -     |
| V6.2.1 | Passwords have at least 8 characters.                        | to fill | to fill           | -     |
| V6.2.2 | Users can change their password.                             | to fill | to fill           | -     |
| V6.2.3 | Password change asks for the current and new password.       | to fill | to fill           | -     |
| V6.2.4 | Check new passwords against the top 3000 passwords.          | to fill | to fill           | -     |
| V6.2.5 | Allow passwords of any composition.                          | to fill | to fill           | -     |
| V6.2.6 | Mask password fields with `type=password`.                   | to fill | to fill           | -     |
| V6.2.7 | Allow paste and password managers.                           | to fill | to fill           | -     |
| V6.2.8 | Verify the password exactly as entered.                      | to fill | to fill           | -     |
| V6.3.1 | Stop credential stuffing and brute force.                    | to fill | to fill           | -     |
| V6.3.2 | Remove or disable default accounts.                          | to fill | to fill           | -     |
| V6.4.1 | Generate initial codes randomly and expire them.             | to fill | to fill           | -     |
| V6.4.2 | Do not use password hints or secret questions.               | to fill | to fill           | -     |

## V7 Session Management

| ID     | Requirement                                                 | Status  | Control or reason | Proof |
| ------ | ----------------------------------------------------------- | ------- | ----------------- | ----- |
| V7.2.1 | Verify session tokens in a trusted backend.                 | to fill | to fill           | -     |
| V7.2.2 | Use dynamic session tokens, not static secrets.             | to fill | to fill           | -     |
| V7.2.3 | Make reference session tokens unique and random (128 bits). | to fill | to fill           | -     |
| V7.2.4 | Issue a new session token at each authentication.           | to fill | to fill           | -     |
| V7.4.1 | After logout or expiry, refuse the session.                 | to fill | to fill           | -     |
| V7.4.2 | End all sessions when an account is disabled or deleted.    | to fill | to fill           | -     |

## V8 Authorization

| ID     | Requirement                                                  | Status  | Control or reason                                                                                                                           | Proof                                                                             |
| ------ | ------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| V8.1.1 | Document function-level and data-level access rules.         | met     | ADR 0006 states the rule. `PUBLIC_FUNCTIONS` lists each public function                                                                     | `docs/adr/0006-convex-authorization-builders.md`, `convex/lib/publicAllowlist.ts` |
| V8.2.1 | Restrict functions to users with explicit permission.        | met     | Each Convex function uses `publicQuery`, `publicMutation`, `authedQuery` or `authedMutation`. A test and a lint rule block the raw builders | `convex/lib/functions.ts`, `tests/convexAuthz.test.ts`                            |
| V8.2.2 | Restrict data to users with permission for that item (IDOR). | to fill | to fill                                                                                                                                     | -                                                                                 |
| V8.3.1 | Enforce authorization in a trusted service layer.            | met     | The builders check the identity in the Convex function, not in the UI                                                                       | `convex/lib/functions.ts`, `tests/convexAuthz.test.ts`                            |

## V9 Self-contained Tokens

| ID     | Requirement                                            | Status  | Control or reason | Proof |
| ------ | ------------------------------------------------------ | ------- | ----------------- | ----- |
| V9.1.1 | Validate self-contained token signatures before use.   | to fill | to fill           | -     |
| V9.1.2 | Allow only listed algorithms for tokens.               | to fill | to fill           | -     |
| V9.1.3 | Take token keys only from trusted, configured sources. | to fill | to fill           | -     |
| V9.2.1 | Accept a token only inside its validity time.          | to fill | to fill           | -     |

## V10 OAuth and OIDC

| ID      | Requirement                                           | Status         | Control or reason                                                                                        | Proof |
| ------- | ----------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------- | ----- |
| V10.4.1 | AS: match redirect URIs exactly against an allowlist. | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.2 | AS: use each authorization code once.                 | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.3 | AS: make authorization codes short-lived.             | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.4 | AS: allow each client only the grants it needs.       | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |
| V10.4.5 | AS: stop refresh token replay for public clients.     | not applicable | The template is not an OAuth authorization server. A project that becomes one sets this row to `to fill` | -     |

## V11 Cryptography

| ID      | Requirement                                           | Status  | Control or reason | Proof |
| ------- | ----------------------------------------------------- | ------- | ----------------- | ----- |
| V11.3.1 | Do not use ECB or weak padding.                       | to fill | to fill           | -     |
| V11.3.2 | Use only approved ciphers and modes, such as AES-GCM. | to fill | to fill           | -     |
| V11.4.1 | Use only approved hash functions.                     | to fill | to fill           | -     |

## V12 Secure Communication

| ID      | Requirement                                               | Status  | Control or reason                                                     | Proof                                              |
| ------- | --------------------------------------------------------- | ------- | --------------------------------------------------------------------- | -------------------------------------------------- |
| V12.1.1 | Enable only TLS 1.2 and 1.3.                              | to fill | to fill                                                               | -                                                  |
| V12.2.1 | Use TLS for all external HTTP services, with no fallback. | met     | `convexHost` accepts `https` URLs only. The CSP allows no `http` host | `server/headers.ts`, `tests/serverHeaders.test.ts` |
| V12.2.2 | Use publicly trusted certificates.                        | to fill | to fill                                                               | -                                                  |

## V13 Configuration

| ID      | Requirement                                         | Status  | Control or reason | Proof |
| ------- | --------------------------------------------------- | ------- | ----------------- | ----- |
| V13.4.1 | Deploy without `.git` or other source control data. | to fill | to fill           | -     |

## V14 Data Protection

| ID      | Requirement                                            | Status  | Control or reason | Proof |
| ------- | ------------------------------------------------------ | ------- | ----------------- | ----- |
| V14.2.1 | Keep sensitive data out of URLs and query strings.     | to fill | to fill           | -     |
| V14.3.1 | Clear authenticated data from the client after logout. | to fill | to fill           | -     |

## V15 Secure Coding and Architecture

| ID      | Requirement                                                 | Status  | Control or reason                                                                 | Proof                                                |
| ------- | ----------------------------------------------------------- | ------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| V15.1.1 | Document remediation time frames for vulnerable components. | to fill | to fill                                                                           | -                                                    |
| V15.2.1 | Keep components inside the remediation time frames.         | met     | `pnpm audit --audit-level=high` runs in CI. Dependabot opens update pull requests | `.github/workflows/ci.yml`, `.github/dependabot.yml` |
| V15.3.1 | Return only the needed fields of a data object.             | to fill | to fill                                                                           | -                                                    |
