# Copilot: can a work selection follow an ordinary chat?

Evidence review: 2026-12-31. Documentation, not a live capture. The links below
are rolling references. A documented field is a candidate for a versioned
adapter, not a guarantee that a particular installation emits it.

**Recommendation:** test VS Code's Copilot harness in Agent Host first. Start
with review of top-level invocations, not automatic assignment. Separately test
a session-local CLI command as a positive control. The missing link is from
the developer's selection to the exact user submission, not merely from a
token count to a session.

## Three different capture paths

| Surface                                                                                                                          | Documented behavior                                                                                                                                                | Engineering decision                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [VS Code Agent Host](https://code.visualstudio.com/docs/agents/guides/monitoring-agents)                                         | Experimental user-only `chat.agentHost.otel.*`; file exporter produces JSON Lines. Host metadata and native Copilot runtime spans coexist.                         | Use a disposable private file, not the editor's internal storage. Test actual shape and signal mix. A host session span is not one user request.        |
| [Extension-hosted VS Code](https://code.visualstudio.com/docs/agents/guides/monitoring-agents#_what-gets-collected)              | Separate `github.copilot.chat.otel.*` settings. A `copilot-chat` wrapper may parent `github-copilot` spans. Older Local harness is deprecated.                     | Do not bill a wrapper or adopt Local as the target. Detect harness explicitly; service name alone cannot distinguish the CLI from Agent Host.           |
| [Standalone Copilot CLI/runtime](https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference) | `COPILOT_OTEL_FILE_EXPORTER_PATH` enables file export including non-trace signals. Terminal sessions can produce independent roots, not children of editor traces. | Separate capture profile. Preserve the same source namespace on re-import and rotation. Do not concatenate editor and CLI totals for the same activity. |

Do not generalize to inline completions, cloud jobs, remote hosts, Claude or
Codex behind the same editor. A model name does not identify the harness.

## Which row owns each number?

The [runtime trace contract](https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference#traces)
is more specific than the VS Code overview. Validate it for the embedded
runtime before enabling any of these rules there.

1. **User submission:** one top-level runtime `invoke_agent` wraps one user
   message. Its identity is the scoped trace and invocation span, not the
   session. Nested agents also emit invocations. Walk explicit parent edges
   through planning, tools and subagents; defer unresolved ancestors. Never
   promote an apparent orphan to a chargeable root merely because its parent
   has not arrived.
2. **Inference:** count each distinct runtime client `chat` span once. Keep
   `gen_ai.conversation.id`, `github.copilot.turn_id`,
   `github.copilot.interaction_id` and `gen_ai.response.id` distinct. Test
   their cardinality; a model round-trip need not be a user submission.
   Requested and resolved models can differ. Keep compaction
   (`github.copilot.request.type=compaction`) separate from retries; neither
   proves waste. A span may not expose underlying network attempts.
3. **Tokens:** retain observed `gen_ai.usage.input_tokens` and
   `output_tokens` separately. Cache reads, writes and reasoning are
   breakdowns, not extra totals. Check runtime `cache_write.input_tokens`
   versus editor `cache_creation.input_tokens` under the same usage prefix;
   validate semantics before mapping. Preserve nulls and flag conflicting
   aliases. Never add aggregate invocation tokens or metric counters.
4. **AI units:** GitHub explicitly directs consumers to read
   `github.copilot.nano_aiu` **only on the top-level runtime invocation**.
   Ignore copies on children for summation. Store exact integers (10⁹ nano
   AIU per AIU); missing root value means unknown, not zero. A shared root
   stays shared even if individual calls can be classified.
   `github.copilot.cost` is a multiplier, not currency. This is a different
   aggregation rule from tokens, not an exception to conservation.

## Where to attach the selection

- [VS Code extensibility](https://code.visualstudio.com/api/extension-guides/ai/ai-extensibility-overview)
  supports editor tools and plugin workflows, not a documented general feed
  of all Copilot requests and charges in the APIs reviewed. Chat participants
  are deprecated and unsupported by the Copilot harness. A command or status
  item can record intent; it does not by itself identify the next invocation.
  An MCP tool can miss a turn or run after the first inference. Do not require
  an agent to report its own consumption.
- [VS Code hooks](https://code.visualstudio.com/docs/agent-customization/hooks)
  depend on the target. The [Copilot hook schema](https://docs.github.com/en/copilot/reference/hooks-reference)
  provides session start/end, prompt submission, tool, stop and subagent
  events. Submission includes session ID, timestamp, working directory and
  prompt, **not** the documented trace or interaction ID. Matching session
  IDs alone cannot resolve same-session switches. Neither ordering nor
  proximity is a safe substitute. Do not install a prompt hook for the
  initial probe; even a metadata-only script would receive prompt content.
- [Experimental CLI extensions](https://docs.github.com/en/copilot/concepts/customizations/extensions)
  can maintain state and expose [slash commands](https://docs.github.com/en/copilot/tutorials/create-an-extension).
  Test a non-model work switch scoped to one interactive session. Verify which
  [SDK events](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/streaming-events)
  the bundled extension exposes: `assistant.turn_start` has `turnId` and
  optional `interactionId`; `assistant.usage` can carry `apiCallId`,
  `serviceRequestId`, `providerCallId` and `copilotUsage`. Test interaction
  and response ID equality with OTel independently. Reject conflicting joins.
  Do not assume these APIs exist in the VS Code extension host.
- [SDK usage](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/usage-and-billing)
  describes ephemeral per-call usage including subagents. Session metrics
  can cross-check cumulative totals after resume, not reconstruct missed
  individual events. Use events or spans as the counting source, never both.
  Owning an SDK client would improve control but change the user's workflow.

## Financial evidence

[VS Code](https://code.visualstudio.com/docs/agents/guides/optimize-usage)
shows turn credits on response hover and cumulative session information.
Use manually recorded figures as a cross-check, not screen scraping. Context
occupancy is not cumulative inference spend. Keep raw AIU separate from
displayed credits until the mapping and rounding are verified for the plan.

[GitHub billing REST](https://docs.github.com/en/rest/billing/usage) exposes
`GET /organizations/{org}/settings/billing/ai_credit/usage` and
`GET /users/{username}/settings/billing/ai_credit/usage`. Reports include
model, SKU, unit, gross, discount and net amounts and token categories.
Personal reports exclude organization-paid seats. The organization route
requires administrative access; do not bundle it with issue permissions.
Compare only compatible payer, product, period, model and unit. Leave any
difference visible, including activity outside monitored clients.
[GitHub's usage guidance](https://docs.github.com/en/copilot/how-tos/manage-and-track-spending/monitor-ai-usage)
does not establish a per-request billing join. An account net amount is not
a billed amount for an issue. No proration masquerading as measurement.

## Evidence gate for the [pilot](design.md)

1. Require separate consent. Record versions, target, exporter and policy
   status, not environment values. Managed policy and inherited variables can
   override editor settings. Check both content modes
   (`OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` and legacy
   `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT`), identity capture,
   destinations and other active exporters. Abort if isolation is uncertain.
   No debug log ingestion. Even defaults may expose repository URLs, branch
   names, user identifiers or tool metadata. Allowlist typed fields, locally
   pseudonymize identifiers, discard unknown payloads, remove private exports
   and all rotations after review, and restore settings.
2. Run A→B→A with an overlapping second session, a switch during an in-flight
   request, queued input, a multi-call turn, subagent, cancellation, retry,
   compaction and resume. Keep a synthetic expected ledger of user submissions
   and selected targets independent of instrumentation. Repeat by harness.
3. Record expected vs observed submissions, chats with unique parent path /
   all observed chats, ID agreement and collisions, token completeness per
   field, unique roots with AIU / expected submissions, UI discrepancies,
   ambiguous and unassigned counts. The existing probe checks field presence
   only; mixed metric records can yield unsupported records. It cannot pass
   this gate on its own.
4. Require zero wrong assignments, no duplicate charges, identical replay
   under reordering, and explicit accounting for missing submissions. An
   all-unassigned run is not success: require correct automatic binding of
   every deliberately assigned supported submission in the controlled test.
   Without a proven selection-to-submission key, offer explicit post-hoc
   review only. Without a verified AIU mapping, ship tokens and gaps only.
