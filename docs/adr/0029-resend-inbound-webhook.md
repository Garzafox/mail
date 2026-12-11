# 0029. Resend inbound webhook: verify, claim, fetch, copy

Status: accepted
Date: 2026-12-11

## Context

Resend receives mail for the domain and sends a POST to the app for each event. The route is public and takes untrusted input. The webhook carries metadata only. The body, the headers and the attachments come from the Resend receiving API. An attachment link lives for 1 hour. Issue #10 asks for a route that verifies each request, does each action once, and copies each mail into Convex.

## Facts from the Resend docs (2026-12-11)

| Topic           | Fact                                                                                                                                         | Source                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Quota           | Each received mail counts as 1 mail against the daily and monthly quota. The free plan has 100 each day (UTC day) and 3,000 each month.      | `resend.com/docs/knowledge-base/account-quotas-and-limits` |
| Retention       | Resend keeps email data for 30 days on all plans except Enterprise.                                                                          | same page, "Data Retention"                                |
| Retry policy    | Resend retries a webhook without a 2xx answer after 5 s, 5 min, 30 min, 2 h, 5 h, 10 h and 10 h. The last try is about 28 h after the first. | `resend.com/docs/webhooks/retries-and-replays`             |
| Size limit      | The docs state 40 MB for a mail, attachments included, after Base64. The receiving pages state no separate inbound limit.                    | `resend.com/docs/dashboard/emails/attachments`             |
| Attachment link | `download_url` is valid for 1 hour. A new call to the attachments API gives a new link.                                                      | `resend.com/docs/dashboard/receiving/attachments`          |
| Signature       | Svix headers `svix-id`, `svix-timestamp`, `svix-signature`. Verify the raw body. Resend states no time tolerance.                            | `resend.com/docs/webhooks/verify-webhooks-requests`        |

A 40 MB mail after Base64 holds at most about 30 MB of files. The attachment limit of 20 MiB for each file stays below that, so `attachmentBytes` does not change. The live check of these facts needs the Resend account (owner issue #18).

## Decision

1. The route is `POST /resend/webhook` on the Convex HTTP host. `PUBLIC_HTTP_ROUTES` in `convex/lib/publicAllowlist.ts` lists it. A test fails when the router serves a path that is not in the list.
2. The handler checks in this order. It stops at the first failure.
   1. Config: no valid `RESEND_WEBHOOK_SECRET` gives 500.
   2. Kill switch: the flag `mail.ingest` off gives 503.
   3. Size: a body over 256 KiB gives 413. The handler checks `Content-Length` first and the real length after.
   4. Signature: a missing header, a timestamp more than 5 minutes from now (in each direction), or no matching `v1` signature gives a generic 401.
   5. Payload: a body that is not UTF-8 JSON, or a `email.received` event without a valid `email_id`, gives 400.
   6. Other event types give 200 and do nothing.
   7. Replay and rate limit: `claimWebhookEvent` stores the `svix-id`. A known `svix-id` gives 200 and does nothing. More than 120 claims in the last minute give 429.
   8. A claimed event schedules `processReceivedEmail` and gives 200 at once.
3. The signature check uses Web Crypto HMAC-SHA256 in `convex/rules/svixSignature.ts`. It adds no dependency. It signs the raw bytes, not decoded text. `crypto.subtle.verify` compares the signatures in constant time. A local run of the `svix` library on the same input gave the same signature.
4. Answers that ask Resend to retry (429, 500, 503) are for states that can recover. An answer of 400 is for a signed body that can never parse. Resend still retries it, and the Resend dashboard shows it.
5. `processReceivedEmail` reads the mail from the receiving API. It parses the response with Zod, cuts each field to the limits of ADR 0027 and stores a large body in file storage. It skips an attachment over 20 MiB or after the twentieth. The wide event counts the skipped attachments. A mail without a `Message-ID` gets `<email_id>@resend.invalid`. A sender address that does not parse becomes `unknown@unknown.invalid`.
6. `copyAttachments` gets a fresh attachment list on each run, so an expired link does not stop it. It reads each file with a byte limit and stores it. On a network error or an HTTP error it runs again after 1, 2, 4 and 8 minutes. After 5 runs it marks the remaining rows `failed`.
7. A daily cron `reconcile received mail` lists the newest 100 received mails. It schedules `processReceivedEmail` for each one that has no message row. A second cron deletes old webhook log rows (ADR 0027).
8. The flag `mail.ingest` has `defaultValue: false` and a kill switch. It stops the webhook, `processReceivedEmail` and the reconcile job. A copy of attachments that already started runs to its end.
9. Each request and each job emits one wide event. The fields are ids, counts, codes and the HTTP status. A test reads all log output of a full flow and fails if it holds an address, the subject, the body or the secret.

## Consequences

The owner must set `RESEND_WEBHOOK_SECRET`, `RESEND_API_KEY` and `FLAG_SET_MAIL_INGEST=true` after owner issues #18 and #23. Until then the route answers 500 or 503 and stores nothing.

The rate limit uses the webhook log, so it adds no table. It counts only verified requests. An unsigned flood costs one HMAC for each request and writes nothing.

Spam counts toward the Resend quota before the app sees it. The app cannot stop that. Risk R1 of the plan stays open.

HTML bodies are stored as Resend sends them. The inbox view (issue #11) must sanitize HTML before it shows it.
