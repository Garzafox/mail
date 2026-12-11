# Runbook: breach of the mailbox

Status: ready for use. This file is not legal advice.

This runbook is for the personal mailbox of the owner. A breach is any loss, theft or unauthorized use of the mail data, a secret, or the allowed account.

The app holds one person's mail. It holds no client data. If a breach exposes the data of another person, ask a lawyer about the duty to notify.

## Signs of a breach

1. A sign-in that the owner did not start. Look for `auth:sign_in_check` wide events with `accepted: true`.
2. A sent message that the owner did not write.
3. A secret in a log, a commit, an issue, a screenshot or a pull request.
4. A webhook request that passes the signature check but has no matching mail at Resend.
5. A GitHub alert for a leaked secret, or an alert from Dependabot for a package that the app uses.

## Steps

1. Contain.
   1. Turn off sending. Set `FLAG_KILL_<NAME>=1` for the send flag in the Convex production environment. See `convex/lib/flags.ts`. The send flag and the ingest flag are added with #12 and #10. Until then, rotate `RESEND_API_KEY` first.
   2. Turn off ingest in the same way if the webhook is the cause.
   3. End the sessions. Delete the `session` rows in the Better Auth tables, or rotate `BETTER_AUTH_SECRET` (step 2).
2. Rotate each secret that may be exposed. Rotate before you remove the secret from the history. Follow `docs/secrets.md`, section "Rotate a value".

   | Secret                  | Where to make the new value                                    | Effect of the old value                     |
   | ----------------------- | -------------------------------------------------------------- | ------------------------------------------- |
   | `BETTER_AUTH_SECRET`    | Make a new random value                                        | All sessions end                            |
   | `GOOGLE_CLIENT_SECRET`  | Google Cloud console, OAuth client                             | Revoke the old secret                       |
   | `RESEND_API_KEY`        | Resend dashboard, API keys                                     | Delete the old key. Nobody can send with it |
   | `RESEND_WEBHOOK_SECRET` | Resend dashboard, webhook endpoint                             | The old signature no longer passes          |
   | `CONVEX_DEPLOY_KEY`     | Convex dashboard, deploy keys                                  | Delete the old key                          |
   | `DOKPLOY_API_KEY`       | Dokploy, profile, API keys                                     | Delete the old key                          |
   | age keys                | `docs/secrets.md`, section "Rotate a recipient"                | Rotate each value that the key could open   |
   | `ALLOWED_EMAIL`         | Change it only if the allowed account itself is lost or stolen | Sign-in refuses the old address             |

3. Secure the allowed Google account. Change its password. Check its recent security activity. Remove sessions and apps that you do not know.
4. Record. Write the time you learned of the breach, what you saw, and what you did. Keep the notes outside the app. Put no address, subject or body in the notes.
5. Assess. Find which mail, which time window and which secrets were exposed. Use the wide events and the Resend dashboard logs. The wide events hold ids, counts and status codes. They hold no address or body.
6. Check the Resend sending log. Look for mail that the owner did not send. If you find one, tell the recipients through another channel.
7. Notify. If the mail of another person was exposed, tell that person. Ask a lawyer if you must tell an authority.
8. Fix the cause. Open an issue. Add a test that would have caught it. Name the bug class in the issue. See `docs/bug-classes.md`.
9. Review. Write an ADR if the fix changes a standard. Update `docs/asvs.md` and the threat audit in `docs/audits.md` if the fix adds or removes a control.

## Secret in the Git history

The repository is public. Treat each secret that was in a commit as known.

1. Rotate the secret first (step 2).
2. Close the pull request or the issue that shows it, if it shows it.
3. Do not rewrite the history of `main`. A rewrite does not remove copies. Rotation is the fix.
4. Run the secret scan. Make sure that the new value is not in the repository.

## After the breach

1. Run the threat audit prompt of `docs/audits.md` on the changed area.
2. Add a dated entry to `docs/postmortems/`. Use `docs/postmortems/TEMPLATE.md`.
