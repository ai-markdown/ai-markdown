# Soak coverage map

The release soak runs long random sessions against the optimized code and compares every step with a simpler implementation that keeps no state. This page is for contributors who change those optimizations and maintainers who approve releases. For what the checks mean to an application, read [Validation and measurements](verification.md#update-correctness).

| You want to                                 | Go to                                                            |
| ------------------------------------------- | ---------------------------------------------------------------- |
| Know whether a change needs soak            | [When a release needs soak](#when-a-release-needs-soak)          |
| Try the legs quickly, or replay one failure | [Smoke, replay and release runs](#smoke-replay-and-release-runs) |
| Judge a report someone gives you            | [Read a passing report](#read-a-passing-report)                  |
| Cover a new optimization                    | [Adding or changing an entry](#adding-or-changing-an-entry)      |
| Approve a release                           | [Manual release approval](#manual-release-approval)              |

Equal output proves little if the optimized path never ran. Each entry below therefore names two things: the simpler implementation it is compared with (the oracle), and a measurable sign that the optimization was really used (the anti-vacuity requirement).

The machine-readable source is [`scripts/soak/coverage-map.json`](../../../../scripts/soak/coverage-map.json). Its validator, [`assert-coverage-map.mjs`](../../../../scripts/soak/assert-coverage-map.mjs), checks that referenced source and tests exist and that every release leg has an owner.

## Coverage by optimization

| Entry                    | Stateless oracle                                                           | Release legs            | Anti-vacuity requirement                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Incremental parse        | Fresh full parse                                                           | `fuzz`, `state`         | Incremental-frame ratio, reference repairs, math-off splices, generator families; incremental frames after each kind of state change |
| Resumed freeze scan      | Fresh boundary scan                                                        | `fuzz`, `census`        | Non-zero engagement and exhaustive P3                                                                                                |
| Freeze direction         | Full parse after hazard futures                                            | `dir`, `oracle`         | Boundary and document-probe floors                                                                                                   |
| Task-list release        | Full parse after late definitions and setext or table lines                | `fuzz`, `dir`           | Documents where a task item was released                                                                                             |
| Definition-label scanner | Full `collectDefLabels` parse                                              | `scanner`, `state`      | Skipped and resumed scans under each of the four grammars                                                                            |
| Phantom suffix closer    | Stateless `phantomSuffixCloser`                                            | `state`                 | Suffixes that needed a closer, labels withdrawn again                                                                                |
| LaTeX preprocessor       | Stateless `preprocessLaTeX`                                                | `latex`, `state`        | Per-config freeze, rewind, and composed-seam floors; replacements after a freeze                                                     |
| Streaming math preview   | Visible KaTeX content and fresh frames                                     | `math-preview`, `latex` | Visible progress survives chunk boundaries and protected text stays intact                                                           |
| Chunk session            | Plain engine parse of each chunk, with definitions resolved from the trees | `core`                  | Frames that kept a parsed block, cited another chunk, lost a label, or were woken by a publication                                   |
| Block reuse              | Blocks planned and drawn from an empty cache                               | `core`                  | Share of blocks reused, share drawn again unchanged, reuse after each kind of step                                                   |
| React updates            | The same props mounted afresh, with a full parse and no block cache        | `react`                 | Share of blocks left alone and drawn again unchanged, per kind of text change; shared footers and links from other chunks            |
| Vue updates              | The same props mounted afresh, with a full parse and no block cache        | `vue`                   | Share of blocks left alone and drawn again unchanged, per kind of text change; shared footers and links from other chunks            |

The leg names are runner identifiers, not interchangeable test categories. For example, the resumed scanner is exercised by both randomized splice streams and the bounded-exhaustive census; the definition scanner has its own leg because its configuration and output contract differ from the render parser.

The `state` leg covers what append-only streams cannot reach: the rules for dropping cached state. The other random legs feed one growing document under one configuration (`latex` also replays an earlier snapshot). A `state` session mixes appends with a rewritten answer, edits in the middle, blank lines taken back, configuration changes, dropped trees, and labels from other chunks that arrive and disappear. After every step the parser, the label scanner and the phantom suffix closer must equal a fresh computation. A second property replaces one LaTeX stream with another in the same preprocessor. Each shard uses the base seed plus 600 and its shard number. `FUZZ6` sets the sample count per property: at least 4,000 for release, 300 for smoke. Replay a failure with the same seed base, shard count and budget and `SOAK_PROFILE=smoke RUN_KIND=replay LEGS=state`.

The `core`, `react` and `vue` legs cover what happens after parsing. They share one session model, `tests/sessions/sessions.ts`: several chunks of one or two documents stream, are rewritten, added, removed, reordered and hidden, and change their settings, while they cite each other's definitions. `core` drives the framework-neutral session with a minimal host and checks the resolved references, the block plan, what each block draws and which blocks are drawn again. `react` and `vue` run the same suite, `tests/sessions/renderSessions.ts`, on mounted components: after every step the page must show what the same props show when mounted afresh. Each shard uses the base seed plus 700, 800 or 900 and its shard number. `FUZZ7`, `FUZZ8` and `FUZZ9` set the sessions per shard: at least 4,000, 1,000 and 1,000 for release, 100, 40 and 40 for smoke. These legs load the workspace packages' built `dist`, so build first; the runner refuses a build older than its sources. Replay a failure with `SOAK_PROFILE=smoke RUN_KIND=replay LEGS=react`.

The `math-preview` leg runs two properties per seed. Each shard uses the base seed plus 500 and its shard number. Set `FUZZ5` to control the sample count per property. Release requires at least 4,000 and smoke runs 1,000. A campaign that lacks a leg cannot satisfy either profile. To reproduce a failure, use the same seed base, shard count and budget with `SOAK_PROFILE=smoke RUN_KIND=replay LEGS=math-preview`. The failing assertion identifies the input, sizes and first incorrect prefix. The fast-check report includes the shrink path.

For a single failure, run the printed replay command from the workspace root. Use the shard's original `FUZZ_SEED` and `FUZZ_RUNS` from its runtime report. The negative property derives its fast-check seed with `FUZZ_SEED ^ 0x3344`. Supplying that derived number to the runner would apply the transformation twice. Each `math-preview-<shard>.log` reports measured checkpoints, renders, frozen prefixes and sample diversity. A repeated checkpoint may render the same glyphs.

## Smoke, replay and release runs

| Run     | Purpose                                                  | Command                                                                                                             | Counts for a release |
| ------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Smoke   | Check that every leg starts and reports correctly        | `pnpm test:soak-smoke`                                                                                              | No                   |
| Replay  | Repeat a failure with its original seed base and budgets | `SOAK_PROFILE=smoke RUN_KIND=replay LEGS=<leg> pnpm --filter @ai-markdown/engine soak <seed-base> <label>`          | No                   |
| Release | Search with a seed base that has not been used before    | `LEGS=<legs> pnpm --filter @ai-markdown/engine soak <seed-base> <label>`, with a clean tree and the default budgets | Yes, for those legs  |

Run `pnpm build` first when the legs include `core`, `react` or `vue`. Leave out `LEGS` to run all of them. For a replay, copy the seed base, shard count (`SHARDS`) and changed budgets from the failed run's `manifest.json`; any difference generates other sessions. The log of the failed shard, `.soak-logs/<run-id>/<leg>-<shard>.log`, holds the failing assertion and its shrunk steps. Turn those steps into a fixed regression test next to the code you repair.

## Read a passing report

For a run of only the `react` leg, `soak-aggregate.mjs --legs react <run-dir>` ends with a summary such as this one. The values are illustrative:

```text
Release soak: PASS
Commit: 4f1c…
Seed base: 202700000
Profile: release
Runs: 1
Legs: react (not a complete campaign)
Shards: 14/14 passed
```

It says that the `react` leg passed on that commit with a fresh seed and the release budgets. It does **not** say anything about the parser, core or Vue, because those legs were not run. Before relying on a report, check four things:

1. **Commit.** `repository.commit` in `manifest.json` is the candidate or an ancestor whose relevant source has not changed since.
2. **Scope.** `Legs` contains everything `pnpm check:soak-impact` asks for. Look up what each leg compares in the table above.
3. **Kind.** `runKind` is `fresh` and `profile` is `release`. A replay or smoke run cannot be used.
4. **Remaining gaps.** Hydration, server entries, rich components, Mantine and browser behavior are in no leg. They need their own CI results.

`pnpm check:release-soak` performs the first three checks for a committed candidate. It cannot judge whether the fourth matters for your change.

## Adding or changing an entry

Every stateful or incremental entry must name its stateless oracle, CI test, release-soak leg, and anti-vacuity condition. Add the mapping when introducing the optimization, then confirm that the corresponding test compares outputs at the intermediate snapshots where a stale state could matter.

A new entry is incomplete until a planted fault makes its property or engagement assertion fail. Equality against an oracle alone can stay green if the implementation silently falls back on every frame. Conversely, a coverage counter alone cannot establish correctness. Preserve both checks and record a regression fixture when a failure identifies a new input family.

## Run profiles and evidence

Development runs use `SOAK_PROFILE=smoke`. A diagnostic rerun using a previously observed seed additionally uses `RUN_KIND=replay`. These runs help investigate failures; they must not be presented as a fresh release campaign.

The incremental legs run one reference rule per campaign, chosen with `REFERENCES` (`optimistic` by default, or `l4`) and recorded in the manifest as the `references` parameter. Each task receives it as `INCREMENTAL_REFERENCES`. The release profile requires `optimistic`, the rule the pipeline session ships; the L4 rule remains covered by the engine suite in CI.

Only the release profile can produce a release PASS, and the report names the legs it covers when they are not all of them. The runner writes `.soak-logs/<run-id>/manifest.json` and `result.json`, which record the run identity and result needed by the aggregator. Full and split results are checked from the repository root with:

```sh
node scripts/soak/soak-aggregate.mjs \
  .soak-logs/<main-run-id> .soak-logs/<census-run-id>
```

Replace the placeholder directories with the actual run directories. Do not infer release success from a subset of green logs: the aggregator checks the evidence across the required legs and split runs. A replay that diagnoses one failing seed does not replace a complete, fresh-seed release profile.

## Related records

The [prefix-freeze experiment](../../../../packages/engine/src/experiments/prefixFreeze/README.md) explains the boundary study and the evolution of the verification stack. The [architecture guide](architecture.md) identifies the production pipeline. Historical soak sizes in release notes describe those releases; the current coverage map and runner define the present release contract.

## When a release needs soak

The legs belong to four suites. `core`, `react` and `vue` each have the leg of that name; all others test the engine. A change requires the suites that load it, so a React change needs only the `react` leg, while a change to the parser needs all of them:

| Changed source                                                          | Required legs          |
| ----------------------------------------------------------------------- | ---------------------- |
| Engine or plugin code that parsing uses                                 | All                    |
| Engine code that only coordinates chunks, such as the document registry | `core`, `react`, `vue` |
| Core planning, reuse and session code                                   | `core`, `react`, `vue` |
| React or Vue rendering                                                  | `react` or `vue`       |

The report names the suites and the legs to run. Select them with `LEGS=…`. The adapters' `rich` entries, server entries, browser behavior, hydration, Mantine, documentation and package version metadata are not covered by any leg and use their CI gates.

Independent package tags such as `rehype-katex-v1.0.0` exclude the engine. Release CI passes `--release-tag` to skip the full engine campaign and its approval for these tags. Normal release checks and any required bounded smoke still run. The next train assesses all changes since the previous train tag, including changes shipped independently.

`pnpm check:soak-impact` compares the committed candidate with the nearest preceding train tag. Use `--base <commit-or-tag> --head <commit>` for an explicit ancestor range. PR CI assesses the checked-out merge candidate cumulatively; release CI reassesses the final candidate. The report separates **full campaign reasons** from **bounded smoke reasons**:

| Change                                                                                                                                                                        | Required verification                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Engine, plugin, core, React or Vue source, generators and oracles that a leg loads; corpus inputs, build configuration/dependencies, sampling budgets or release contract     | Full local release-profile soak and release approval  |
| Executable changes to any leg file, `soak.sh`, `soak-contract.mjs` or `test-inventory.json`                                                                                   | Both the smoke and the full release campaign          |
| Vitest and its resolved execution dependencies, package manager/install mechanics, verification Node runtime, runner/report tooling, or literal cache/worker/timeout settings | Automated smoke of every leg (`pnpm test:soak-smoke`) |
| Source that no leg loads, Mantine, styles, docs, ordinary unit tests, benchmarks, standalone evidence, Stryker tooling, impact/approval policy and their control tests        | Corresponding normal CI gates                         |

Which suites load a source file is computed, not listed. The assessment follows the runtime imports of each suite's leg files through the workspace, before and after the change. An import of another package's entry point leads to everything that entry point loads, because the built package runs all of it. The adapters' `rich` entries concern no suite. The parts they share with the plain components in `@ai-markdown/core/components` are loaded by both adapter suites. A file no suite reaches cannot change what a campaign observes; its own tests in CI cover it. If a suite's import graph cannot be resolved completely, every change to a package it may load requires that suite.

A test framework upgrade alone does not invalidate the engine's broad random/exhaustive coverage. It must still prove that the actual legs execute correctly under the new tools. Smoke uses two shards and two workers, a fixed replay seed, 1,000 samples for each fuzz leg (300 for `state`, 100 sessions for `core`, 40 for `react` and `vue`), 100 oracle samples and K=2 census/name bands. It keeps existing assertions and anti-vacuity floors and validates test counts, effective environments and structured reports. It cannot substitute for a fresh release campaign. Both CI and release verification run smoke automatically when requested; failure blocks verification. When both kinds of change occur, smoke runs in CI and the full release gate still applies.

Dependency impact follows the historical lockfile, including transitive and linked workspace dependencies. Runtime and generator dependencies take priority even if also used by tools. Only known dev-only test tools and `@types/*` are excluded from the full graph; unknown engine dev dependencies remain significant. Stryker-only patches and unrelated overrides do not trigger soak. Patches affecting the engine/build graph still require full soak; patches affecting execution tools require smoke. Resolution policies are judged by the frozen lockfile's resolved graph. For `core`, `react` and `vue`, only the packages their legs import count, with everything those resolve to. Excluding an engine workspace or failing to resolve dependency impact requires full soak. Linked generator source changes are tracked even outside `packages/engine`. `corpus/documents` remains verification input, not documentation.

Each suite uses its own package's `vitest.config.ts`. Only literal cache, worker, parallelism and timeout knobs qualify for smoke alone. Setup hooks, aliases, test selection, computed settings and unknown configuration changes still require full soak. Root/Storybook, standalone plugin unit-test, benchmark, mutation and standalone-evidence configurations use their own CI gates. Control tests enforce that engine/plugin modules do not import excluded test/benchmark/evidence entries. Comments and erased TypeScript types do not require a campaign.

CI and release verification run `pnpm check:soak-coverage` even if neither campaign is required. Each entry's `@soak-entry` marker must be in its named source file, and the entry must include the actual test suite for every leg it claims.

Policy and control-test changes are checked by `pnpm test:soak-control`, rather than by running an algorithm campaign that does not exercise them. Runner, metadata and aggregation changes additionally require smoke. Sampling scripts, the shared soak contract, release profile and unknown soak scripts remain full-campaign inputs. Node pins are compared per engine verification job (including matrix pins); unrelated documentation jobs do not trigger smoke. Removed or renamed verification jobs require compatibility verification.

CI displays **FULL required before release**, **SMOKE verified**, or **NOT REQUIRED**. Failed assessment or smoke fails the check. A successful assessment is not full-soak evidence. Missing prior train tags require an initial full campaign; invalid Git ranges fail the check. Publication still requires the existing human approval only when full soak is required.

Validate the committed release candidate and local full-campaign evidence:

```sh
pnpm check:release-soak --evidence .soak-logs/<run-id>
```

Release validation always uses the clean checked-out `HEAD` and its preceding train tag; it does not accept custom baseline or candidate overrides. Use `check:soak-impact` for exploratory range comparisons. Multiple directories may follow `--evidence` for split campaigns. The command checks the release profile and requires each tested commit to be an ancestor of the candidate. Evidence counts per suite: a leg's result stays valid as long as nothing that suite loads changed since the tested commit. After a React fix, for example, a run of the `react` leg on the fixed commit completes an earlier campaign that passed. A run in which any leg failed counts for nothing, not even its other legs. Documentation and tool-only follow-ups keep all evidence; tool changes additionally run the bounded smoke. The local release validator also runs smoke when requested by the classifier. Keep the manifests and reports available to the release reviewer. They are generated evidence, not source documents to commit.

## Manual release approval

The release workflow first completes its automated quality checks and reports the comparison baseline, candidate SHA, and soak trigger reasons in the workflow summary. If soak is required, a separate job waits for approval of the `soak-approval` GitHub environment. Publication depends on successful verification and, when required, successful approval. Rejected, cancelled, or missing approval cannot publish. Releases that no suite is affected by skip this approval job.

Before approving, the reviewer must confirm that `pnpm check:release-soak` passed for the candidate and that fresh runs passed all required legs. Include the tested SHA, run identifiers, and a report location or result summary in the approval comment. Approval attests that the evidence was reviewed; CI does not independently inspect files kept only on the developer's machine. If evidence fails, reject the job and fix the candidate before starting another release run.

Repository administrators must configure **Settings → Environments → soak-approval → Required reviewers**. Merely referencing an environment in YAML does not enable required review. The current maintenance model permits the release initiator to approve their own run; administrator bypass is disabled. The approval job is separate from the npm publishing job, so it does not add an environment requirement to existing npm trusted publisher configurations. Manual release recovery follows the same gate.
