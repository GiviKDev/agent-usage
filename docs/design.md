# Design decision • start with attribution

Original prototype rationale. For the current decision record see [architecture](architecture.md) and [validation gates](validation.md). Before any consented pilot, read the [Copilot safety and signal checks](copilot-evidence.md). The leaf-only rule below concerns tokens, not every usage measure.

The developer should be able to work on an existing issue, switch to an unrelated PR, and resume the issue without opening another conversation. The primary unit of work is a GitHub issue or PR. A session can contain many turns. A turn can cause many model calls, retries and tool executions.

## Original manual fallback

The [automatic workflow](architecture.md#automatic-attribution) supersedes this as the default. These controls are optional recovery tools only.

1. In a trusted workspace choose **Agent Usage: Start or switch work**. Paste an issue or PR URL, or select a recent item. Confirm the repository. The status bar shows the selected item for the chosen conversation.
2. Continue in the ordinary VS Code Copilot chat or agent surface. Snapshot the selection when a turn begins. Switching during a tool call affects the next turn only. Keep concurrent worktrees and conversations separate.
3. **Review unassigned usage** lists local timestamps and counts for unmatched turns. Assign them explicitly. If the editor cannot expose a stable conversation identity, offer a post-session picker by trace and time. Never use the last workspace-wide selection as a silent fallback.
4. **Preview work report** separates measured usage, coverage gaps, planned effort and reviewed actuals. Publishing an aggregate to GitHub is a separate user action.

These are proposed commands. Today's working interface is the VS Code Tasks menu and CLI.

## Architecture and ownership

| Part                              | Responsibility                                                                                                 | Boundary                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Node core and CLI now             | Validate, deduplicate, group, show gaps, run fixtures                                                          | No VS Code dependency or network                                      |
| Source adapter next               | Read a consented local export, follow parent links, normalize supported leaf calls                             | No prompt scraping, undocumented chat databases or credentials        |
| Local SQLite ledger               | Store stable event keys, source version, parent links, time windows, manual corrections and estimate revisions | Per user, outside checkout, delete by project, configurable retention |
| Thin TypeScript VS Code extension | Commands, status, review, workspace trust, source health                                                       | Only after a stable correlation path is demonstrated                  |
| Optional GitHub adapter           | Resolve issues, PRs and references, retrieve reviewed estimates, preview one versioned summary                 | Begin read-only, opt in to narrowly scoped writes later               |
| Optional skill or MCP tool        | Explain coverage, propose an estimate, query reviewed summaries                                                | Cannot meter its own usage reliably                                   |

Use one rules engine for CLI and editor. Plain ES modules keep the proof executable without a build. Add TypeScript contracts and a bundled extension once source fixtures stabilize. Keep mise as the entry point locally and in CI, and prek for fast deterministic checks. No hosted service is needed for the pilot.

## What to measure

- Snapshot estimates before delivery. Store planned developer minutes, planned agent minutes, and optional credit budget independently, with author, timestamp, model assumptions and revision. Retain the original estimate after a scope change.
- Actual developer time comes from a user-controlled timer or confirmed entry. Show overlapping agent sessions as both total runtime and merged wall-clock intervals. Never add agent duration to human time to infer labor saved. A chat timestamp cannot measure developer effort.
- Track observed model input and output by model and source. Preserve cache and reasoning breakdowns only when defined by that provider. Never add a subset to its parent. Count retries with distinct IDs. Deduplicate repeated exports of the same call. Ignore tool events and aggregate agent totals for summation.
- A single work reference receives the turn. Multiple refs stay in one shared bucket until the developer chooses a split with weights totaling 100%. Multiple PR links add context only. An unresolved call remains unassigned. Check conservation separately per unit.
- Report missing counts alongside partial totals. Coverage denominators include observed calls only. Unsupported editors, inline completions and remote agents require independent validation. No extrapolation to all activity.
- Separate provider-reported credits, estimated API-equivalent cost and billed currency. Require a defensible source for any number. Reconcile comparable account totals only over matching periods, products and models. Keep residuals visible. No allocation of an account bill by token share.
- A later GitHub publication can keep an issue as the canonical record, point related PRs back to it and update one marked summary idempotently. Use stable repository IDs with item numbers. Restrict each author to their own contribution until a shared aggregation design prevents overwrites.

## First experiment • disposable personal project

[VS Code monitoring](https://code.visualstudio.com/docs/agents/guides/monitoring-agents) describes experimental Agent Host settings and distinct providers. [VS Code usage](https://code.visualstudio.com/docs/agents/guides/optimize-usage) and [GitHub billing](https://docs.github.com/en/copilot/how-tos/manage-and-track-spending/monitor-ai-usage) answer different questions. [Hooks](https://code.visualstudio.com/docs/agent-customization/hooks) can provide boundaries, but a matching identifier must be demonstrated.

1. Use an isolated personal VS Code profile with no customer code, credentials or private workspace open. Record versions, harness, model and existing settings. Confirm applicable policy and environment overrides. Stop if content capture or external routing is enforced. Even metadata can contain paths and sensitive tool details.
2. For a permitted Agent Host session only, use user settings `chat.agentHost.otel.enabled = true`, `chat.agentHost.otel.exporterType = "file"`, `chat.agentHost.otel.outfile` set to an absolute private file outside Git, and `chat.agentHost.otel.captureContent = false`. These are experimental. Other extension-hosted harnesses use different settings. Do not commit settings or enable them for an entire team.
3. In session A perform one simple change for issue 42, one multi-call change for issue 57, then a shared request. Start session B on an existing PR while A is active. Include a canceled turn, retry and an unassigned turn. Record expected attribution manually. Restore the previous settings and close the pilot profile after the run.
4. Run `mise run probe -- "PATH_TO_PRIVATE_EXPORT"`. Compare only counts locally. Inspect field names and parent relationships locally before selecting an adapter. Compare with the UI for each supported mode. Never upload the raw trace. Dispose of it after the experiment.
5. Establish whether each leaf chat span can be joined to a conversation and a single turn via stable identifiers. Check the session on the root, child span parentage, retries and subagents. Verify hook IDs separately if needed. Do not log hook payloads. Timestamps alone cannot resolve concurrent work.
6. Promote automatic assignment only if every assigned call in the controlled case matches the manual reference, no event is counted twice, and replay produces identical totals. Otherwise ship manual review first. Re-run the matrix on each supported version and harness.

## Small delivery milestones

1. **Done on synthetic data** • CLI, schema examples, coverage probe, tests, VS Code tasks and local hook.
2. **Evidence needed** • Run the pilot. Add one redacted structural fixture per supported format, without real IDs or content. Implement normalization and an explicit unsupported-mode indicator.
3. **Dogfood** • Add SQLite replay and corrections, then a picker and review panel. Verify reloads, parallel windows and time tracking before enabling any writes.
4. **Share** • Add read-only GitHub lookups, preview and optional idempotent publishing. Test conflicts, deleted items, multi-author summaries and permissions. Add a short public architecture walkthrough using synthetic numbers only.

Success means a developer can explain each total, correct a mistaken association and see what remains unknown. Do not use this data to rank engineers.
