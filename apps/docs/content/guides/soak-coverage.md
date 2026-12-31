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

A `state` session appends text, rewrites an answer, edits the middle, takes blank lines back, changes configuration, drops trees and adds or removes labels from other chunks. Each step checks the parser, label scanner and phantom suffix closer against a fresh computation. A second property replaces one LaTeX stream with another in the same preprocessor.

The `core`, `react` and `vue` legs share `tests/sessions/sessions.ts`. Chunks in one or two documents stream, cite each other, change settings, move, disappear or get rewritten. A minimal host checks `core` references, block plans and redraws. Both adapters use `tests/sessions/renderSessions.ts` to compare mounted output after each step with a fresh mount of the same props. The `math-preview` leg runs positive and negative properties. Its failure report identifies the first wrong prefix, the input and chunk sizes.

## Smoke, replay and release runs

From the repository root, use `pnpm test:soak-smoke` after building the packages to exercise all 11 legs on fixed inputs. To run the tests required by a release candidate, start with the committed changes.

```sh
pnpm soak plan
pnpm soak run
pnpm soak status --watch
```

`plan` reads local history and reports uncommitted changes separately. It neither reserves seeds nor contacts other machines. `run` requires a clean commit. It checks existing work under a project lock, prepares a separate checkout with frozen dependencies, builds the packages and checks the worker before starting new plans. Local execution is the default. Add `--workers 8` to limit local concurrency or `--detach` to run in the background. Use `status` in a second terminal to see the batch, per-suite run IDs, verified tasks and host health. Stopping the observer leaves the controller running.

**Worker tools.** Local and remote workers keep the active Node version when supported. The tested commit's `.nvmrc` identifies an installed fallback. Engine and Core accept `^22.18.0 || ^24.11.0 || >=26.0.0`, which satisfies both the build and test tools. React and Vue require `^22.22.2 || ^24.15.0 || >=26.0.0` because their render sessions use jsdom 30.1.3. The global pnpm version is unrestricted. The version used in the checkout must match the tested commit's `packageManager` field. Each worker builds independently and must pass the fixed behavioral probe before receiving tasks.

**Optional timing probes.** After `pnpm build`, run `node scripts/soak/compare.mjs probe` to time all 11 legs locally, even with uncommitted changes. Add `--workers 14` to cap local slots. From a clean checkout, add `--host infra:15` to repeat the probe on a trusted SSH host with up to 15 slots and compare builds, fixed inputs, coverage and test results. Both caps respect each host's CPU and memory limits.

For representative timing, the census probe samples partition `0/504` at release depths (fragment K=4, name K=3). Release and `baseline` cover the full domain across 14 shards. Smoke uses K=2 for both bands.

Only `compare.mjs probe` fills spare slots with background Markdown parsing. Release, smoke and admission checks use no extra load. In `comparison.json`, `occupancy` measures the fraction of slot time used by verified tasks and background parsing from the worker's first `started` event to its last `stopped` event (`null` if unavailable). CPU utilization can vary at the same occupancy.

Each leg's `referenceMinutes` is the median worker time per task in the local 14-slot v3.13.5 release run. Counting one `latex` segment per task, the 196 tasks total 4,493.44 reference minutes. `releaseTaskMs` scales Vitest test and hook time (`testMs`) under sustained load. Calibration subtracts local probe overhead from the reference time. The estimate adds the measured host's overhead (`workerMs - testMs`) once. Process CPU time (`cpuMs`) is diagnostic only.

Most other probes finish while census is still running. The estimator averages the normalized census test speed (excluding startup) with the median speed of the other seven Engine legs on the same basis. It converts that speed to a duration and adds census startup overhead once. `speed` and `releaseTaskMs` are estimates. For performance comparisons, use the direct projection in `legs.census.rawReleaseTaskMs`.

`slotWorkMs` sums the estimated task times. `speed` measures reference minutes per occupied slot-minute. `throughput` is `speed × slots`, the reference minutes per minute at full capacity. `idealMs` is an optimistic lower bound. `projectedMs` estimates single-host execution in release dispatch order, excluding builds, transfers and retries. Hardware, competing workloads and test mix can skew estimates.

After a complete, verified probe from a clean checkout, `compare.mjs` saves the latest estimates per host alias in the project's performance cache. With `--host`, the comparison must pass before either entry updates. Local probes with uncommitted changes are diagnostic only.

Release estimates use verified release timings first, then cached `releaseTaskMs` values (including the adjusted census estimate), then defaults. Reusing a probe requires a matching alias, hash of the OS hostname and home directory, Node and hardware fingerprint, release leg budget and effective slot count. Timing probes are optional. They supply no release evidence and do not change live speed or timeout rules.

**Optional SSH workers.** Only add a trusted host that can receive the repository history and execute the candidate. Use a non-interactive SSH alias with Git, Node and pnpm available. The controller transfers a Git bundle into an isolated checkout and compares build and probe results across workers. Regular distributed runs split the queue between compatible workers. The following examples use `infra` as a placeholder.

```sh
pnpm soak run --workers 8 --host infra:6
pnpm soak host limit infra 4 --batch BATCH_ID
pnpm soak host remove infra --batch BATCH_ID
pnpm soak host add infra --batch BATCH_ID
```

Each host sets its concurrency once when it joins. The controller uses the effective CPU count and available memory, reserving one CPU and 1 GiB for the host and budgeting 1.5 GiB per slot. Small hosts can run one task if they pass admission. The scheduler normally fills compatible free slots immediately. The admission probe checks behavior only. Heartbeats, task completions and retries leave the slot count unchanged.

In release runs, the scheduler interleaves React and Vue by shard, then dispatches Core. It dispatches the first half of Engine's logical shards (currently 0–6 of 14) in rounds. Each round covers one shard number across all legs, including all four `latex` segments. Reference times rounded to whole minutes rank tasks longest first within each round. Across the remaining Engine shards, the scheduler favors tasks with longer estimates.

The scheduler can compare measurements or cached probe estimates for the same task on both hosts. If the slower host could take longer on that task than the faster host would take to clear its queue, the scheduler favors other work in the same round. This preference also applies across the remaining Engine shards.

The scheduler may briefly leave a slower slot idle only for these remaining Engine tasks. Probe estimates alone cannot justify waiting. Measured timings on both hosts must suggest the faster host can finish sooner even after accounting for its running and queued tasks. The scheduler reserves no slots and continues dispatching other eligible work. It rechecks the decision and resumes immediate dispatch if the faster host becomes unavailable or its slot stays busy past the estimate. Running tasks continue and coverage stays the same.

These priorities apply only to runnable tasks. A compatible free slot can start later work while earlier tasks are still running. Retry rules still apply. The `smoke`, `probe` and `baseline` profiles favor legs that have yet to start, beginning with `math-preview` when available.

Use `--workers` for a local cap or `--host infra:6` for a remote cap. A lower limit lets active tasks finish. `pnpm soak host limit infra auto --batch BATCH_ID` restores the capacity calculated at admission. Removing and adding a host takes a fresh snapshot.

Removal drains active tasks unless you add `--now`. A missed 15-second heartbeat suspends new dispatch to the host. An expired 60-second lease requests a stop. Loss of contact alone cannot prove that an attempt stopped or passed.

**Task progress.** Estimates guide scheduling and ETA only. A task can keep running as long as a phase counter advances. After two minutes without progress, `status` shows `stalled`. After 15 minutes without progress the worker stops the task and records `timeout`. Repeated counts and SSH heartbeats do not restart that interval. A confirmed stall and an out-of-memory termination share one automatic retry per task. A retry prefers another compatible host with a free slot. Smoke, probe and replay use the same inactivity check. Ordinary Vitest runs retain their test timeouts.

**Live status and recovery.** During a release, `pnpm soak status` shows each host's speed (`×/slot`) from up to 16 recent tasks that completed while all of that host's slots were occupied. It divides their combined reference work by their combined worker time, excluding retries and reconciliations. A slot count change resets the sample window. The controller serves progress and ETA from memory. If it is unreachable, `status` shows the last committed state. Dispatch authorizations, failure events, receipts and control decisions survive a restart. A worker keeps the first occurrence and a count of repeated, recognized KaTeX warnings in each task log.

**Build checks.** Isolated workers hash the full build once and make private inputs read-only. Each task checks the file list, file identity, timestamps, permissions and workspace links before and after the test. A change or an unavailable metadata check requires a full content check. Development runs keep the full check.

**Lost SSH task channel.** If the worker stays connected, the controller checks for the original attempt's receipt on the same host and epoch up to three times, immediately and around 15 and 75 seconds after the loss. These checks never start another test. The slot stays reserved until the controller verifies that the process group exited or never started. A missing receipt leaves the attempt unresolved.

**Remote results.** If the file transfer breaks or no new bytes arrive for two minutes, the controller requests the same sealed files once more. SSH heartbeats do not extend this interval. A second interruption leaves the attempt unresolved until reconciliation. A transfer retry never reruns the test. After the controller verifies and commits a successful attempt, it acknowledges the receipt so the worker can discard its duplicate files. The dispatch record remains on the worker. Failed, interrupted and unresolved attempts keep their evidence.

**Pause and resume.** `pnpm soak pause --batch BATCH_ID` lets active tasks finish. Add `--now` or press Ctrl-C in the foreground controller to request interruption. `pnpm soak resume --batch BATCH_ID` reconciles receipts on the original hosts and continues eligible plans on their original commit. Specify SSH hosts again with `--host`. A confirmed interruption restarts that task from its original input. A missing receipt leaves the attempt `unresolved` and prevents duplicate dispatch. Retired plans can still receive late receipts.

`status` suggests a command for the remaining work (`next` in `--json`). Use `RUN_ID` in place of `--batch BATCH_ID` to control one suite. A batch resume leaves individually paused plans on hold. If another suite has been replaced since a batch pause, resume the eligible suite by run ID. Other pending plans stay paused.

`pnpm soak cancel RUN_ID` permanently abandons an unfinished plan. Its successes cannot be reused and its seeds stay reserved. Failures, invalid results and unresolved attempts remain in the history. The controller still checks late receipts for cancelled or superseded plans. A late failure stops the batch, and a late success cannot certify the plan.

**Investigate a failure.** An assertion failure (`failed`) stops dispatch across the batch and requests interruption of all running tests. Invalid evidence or exhaustion of the shared stall/OOM retry also stops the batch (`blocked`). A late assertion failure takes precedence even during cancellation. Use the ID from `status` to inspect the original input and any shrunk example.

```sh
pnpm soak failure FAILURE_ID
pnpm soak replay --failure FAILURE_ID
pnpm soak replay --failure FAILURE_ID --target worktree
pnpm soak replay RUN_ID TASK_ID --attempt ATTEMPT_ID
pnpm soak repair --file repair.json
```

First replay the original commit. Try the fix against the working tree or a specific commit and turn the failing input into a regression test. A repair record supplies `failureId`, `rootCause`, the full fix `commit`, `acceptance`, affected `suites` and a `reasons` entry per suite. Include the verified `replay` ID when available. The controller cross-checks that scope against Git. A lost host requires explicit disposition of every missing attempt and verified replay of the original inputs. After recording the repair, run `pnpm soak plan`. Only unaffected current plans may resume. Use `pnpm soak run` for fresh evidence on affected suites.

**Confirmed test false positives.** An implementation failure still requires an implementation fix. If review confirms that the comparison was wrong, set `"classification": "test-false-positive"` and explain the independent check in `acceptance`. Reproduce the recorded assertion on its original commit, run `pnpm soak replay --failure FAILURE_ID --target FIX_COMMIT`, and supply the second replay ID in `replay`. Change the failing test entry and keep any additional changes to unit tests in the same suite. Keep the original failure and both replay directories for verification. Resume unaffected plans and run every affected suite from scratch.

If a later test-only fix changes the same entry, replay the original failure on that new commit. Resubmit the original repair with its original `commit` and `replay`, adding the new verified replay ID as `recheck`. Keep all three replay records. Include the impact of intervening changes in `suites` and `reasons`. Fresh runs must include the new correction.

## Read a passing report

`pnpm soak verify RUN_ID` independently checks one package archive offline. Check the tested commit, the suite and its task count, the `release` profile and `fresh` run kind. For example, 14 verified React tasks cover the React suite. Hydration, server entries, rich components, Mantine and browser behavior need their own CI results.

After release, you may remove an obsolete success-only directory under `runs/` as a whole. Never trim individual files or remove active evidence, failures or replays.

A single archive cannot establish the complete project history. Before approval, use [release validation](#manual-release-approval) to check all affected suites, outstanding failures, required smoke and the actual candidate together.

## Adding or changing an entry

Every stateful or incremental entry must name its stateless oracle, CI test, release-soak leg, and anti-vacuity condition. Add the mapping when introducing the optimization, then confirm that the corresponding test compares outputs at the intermediate snapshots where a stale state could matter.

A new entry is incomplete until a planted fault makes its property or engagement assertion fail. Equality against an oracle alone can stay green if the implementation silently falls back on every frame. Conversely, a coverage counter alone cannot establish correctness. Preserve both checks and record a regression fixture when a failure identifies a new input family.

## Run profiles and evidence

A batch can contain one independent plan per affected suite. A full release across all four suites runs 14 logical shards per leg. Only `latex` splits each shard into four tasks. Each segment covers 10,000 inputs from each of `soup`, `seam` and the separately seeded `short` group with one to three padding lines before the seam. The totals per shard are 40,000 per group. Checkpoints and comparisons with the stateless oracle stay in place. `oracle` runs 20,000 benign and 20,000 hazard samples per shard. Each `census` shard stays together. That gives 154 engine tasks and 14 each for core, React and Vue, or 196 in total.

The [release profile](../../../../scripts/soak/profiles/release.json) defines all budgets, including 4,000 sessions per `core` shard and 1,000 each for `react` and `vue`. Incremental legs use `optimistic` references. CI covers the L4 rule separately. Probe, smoke and replay results serve diagnostics or compatibility checks.

Project state defaults to `~/.local/state/ai-markdown-soak/<project>/`, shared by linked worktrees. Under `runs/<runId>/`, `plan.json` records the inputs and `evidence.json` indexes verified attempts and coverage. Each `attempts/<taskId>/<attemptId>/` holds a receipt (`attempt.json`), ordered events (`events.jsonl`) and `task.log`. Successful attempts also need `runtime.json` and `vitest.json`. Preserve these originals for review. The performance cache in `~/.cache/ai-markdown-soak/<project>/` can be regenerated.

A new release or smoke batch supersedes previous evidence for the suites it covers in that profile, even if preparation fails. An incomplete run or missing archive cannot fall back to an older pass. Only the latest complete smoke batch on the exact candidate counts.

Keep the ledger, release checks, original failures and referenced replays when moving machines. An old assertion can be treated as settled only when the published base’s local check lists it as resolved and the sealed failure, events, repair and any replay still verify. Otherwise normal repair review applies. Publication alone never clears missing receipts or invalid evidence.

**Moving the controller.** Stop dispatch, let active tasks finish and reconcile outstanding attempts first. With the controller offline, use `pnpm soak backup DESTINATION` to snapshot `ledger.db` and checksum the files in `runs/`, `checks/` and `replays/`. Copy the backup and the required Git commits and tags separately. Run `pnpm soak restore SOURCE` on the new machine before creating its project state. Restore rejects existing destinations and changed files. Keep only one active controller history and check `pnpm soak status` and `pnpm soak plan` after restoring.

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

The report names the suites and the legs to run. `pnpm soak plan` selects them automatically. The adapters' `rich` entries, server entries, browser behavior, hydration, Mantine, documentation and package version metadata are not covered by any leg and use their CI gates.

Independent package tags such as `rehype-katex-v1.0.0` exclude the engine. Release CI passes `--release-tag` to skip the full engine campaign and its approval for these tags. Normal release checks and any required bounded smoke still run. The next train assesses all changes since the last published train, including changes shipped independently.

`pnpm check:soak-impact` reads `scripts/soak/train-base.json` from the candidate commit. After a train publishes successfully, maintainers update `tag` and the full `commit` SHA once in a follow-up commit. Leave them unchanged for an independent release, failed workflow or partial upload.

The tag must resolve to the recorded commit in the candidate’s first-parent history and match the version in that commit’s root `package.json`. Missing or inconsistent data, or another intervening train tag, requires all four suites and smoke for a train. A manual recovery can account for its exact tag and SHA only. CI assesses both the original tag and workflow checkout. Use `--base <commit-or-tag> --head <commit>` for a diagnostic comparison. The report lists full campaign and smoke reasons separately.

| Change                                                                                                                                                                        | Required verification                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Engine, plugin, core, React or Vue source, generators and oracles that a leg loads; corpus inputs, build configuration/dependencies, sampling budgets or release contract     | Full local release-profile soak and release approval  |
| Executable changes to any leg file, `coverage.mjs`, `soak-contract.mjs` or `test-inventory.json`                                                                              | Both the smoke and the full release campaign          |
| Vitest and its resolved execution dependencies, package manager/install mechanics, verification Node runtime, runner/report tooling, or literal cache/worker/timeout settings | Automated smoke of every leg (`pnpm test:soak-smoke`) |
| Source that no leg loads, Mantine, styles, docs, ordinary unit tests, benchmarks, standalone evidence, Stryker tooling, impact/approval policy and their control tests        | Corresponding normal CI gates                         |

Which suites load a source file is computed, not listed. The assessment follows the runtime imports of each suite's leg files through the workspace, before and after the change. An import of another package's entry point leads to everything that entry point loads, because the built package runs all of it. The adapters' `rich` entries concern no suite. The parts they share with the plain components in `@ai-markdown/core/components` are loaded by both adapter suites. A file no suite reaches cannot change what a campaign observes; its own tests in CI cover it. If a suite's import graph cannot be resolved completely, every change to a package it may load requires that suite.

A test framework upgrade alone does not invalidate the engine's broad random/exhaustive coverage. It must still prove that the actual legs execute correctly under the new tools. Smoke runs 22 tasks across two shards with a fixed replay seed, 1,000 samples for each fuzz leg (300 for `state`, 100 sessions for `core`, 40 for `react` and `vue`), 100 oracle samples and K=2 census/name bands. It keeps existing assertions and anti-vacuity floors and validates test counts, effective environments and structured reports. It cannot substitute for a fresh release campaign. CI and the release workflow run the requested smoke automatically. A failure blocks verification. When both kinds of change occur, smoke runs in CI and the full release gate still applies.

Dependency impact follows the historical lockfile, including transitive and linked workspace dependencies. Runtime and generator dependencies take priority even if also used by tools. Only known dev-only test tools and `@types/*` are excluded from the full graph; unknown engine dev dependencies remain significant. Stryker-only patches and unrelated overrides do not trigger soak. Patches affecting the engine/build graph still require full soak; patches affecting execution tools require smoke. Resolution policies are judged by the frozen lockfile's resolved graph. For `core`, `react` and `vue`, only the packages their legs import count, with everything those resolve to. Excluding an engine workspace or failing to resolve dependency impact requires full soak. Linked generator source changes are tracked even outside `packages/engine`. `corpus/documents` remains verification input, not documentation.

Each suite uses its own package's `vitest.config.ts`. Only literal cache, worker, parallelism and timeout knobs qualify for smoke alone. Setup hooks, aliases, test selection, computed settings and unknown configuration changes still require full soak. Root/Storybook, standalone plugin unit-test, benchmark, mutation and standalone-evidence configurations use their own CI gates. Control tests enforce that engine/plugin modules do not import excluded test/benchmark/evidence entries. Comments and erased TypeScript types do not require a campaign.

CI and release verification run `pnpm check:soak-coverage` even if neither campaign is required. Each entry's `@soak-entry` marker must be in its named source file, and the entry must include the actual test suite for every leg it claims.

Policy and control-test changes are checked by `pnpm test:soak-control`, rather than by running an algorithm campaign that does not exercise them. Worker, metadata and verification changes additionally require smoke. Sampling scripts, the shared soak contract, release profile and unknown soak scripts remain full-campaign inputs. Node pins are compared per engine verification job (including matrix pins); unrelated documentation jobs do not trigger smoke. Removed or renamed verification jobs require compatibility verification.

CI displays **FULL required before release**, **SMOKE verified**, or **NOT REQUIRED**. Failed assessment or smoke fails the check. A successful assessment is not full-soak evidence. Invalid explicit Git ranges fail the check. Publication still requires the existing human approval only when full soak is required.

## Manual release approval

Start from a clean checkout of the exact candidate. For a tagged release the candidate must match the local release tag. For manual workflow recovery, check out the actual workflow commit and include `--workflow-sha SHA` in both commands. If a regular run on that recovery checkout required all suites and smoke because the base was ambiguous, local validation retains that requirement on the same commit. Replace `CHECK_ID` with the ID returned after a successful check.

```sh
pnpm check:release-soak --tag "$RELEASE_TAG"
pnpm check:release-soak --tag "$RELEASE_TAG" --check CHECK_ID
```

The first check starts required smoke only after all required suites pass and blockers are resolved. If the current smoke can continue, follow the suggested command (`pnpm soak resume RUN_ID` or `pnpm soak resume --batch BATCH_ID`) and check again. The second check only revalidates existing evidence and rejects a stale summary.

Within the same release cycle, the latest plan for a suite may come from an ancestor if the candidate and every intervening recorded candidate preserve its inputs. Reverting an invalidating change cannot restore that plan. Each suite must pass in one plan. Replay alone cannot clear a failure.

When the release workflow requests `soak-approval`, compare the candidate, baseline and required suites in its summary with the checked result. Include the tested SHA, check ID, run IDs and evidence location or summary in the approval comment. The reviewer inspects the local evidence. CI cannot read files on the controller. Reject the job if validation fails. Missing, rejected or cancelled required approval blocks publication.

Repository administrators must configure **Settings → Environments → soak-approval → Required reviewers**. Merely referencing an environment in YAML does not enable required review. The current maintenance model permits the release initiator to approve their own run; administrator bypass is disabled. The approval job is separate from the npm publishing job, so it does not add an environment requirement to existing npm trusted publisher configurations. Manual release recovery follows the same gate.
