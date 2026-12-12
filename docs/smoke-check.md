# Smoke check of a deployed environment

The script `scripts/smoke-check-cli.ts` checks a deployed environment from outside. It sends only read requests and one unsigned webhook request. The server refuses the unsigned request. The script writes no data. It needs no account and no key.

## Run

1. Find the web URL: `https://staging.mail.gggfox.com` or `https://mail.gggfox.com`.
2. Find the Convex site URL of the deployment. It ends with `.convex.site`.
3. Run `pnpm run smoke:check -- --env staging --web <web-url> --site <site-url>`.
4. Add `--ingest-off` when the flag `mail.ingest` is off on purpose.

The script prints `pass` or `fail` for each check. It exits with code 1 when a check fails.

## Checks

| Check        | Request                           | Pass when                                                       |
| ------------ | --------------------------------- | --------------------------------------------------------------- |
| `HEALTH`     | `GET /healthz` on the web URL     | Status 200, `status` is `ok`, `env` equals `--env`.             |
| `SIGN_IN`    | `GET /sign-in`                    | Status 200, a Content-Security-Policy with no `unsafe-` source. |
| `WEBHOOK`    | Unsigned `POST /resend/webhook`   | Status 401. Status 503 passes only with `--ingest-off`.         |
| `ATTACHMENT` | `GET /attachment` with no session | Status 401.                                                     |

## Read the webhook result

| Status | Meaning                                                                               |
| ------ | ------------------------------------------------------------------------------------- |
| 401    | The webhook secret is set and the ingest flag is on. Resend signed requests can pass. |
| 503    | The flag `mail.ingest` is off. Set `FLAG_SET_MAIL_INGEST` or remove the kill switch.  |
| 500    | The Convex environment has no `RESEND_WEBHOOK_SECRET`.                                |
| Other  | The route is not the webhook route. Check the Convex deployment.                      |

Run the script after each deploy and before the first mail test.
