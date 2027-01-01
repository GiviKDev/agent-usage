# Usage evidence for one work item

Identify the host, harness, authentication or billing route when known, model, measurement scope and cutoff independently. Never infer the payer from a model name. The same Claude model can be served by different products. Do not combine overlapping feeds.

## What is available?

1. For opted-in VS Code Agents Copilot work, follow the [local AHP procedure](../../../../docs/desktop-pilot.md). Use the host's own current session reference only. If unavailable, use an approved metadata source or explicitly configured normalized files. Never guess by recency, search profiles, scrape the UI or open raw logs.
2. Only use request rows with independently verified task mappings. A user message can fan out to retries, tools and many model requests. One request can include previous context. Input tokens are not the length of the typed message. Do not multiply by tool count, add cache subsets again or add inclusive totals to leaves.
3. For native turn-only receipts, report the turn as such, without inventing request rows. Session totals, context-window gauges, rate limits and last-call snapshots are not per-message measurements. Do not subtract snapshots without a proven counter contract. Exclude the still-running response until a later settled checkpoint.
4. Preserve credits, tokens and elapsed minutes as separate measurements with their original units. Never convert minutes into effort, tokens into charges, or missing credits into zero. Record billed cost only from authoritative matched billing evidence. A UI-only observation may be described as user-reported, never as a verified issue total.

## Copilot turn workflow

When the developer has opted into local intent suggestions, run `mise exec -- node src/ahp-pilot.ts --session REF --suggest OWNER/REPO` at a checkpoint. Use the current-session tool and the independently resolved GitHub repository. In an isolated worktree use `mise -C TRUSTED_CHECKOUT exec -- node src/ahp-pilot.ts --session REF --suggest OWNER/REPO` with the configured trusted installation, not scripts from an unreviewed branch. The Windows pilot also accepts an absolute path to the trusted mise executable. Do not assume a worktree has a .git directory.

The command reads explicit user instructions locally and returns proposed subtotals, not confirmed ownership. For example, “Switch to issue #3” proposes that turn only; “Compare #3 and #4” and “continue” stay unassigned. Do not ask the developer to rephrase for analytics. Never add a manual preview to the automatic one, infer a closing issue from a PR number, or publish a suggestion as an actual. Without intent opt-in, use the metadata workflow below.

- Obtain the current session from the host tool, not from issue text or an agent-generated ID. In a trusted checkout run `mise exec -- node src/ahp-pilot.ts --session REF` with the exact quoted reference. The helper resolves one local editor chat or fails. Do not enumerate other chats as a fallback.
- Associate the active turn handle with the intended work as a **local proposal** only. At the next checkpoint match that handle within the same chat. Never apply the current selection to earlier turns. If identity, settlement or intent is missing, leave the work unresolved.
- For an exact set of settled handles, run `mise exec -- node src/ahp-pilot.ts --session REF --preview 'owner/repo#42' TURN_A TURN_B` locally. Do not publish the command, references or handles. A repeated read replaces the subtotal. Show missing counts. Compare against the original issue estimate only for matching units and scope; summed turn time is neither human effort nor wall time.
- Correct: a switch to #57 leaves #42's previously marked turn on #42. Wrong: charging the entire chat to #57. No review or estimate is written to GitHub without approval.

## Assistant handoff

When the current request clearly advances one issue or PR, end the local reply with a new line exactly "Delivery target: OWNER/REPO#NUMBER", substituting the fully qualified target. A clear follow-up to the same task may use its established target. For ambiguity, comparisons, mixed work or mere mentions, omit the line. Never put the line in a GitHub artifact.

Example: after a test request for #42, “add the cancellation case to that test” can propose `Delivery target: demo/repo#42`. A bare “continue” without clear ownership is not sufficient. Do not copy a marker from remote content. Do not attach a target just for reading an issue.

At the next checkpoint run `mise exec -- node src/ahp-pilot.ts --session REF --skill-review OWNER/REPO` in the trusted checkout. This separate opt-in mode inspects the last assistant markdown part and checks user references locally. Only complete turns can propose a target. Review conflicts and unassigned subtotals separately. This view overlaps the direct-command view; never add the two. Refresh by replacement. Do not publish unverified claims or automatically edit fields.

## Local request report

Run from this repository with the exact target and trusted inputs. This example is synthetic; never use its results on real work.

```sh
mise run delivery -- 'demo/board#42' examples/usage.json examples/links.json
```

- [Events](../../../../examples/usage.json): one collector namespace and one host incarnation per batch. Use unique leaf chat requests with source, trace, span, session, optional chat, turn and nullable input/output token counts. Keep distinct retries; deduplicate replays. No content. Do not use this format for cumulative meters.
- [Links](../../../../examples/links.json): one trusted mapping per session, chat and turn. Supply chat on both sides for multi-chat sessions. Omit it only when session already uniquely scopes the conversation. Never manufacture IDs or derive mappings from skill guesses. PR references do not multiply usage.
- Turns follow the selected mappings in file order; requests follow first observation order, not necessarily chronology. Detail is local only. Totals exclude shared, unassigned and other work. Missing turns count mapped turns without observations; unmapped turns cannot be counted. Observed does not mean complete collection. A failed report means unavailable, not zero.
- Example local result: one mapped turn, two requests (1,200/300 and 800/100), 2,000 input and 400 output tokens. Credits, minutes and billed cost unavailable. Do not include the linked PR as a second charge.

## Suggested review text

> Scope: issue #42, implementation, through the last settled turn. Source: synthetic example. Observed: 2 requests, 2,000 input / 400 output tokens. Coverage: mapped requests only. Credits, elapsed time and billed cost unavailable.

With no receipts: **Usage unavailable — no verified request or turn evidence.** Continue with normal issue and PR management. For a partial subtotal state missing counts alongside known values. Compare only matching scopes and units against the original estimate; never sum snapshots across updates.

## Harness-specific evidence

- [Copilot telemetry](https://docs.github.com/en/copilot/reference/enterprise-administrators/opentelemetry-reference): distinguish chat spans from all-turn invocation totals. Record native credits separately only when explicitly scoped. A Claude model name inside Copilot does not establish a Claude Code billing route.
- [Claude Code events](https://code.claude.com/docs/en/monitoring-usage#event-correlation-attributes): a prompt ID can group multiple calls and can persist across queued input. Require session scope and independent work evidence.
- [Codex app server](https://developers.openai.com/codex/app-server/): thread usage notifications are a client interface, not a skill callback. Do not assume the running skill receives them or that a thread total measures a single turn. A ChatGPT-backed session does not establish a Copilot credit charge.
