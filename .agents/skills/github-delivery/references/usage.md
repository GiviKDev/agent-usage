# Usage evidence for one work item

Identify the host, harness, authentication or billing route when known, model, measurement scope and cutoff independently. Never infer the payer from a model name. The same Claude model can be served by different products. Do not combine overlapping feeds.

## What is available?

1. Prefer an approved host tool returning content-free usage with scope and stable IDs. If unavailable, use an explicitly configured pair of normalized local files. Do not search user directories, scrape UI or read raw exports. For an explicitly authorized fictional Windows Copilot experiment only, follow the [AHP pilot](../../../../docs/desktop-pilot.md). Its subscription receives content in memory. Never use it on ordinary work or guess which chat to select. Read settled inclusive totals once and keep last-call numbers separate.
2. Only use request rows with independently verified task mappings. A user message can fan out to retries, tools and many model requests. One request can include previous context. Input tokens are not the length of the typed message. Do not multiply by tool count, add cache subsets again or add inclusive totals to leaves.
3. For native turn-only receipts, report the turn as such, without inventing request rows. Session totals, context-window gauges, rate limits and last-call snapshots are not per-message measurements. Do not subtract snapshots without a proven counter contract. Exclude the still-running response until a later settled checkpoint.
4. Preserve credits, tokens and elapsed minutes as separate measurements with their original units. Never convert minutes into effort, tokens into charges, or missing credits into zero. Record billed cost only from authoritative matched billing evidence. A UI-only observation may be described as user-reported, never as a verified issue total.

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
