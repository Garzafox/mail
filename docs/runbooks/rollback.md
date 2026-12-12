# Runbook: roll back a release

Status: ready for use. ADR 0032 records the deploy design.

## How a release works

```mermaid
flowchart LR
    main[push to main] --> ci[CI passes]
    ci --> stg[promote-staging.yml]
    stg --> sgate{health gate}
    sgate -->|pass| staging[staging.mail.gggfox.com]
    sgate -->|fail| sroll[deploy previous image, run red]
    owner[owner starts promote-production.yml] --> prod[deploy.yml for production]
    staging -.->|sha that staging serves| prod
    prod --> pgate{health gate}
    pgate -->|pass| live[mail.gggfox.com]
    pgate -->|fail| proll[deploy previous image, run red]
```

1. Each push to `main` deploys to staging after CI passes.
2. The owner promotes to production by hand. Open Actions, select "Promote to production", then select "Run workflow".
3. Each deploy runs `.github/scripts/release.sh`. It deploys the image by digest. It runs the health gate. If the gate fails, it deploys the previous image again and the run stays red.
4. The automatic rollback moves the image only. It does not move the Convex functions.

## When to use it

1. A release breaks the site and the health gate did not catch it.
2. The health gate failed and the automatic rollback failed too ("Rollback failed" in the run).
3. A release broke a Convex function.

## Steps

1. If one feature causes the fault, turn it off with its kill switch. See "Kill switches" below. Check the site. Stop here if it works.
2. Find the last good commit. Open Actions, select "Promote to production" and open the last green run. The run summary shows the commit. The deployments page of the environment `production` also shows it.
3. Open Actions and select "Promote to production". Select "Run workflow" on `main`.
4. Put the last good commit in `sha`. Clear `convex` if the Convex functions are good. The workflow reuses the image `production-<sha>`. It does not build again.
5. Wait for the run. The health gate must pass.
6. If the release changed the Convex functions, and the old functions are necessary, run the workflow again with `convex` set. Do this only when the schema did not change. A schema change cannot roll back with the code. See "Limits".
7. For staging, use the same steps with the commit on `main`: revert the bad pull request. The revert deploys to staging after CI.
8. Open an issue that describes the fault. Add a test that would catch it.
9. Write a postmortem. Copy `docs/postmortems/TEMPLATE.md`.

Run the health gate by hand against a host:

```bash
HEALTH_BASE_URL=https://mail.gggfox.com EXPECTED_SHA=<good-sha> EXPECTED_ENV=production bash .github/scripts/health-gate.sh
```

## Kill switches

Set the variable in the Convex environment of the deployment, for example `npx convex env set FLAG_KILL_MAIL_INGEST 1 --prod`. Remove the variable only after the fix.

| Flag          | Variable                | Stops                                                                | Added by |
| ------------- | ----------------------- | -------------------------------------------------------------------- | -------- |
| `mail.ingest` | `FLAG_KILL_MAIL_INGEST` | The Resend webhook. It answers 503 and Resend sends the event again. | #10      |
| `mail.send`   | `FLAG_KILL_MAIL_SEND`   | Sending mail. Compose, reply and reply all refuse to send.           | #12      |

## Health gate failure modes

| Failure mode  | Meaning                                        | Check                                                       |
| ------------- | ---------------------------------------------- | ----------------------------------------------------------- |
| `stale`       | The host serves an older commit.               | The Dokploy deployment log: the pull or the start failed.   |
| `unreachable` | Nothing answers.                               | The container, the Traefik route and the DNS record.        |
| `http-<code>` | `/healthz` answers an error.                   | The container log in Dokploy.                               |
| `wrong-env`   | The host reports another environment.          | The Dokploy app ID in the secrets file of that environment. |
| CSP           | `/` sends no `Content-Security-Policy` header. | `server/headers.ts` and the Traefik middlewares.            |

## Owner setup

The deploy jobs fail, red, until these steps are done. The run shows an error with the reason. Do the production steps first.

### Production

The wizard `scripts/owner-setup-mail-production.sh` guides most of these steps. See `docs/runbooks/production-release.md`.

1. Issue #20: add the DNS A record `mail` to the Dokploy server.
2. Issue #21: in Dokploy, create the application for production. Use the Docker provider, with auto deploy off. Add the domain `mail.gggfox.com` with Let's Encrypt, port 3000. Set a memory limit of 512 MB.
3. In Dokploy, make an API key. Copy the application ID of the app.
4. In Convex, make a production deploy key for the production deployment.
5. Put the three values in `secrets/prod.ci.enc.yaml` with the "Set a value" steps of `docs/secrets.md`. The names are `CONVEX_DEPLOY_KEY`, `DOKPLOY_API_KEY` and `DOKPLOY_APP_ID`.
6. Issue #22: in GitHub, open Settings, Environments, `production`. Limit it to the branch `main`. The secret `SOPS_AGE_KEY` is already there.
7. In the same environment, add the variable `VITE_CONVEX_URL`. Its value is the URL of the Convex production deployment (`https://<name>.convex.cloud`). Add also the variable `VITE_CONVEX_SITE_URL` (`https://<name>.convex.site`).
8. Copy the runtime secrets to Convex. See "Copy the runtime secrets to Convex" in `docs/secrets.md`.
9. After the first run builds an image, open the package `mail` on GitHub (Packages of `Garzafox`). Open Package settings, Danger zone, and set the visibility to public. Dokploy then pulls the image with no credential.
10. Start "Promote to production" once. Check that the run is green.

### Staging

1. Issue #20: add the DNS A record `staging.mail` to the Dokploy server.
2. In Dokploy, create a second application for staging, with the same settings. Add the domain `staging.mail.gggfox.com`.
3. In the Convex project `gggfox-mail`, make a second deployment of the production type for staging. Do not make a second project. Make a deploy key for that deployment. Copy the runtime secrets of staging to it.
4. Make a CI age key for staging: `age-keygen -o ci-staging.txt`. Put the full content of the file in the secret `SOPS_AGE_KEY` of the GitHub Environment `staging`. Delete the file.
5. Limit the environment `staging` to the branch `main`. Add the variable `VITE_CONVEX_URL` with the URL of the staging Convex deployment. GitHub makes the environment at the first run if it does not exist.
6. The pull request with the label `owner-merge` adds the alias `ci_staging` to `.sops.yaml`, a rule for `secrets/staging.ci.enc.yaml`, and the file with `CONVEX_DEPLOY_KEY`, `DOKPLOY_API_KEY` (the same key as production) and `DOKPLOY_APP_ID` (the staging app). The owner merges it.
7. After the merge, the next push to `main` deploys to staging.

## Limits

1. A database change cannot roll back with the code. Plan each schema change as two releases: first add, then remove.
2. Convex functions roll back only when the old schema still accepts the data.
3. The health gate checks `/` only. It does not sign in.

## Related

- ADR 0032: `docs/adr/0032-staging-and-production-deploy.md`.
- Postmortems: `docs/postmortems/README.md`.
