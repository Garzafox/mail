# 0032. Staging and production deploy

Status: accepted
Date: 2026-12-11

This record replaces the part of ADR 0022 that says "one environment". The rest of ADR 0022 stays: the repository has no `staging` branch and no `production` branch.

## Context

On 2026-12-11 the owner chose two hosts: `mail.gggfox.com` for production and `staging.mail.gggfox.com` for staging. Issue #13 needs a deploy workflow. The plan (decision D7) had one environment only. `STANDARDS.md` section 9 asks for `main` to staging to production with a manual promote. Agents never push to `staging` or `production`.

## Decision

1. Staging and production are two GitHub Environments and two host apps on Dokploy. They are not branches.
2. `promote-staging.yml` deploys each commit of `main` to staging after the `CI` workflow passes on the push.
3. `promote-production.yml` deploys to production. The owner starts it by hand. It takes the commit that staging serves, or a commit that the owner gives. Only a commit of `main` deploys.
4. Both call `deploy.yml`. It builds the image, deploys the Convex functions, points the Dokploy app at the image digest and runs the health gate.
5. The record of a release is the deployment history of the GitHub Environment and the run summary. No branch moves.
6. Each environment has its own Convex deployment. Staging never writes to production data.

### Image

1. GitHub Actions builds the image on `ubuntu-latest` and pushes it to `ghcr.io/garzafox/mail`. Dokploy builds nothing.
2. The tag is `<environment>-<sha>`. Dokploy gets the digest, `ghcr.io/garzafox/mail@sha256:<hex>`, never a tag. A tag can move. A digest cannot.
3. The image bakes `VITE_CONVEX_URL` and `APP_ENV` at build time. Thus production builds its own image from the same commit and the same lockfile. This is a known difference from `STANDARDS.md` section 9 ("Re-tag the same image"). A rollback never builds: it reuses the image of the old commit.
4. The image holds no secret. `VITE_CONVEX_URL` is a public URL.
5. A new GHCR package is private, also for a public repository. The owner makes the package `mail` public once. Then Dokploy pulls it with no credential. We rejected a registry credential in Dokploy: it is one more secret to rotate, and the image holds nothing private.

### Secrets

1. The deploy job reads one secret: `SOPS_AGE_KEY` of its GitHub Environment. It decrypts `secrets/prod.ci.enc.yaml` (production) or `secrets/staging.ci.enc.yaml` (staging). These files hold `CONVEX_DEPLOY_KEY`, `DOKPLOY_API_KEY` and `DOKPLOY_APP_ID`.
2. Each value goes to the step that uses it, and to no other step. The Dokploy key goes to `curl` through a header file with mode 600, never through the command line.
3. The web container gets no secret. Its only variables are `APP_ENV` and `SOURCE_COMMIT`, which the image bakes. `server/config.ts` reads no other name. The CI key never reaches the container.
4. The runtime secrets (`secrets/prod.enc.yaml`: `ALLOWED_EMAIL`, Google, Better Auth and Resend) are used by Convex functions, not by the web container. The owner copies them into the Convex environment with a pipe from `sops` to `convex env set`. `docs/secrets.md` lists the command. Thus no server age key is necessary now.
5. If the web container later needs a secret, add a server age key as a new SOPS recipient, give it to Dokploy as one secret, and record that in a new ADR.

### Fail before the owner steps

The preflight script `.github/scripts/deploy-preflight.sh` fails the job red, with an `::error::` annotation, when one of these is true:

1. The environment has no `SOPS_AGE_KEY`.
2. The secrets file of the environment does not exist.
3. The environment has no `VITE_CONVEX_URL` or no `VITE_CONVEX_SITE_URL` variable.
4. A value in the file is empty or `PLACEHOLDER`.
5. The key cannot decrypt the file.

The job never skips green. A green run that deployed nothing hid a missing secret on 2026-12-12.

### Convex config check

1. After the preflight, and before any build or deploy, the job runs `convex env list --names-only` against the Convex deployment of the environment. The CLI sends names only. No value leaves Convex.
2. `scripts/convex-config-check-cli.ts` reads the names from the pipe. It fails the job red with one `::error::` for each missing name of `CONVEX_ENV_NAMES`. It also fails when the deployment sets `E2E_FAKE_LOGIN`.
3. The list of names is in `convex/lib/envNames.ts`. That file has no import, thus Node runs the script without a build step.
4. The check reads the environment of the deployment, not the new code. A new name in `CONVEX_ENV_NAMES` therefore fails the deploy until the owner sets it. This is the intended order: set the value first, then deploy.
5. The check runs also for an image-only rollback (`convex: false`). A missing name is a fault in both cases.

### Smoke check

1. After the health gate passes, the job runs `pnpm run smoke:check` for the environment. `docs/smoke-check.md` lists the checks.
2. The check expects the flag `mail.ingest` on. Set the variable `SMOKE_INGEST_OFF` to `true` in the GitHub Environment when the flag is off on purpose.
3. A failed smoke check makes the run red. It does not roll back: the health gate passed, so the new release serves pages. The owner reads the failed check and uses `docs/runbooks/rollback.md`.

### Secrets reach the called workflow

The environment is set in the job of `deploy.yml`, not in the caller job. The caller has no access to the environment secrets. A call without `secrets: inherit` gives the called workflow no `SOPS_AGE_KEY`. Each promote workflow therefore sets `secrets: inherit` on its call. An explicit `secrets:` map would read the secret in the caller job, where it does not exist. `tests/deployWorkflow.test.ts` checks the setting.

### Health gate and rollback

1. Before the deploy, the job reads `/healthz` of the host. It finds the image of the commit that the host serves.
2. After the deploy, `.github/scripts/health-gate.sh` waits up to 10 minutes for `/healthz` to report the new commit and the environment. Then it checks that `/` answers 200 with a `Content-Security-Policy` header.
3. If the gate fails, `.github/scripts/release.sh` deploys the previous image again and runs the gate for the previous commit. The run stays red in both cases.
4. The automatic rollback moves the image only. It does not move the Convex functions. `docs/runbooks/rollback.md` covers the rest.

## Cost

0 USD extra each month. Dokploy runs on the existing server. GHCR is free for a public package. Convex Pro includes a second project.

## Consequences

1. Easier: each merge reaches staging with no manual step. A bad image goes back to the last good image without a person.
2. Harder: the owner sets up two environments. Production and staging build two images of one commit.
3. Checks: `tests/deployRelease.test.ts` tests the preflight failures, the health gate failure and the rollback. `tests/deployWorkflow.test.ts` tests the triggers, the environment, the permissions, the secret names, the place of the config check and the smoke check. `scripts/convex-config-check.test.ts` tests the missing-name failure and the all-set pass. `tests/workflows.test.ts` checks the SHA pins and the timeouts.
4. Not done yet: the list of expected staging problems and the Convex rollback script of `STANDARDS.md` section 9.
