# Glossary

This file holds the domain terms of the project. Use these terms in code, issues, ADRs and docs. Add a term here before you use it in code.

## Terms

| Term                    | Meaning                                                                                                                                                                              | Avoid                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| Greeting                | The text that the home page shows. It comes from the `greetings` table or from the fallback text.                                                                                    | Message, banner        |
| Flag                    | A named switch in `convex/lib/flags.ts` that turns a feature on or off.                                                                                                              | Toggle, feature switch |
| Kill switch             | A flag setting that turns a feature off at once, whatever any other setting says.                                                                                                    | Panic button           |
| Wide event              | One structured log line for one unit of work, with all its fields.                                                                                                                   | Log line, trace        |
| Public function         | A Convex function that any caller can run without sign-in. It must be in the allowlist.                                                                                              | Open endpoint          |
| Guarded function        | A Convex function that needs a signed-in identity.                                                                                                                                   | Private function       |
| Protected path          | A path that only the owner may change through a pull request.                                                                                                                        | Locked file            |
| Canary                  | A file with bad code that proves a lint rule still fires.                                                                                                                            | Fixture, sample        |
| Personal data inventory | The file `convex/lib/personalData.ts`. It classifies each schema field as personal data or not, with retention and erasure handling.                                                 | PII list, data map     |
| Message                 | One email that the app received or sent. It belongs to one thread.                                                                                                                   | Mail item, email       |
| Thread                  | A group of messages that share a conversation. The `Message-ID` and `In-Reply-To` headers link them.                                                                                 | Conversation           |
| Attachment              | A file that came with a message. The app copies it to Convex file storage and keeps one row for it.                                                                                  | Upload, file           |
| Webhook log             | The table `webhookLog`. It holds one row for each Resend webhook event, keyed by `svix-id`, so a retry does nothing twice.                                                           | Event log, audit log   |
| Message-ID              | The `Message-ID` header of a message. The app stores it as the branded type `MessageId` and uses it to find the thread.                                                              | Mail id                |
| Folder                  | The place of a message in the mailbox: `inbox`, `sent`, `archive` or `trash`.                                                                                                        | Label, box             |
| Mailbox                 | The one inbox of the allowed account. It holds all mail for the domain.                                                                                                              | Account                |
| Ingest                  | The steps that take a received message from the Resend webhook into storage.                                                                                                         | Import, sync           |
| Reconcile               | The daily job that lists recent received mail at Resend and ingests each mail that has no message yet.                                                                               | Sync, backfill         |
| Allowed account         | The one Google account that may sign in. Its address comes from `ALLOWED_EMAIL`.                                                                                                     | Admin, user            |
| Message frame           | The sandboxed `iframe` that shows the HTML of one message. It has no script and no same-origin right. It runs under its own CSP.                                                     | Preview, viewer        |
| Remote image            | An image in a message HTML that loads from a web address. The app blocks it until the owner loads images for that one message.                                                       | Tracking pixel, asset  |
| Trash cleanup           | The daily job `mailCleanup:purgeTrash`. It deletes messages that stayed in the trash for 30 days, with their attachments.                                                            | Purge job, empty trash |
| Sample data             | The fake messages that the app shows when `VITE_CONVEX_URL` is not set. They use `example.test` addresses.                                                                           | Mock data, demo data   |
| Ratchet                 | A check that lets a count go down and never up.                                                                                                                                      | Budget                 |
| Auth rate limit         | One counter in the `authRateLimits` table for one auth path. All callers share it, so a forged client address cannot pass it.                                                        | Throttle               |
| Sign-in check           | The rule in `convex/rules/signIn.ts` that accepts or refuses a Google sign-in. It returns a reason code, never an address.                                                           | Allowlist hook         |
| Pinned sub              | The Google `sub` of the first accepted sign-in. Each later sign-in must show the same `sub`.                                                                                         | Saved ID               |
| Session                 | The Better Auth record of one sign-in. A `__Host-` cookie carries it. It lasts 7 days and renews on use.                                                                             | Login, token           |
| Guarded route           | A route under the `_authed` layout. It sends a visitor without a session to `/sign-in`.                                                                                              | Private page           |
| Send limit              | One counter in the `sendLimits` table. The app counts sends each UTC day (`send:day`, 100), sends each minute (`send:minute`, 10) and upload URLs each minute (`upload:minute`, 30). | Throttle               |
| Send key                | A random key that the compose form makes once for each draft. A second send with the same key returns the first message and sends nothing.                                           | Request id             |
| Delivery status         | The state of a sent message: `queued`, `sent`, `delivered`, `bounced`, `complained` or `failed`. Resend events move it forward, never back.                                          | Send state             |
| Sender address          | The address in `MAIL_FROM`. Each sent message uses it as `From`. It is not the allowed account.                                                                                      | From address           |
| Reply all               | A reply to the sender and to each `To` and `Cc` address of the parent, without the own addresses.                                                                                    | Reply to everyone      |
| Staging                 | The second environment at `staging.mail.gggfox.com`. Each push to `main` deploys there after CI. It has its own Convex deployment.                                                   | Test server, preprod   |
| Promote                 | Deploy a commit of `main` to an environment with `promote-staging.yml` or `promote-production.yml`. No branch moves.                                                                 | Ship, push to prod     |
| Health gate             | The script `.github/scripts/health-gate.sh`. It waits until `/healthz` reports the new commit, then checks the CSP.                                                                  | Smoke check            |
| Fake login              | A sign-in for the allowed account without Google. It works only on a local or CI backend when `E2E_FAKE_LOGIN=1`. The E2E mail flow uses it.                                         | Dev login, backdoor    |
| Local seed              | The internal action `e2eSeed:seed`. It puts one fake thread in a local or CI backend. It does nothing when the fake login is off.                                                    | Fixture load           |

## Rules

1. One term has one meaning. Do not use a synonym from the "Avoid" column.
2. The term Greeting belongs to the template sample code. Issue #9 removes it with the sample.
