# Runbook: restore the mail data

Status: ready for use. ADR 0031 records the backup design.

## How the backup works

```mermaid
flowchart LR
    convex[(Convex production)] -->|convex export with file storage| zip[export.zip on the runner]
    zip -->|age to owner and offline| enc[export.zip.age]
    zip -->|deleted| gone[no plaintext stays]
    enc -->|S3 API| bucket[(R2 bucket, newest 30)]
    bucket --> drill[restore drill each quarter]
```

1. `.github/workflows/backup-offsite.yml` runs each night at 09:00 UTC.
2. Each backup is `convex/<UTC time>-<sha>.zip.age` in the bucket.
3. Only the `owner` key and the `offline` key open a backup. The CI key cannot.
4. A failed run opens the issue "Off-site backup failed".

## When to use it

1. Data is lost or damaged in Convex production.
2. The Convex account is lost.
3. Each quarter, for the drill.

## Restore

Do these steps on the owner machine. Never put the plaintext export in the repository.

1. Make a private folder: `mkdir -m 700 ~/mail-restore && cd ~/mail-restore`.
2. List the backups: `aws s3 ls --endpoint-url <endpoint> s3://<bucket>/convex/`. Use the values of the `BACKUP_S3_ENDPOINT` and `BACKUP_S3_BUCKET` variables.
3. Download the backup that you need: `aws s3 cp --endpoint-url <endpoint> s3://<bucket>/convex/<name>.zip.age .`.
4. Decrypt it with the owner key: `age -d -i ~/.config/sops/age/keys.txt -o export.zip <name>.zip.age`. If the owner key is lost, use the offline key from the paper.
5. Choose the target:
   - For a drill, use a new Convex deployment that holds no data. Never use production.
   - For a real restore, use production only after a second look at the damage. First take a new backup with "Run workflow".
6. Import the export: `npx convex import --deployment <target> --replace-all export.zip`. Convex asks before it deletes documents. Read the prompt.
7. Check the data. See "Drill checklist".
8. Delete the plaintext: `rm -P export.zip <name>.zip.age`, then `cd ~ && rmdir ~/mail-restore`.
9. Write a dated note of the restore or the drill in an issue. Name the backup, its date and the result.

## Drill checklist

Do the drill each quarter. Also do it after a change to the schema or to the backup workflow.

- [ ] The newest backup is less than 26 hours old.
- [ ] The bucket holds 30 backups or fewer.
- [ ] The owner key opens the backup.
- [ ] The offline key opens the backup.
- [ ] The import into a new deployment passes with no error.
- [ ] Each table of `convex/schema.ts` has the expected count of rows.
- [ ] One attachment of file storage opens.
- [ ] The time from download to checked data is written in the issue.
- [ ] The plaintext export is deleted.

## Backup failure

1. Open the newest run of "Backup off-site". Read the error.
2. "Backup too large": the export is over 2 GiB. Find what grew. Raise `MAX_BYTES` only with a pull request that updates ADR 0031 and its cost.
3. "cannot decrypt": `SOPS_AGE_KEY` does not fit `secrets/prod.ci.enc.yaml`. See `docs/secrets.md`.
4. An S3 error: check the bucket token. It must have read and write access to the bucket.
5. Start the workflow again with "Run workflow". Close the issue after a green run.

## Owner setup

The backup job skips, green, until these steps are done. The run shows a "Backup skipped" notice with the names that are absent.

1. In Cloudflare, enable R2. Make a bucket named `gggfox-mail-backup` with no public access.
2. Add a lifecycle rule to the bucket: delete objects with the prefix `convex/` after 35 days.
3. Make an R2 API token with "Object Read & Write" for the bucket `gggfox-mail-backup` only.
4. In GitHub, open Settings, Environments, `production`. Add the secret `BACKUP_S3_ACCESS_KEY_ID` (the access key ID of the token).
5. Add the secret `BACKUP_S3_SECRET_ACCESS_KEY` (the secret access key of the token). Use the GitHub page or `gh secret set BACKUP_S3_SECRET_ACCESS_KEY --env production`. The command reads the value from the prompt.
6. Add the variable `BACKUP_S3_ENDPOINT`: `https://<account id>.r2.cloudflarestorage.com`.
7. Add the variable `BACKUP_S3_BUCKET`: `gggfox-mail-backup`.
8. Put a real `CONVEX_DEPLOY_KEY` in `secrets/prod.ci.enc.yaml` (issue #13 needs it too).
9. Open Actions, select "Backup off-site" and select "Run workflow". Check that the run is green.
10. Do the drill once. Use "Drill checklist".
