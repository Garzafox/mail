# Runbook: roll back a release

Status: ready for use. Adapt the deploy commands to the host of the project.

## When to use it

Use this runbook when a release breaks the site, or when the health gate fails and the old version still serves.

## Steps

1. Turn off the feature with its kill switch if the cause is one feature. Set `FLAG_KILL_<NAME>=1` in the Convex environment. See `convex/lib/flags.ts`. Check the site. Stop here if it works.
2. Find the last good commit. Run `git log --oneline origin/production`.
3. Re-deploy the image of the last good commit. Do not rebuild. Use the host tool or the promote workflow with the SHA input.
4. Run the health gate against the host.

   ```bash
   HEALTH_BASE_URL=https://example.com EXPECTED_SHA=<good-sha> EXPECTED_ENV=production .github/scripts/health-gate.sh
   ```

5. Check the Convex functions. If the release changed the schema or the public API, deploy the previous Convex functions too. Use expand and contract so that old clients keep working.
6. Open an issue that describes the failure. Add a test that would have caught it.
7. Write a dated entry for the incident in `docs/runbooks/incidents.md` (create the file on first use).

## Failed config check in a release

Use this part when the release has a config check and the check fails. See `STANDARDS.md` section 9.

1. If the check before the Convex deploy fails, nothing is deployed. Fix the variable in the Convex environment. Start the release again.
2. If the check after the deploy fails, a script deploys the Convex code of the `production` branch again. The frontend did not move, so both halves run one commit.
3. Read the run summary. It says if Convex was rolled back.
4. The script does not roll back when a migration ran, because the old code may not read the migrated data. It does not roll back when the `production` branch already records this commit. It does not roll back when Convex refuses the old schema.
5. After a rollback, or in these three cases, run the config check against production. Find out if the check or the variable is wrong.
6. Fix the variable, or fix the check on `main` and let it reach `staging`. Start the release again.
7. Write a postmortem. Copy `docs/postmortems/TEMPLATE.md`.

Reference implementation: Project A `.github/scripts/convex-rollback.sh`.

## Limits

A database change cannot roll back with the code. Plan each schema change as two releases: first add, then remove.

## Related

- Postmortems: `docs/postmortems/README.md`.
