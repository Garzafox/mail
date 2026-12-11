# 0031. Off-site backup of Convex

Status: accepted
Date: 2026-12-11

## Context

All mail lives in Convex: the tables and the attachments in file storage. Convex keeps its own backups, but they go with the Convex account. Issue #14 asks for a nightly copy outside Convex, encrypted to an age public key, with a size limit and a retention limit.

## Decision

1. `.github/workflows/backup-offsite.yml` runs each night at 09:00 UTC (03:00 in Mexico City) and by hand.
2. It runs `convex export --include-file-storage` against the production deployment. The key is `CONVEX_DEPLOY_KEY` from `secrets/prod.ci.enc.yaml`.
3. It encrypts the ZIP file with `age` to the two holders `owner` and `offline` of `.sops.yaml`. The CI key `ci_prod` is not a recipient, so CI cannot open a backup.
4. It uploads the file to a private S3-compatible bucket at `convex/<UTC time>-<sha>.zip.age`.
5. Limits: an export over 2 GiB fails the run and uploads nothing. The workflow keeps the newest 30 backups and deletes the older ones. A bucket lifecycle rule of 35 days is the second limit.
6. A failed or cancelled run opens or updates the issue "Off-site backup failed".
7. The job skips green until the owner adds the bucket secrets and a real `CONVEX_DEPLOY_KEY`.

### Target

| Option                         | Cost each month                                                                                     | Account                        | Verdict  |
| ------------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------ | -------- |
| Cloudflare R2                  | 0 USD up to 10 GB-month. Then 0.015 USD for each GB-month. No egress fee.                           | Cloudflare account, R2 enabled | Chosen   |
| Backblaze B2                   | 0 USD up to 10 GB. Then about 0.006 USD for each GB-month. Egress fee over 3 times the stored data. | New Backblaze account          | Second   |
| GitHub Actions artifact        | 0 USD                                                                                               | None                           | Rejected |
| A volume on the Dokploy server | 0 USD                                                                                               | None                           | Rejected |

1. We chose R2 because restore downloads are free and the expected size is small. 30 backups of 100 MB are 3 GB, inside the free tier.
2. The worst case at the size limit is 30 backups of 2 GiB, about 64 GB. That is about 0.80 USD each month.
3. We rejected the GitHub artifact: the repository is public, and any signed-in GitHub user can download an artifact of a public repository. Its retention is also at most 90 days.
4. We rejected the Dokploy server: it is not off-site from the app, and one disk failure loses both.
5. The workflow uses the S3 API only. Another S3-compatible provider works with a change of the endpoint variable.

If the owner has no Cloudflare account, the owner makes one. Issue #14 asks the owner. An agent makes no account and no key.

## Consequences

1. Easier: a lost Convex account or a deleted table does not lose the mail.
2. Harder: a restore needs the owner key or the offline key. CI cannot test a restore. The owner runs the drill each quarter (`docs/runbooks/restore.md`).
3. Checks: `tests/backupOffsite.test.ts` tests the recipients, the size limit, the retention limit, the skip path and the workflow gates. `tests/workflows.test.ts` checks the SHA pins and the timeouts.
