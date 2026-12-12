# Secrets

The app keeps each secret as SOPS ciphertext in `secrets/`. The repository is public, so only ciphertext goes in. age keys encrypt the files. `.sops.yaml` lists the age public keys. ADR 0025 records the decision.

Agents never read, print or create a secret value or an age private key.

## Status

The owner has not made the age keys yet (issue #17). Until then:

1. `.sops.yaml` holds placeholder recipients. Each starts with `PLACEHOLDER_AGE_KEY_`.
2. Each file in `secrets/` is plain YAML. Each value is the word `PLACEHOLDER`.
3. `sops` refuses to encrypt with a placeholder recipient. Nobody can encrypt a real value to a wrong key by mistake.

`tests/sopsRecipients.test.ts` accepts two states only:

| State       | `.sops.yaml`                          | Values in `secrets/`                       |
| ----------- | ------------------------------------- | ------------------------------------------ |
| Placeholder | All keys start `PLACEHOLDER_AGE_KEY_` | All `PLACEHOLDER`, no `sops:` block        |
| Real        | All keys are age public keys          | All `ENC[AES256_GCM,...]`, recipients pass |

A mix of the two states fails the test.

## Recipients

| Alias     | Holder                                                           | Can open  |
| --------- | ---------------------------------------------------------------- | --------- |
| `owner`   | The age key on the machine of the owner                          | All files |
| `offline` | The offline copy: a second age key, kept off line, on paper      | All files |
| `ci_prod` | The `SOPS_AGE_KEY` secret of the GitHub Environment `production` | All files |

The two holders, `owner` and `offline`, open every file. If the owner machine is lost, the offline copy opens the files.

The alias `ci_staging` is the `SOPS_AGE_KEY` secret of the GitHub Environment `staging`. It opens only `secrets/staging.ci.enc.yaml`, together with `owner` and `offline`. `ci_prod` does not open that file. The file holds the same three names as `secrets/prod.ci.enc.yaml`: the staging Convex deploy key, the same Dokploy key and the staging app ID.

## Files

| File                          | Used by                                   | Recipients                       |
| ----------------------------- | ----------------------------------------- | -------------------------------- |
| `secrets/prod.enc.yaml`       | Convex production environment (runtime)   | `owner`, `offline`, `ci_prod`    |
| `secrets/prod.ci.enc.yaml`    | Deploy job in CI. Never the web container | `owner`, `offline`, `ci_prod`    |
| `secrets/staging.ci.enc.yaml` | Staging deploy job in CI                  | `owner`, `offline`, `ci_staging` |

The web container gets no secret. Its only variables are `APP_ENV` and `SOURCE_COMMIT`. ADR 0032 records this.

### `secrets/prod.enc.yaml`

| Name                    | Use                                                          |
| ----------------------- | ------------------------------------------------------------ |
| `ALLOWED_EMAIL`         | The address of the allowed account                           |
| `GOOGLE_CLIENT_ID`      | Google sign-in client                                        |
| `GOOGLE_CLIENT_SECRET`  | Google sign-in client secret                                 |
| `BETTER_AUTH_SECRET`    | Key that signs the Better Auth sessions                      |
| `RESEND_API_KEY`        | Key that sends mail through Resend                           |
| `RESEND_WEBHOOK_SECRET` | Key that checks the signature of each Resend webhook request |

`convex/lib/env.ts` reads each name once. `CONVEX_SECRET_NAMES` lists them. Code reads `convexEnv().allowedEmail` and `convexEnv().secrets`. Never read `process.env` in other files.

### `secrets/prod.ci.enc.yaml`

| Name                | Use                                   |
| ------------------- | ------------------------------------- |
| `CONVEX_DEPLOY_KEY` | Key that deploys the Convex functions |
| `DOKPLOY_API_KEY`   | Key that starts a deploy on Dokploy   |
| `DOKPLOY_APP_ID`    | The Dokploy application to deploy     |

`.github/workflows/deploy.yml` decrypts this file with the `SOPS_AGE_KEY` secret of the GitHub Environment. It gives each value only to the step that uses it.

### GitHub Environments

| Environment  | Secret         | Variable          | Branch |
| ------------ | -------------- | ----------------- | ------ |
| `production` | `SOPS_AGE_KEY` | `VITE_CONVEX_URL` | `main` |
| `staging`    | `SOPS_AGE_KEY` | `VITE_CONVEX_URL` | `main` |

`VITE_CONVEX_URL` is not a secret. The browser bundle holds it. The variable `VITE_CONVEX_SITE_URL` (`https://<name>.convex.site`) is public too. Attachment download and the smoke check of the deploy need it. The deploy preflight fails without it.

### Local development

`.env.example` holds fake values on `example.test`. Copy it to `.env.local`. Never put a real value in `.env.example`. `tests/fixtureAddresses.test.ts` fails on an address that is not on a reserved domain.

### Off-site backup

The backup workflow reads these from the GitHub Environment `production`. They are not in SOPS. ADR 0031 records the decision.

| Name                          | Kind     | Use                                   |
| ----------------------------- | -------- | ------------------------------------- |
| `BACKUP_S3_ACCESS_KEY_ID`     | Secret   | Access key ID of the bucket token     |
| `BACKUP_S3_SECRET_ACCESS_KEY` | Secret   | Secret access key of the bucket token |
| `BACKUP_S3_ENDPOINT`          | Variable | S3 endpoint URL of the bucket         |
| `BACKUP_S3_BUCKET`            | Variable | Name of the bucket                    |

The workflow encrypts each backup to `owner` and `offline` of `.sops.yaml`. When you rotate one of these recipients, old backups still need the old key. Keep the old key until the last old backup is deleted, 35 days later.

## Put in the real keys (issue #17)

The owner does these steps. An agent does not.

1. On the owner machine, make the owner key: `age-keygen -o ~/.config/sops/age/keys.txt`.
2. Make the offline key on a second, clean machine: `age-keygen -o offline.txt`. Print it. Keep the paper in a safe place. Delete the file.
3. Make the CI key: `age-keygen -o ci.txt`. Put the full content of `ci.txt` in the `SOPS_AGE_KEY` secret of the GitHub Environment `production`. Delete `ci.txt`.
4. In `.sops.yaml`, replace each `PLACEHOLDER_AGE_KEY_...` value with the `age1...` public key of that holder. `age-keygen` writes the public key in its output.
5. Encrypt each file: `sops encrypt --in-place secrets/prod.enc.yaml`. Do the same for `secrets/prod.ci.enc.yaml`.
6. Set each value with the steps in "Set a value".
7. Run `pnpm exec vitest run tests/sopsRecipients.test.ts`. It must pass in the real state.
8. Open a pull request. It gets the `owner-merge` label.

## Set a value

The value never shows on the screen, in the shell history or in the process list.

1. Run this command. Change the file and the name:

   ```sh
   read -rs value && printf 'length: %s\n' "${#value}" && printf '%s' "$value" | node -e 'process.stdin.on("data",(d)=>process.stdout.write(JSON.stringify(String(d))))' | sops set --value-stdin secrets/prod.enc.yaml '["RESEND_API_KEY"]' && unset value
   ```

2. Paste the value and push Enter.
3. Make sure that the printed length is correct.
4. Commit the changed file.

## Rotate a value

1. Make a new value at the provider (Google, Resend, Better Auth or Dokploy).
2. Set the new value with the steps in "Set a value".
3. Open a pull request and merge it.
4. Copy the new value to its runtime. A value of `secrets/prod.enc.yaml` goes to the Convex environment (see "Copy the runtime secrets to Convex"). The deploy job reads `secrets/prod.ci.enc.yaml` at each run.
5. Make sure that the app works with the new value. Use `/healthz` and a sign-in.
6. Revoke the old value at the provider.

## Copy the runtime secrets to Convex

The wizard `scripts/owner-setup-mail-production.sh` does this for production. See `docs/runbooks/production-release.md`.

The Convex functions read the values of `secrets/prod.enc.yaml` from the Convex environment. The owner copies each value. The value goes through a pipe and never shows.

1. Run this command once for each name of `secrets/prod.enc.yaml`. Change the name in both places:

   ```sh
   sops decrypt --extract '["RESEND_API_KEY"]' secrets/prod.enc.yaml | npx convex env set RESEND_API_KEY --prod
   ```

2. Run `npx convex env list --prod | cut -d= -f1`. Make sure that each name is there. The command prints the names only.

## Rotate a recipient

Do this when a key is lost, leaks, or a holder changes.

1. Make a new age key for that holder.
2. Replace the public key of that alias in `.sops.yaml`.
3. Run `sops updatekeys -y secrets/prod.enc.yaml`. Do the same for `secrets/prod.ci.enc.yaml`.
4. If a private key leaked, also rotate each value that the key could open. The old ciphertext stays in the Git history.
5. Run `pnpm exec vitest run tests/sopsRecipients.test.ts`.
6. Open a pull request with the `owner-merge` label.

## Recover

If the owner machine is lost:

1. Type the offline key from the paper into `~/.config/sops/age/keys.txt` on a new machine.
2. Make sure that `sops decrypt secrets/prod.enc.yaml` works. Do not save its output.
3. Make a new owner key. Follow "Rotate a recipient" for `owner`.

If both the owner key and the offline key are lost, nobody can open the files. Make new keys. Make each value again at its provider.
