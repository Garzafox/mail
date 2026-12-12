# Smoke check of a deployed environment

The script `scripts/smoke-check-cli.ts` checks a deployed environment from outside. It sends only read requests, one unsigned webhook request and some TLS handshakes. The server refuses the unsigned request. The script writes no data. It needs no account and no key.

## Run

1. Find the web URL: `https://staging.mail.gggfox.com` or `https://mail.gggfox.com`.
2. Find the Convex site URL of the deployment. It ends with `.convex.site`.
3. Run `pnpm run smoke:check -- --env staging --web <web-url> --site <site-url>`.
4. Add `--ingest-off` when the flag `mail.ingest` is off on purpose.
5. Add `--min-cert-days <n>` to change the minimum certificate life. The default is 14 days.

The script prints `pass` or `fail` for each check. It exits with code 1 when a check fails.

## Checks

| Check        | Request                                        | Pass when                                                                                                                                |
| ------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `HEALTH`     | `GET /healthz` on the web URL                  | Status 200, `status` is `ok`, `env` equals `--env`.                                                                                      |
| `SIGN_IN`    | `GET /sign-in`                                 | Status 200, a Content-Security-Policy with no `unsafe-` source.                                                                          |
| `WEBHOOK`    | Unsigned `POST /resend/webhook`                | Status 401. Status 503 passes only with `--ingest-off`.                                                                                  |
| `ATTACHMENT` | `GET /attachment` with no session              | Status 401.                                                                                                                              |
| `TLS`        | Three TLS handshakes to the web host, port 443 | TLS 1.0 and 1.1 are refused. TLS 1.2 connects. The Node CA store trusts the certificate. It is valid for `--min-cert-days` days or more. |

## Read the webhook result

| Status | Meaning                                                                               |
| ------ | ------------------------------------------------------------------------------------- |
| 401    | The webhook secret is set and the ingest flag is on. Resend signed requests can pass. |
| 503    | The flag `mail.ingest` is off. Set `FLAG_SET_MAIL_INGEST` or remove the kill switch.  |
| 500    | The Convex environment has no `RESEND_WEBHOOK_SECRET`.                                |
| Other  | The route is not the webhook route. Check the Convex deployment.                      |

Run the script after each deploy and before the first mail test.

## Read the TLS result

| Detail                                  | Meaning                                                                |
| --------------------------------------- | ---------------------------------------------------------------------- |
| The server accepts TLS 1.0 or 1.1       | Check the TLS options of Traefik. Set the minimum version to TLS 1.2.  |
| The server refuses TLS 1.2              | Check the TLS options of Traefik. TLS 1.2 must stay on.                |
| The certificate is not trusted          | Check the certificate resolver of Traefik. The host needs a public CA. |
| The certificate is valid for fewer days | The renewal failed. Check the Let's Encrypt logs of Traefik.           |

A timeout, a reset or a DNS error fails the check. Only a TLS protocol alert counts as a refusal. The `TLS` check connects to the web host only. It never connects in a unit test. `scripts/smoke-check.test.ts` and `scripts/smoke-check-tls.test.ts` use fake connectors and fake sockets.
