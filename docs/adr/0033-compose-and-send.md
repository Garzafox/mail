# 0033. Compose, reply and send through Resend

Status: accepted
Date: 2026-12-11

## Context

The owner sends mail from the app as the sender address of the domain. Sending mail is a sensitive action: a bug can send mail to the wrong person, send it twice, or use all of the Resend quota. The Resend free plan sends 100 mails each day. Resend accepts an `Idempotency-Key` header that it keeps for 24 hours. The Resend account and key do not exist yet (issue #18), so the tests use a fake `fetch`.

## Decision

1. Only the allowed account can send. `compose.send`, `compose.generateUploadUrl`, `compose.replyDraft` and `compose.sendStatus` use `authedMutation` or `authedQuery`. `delivery.deliver`, `delivery.recordSendResult`, `delivery.applyDeliveryEvent` and `compose.outgoing` are internal.
2. The flag `mail.send` is off by default and has a kill switch. `compose.send` refuses a new mail while it is off. `delivery.deliver` checks it again before the network call, so a kill switch also stops a queued mail. The mail then gets the status `failed` with the code `SEND_OFF`.
3. The sender is `MAIL_FROM` from the typed env module. The caller cannot set it. `MAIL_FROM` is not `ALLOWED_EMAIL`: the allowed account is the Google sign-in, the sender address is on the own domain. Without `MAIL_FROM` the app refuses each send.
4. The server checks each value again. It does not trust the form:
   - Each address must parse. The app lowercases each address and removes repeats inside a field and across fields. An address in `To` wins over `Cc`, and `Cc` wins over `Bcc`.
   - At least one recipient. At most 50 in each field.
   - The subject has no line break and at most 998 characters. The body has at most 500,000 bytes.
   - At most 20 files and 20 MiB in total. The server reads each size from the file storage metadata, not from the form. A file name loses path and control characters.
5. A reply gets `In-Reply-To` and `References` from the parent row on the server. The client sends only the parent id. `References` is the parent chain plus the parent id. Over 50 ids, the app keeps the first id and the newest ids. The reply goes into the thread of the parent.
6. The reply draft never holds an own address. Own addresses are `MAIL_FROM` and `ALLOWED_EMAIL`. A reply goes to the sender. A reply all goes to the sender and each `To`, with each `Cc` in `Cc`. A reply to an own sent mail goes to its recipients. Bcc is never copied. The owner can change the draft before the send.
7. No double send:
   - The form makes one send key for each draft. A repeated `compose.send` with the same key returns the first message and does not count against the limits.
   - The Resend `Idempotency-Key` is `send/<message id>`. Each retry of the action uses the same key.
   - `delivery.deliver` sends only a message with the status `queued` and no Resend id.
8. Send limits use the `sendLimits` table in the same transaction as the insert: 100 sends each UTC day, 10 sends each minute and 30 upload URLs each minute. A refused send stores nothing and counts nothing.
9. Retry: a network error, a 429, a 5xx and the 409 `concurrent_idempotent_requests` retry up to 5 attempts, 30 s, 60 s, 120 s and 240 s apart. Another 4xx marks the message `failed` with the code `RESEND_HTTP_<status>`.
10. The send request carries the tag `message=<message id>`. A delivery event finds its message by the Resend id, or by this tag when the send result was lost.
11. Delivery status moves forward only: `queued`, `sent`, `delivered`, then `bounced`, `complained` or `failed`. A late event never moves it back. `email.delivery_delayed` changes nothing. If the event carries a `message_id` that differs from the stored one, the app stores the new one so that replies still find the thread.
12. The Resend webhook route (`convex/inbound.ts`) gives each of the five delivery event types to `delivery.applyDeliveryEvent` after its signature check and its replay guard. The event finds the message by the Resend id, or by the `message` tag when the send result was lost. The flag `mail.ingest` must be on, because it guards the webhook route.
13. Each send makes one wide event in `compose:send` and one in `delivery:deliver`. They hold counts, flags, codes and ids. They never hold an address, a subject or a body. A test checks this.
14. The compose form is plain HTML with a React Aria `TagGroup` for the recipients. The form uploads each file at once and keeps the storage id. The route `/compose` takes `reply=<message id>&mode=reply|replyAll`.

## Consequences

1. The owner must set `MAIL_FROM`, `RESEND_API_KEY` and `FLAG_SET_MAIL_SEND=true` after issue #18, and turn on the delivery events in Resend.
2. A file that the owner uploads and does not send stays in storage. Issue #41 adds a cleanup job and a content type check.
3. If the action stops after Resend accepts the mail but before the app records it, the message stays `queued` until the `email.sent` event arrives and the tag finds it.
4. Checks:
   - `convex/rules/compose.test.ts`: recipients, dedupe, limits, reply headers, reply recipients.
   - `convex/rules/sendQuota.test.ts`: daily and minute limits.
   - `convex/rules/delivery.test.ts`: status order.
   - `convex/lib/resendSend.test.ts`: request shape, `Idempotency-Key`, retry classes.
   - `convex/compose.test.ts`: the full flow with a fake Resend, the owner-only rule, idempotent send, kill switch, attachments, limits, delivery events and the wide events.
   - `convex/authzCoverage.test.ts`: each new public function is guarded.
