# Mail data model

This file shows the Convex tables of the mail app. The source is `convex/schema.ts`. ADR 0028 records the decisions.

## Tables

```mermaid
erDiagram
    threads ||--o{ messages : "holds (threadId)"
    messages ||--o{ attachments : "has (messageDocId)"
    webhookLog }o--o| messages : "records (messageDocId)"
    messages }o--o{ _storage : "big body (bodyTextFile, bodyHtmlFile)"
    attachments }o--o| _storage : "copy (storageId)"

    threads {
        ThreadId threadId
        string subject
        number lastMessageAt
        number messageCount
        number unreadCount
    }
    messages {
        MessageId messageId
        ThreadId threadId
        string direction
        string folder
        Email from
        Email_array to
        string subject
        string bodyText
        string bodyHtml
        number sortAt
        boolean isRead
        number trashedAt
        ResendEmailId resendEmailId
        string deliveryStatus
        string deliveryError
        string sendKey
    }
    sendLimits {
        string bucket
        number count
        number windowStart
    }
    attachments {
        Id messageDocId
        string fileName
        string contentType
        number size
        string status
        Id storageId
    }
    webhookLog {
        SvixId svixId
        string eventType
        number receivedAt
        string status
        Id messageDocId
        string errorCode
    }
```

## Data flow

```mermaid
flowchart LR
    R[Resend webhook] --> C[claimWebhookEvent]
    C -->|svix-id is new| A[Action: fetch body, store big bodies in file storage]
    C -->|svix-id seen| D[Stop: nothing happens twice]
    C -->|delivery event| E[applyDeliveryEvent: status moves forward only]
    E --> M
    A --> S[storeMessage]
    S --> T[Find thread by In-Reply-To and References]
    T --> M[(messages)]
    T --> H[(threads)]
    S --> X[(attachments, status pending)]
    X --> Y[Action: copy attachment to file storage]
    Y --> Z[setAttachmentStored]
    M --> L[mail.listFolder]
    H --> V[mail.getThread]
    L --> U[Inbox list]
    V --> W[Thread view]
```

## Send flow

ADR 0033 records the decisions.

```mermaid
flowchart LR
    F[Compose form] -->|upload URL, 30 each minute| ST[(_storage)]
    F -->|compose.send with send key| G{mail.send flag on and MAIL_FROM set?}
    G -->|no| N[Refuse: SEND_OFF or SEND_NOT_CONFIGURED]
    G -->|yes| K{Send key seen?}
    K -->|yes| R[Return the first message. Send nothing]
    K -->|no| V[Check recipients, subject, body, files]
    V --> Q{sendLimits: 100 each UTC day, 10 each minute}
    Q -->|over| E[Refuse: DAILY_CAP or RATE_LIMIT]
    Q -->|ok| M[(messages: sent folder, queued)]
    M --> D[delivery.deliver action]
    D -->|POST /emails, Idempotency-Key send/id| RS[Resend]
    RS -->|429, 5xx, network: retry with the same key, 5 attempts| D
    RS -->|id| S[status sent]
    RS -->|other 4xx| X[status failed]
    W[Resend delivery events] --> A[delivery.applyDeliveryEvent]
    A -->|forward only| M
```

## Indexes

| Table         | Index                  | Fields                | Use                                            |
| ------------- | ---------------------- | --------------------- | ---------------------------------------------- |
| `threads`     | `by_thread_id`         | `threadId`            | Find a thread by its key.                      |
| `threads`     | `by_last_message`      | `lastMessageAt`       | List threads, newest first.                    |
| `messages`    | `by_message_id`        | `messageId`           | Find a parent for threading. Find a duplicate. |
| `messages`    | `by_thread_sort`       | `threadId`, `sortAt`  | Thread view.                                   |
| `messages`    | `by_folder_sort`       | `folder`, `sortAt`    | Inbox, sent, archive and trash lists.          |
| `messages`    | `by_folder_trashed`    | `folder`, `trashedAt` | Trash cleanup after 30 days.                   |
| `messages`    | `by_resend_email_id`   | `resendEmailId`       | Match a delivery event. Find reconcile gaps.   |
| `messages`    | `by_send_key`          | `sendKey`             | Return the first message for a repeated send.  |
| `sendLimits`  | `by_bucket`            | `bucket`              | Read one send limit counter.                   |
| `attachments` | `by_message`           | `messageDocId`        | List the attachments of a message.             |
| `attachments` | `by_resend_attachment` | `resendAttachmentId`  | Make the copy of an attachment safe to repeat. |
| `attachments` | `by_storage`           | `storageId`           | Find a file that a row uses (orphan cleanup).  |
| `messages`    | `by_body_text_file`    | `bodyTextFile`        | Find a file that a body uses (orphan cleanup). |
| `messages`    | `by_body_html_file`    | `bodyHtmlFile`        | Find a file that a body uses (orphan cleanup). |
| `webhookLog`  | `by_svix_id`           | `svixId`              | Replay guard.                                  |
| `webhookLog`  | `by_received`          | `receivedAt`          | Delete old rows. Webhook rate limit.           |

## Limits

All limits are in `convex/lib/mailLimits.ts`. The owner modules in `convex/writes/` enforce them. A write over a limit throws a `ConvexError` with a code and stores nothing.

| Limit                       | Value               | Where it applies                                                                                    |
| --------------------------- | ------------------- | --------------------------------------------------------------------------------------------------- |
| Inline body                 | 500,000 bytes       | `bodyText` plus `bodyHtml`. A larger body goes to file storage (`planBodies`).                      |
| Subject                     | 998 characters      | `messages.subject`                                                                                  |
| Snippet                     | 200 characters      | `messages.snippet`                                                                                  |
| Display name                | 200 characters      | `messages.fromName`                                                                                 |
| Recipients                  | 50 for each field   | `to`, `cc`, `bcc`                                                                                   |
| References                  | 50                  | `messages.references` and the thread lookup                                                         |
| Attachments                 | 20 for each message | `attachments` rows of one message                                                                   |
| Attachment size             | 20 MiB              | `attachments.size`                                                                                  |
| File name, type, content id | 255 characters      | `attachments`                                                                                       |
| List page                   | 50 rows             | `mail.listFolder` (the server clamps the request)                                                   |
| Thread view                 | 200 messages        | `mail.getThread`                                                                                    |
| Webhook log retention       | 30 days             | `pruneOldWebhookLog` deletes at most 100 rows each run                                              |
| Trash retention             | 30 days             | `mailCleanup:purgeTrash` runs each day at 07:00 UTC and deletes at most 100 messages each run       |
| Orphan file cleanup         | 24 hours            | `mailCleanup:purgeOrphanUploads` runs each day at 07:30 UTC and scans at most 20 pages of 100 files |
| Webhook body                | 256 KiB             | `POST /resend/webhook` answers 413                                                                  |
| Signature time window       | 5 minutes           | `svix-timestamp`, in each direction                                                                 |
| Webhook claims              | 120 each minute     | `claimWebhookEvent` answers `rate_limited`, the route answers 429                                   |
| Attachment copy runs        | 5                   | `copyAttachments`, after 1, 2, 4 and 8 minutes                                                      |
| Reconcile page              | 100 mails each day  | `reconcileReceived`                                                                                 |
| Outgoing files              | 20 MiB in total     | `compose.send` reads each size from file storage                                                    |
| Outgoing body               | 500,000 bytes       | `compose.send`                                                                                      |
| Sends each UTC day          | 100                 | `sendLimits` bucket `send:day`                                                                      |
| Sends each minute           | 10                  | `sendLimits` bucket `send:minute`                                                                   |
| Upload URLs each minute     | 30                  | `sendLimits` bucket `upload:minute`                                                                 |
| Send attempts               | 5                   | `delivery.deliver`, 30 s, 60 s, 120 s, 240 s apart                                                  |
| Send key                    | 8 to 64 characters  | `compose.send`                                                                                      |

ADR 0029 records the webhook flow and the Resend facts behind these limits.

ADR 0030 records the mail view, the download route and the trash cleanup.
