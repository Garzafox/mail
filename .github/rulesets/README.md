# Rulesets

This folder holds the GitHub rulesets of the standard. A ruleset is a repository setting. An agent cannot apply it from a pull request. The owner applies it once for each new repository.

## Files

| File                            | Effect                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------- |
| `require-pr.json`               | `main` needs a pull request. Six status checks must pass. Force push and delete are blocked. |
| `merge-queue.json`              | `main` merges through the merge queue with squash.                                           |
| `protect-release-branches.json` | Only an integration can create or update `staging` and `production`.                         |
| `cant-delete.json`              | Nobody can delete or force-push `main`, `staging` or `production`.                           |

The six required checks are `Verify`, `E2E smoke (chromium)`, `Secret scan`, `Code scan`, `PR evidence` and `AI review`. The `integration_id` 15368 is GitHub Actions.

## Apply them

1. Push the repository to GitHub.
2. Wait for the first CI run on `main`. GitHub learns the check names from that run.
3. Add the secret `CLAUDE_CODE_OAUTH_TOKEN` (see `README.md`, "Owner steps").
4. Run this command from the repository root.

```bash
for file in .github/rulesets/*.json; do
  gh api -X POST "repos/{owner}/{repo}/rulesets" --input "$file"
done
```

5. Open Settings, Rules, Rulesets. Check that all four rulesets show `Active`.

## Update a ruleset

1. Run `gh api repos/{owner}/{repo}/rulesets` and copy the `id` of the ruleset.
2. Edit the JSON file in a pull request.
3. After the merge, run `gh api -X PUT "repos/{owner}/{repo}/rulesets/<id>" --input <file>`.

## Check for drift

The workflow `.github/workflows/rulesets-drift.yml` runs each Monday. It compares the live rulesets with these files. On a difference, it opens an issue or adds a comment to the open one, and the run fails. It never changes a ruleset.

1. Run `node scripts/rulesets-drift-cli.ts check` to compare by hand.
2. Run `node scripts/rulesets-drift-cli.ts export` to write the live rulesets to these files.
3. Commit the changed files in a pull request.

### Owner step: the token

The workflow token cannot read the bypass actors. The workflow uses the secret `RULESETS_READ_TOKEN` when it exists.

1. Open GitHub, Settings, Developer settings, Fine-grained tokens.
2. Create a token for this repository only. Give it the permission `Administration: Read` and no other.
3. Run `gh secret set RULESETS_READ_TOKEN --repo <owner>/<repo>` and paste the token.
4. Run `gh workflow run "rulesets drift" --repo <owner>/<repo>` and check that the run passes.

## Notes

1. A private repository on a free plan cannot enforce rulesets. The `POST` call then fails with a plan error. Use a paid plan or make the repository public.
2. The `bypass_actors` list is empty. Add the deploy integration of the project to `protect-release-branches.json` when you add a promote workflow.
3. Set `required_approving_review_count` to 1 and `require_code_owner_review` to true when a second person joins the project.
4. A job skipped by the docs-only path filter counts as passed for a required check.
