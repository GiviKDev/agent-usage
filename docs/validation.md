# Validation plan and release gates

2026-12-31 · Start here for the next engineering session. Read [decisions](architecture.md), [Copilot evidence](copilot-evidence.md) and [other providers](provider-evidence.md). The [desktop pilot](desktop-pilot.md) verified turn usage, not automatic issue binding. No consent to collect or publish is implied by this plan.

## Baseline observed on the copied prototype

Windows, mise 2026.12.22 with repository pins Node 26.15.1 and prek 0.6.2. Used the existing portable mise and tool cache, not a clean install. No hooks installed. All four commands exited 0:

- `mise run test`: 10 of 10 passed.
- `mise run check`: config valid, local attribution hook passed. This reruns the same tests, not independent integration coverage.
- `mise run demo`: 6 calls, 1 duplicate, 1 excluded, 3,270 input and 625 known output with 1 missing output.
- `mise run probe -- examples/trace-sample.txt`: 3 records, 2 chat spans with IDs, 1 with conversation ID and 1 with both token fields. This cannot reconstruct a turn.

## P0 · Synthetic correlation, no UI

First offline slice implemented: [correlation](../src/core/correlation.ts) passes the independent bucket oracle below, reverse order, 20 seeded permutations, duplicate routes, late-parent batch replay, issuer/chat isolation and malformed graph cases. This is a bounded batch reduction of preclassified facts, not a live decoder. [GitHub plan tests](../tests/github-plan.test.ts) run without GitHub access. See [AHP findings](ahp-feasibility.md) and [GitHub feasibility](github-api.md).

[Accounting tests](../tests/accounting.test.ts) now cover snapshot replacement, counter reset, queued turns, late cancellation, revision conflicts and split/undo. [Probe privacy tests](../tests/privacy.test.ts) exercise output and error paths. These are separate offline experiments, not a connected importer. The synthetic AHP projection assumes a trustworthy monotonic revision per turn. Validate scope, replay and coverage. Under [ADR 4](architecture.md#adr-4--local-ahp-processing), test for disclosure at process outputs, not absence of content on input. The [desktop pilot](desktop-pilot.md) verified turn usage, not automatic issue binding.

Write an independent expected ledger before a reducer. Keep the current report as a regression oracle for its own narrower inputs. Use fictional IDs. First test a host wrapper, runtime invocation, nested tool, subagent invocation and chat leaves. Give all wrappers misleading token totals and repeat root AI units on children. Root units below are fictional nano-AIU, not prices.

| Session / submission             | Expected work              | Chat input/output by attempt     |  Root units |
| -------------------------------- | -------------------------- | -------------------------------- | ----------: |
| X / 1                            | issue A                    | 40/8, subagent 10/2              |         500 |
| X / 2                            | PR B                       | 12/unknown cancelled, 12/3 retry |         240 |
| Y / 1 concurrent with X / 2      | issue A                    | 20/4                             |         200 |
| X / 3 after return               | issue A                    | 5/1                              |          50 |
| X / 4                            | shared A + B               | 8/2                              |          80 |
| X / 5                            | no selection               | 3/0                              |     unknown |
| orphan, no root                  | unassigned: missing parent | 4/1                              | unavailable |
| conflicting bindings on one root | ambiguous                  | 6/1                              |          60 |

Expected: **10 calls, 120 input, 22 known output, 1 missing output**. A = 75/15, B = 24/3 partial, shared = 8/2, unassigned = 7/1, ambiguous = 6/1. Six known roots total 1,130 nano-AIU; one missing value and one rootless call. Do not synthesize an eighth root. A switch while X / 1 is running cannot move its subagent. A PR attached to A as context does not absorb A's usage.

Replay forward, reversed, shuffled with recorded seeds, duplicated and in chunks with late parents. Add separate mutations: conflicting duplicate, cycle, missing ID, second issuer reusing X / 1, second exporter of the same signal, stream reset, unknown operation, delayed cancellation, queued follow-up and concurrent edits. Assert each error reason, not only totals. An invalid measurement cannot erase unrelated valid work. Ensure a 50:50 split of an odd integer is deterministic and undo restores the original. Add canaries in nested values, resource fields, malformed input and error paths. No canary may escape. **Gate:** exact expected buckets and known subtotals, zero false links, replay equivalence, bounded graph traversal and no filesystem/network in the reducer.

## P1 · Prove each join separately

1. **OTel safety preflight (not required for local AHP).** Only after explicit opt-in, follow the [disposable-profile procedure](design.md) and [override checks](copilot-evidence.md). Configure the safe destination and content exclusions before enabling anything. Disable parallel persistence and unintended exporters. Use a fictional repository and synthetic tasks. Stop if a policy prevents isolation. Never commit or send the export. Restore prior state and remove all test data, including rotations, even on failure.
2. **Observation test.** Have a human label the expected submissions independently. Run the P0 journey plus compaction, reload, resume and a failed request. Repeat three times per build/surface with varied ordering. Compare UI submission counts with invocation roots, parent paths, token field availability and AIU. Do not treat UI totals as independent evidence of every network call. Report unobservable attempts as unknown.
3. **Binding test.** Require an actual client-side selection record and an exact documented or experimentally verified shared identifier. Test A → B → A on the same branch while Y runs; deliberately delay delivery. If only telemetry identifies the turn, evaluate post-hoc selection instead. Simulated bindings do not count as a pass. Independently test CLI extension events, Claude prompt IDs and Codex attempt identity as controls. Never transfer a result between surfaces.
4. **Accounting test.** Compare root units with displayed units including rounding; if an authorized account report is available compare only matched scopes after settlement. If not, record unavailable. This is not a prerequisite for a tokens-only report. Reject any conversion that requires guessing a discount or allocating unrelated activity.
5. **Decision.** Automatic mode requires all intentionally bound supported submissions correct, zero false positives including controls, no unexplained missing supported submissions, deterministic replay and no privacy failures. A missed or ambiguous join disables automatic claims for that mode. Stable invocation groups without an intent key → review-only. Only aggregate signals → scope-level statement. No safe export → unsupported. Revalidate when a client or schema changes.

### Zero-touch workflow test

Run the [AHP access and privacy gate](github-workflow.md#ahp-first-for-lifecycle-not-for-intent) before a live integration. Test the three GitHub entry paths with synthetic read responses and dry-run write plans; repeat after a simulated timeout and assert no duplicate issue, PR or allocation.

After explicit setup, repeat the binding test without an analytics picker, slash command, timer or cleanup. The tester keeps ground truth separately. Compare native task context alone, skill proposals alone and their combination. Test a skipped tool, a late tool, a wrong issue, an unrelated issue mentioned for comparison, an instruction embedded in issue text, an implicit follow-up, two sessions on one branch and a newly opened PR. Verify whether a host-issued key actually reaches both tool and telemetry. Never enable content capture to create a join.

Record extra developer actions (target zero), verified coverage, proposal precision, unresolved share and incorrect automatic assignments (target zero). Count failed and skipped skill calls in the denominator. If review is required for ordinary work, the automatic product gate fails even if reviewers fix every total.

### Context carryover control

Compare the same synthetic B task after a long A turn and in a fresh conversation, with identical starting files, model, harness and acceptance criteria. Repeat in varied order. Keep request input, cached reads, output, compaction, agent time and success separate. A fresh chat is an experimental control, never a workflow requirement. Do not retain prompts or infer the origin of individual tokens. Report differences as observed variation, not causal savings. Assert that returning to A changes no prior allocations.

### Result record for each run

Keep only synthetic labels and aggregate results in the repository. Record date, OS family, host/harness/build, adapter/schema revision, transport, model class, test case, expected/observed submissions, correctly/wrongly bound, ambiguous, unassigned, orphan, duplicate and conflicting counts, complete inputs/outputs, known root units, excluded signals, replay result, privacy check, cleanup, limitation and decision. No payloads, real IDs, paths, names or account details.

Precision = correct automatic / all automatic; recall = correct automatic / expected intentionally bound. Show raw denominators; zero denominator means unavailable. Report unique-path coverage over observed eligible calls independently of capture coverage over scripted submissions. Separate field completeness from both. Never extrapolate to all IDE activity.

## Roadmap after evidence

| Phase            | Smallest useful deliverable                                                                                                   | Exit / stop                                                                                                                                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 · Current      | Offline oracle, documented hypotheses and baseline                                                                            | Complete for fictional normalized data only.                                                                                                                           |
| 1 · Feasibility  | P0, then P1 for one desktop surface; compare against branch and session rules                                                 | Select automatic, review-only, aggregate or unsupported. Stop the editor path if no safe useful grouping.                                                              |
| 2 · Local alpha  | One decoder, CLI review, estimate snapshots, confirmed time, corrections and export. Add SQLite when persistence is required. | Restart/crash and two-writer replay, migration, erasure and offline install pass. A reviewer can explain and correct every subtotal.                                   |
| 3 · Desktop beta | Thin trusted extension, read-only issue/PR lookup and local placeholders. Offer only proven modes.                            | Run [adoption tests](market.md); measure review time, switching friction and correction rate. If a cheaper rule suffices, narrow to interoperable export.              |
| 4 · OSS release  | Versioned contracts, license, security policy, supported-build matrix, packaged CLI/VSIX, [release controls](harness.md)      | Verify installed artifacts and rollback. Add a second provider only after independent P1. Publishing to GitHub remains a separate opt-in feature with conflict tests.  |
| 5 · Team pilot   | Only on demonstrated demand: reviewed contributions, revocation, cross-device deduplication and optional team views           | Require tenant isolation, deletion and restore tests, role-based access, cost reconciliation limits and no individual ranking. Defer hosting if local exports suffice. |

For planning experiments, freeze the baseline before work, include abandoned tasks and compare only comparable completed scopes. For a harness intervention, hold task, acceptance tests, model and budget fixed, randomize order across clean runs and repeat; report pass rate, median and spread of known units, human review and missingness together. A cheaper failed run is not an improvement.
