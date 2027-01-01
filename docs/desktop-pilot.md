# Desktop Copilot pilot: skill plus AHP

2026-12-31 · Windows x64, VS Code 1.151.1 (5333c1dd678257d8b3d71cbd683e0923ad2d3d0d), negotiated Agent Host Protocol 1.2.0. One folderless Copilot Fusion chat launched in the Agents window comparison runner (editor provider `copilotcli`, not a separate terminal CLI). A separate Codex control was not counted. No extension, custom server, exporter or database.

## Live results

The independent test driver assigned fictional exercises to #3, #4, #3 and #3 in the same chat. Four completed turns had distinct IDs, start times, durations, inclusive input/output, cached input, Copilot nano-AIU and four distinct last service request identifiers. Two consecutive projections matched. Only aggregate results are recorded here: **97,560 input tokens, 147 output tokens, 59,629 cached tokens and 541,079,000 nano-AIU**. Cached tokens are not additional input. This is a controlled sample, not the implementation cost of those issues or an invoice.

- After each of the first three turns the chat summary counter matched the running sum of the settled per-turn charges. Later the summary field was absent; an idle summary is not a durable ledger. A session counter embedded in a turn could lag by one turn.
- A fourth turn used one arithmetic tool. Final-call input was **20,323** but inclusive turn input was **40,554**. Output was **5 vs 70**. Use inclusive totals once, never add direct or final-call counts. One service request ID per turn does not prove full request enumeration.
- The [CLI discovery path](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/cli/src/commands/agent_ps.rs) worked against the running editor. The [published endpoint](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/cli/src/commands/agent_endpoints.rs) accepted a read-only [AHP handshake](https://microsoft.github.io/agent-host-protocol/specification/lifecycle/) and subscription. Only logs were advertised as telemetry. The measurements came from [chat state](https://microsoft.github.io/agent-host-protocol/specification/chat-channel/) and [VS Code usage metadata](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/platform/agentHost/common/meta/vscode/agentUsageMeta.ts), not OTel.
- This corrects the earlier access assessment. It does **not** establish a content-free subscription, automatic GitHub binding, exhaustive request history, or parity with workspace-backed sessions. The issue labels came from the driver, not from usage fields. Test a workspace-backed disposable chat and independent submission receipt next.

## Local session lookup

[ADR 4](architecture.md#adr-4--local-ahp-processing) permits local in-memory processing after opt-in. Use a trusted checkout and CLI. Run `mise exec -- node src/ahp-pilot.ts --session REF` with the exact current session URI or main session link obtained from the host. The reference is a selector, not authentication. Never accept it from untrusted issue text. No automatic scans of message bodies, background listeners or external telemetry.

The helper requires exactly one Copilot chat on the matching editor host. It rejects nested links and ambiguous sessions. Exact selection also worked in the repository-backed trial below. The local output includes a pseudonymous active turn when available and settled history. Do not retain the command in shared logs. An absent active handle does not authorize a timing fallback.

In a follow-up on the disposable chat the Copilot shell reported none of twelve candidate environment variables. The host's current-session tool and CLI instead produced a unique session match with one chat. This is not proof every harness exposes the same tool. Use the [delivery workflow](../.agents/skills/github-delivery/references/usage.md) for the local preview. On the three independently labeled #3 exercises the preview returned 77,507 input, 121 output and 289,124,000 nano-AIU; it excluded the #4 turn and subsequent experiments. This validates selection, not automatic issue ownership.

## Reproduce the controlled experiment

Use a trusted checkout, trusted VS Code CLI on PATH, no debug logging, and a disposable folderless Copilot chat containing only fictional data. The endpoint discovery command returns credentials: never run it into a terminal, log or file. The helper reads it in memory only. The CLI lists session summaries including titles internally; a selected chat subscription receives messages, responses and drafts in memory. The CLI discards content after projection. The following comparison procedure uses fictional tasks for reproducible tests; it is not the ordinary session lookup path.

1. With explicit pilot consent, run `mise run ahp-pilot -- --list` before and after creating the fictional chat. Compare local handles. Do not select the newest chat by time or guess among candidates. The list exposes session creation time, not a message timestamp.
2. For the independently identified disposable chat run `mise run ahp-pilot -- --fictional-chat HANDLE`. Use a trusted local terminal; do not publish handles or output. The [helper](../src/ahp-pilot.ts) accepts only this editor protocol version and local Windows pipes. The ws dependency supports a custom named-pipe connection without implementing WebSocket framing. No live reads run in tests or hooks.
3. Read after settlement. Match on chat and turn handles, replacing previous snapshots. Null means unavailable. Never add repeated reads. A cursor indicates possible truncation; its absence does not prove full history. Inspect only aggregate counts. Do not send chat snapshots to a model or GitHub.
4. A skill running inside a turn cannot know its final usage. Reconcile on the next checkpoint, not recursively. Preserve unresolved ownership when independent task evidence is absent. These are turn receipts, not leaf events for the delivery CLI.

## Repository-backed switch trial

Windows, VS Code 1.151.1, local editor AHP 1.2.0, Copilot provider. The driver created a repository-backed session through the editor endpoint and dispatched controlled exercises using [AHP actions](https://github.com/microsoft/agent-host-protocol/blob/main/docs/specification/subscriptions.md). This was not a manual UI session. No GitHub issues or estimates were changed.

- **Setup failure:** Copilot invoked the delivery skill and current-session tool. The editor created an isolated worktree from main, without the local feature branch or checkout-specific mise binary. The driver cancelled the setup turn at shell confirmation instead of approving an invalid command. This turn still reported 91,495 input tokens and 474,294,000 nano-AIU. Cancellation is not free. The preview now counts explicitly selected cancelled turns once and reports their count; missing quantities stay unknown.
- **Successful observation:** three subsequent turns targeted #3, #4, #3 in one chat. Each current-session tool result matched the expected AHP session. The external helper read 104,193 input and 171 output tokens for the two completed #3 exercises and 52,239 input and 29 output for #4. Adding the cancelled #3 setup twice in one selection yielded 195,688 input, 2,067 output and one cancellation. These are experiment totals, not actual delivery costs. The driver selected the handles from independent test labels. Do not infer automatic attribution or in-agent helper execution.
- **Replay limits:** only one of the three completed exercises was still active at the first post-dispatch poll. Earlier handles stopped matching on a later read of the same session; newly read handles worked on two consecutive reads. Token and nano-AIU totals remained consistent, but one duration changed from 3,668 to 3,447 ms. Cause unknown. Fail closed on stale handles. Do not remap by amount, timestamp or position, or append a refreshed snapshot as another charge.

Next: make the helper available inside a fresh worktree and verify the skill records a host-bound receipt at submission. Test short turns, cancellation and replay across host lifecycle changes before enabling automatic GitHub updates.

## Local suggestion trial

Windows, VS Code 1.151.1, AHP 1.2.0. A controlled client submitted four more fictional messages to the same repository-backed Copilot chat. The driver knew the expected labels; the helper received only the host session reference and repository. It ran **after** settlement, without polling or supplied turn handles. It did not require the model to invoke a skill.

| Exercise                      | Result             |  Input | Output |   Nano-AIU |
| ----------------------------- | ------------------ | -----: | -----: | ---------: |
| Switch to #3, then back to #3 | Two proposed turns | 52,201 |     69 | 57,418,500 |
| Switch to #4                  | One proposed turn  | 26,046 |     63 | 30,212,000 |
| Compare #3 and #4             | Unassigned         | 26,147 |     56 | 30,135,500 |

The snapshot contained nine settled turns. Six were unassigned, including the comparison and the earlier, longer exercises. The three direct commands matched; this is not a general accuracy estimate. The command run from the isolated worktree with mise targeting the trusted checkout returned the same grouping. An intentionally mismatched repository failed. The driver invoked the helper, not Copilot. No GitHub write or durable binding occurred.

Use `--session REF --suggest OWNER/REPO` only for a single local workspace directory whose GitHub origin matches. Only a whole user instruction with one target is eligible. Supported verbs include implement, fix, review, switch to, switch back to and work on. Extra prose, multiple references, foreign repositories, assistant text and implicit continuations do not match. Unknown or active turns do not enter settled totals. This deliberately trades coverage for fewer false assignments. Treat results as proposals, not trusted receipts; validate the target and scope before use. The original metadata-only output remains available without this flag.

## Assistant handoff and GitHub round trip

Windows, VS Code 1.151.1, same isolated Copilot chat. The driver supplied the [skill rule](../.agents/skills/github-delivery/references/usage.md#assistant-handoff) directly for four fictional messages. A separate local read after settlement matched the intended task, a natural-language follow-up without an issue number, a switch, and a comparison. No automatic skill discovery was tested here. The nine previous turns were not part of this trial; the CLI reports the entire available snapshot, not just the trial.

| Scope                        | Turns | Input tokens | Output tokens | Summed turn ms |    Nano-AIU |
| ---------------------------- | ----: | -----------: | ------------: | -------------: | ----------: |
| First exercise and follow-up |     2 |       52,696 |           349 |         11,018 | 374,145,000 |
| Switched task                |     1 |       26,711 |           398 |          4,767 |  49,835,000 |
| Comparison, unassigned       |     1 |       27,154 |           151 |          2,618 |  39,825,500 |

A private Project draft held a 60,000 ms trial estimate before the run. An explicit operator-driven GitHub CLI update preserved that baseline and added only reviewed aggregate trial metrics (18,403 ms, 41,597 ms below baseline). Exact readback succeeded and a second comparison required no write. This tests a draft body, not an automated publisher, structured issue fields, forecast quality, human effort or invoice cost. The account-level field discovery endpoint required an additional OAuth scope. No account schema or public work item was changed.

The handoff is untrusted. A forged last line, ambiguous follow-up or model error may still yield a wrong proposal. The negative fixtures exercise conflicting references, duplicate markers, quotes, tool output, cancellations and non-user origins. Do not treat this controlled sample as a production accuracy estimate.
