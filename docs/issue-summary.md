# GitHub issue summary pilot

Decision: one ordinary [GitHub issue comment](https://docs.github.com/en/rest/issues/comments) is the shared estimate and observation for this experiment. Its Markdown and [v1 JSON](summary.schema.json) are generated together. Hidden JSON is **public on a public issue**. No database, special branch, Project fields, service or extension. A deleted comment loses the baseline; a consistent edit can change history. Do not use this for billing or audit. Revisit storage if shared writers, retention or integrity become necessary.

## Agent workflow

Use the authenticated GitHub.com CLI in the trusted checkout. Resolve the canonical owner/repository spelling, visibility and issue number first. Examples below are fictional. The commands read GitHub but do not write by default.

```sh
mise run summary -- inspect 'demo/board#42'
mise run summary -- history 'demo/board#12' 'demo/board#17'
mise run summary -- estimate 'demo/board#42' private/estimate.json
mise run summary -- reviewed 'demo/board#42' private/selection.json
```

1. Search closed issues by component, task type and technology. Read the scope and outcomes; exclude unrelated work, parent rollups and the current issue. Pass comparable issue references to history. Only completed issues with a reviewed observation count. It returns the underlying samples, per-unit median, sample count and mean absolute error over matched pairs. Missing is not zero. Explain the selection, sample size and differences. No samples means no historical estimate; use a labelled judgment or leave unknown. Do not pool different providers or incomplete scopes.
2. Before implementation use the [estimate shape](../examples/estimate.json), not its fictional numbers. Nonnegative safe integers or null; all null records an unknown baseline. Preserve the original. Do not backfill after work starts. Keep assumptions in the issue description. Developer effort is estimate-only. Summed turn milliseconds can overlap. Cached tokens are not extra input. Nano-AIU are not money.
3. At a checkpoint use the [selected-turn procedure](../.agents/skills/github-delivery/references/usage.md). Only after independent issue binding review, supply the exact local aggregate from the AHP pilot's `--preview` as the selection file. Never redirect an entire snapshot. Do not use suggestions or assistant handoffs. The tool checks shape, not truth. Use the complete reviewed selection for one chat, never a delta. Missing measurements suppress that metric. If the issue spans chats or scope is uncertain, do not replace the prior observation with one chat's subtotal. Leave it unresolved. Never retain conversation content.
4. Show the proposed comment, issue URL, visibility and evidence. Only with explicit approval repeat the same estimate or reviewed command with `--publish DIGEST` using that preview's digest. The digest binds the proposed change to the account, destination and previous comment; it does not grant permission. Inspect after publication. Link the issue from the PR; do not copy the totals into a second record.
5. The current account must own the single marked comment. Ambiguous, foreign or noncanonical records block processing. Only one writer per issue: re-reading is not an atomic lock. On a timeout or conflict inspect first; never retry blindly. A changed proposal needs fresh review.

## Evidence

On 2027-01-01, GitHub CLI 2.108.0 read the open validation issue and two completed issues. No v1 history existed. A fictional baseline preview was local only. [Synthetic integration tests](../tests/summary.test.ts) drive the AHP projection through a simulated paginated GitHub API. The subsequent [public pilot](https://github.com/GiviKDev/agent-usage/issues/8#issuecomment-8277078192) verified a live POST before implementation, PATCH after settlement, preserved baseline and unchanged replay with exactly one comment.

The local VS Code editor AHP 1.2.0 driver cancelled an initial malformed submission without a message origin. Its usage is unknown, not zero. In a fresh Copilot session, one controlled, user-origin submission produced the [regression test](../tests/unknown-estimate.test.ts) in an isolated worktree. The active ID matched the driver but the settled ID differed. A local exact match against the independently submitted test instruction in the designated chat, the resulting file and two consistent aggregate reads supported this one selection. No matching by timing or array position. Do not generalize to repeated instructions. The measured scope excludes setup, orchestration, prior implementation and validation. Automatic ownership, cross-chat totals and predictive accuracy remain unverified.
