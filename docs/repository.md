# GitHub-native repository management

Git records [desired settings](../.github/repository.json). GitHub holds actual state. There is no Terraform backend, local state file, cloud account or background synchronization. JSON keeps the policy readable with no extra parser. Use this root only from a trusted checkout; never run privileged tasks against unreviewed PR code.

## Workflow

1. `mise run repo:validate` checks the local allowlist and merge policy without GitHub access. The regular check includes it.
2. For an existing public repository, run `mise run repo:plan -- OWNER/agent-usage`. Replace OWNER with the exact GitHub login. The [GitHub CLI transport](https://cli.github.com/manual/gh_api) uses the authenticated github.com account. Reads require admin visibility into all managed settings. The preview shows the repository ID, current and proposed changed values, and a digest. Treat output as private.
3. For a new personal repository only, add `--create` to the plan. The authenticated login must match. A 404 can mean hidden or absent; it never turns an update into a create. This separate bootstrap proposes an empty **public** repository. Applying it makes the repository name and description visible immediately but does not push code, configure a remote or create a release. An existing name cannot be overwritten by [creation](https://docs.github.com/en/rest/repos/repos#create-a-repository-for-the-authenticated-user).
4. After explicit approval of the exact preview, run `mise run repo:apply -- OWNER/agent-usage --approve DIGEST` (insert `--create` before `--approve` for bootstrap). The command recomputes the plan, refuses drift and [updates](https://docs.github.com/en/rest/repos/repos#update-a-repository) only changed managed fields. It verifies identity and settings afterward. The digest is a stale-plan check, not proof of authorization. No live operation runs from tests, hooks or the default editor task.
5. Serialize writers: read/compare/write is not an atomic lock. On timeout or failed verification, inspect the target and re-plan in existing-repository mode. Never automatically repeat a create. A successful second plan should have empty changes.

Scope is deliberately narrow: description, issues, merge strategies and deletion of merged branches. Public visibility is a precondition, not a setting to flip. No delete, rename, transfer, public release or rule changes. Branch rules need verified check names and publishers first. Keep [owner issue fields and Project associations](github-api.md) separate: `mise run github-preview` compares a fictional snapshot only, not a live API. A [delivery skill](../.agents/skills/github-delivery/SKILL.md) can coordinate issues and PRs without owning repository administration.

## Personal public repository

[CI](../.github/workflows/ci.yml) verifies PRs and main on standard Linux and Windows runners. No project token or privileged event is needed. [Dependabot](../.github/dependabot.yml) checks Actions and pnpm weekly. Enable vulnerability alerts and automated security fixes separately; check that alerts return 204 and fixes are enabled, not paused. Do not auto-merge updates.

[Main ruleset](../.github/main.ruleset.json) is a REST request body separate from the settings reconciler. Inspect existing rulesets and verify both check names and the Actions app ID from a successful PR head. After review, POST once to `repos/OWNER/agent-usage/rulesets` with `--input .github/main.ruleset.json`, or PUT to the verified ruleset ID for updates. Compare the result with `gh api repos/OWNER/agent-usage/rules/branches/main`. When renaming a job, run old and new checks together, then change the rule before removing the old check.

A sole maintainer can merge their own up-to-date PR after checks and thread resolution. No bypass, direct pushes, force pushes or deletion. App binding verifies the publisher, not workflow integrity: review changes to CI and its inputs before merging.

### Personal project

Use a private user project named **agent-usage**. A public repository does not require publishing the planning board.

1. Verify the login and list projects including closed ones. Stop on ambiguous matches or inaccessible state; never infer absence from a permission error.
2. If absent, run `gh project create --owner OWNER --title agent-usage --format json` and verify owner, number and visibility. Inspect links before adopting an existing project.
3. Run `gh project link NUMBER --owner OWNER --repo OWNER/agent-usage`. Verify the repository association and built-in Status field. Linking does not automatically add issues.
4. Keep [owner issue fields](../github/fields.json) separate. Do not duplicate estimates as project columns or change account-wide schema during repository setup. See [field permissions and associations](github-api.md).
