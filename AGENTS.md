# Agent usage by work item

Read [README](README.md) and [the original design](docs/design.md) before changing attribution. The first target is VS Code Copilot Agent Host. Preserve ordinary agent workflows: switching issues must not require a new conversation, and concurrent sessions must not share a global work selection.

## Repository and engineering decisions

- Use the [architecture record](docs/architecture.md) for boundaries and the [harness proposal](docs/harness.md) for controls. Check mise.toml for the installed task contract. Keep one package for now; create a module when it has a real caller and a testable responsibility. Keep attribution independent of editor, provider, storage and network APIs.
- Keep mise as the task interface and prek as the offline hook runner. No Makefiles. When adding tests, verify that both the test task and the hook discover them.
- For a new provider assumption, cite the official contract, identify the tested surface and version, and add a synthetic failure case. Distinguish documented behavior from live evidence. Record trade-offs and what would reverse a decision.
- Use GitHub Flow and SemVer for delivery. Build once per target and promote the verified artifact by digest. Do not publish externally without explicit approval.

## Local workflow

- Pin development tools in mise.toml.
- Choose Rust or Go implementations for new standalone engineering tools. This applies to the harness, not the product language or pnpm. Prefer pinned binaries over requiring contributors to install compilers.
- Use pnpm for package management and strict TypeScript 7 throughout. Run package-local tools via mise tasks. Use Oxfmt across supported authored files, Oxlint for JS/TS, Tombi for TOML lint and actionlint for GitHub workflows. See the [tooling plan](docs/harness.md#typescript-adoption).
- Run `mise run test`, `mise run check` and `mise run demo` after code changes. Exercise the field probe with `mise run probe -- examples/trace-sample.txt`.
- Keep .vscode/tasks.json aligned with mise tasks. Prefer Node built-ins for the CLI. Justify any added dependency.
- Use fictional data in fixtures, examples and issue reports. Work only inside this repository unless explicitly asked. Keep raw traces, prompts, user paths, credentials and unrelated personal or client material out of Git.

## Delivery workflow

For issue implementation, PR review, new work, switches and usage summaries, use the [GitHub delivery skill](.agents/skills/github-delivery/SKILL.md). A verified mapping may support a report; the skill's own proposal cannot verify itself. Continue delivery when metering is unavailable. No extension required.

## Local AHP boundary

Follow [ADR 4](docs/architecture.md#adr-4--local-ahp-processing). After opt-in, the local CLI may process an identified chat snapshot in memory. Do not wait for a metadata-only API. Never log, store, echo or forward raw content, credentials or provider errors. Only usage metadata and attribution evidence may enter the local ledger; only approved aggregates may accompany GitHub updates. Test output and error paths with fictional canaries.

## Current boundary

GitHub is the primary work and reporting surface. After opt-in, normal work must require no analytics commands, timers, per-turn confirmations or cleanup. Skills can propose intent; require independent evidence for attribution. See [automatic attribution](docs/architecture.md#automatic-attribution).

The offline report accepts normalized calls and explicit turn mappings. The JSONL probe measures field presence. Neither establishes a reliable join between a live model call and a GitHub work item. Keep synthetic tests and real observations distinct.

## Next development task

Read [decisions](docs/architecture.md) and [the P0 expected ledger](docs/validation.md) first. The [desktop pilot](docs/desktop-pilot.md) verified folderless and repository-backed Copilot turn usage, not automatic ownership. Verify selection-to-turn and turn-to-usage joins independently. The leaf-only rule applies to model tokens; provider units can have a different authoritative grain (see [Copilot evidence](docs/copilot-evidence.md)).

The [AHP snapshot experiment](tests/accounting.test.ts) is synthetic. The local --suggest and --skill-review modes are separate opt-in views of the same usage and propose only; never publish its results as verified actuals. Next verify agent-initiated invocation from a fresh worktree and stable replay of independent task bindings. A short turn can finish before polling sees it. Keep the [GitHub delivery planner](docs/github-api.md) offline until a live integration is authorized. Indicate ambiguous and missing associations separately. Never use timing alone to select an issue.

For a live OTel pilot, follow docs/design.md in an isolated personal profile with the developer's consent. Never enable telemetry automatically. Record versions, coverage and limitations without retaining prompt content. A Codex session cannot by itself validate the Copilot adapter.

## Review criteria

- Conserve observed token totals. Never count both aggregate and leaf spans.
- Keep shared and unassigned work explicit. Never multiply usage across PRs.
- Preserve unknown values. Keep billed credits separate from estimated costs and from token counts.
- Compare against the original estimate. Do not infer human effort from chat activity or use usage data to rank individuals.
- No automatic GitHub writes or background collection. Report which checks ran and which assumptions still need live verification.
