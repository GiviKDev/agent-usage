# Agent usage by work item

Answer one question. How much **observed AI usage** went into a GitHub issue or pull request, even when a developer changed tasks in the same conversation?

The default report reads two local files, calls no APIs and installs no hooks. It cannot determine invoice cost or publish results. See the [design and pilot](docs/design.md).

The [local AHP helper](docs/desktop-pilot.md) reads settled Copilot turns in the VS Code Agents window without an extension. After opt-in, the CLI processes one selected chat in memory. It does not save messages or send them to a backend. An issue preview is a proposal, not a GitHub write.

## Start with the delivery skill

Use the [GitHub delivery skill](.agents/skills/github-delivery/SKILL.md) in a compatible agent. Try "Implement #42", "Review PR #87" or "Switch to #57". It plans issue and PR changes, keeps estimates separate from actuals and previews summaries. It does not automatically observe a chat or publish usage.

For a synthetic single-issue report, run `mise run delivery -- 'demo/board#42' examples/usage.json examples/links.json` after setup. One mapped turn has two distinct requests: 2,000 input and 400 output tokens combined. The [evidence contract](.agents/skills/github-delivery/references/usage.md) explains why these are not credits or billed cost.

### Optional local attribution

In a trusted configured checkout on Windows, `mise exec -- node src/ahp-pilot.ts --session REF --suggest OWNER/REPO` proposes totals for direct work instructions in one Copilot chat. Use only after opting into local inspection of user instructions. Unlike the default metadata view this reads initiating message text in memory. It sends nothing to GitHub. See [evidence and limits](docs/desktop-pilot.md).

For natural-language follow-ups, the separate opt-in [assistant handoff](.agents/skills/github-delivery/references/usage.md#assistant-handoff) uses a final line in the local reply. Run `mise exec -- node src/ahp-pilot.ts --session REF --skill-review OWNER/REPO` to review proposed, conflicting and unassigned usage. This mode does not write to GitHub. Do not sum it with the direct-command view.

## Engineering handoff

Start with the [architecture decisions and prototype review](docs/architecture.md)
and [validation plan and roadmap](docs/validation.md). Extend the offline tests
before building an extension or enabling live telemetry.

- [AHP desktop feasibility and privacy boundary](docs/ahp-feasibility.md)
- [GitHub provisioning choices and API contracts](docs/github-api.md)
- [GitHub-native repository configuration](docs/repository.md)
- [GitHub delivery skill](.agents/skills/github-delivery/SKILL.md) and [owner field definitions](github/fields.json)
- [Synthetic correlation tests](tests/correlation.test.ts) and [offline delivery plans](tests/github-plan.test.ts)
- [Copilot in VS Code, Agent Host and CLI](docs/copilot-evidence.md)
- [Codex, Claude Code and OpenTelemetry](docs/provider-evidence.md)
- [Alternatives and adoption tests](docs/market.md)
- [Local engineering harness and release proposals](docs/harness.md)

## Try it in VS Code

Install [mise](https://mise.jdx.dev/getting-started.html) and Git. On Windows, `winget install --id jdx.mise --exact` installs mise. Restart VS Code after installing. Open the folder containing `mise.toml` directly. Review the configuration before trusting the checkout.

```powershell
mise trust
mise install
mise run setup
mise run demo
mise run test
mise run check
mise run github-preview
mise run repo:validate
```

Or open **Terminal > Run Task > Agent usage: demo**. The tasks launch mise directly from the repository root. Initial tool and dependency installation needs internet access. No account, GitHub token or paid model is needed for validation. The attribution tests and demo run offline. The field preview reads a [fictional normalized snapshot](examples/github-snapshot.json), not your GitHub account. It never writes. Exit 2 means blocked, exit 1 means invalid input.

Use a Git checkout for hook validation. Run `mise run hooks` once to opt into pre-commit checks. The hook invokes mise, so it must be on the committing process's PATH. No global Node, pnpm or Python installation is required. Install tools and dependencies before going offline.

### Local checks

- `mise run check` checks the working tree with Oxfmt, type-aware Oxlint, TypeScript, Tombi, Markdown lint, local links, Gitleaks and repository policy. It also runs prek and the full Node test suite, including core dependency boundaries.
- `mise run format` writes formatting changes. Checks and hooks never auto-fix staged content.
- `mise run coverage` reports line, branch and function coverage for TypeScript source, including unexecuted modules. Coverage is not proof of live provider support.
- `mise run docs` runs rumdl and Lychee offline. Remote URLs are intentionally not fetched. Oxfmt owns table layout; long Markdown lines are allowed.
- `mise run secrets` scans working files with redaction, excluding local caches and private data. The pre-commit hook separately checks the staged diff with stock Gitleaks rules.

## Read the sample

| Work                      | Calls | Input tokens |       Observed output tokens |
| ------------------------- | ----: | -----------: | ---------------------------: |
| demo/board#42             |     2 |        2,000 |                          400 |
| demo/board#57             |     2 |          600 | 125, one call missing output |
| Shared across both issues |     1 |          600 |                           90 |
| Unassigned                |     1 |           70 |                           10 |
| Total                     |     6 |        3,270 |                 625, partial |

Edit `examples/links.json`. Move the second turn of session `alpha` from issue 57 to issue 42 and rerun the demo. Issue 42 now has 2,500 input tokens. The total stays 3,270. Session `beta` still belongs to issue 57. The same PR can link to multiple issues without multiplying spend.

## Two independent commands

- `mise exec -- node src/report.ts examples/usage.json examples/links.json` runs the normalized example. Supply two arrays using the same schema. IDs identify one source, trace and span. Use one collector namespace per import. Only supply leaf model calls as `chat`. The caller must resolve session and turn links. A work reference can be an existing PR. Keep supplementary links in `prs`.
- `mise run probe -- examples/trace-sample.txt` checks JSON Lines for a subset of flat and OTLP span fields. This sample is synthetic. Two chat spans have IDs, only one shows both token fields. A missing field on a child may exist on a parent. Exit 2 means unsupported records or no chat spans. Exit 1 means unreadable or malformed input. This checks field presence only. It does not convert exports into the first command's inputs.

Keep real exports outside the repository. The sample files are fictional. No raw trace, real issue title, prompt or credential belongs in a commit.

## License

Licensed under the [Apache License, Version 2.0](LICENSE).

## GitHub comment pilot

The [issue summary workflow](docs/issue-summary.md) previews a baseline, compares reviewed Copilot usage against it and reads comparable completed issues for historical estimates. Unlike the offline report it uses authenticated GitHub reads. Publication requires a separate explicit action.
