# Runbook: first production release

Status: ready for use. Issue #86 tracks it. ADR 0032 records the deploy design. `docs/runbooks/rollback.md` covers a rollback after the release.

## Goal

Make `mail.gggfox.com` serve the app, receive mail and send mail. Staging already works. Production has its own Convex deployment, its own Resend key and its own Resend webhook.

```mermaid
flowchart TD
    O19["#19 Google OAuth client"] --> W
    O20["#20 DNS A record"] --> W
    O22["#22 GitHub Environment production"] --> W
    W["Wizard: scripts/owner-setup-mail-production.sh"] --> C1["Production Convex deployment"]
    W --> C2["Resend production key and webhook"]
    W --> C3["Runtime values in the Convex environment"]
    W --> C4["Deploy key in secrets/prod.ci.enc.yaml"]
    C1 --> P["Run promote-production.yml"]
    C2 --> P
    C3 --> P
    C4 --> P
    P --> F["Flags mail.ingest then mail.send"]
    F --> T["Receive test and reply test"]
```

## Before you start

1. Finish issue #19 (Google OAuth client). The redirect URI is `https://mail.gggfox.com/api/auth/callback/google`.
2. Finish issue #20 (DNS A record `mail`).
3. Finish issue #22 (GitHub Environment `production`, branch `main` only).
4. Staging serves a commit and the staging mail test passed.
5. Install `npx`, `dig`, `curl`, `gh`, `sops`, `node` and `openssl`. Sign in with `gh auth login`.

## Start the wizard

The wizard finds the repository from its own location. It prints names and lengths only. It never prints a value. It runs only on your machine, when you start it.

1. Open a terminal in the repository.
2. Run `bash scripts/owner-setup-mail-production.sh`.
3. Follow each stage. Stop at any time with Ctrl-C. Run the wizard again later. It keeps values that are already set.

## Stages

| Stage | What happens                                                                      | Who does it                     |
| ----- | --------------------------------------------------------------------------------- | ------------------------------- |
| 1     | Check the tools and the finished issues.                                          | Wizard reads, you answer.       |
| 2     | Read DNS, the staging commit and the variables of the Environment.                | Wizard reads.                   |
| 3     | Name the production Convex deployment. Check the Convex login.                    | You copy the name.              |
| 4     | Set `APP_ENV`, `SITE_URL`, `ALLOWED_EMAIL`, `MAIL_FROM`, `GOOGLE_CLIENT_ID`.      | Wizard sets, you type.          |
| 5     | Set `GOOGLE_CLIENT_SECRET`. Make `BETTER_AUTH_SECRET` at random.                  | You paste the Google secret.    |
| 6     | Set `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET`. Make the production webhook.    | You sign in to Resend and copy. |
| 7     | Set `VITE_CONVEX_URL` and `VITE_CONVEX_SITE_URL` in the Environment `production`. | Wizard sets with `gh`.          |
| 8     | Write `CONVEX_DEPLOY_KEY`, `DOKPLOY_API_KEY` and `DOKPLOY_APP_ID` as ciphertext.  | You paste, `sops` encrypts.     |
| 9     | Start the first release and compare the commits.                                  | You start the workflow.         |
| 10    | Turn on `mail.ingest`. Send a test mail to the production inbox.                  | You test.                       |
| 11    | Turn on `mail.send`. Reply and check SPF, DKIM and DMARC.                         | You test.                       |

## Steps outside the wizard

1. After stage 8, open a pull request that changes `secrets/prod.ci.enc.yaml`. Add the label `owner-merge`. Merge it.
2. Run `gh workflow run promote-production.yml --ref main`. You can also open Actions, select "Promote to production", then select "Run workflow".
3. Wait until the run is green. The health gate must pass.
4. After the first image exists, open the package `mail` of `Garzafox` on GitHub. Open Package settings, Danger zone. Set the visibility to public. Dokploy then pulls the image with no credential.
5. Run the same check again: `curl -s https://mail.gggfox.com/healthz`. The `sha` must match the commit of the run.
6. Tell an agent the name of the production Convex deployment. The agent records it in this file.

Production Convex deployment name: not recorded yet. The variable `VITE_CONVEX_URL` of the Environment `production` holds it as `https://<name>.convex.cloud`.

## Checks

1. Run `npx convex env list --names-only --deployment <name> | cut -d= -f1`. These names must be there: `APP_ENV`, `SITE_URL`, `ALLOWED_EMAIL`, `MAIL_FROM`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`.
2. Run `curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<name>.convex.site/resend/webhook`. A request with no signature must give 401 after `mail.ingest` is on.
3. Open `https://mail.gggfox.com` and sign in with Google.

## Kill switches

Use these when receiving or sending causes harm. `docs/runbooks/rollback.md` has the full table.

1. Stop receiving: `npx convex env set FLAG_KILL_MAIL_INGEST 1 --deployment <name>`. The webhook answers 503 and Resend sends the event again.
2. Stop sending: `npx convex env set FLAG_KILL_MAIL_SEND 1 --deployment <name>`.
3. Restart the deployment and wait until `/healthz` answers.
4. Remove the variable only after the fix.

## Rollback

1. Follow `docs/runbooks/rollback.md`, section "Steps".
2. A failed first release leaves staging as it is. Production has no earlier image. Turn off both flags and open an issue.
