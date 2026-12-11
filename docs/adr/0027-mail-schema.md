# 0027. Mail schema: four tables, branded keys, bounded lists

Status: accepted
Date: 2026-12-11

## Context

The app stores mail in Convex (plan section "Where to store mail"). The ingest webhook, the inbox list and the reply flow all use the same tables. Each of these three parts needs a stable key, an index and a limit. A mistake in the schema is expensive to change after data exists.

## Decision

1. Four new tables: `threads`, `messages`, `attachments` and `webhookLog`. Each has one owner module in `convex/writes/` (ADR 0014).
2. Branded strings (ADR 0013): `MessageId` (the `Message-ID` header without angle brackets), `ThreadId`, `SvixId` and `ResendEmailId`. `Email` stays as it was. The constructors parse unknown input and return `null` when it is invalid.
3. A `ThreadId` is the `MessageId` of the first message of the thread. A new message looks up `In-Reply-To` first and then `References`, newest first. It joins the thread of the first known parent. If no parent is known, it starts a new thread. At most 50 lookups run for one message.
4. Messages keep `threadId` as the branded key. Attachments and the webhook log point to a message with `v.id('messages')`. Convex checks that id type.
5. A body of up to 500,000 bytes (text plus HTML) stays in the message row. A larger body goes to file storage. `planBodies` chooses which one. The action that stores the blob runs before the mutation, because a mutation cannot store a blob.
6. An attachment row starts as `pending`. A later action copies the file and sets `stored` with the `storageId`, or `failed`. The copy can run again without a duplicate row, because `resendAttachmentId` is unique by logic.
7. `webhookLog` stores no payload, no address and no subject. It stores the `svix-id`, the event type, the time, a status and a short error code. A second claim of the same `svix-id` returns `claimed: false`. Rows older than 30 days are deleted, at most 100 each run.
8. A message is in one folder: `inbox`, `sent`, `archive` or `trash`. A trashed message keeps `trashedAt` so the cleanup can find it by index.
9. Every list has a limit. The validators of Convex cannot bound an array. The owner modules check the bounds and throw a `ConvexError` code. `docs/mail-data-model.md` lists the limits.
10. Public functions use `allowedQuery` from `convex/lib/functions.ts`. Issue 11 adds `allowedMutation` with its first public write. The builder refuses a session whose email is not `ALLOWED_EMAIL`. It refuses everyone when `ALLOWED_EMAIL` is not set. Ingest functions are internal and no client can call them.
11. `convex/lib/personalData.ts` classifies each new field (ADR 0021). The retention is "until the owner deletes the message" for mail content. The retention of a webhook log row is 30 days.
12. The Greeting sample table stays. The home page still uses it.

## Consequences

Issue 10 calls `claimWebhookEvent`, `storeMessage`, `setAttachmentStored` and `finishWebhookEvent`. It must give a `Message-ID` for each message. When a received mail has no `Message-ID`, issue 10 builds one from the Resend email id. Issue 11 adds the archive, delete and trash cleanup write functions to `convex/writes/messages.ts`. Issue 12 stores outbound mail with `storeMessage` and `direction: 'outbound'`. It sets `deliveryStatus` from delivery events through `by_resend_email_id`.

The attachment limit of 20 MiB matches the send limit of issue 12. Issue 10 records the real inbound size limit of Resend. If it is lower, lower `attachmentBytes` in `convex/lib/mailLimits.ts`.

Subject matching does not join threads. Two mails with the same subject and no reference headers stay in two threads. This avoids a join of unrelated mail.
