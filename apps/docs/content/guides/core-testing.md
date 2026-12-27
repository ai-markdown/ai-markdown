# Core contracts and state-sequence validation

Use this page after changing `@ai-markdown/core`, or when a failure appears only after several updates. These tests check shared sessions, caches, publication and cleanup without React or Vue.

They do not check a framework's DOM, hydration or lifecycle; the adapters have their own tests for that. The parser's incremental algorithm and long random sessions are covered by [soak](soak-coverage.md).

## Running the gate

From the repository root, run:

```bash
pnpm install --frozen-lockfile
pnpm test:core-contracts
```

The command builds core and its workspace dependencies, checks core's types, and runs every core test. It does not require prebuilt React/Vue packages or load the root Storybook project. Tests also exercise the actual ESM/CJS development/production entries without UI frameworks or browser globals.

The standalone gate runs in the dedicated `core-contracts` CI task. Root `preflight` and the Release workflow cover the same checks through the shared package build, workspace typecheck and `test:unit` steps, without repeating core builds or tests. The aggregate unit command also protects the sequence settings. Any nonzero exit fails validation. See [development commands](development-commands.md) for the complete command map.

## Locate a failure

Suppose a page shows an answer in one chunk and its link definition in another. The definition arrives, the link works, then the definition is removed, and the old link stays. Replay these steps and check each stage in order:

| Step                  | Text of the definition chunk | Expected in the answer     |
| --------------------- | ---------------------------- | -------------------------- |
| 1. Mount both chunks  | Empty                        | `[the bus][route]` as text |
| 2. Add the definition | `[route]: /route-a`          | A link to `/route-a`       |
| 3. Remove it          | Empty                        | Text again                 |

| Check after step 3                                                                          | If it is wrong, the fault is in                                                           | Tests to run or extend                                                                                       |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Does a fresh full parse of the definition chunk contain no `route` label?                   | **Parsing:** the engine's scanner or incremental parse                                    | `packages/engine/src/components/collectDefLabels.test.ts`                                                    |
| Is `registry.resolveLinkDef('route')` `null`, and is `route` gone from `registry.labelSet`? | **Shared state:** the contribution or registry                                            | `packages/core/src/contribution.test.ts`, `packages/core/src/stateSequences.test.ts`                         |
| Are both correct, but the page still shows a link?                                          | **Host commit:** a missed subscription, a skipped publication, or a block that was reused | `packages/react/src/components/documentsCoordination.dom.test.tsx`, `packages/vue/src/documents.dom.test.ts` |

You can run the first two checks without a page by using the [framework-free driver](building-an-adapter.md#try-the-lifecycle-without-a-framework). Add a regression test at the stage where the result first goes wrong; a test only at the page level would not say which stage failed.

## Coverage ownership

| Core module                         | Main tests within core                                       | Contracts checked                                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `pipelineSession`                   | `runtime.test.ts`, `stateSequences.test.ts`                  | Incremental/full equivalence, appends and replacements, configuration/document switches, reset, one-shot parsing, recovery after failure       |
| `blockPlan` / `blockPlanner`        | `blockPlan.test.ts`, `blockPlanner.test.ts`, state sequences | Block/reference context, fingerprints, six plugin configurations, retained-prefix reuse, phantom-policy changes, comparison with full planning |
| `coordinationPreparation`           | `coordinationPreparation.test.ts`                            | Phantom sets, handler/harvest policy, contribution identity tuples covering body-affecting inputs                                              |
| `contribution`                      | `runtime.test.ts`, state sequences                           | Explicit publication, duplicate-commit suppression, definition updates/removal, registry and registration changes, policy invalidation         |
| `aggregateFootnotes`                | `aggregateFootnotes.test.ts`, runtime, state sequences       | Ordering, repeated-reference backlinks, orphan policy, aggregation after release, output ownership and prefix isolation                        |
| `cloneHastForRender`                | `cloneHastForRender.test.ts`                                 | Frozen inputs, isolated URL metadata, deliberately shared nested data                                                                          |
| `tailSignal`                        | `tailSignal.test.ts`                                         | MDAST tail classification, nested descent, phantom exclusion                                                                                   |
| `coordinator` / `smoothCoordinator` | `smoothCoordinator.test.ts`, state sequences                 | Turn-taking, sticky completion, reference counts, deferred release, notification coalescing, heartbeat and final cleanup                       |
| Public distribution boundary        | `runtime.test.ts`, build checks                              | Actual entries without framework/DOM dependencies; declarations without implementation containers                                              |

Pure planner, coordinator, tail-derivation, and block-planning/fingerprint tests formerly inside React's blockMemo suite now live in core. React retains render-cache, component-output, aggregate-footnote component, and tail DOM-marker tests to verify adapter integration. ReactNode cache tests should not move into core merely to simplify directory ownership. `tests/blocks/updateScope.ts` runs the same updates through React and Vue and compares both with one snapshot of render counts, mount counts and markup.

## Fixed-seed state combinations

`stateSequences.test.ts` uses three default seeds: `20260909`, `20260910`, and `20260911`. Each seed drives three properties, with 24 generated sequences per property and 24–48 random operations per sequence. Mandatory operation prefixes keep a sequence from completely skipping a major state axis. Contribution/aggregation properties have a 30-second per-seed timeout because they rebuild two registries after every operation; other tests retain their normal timeout. This is a bounded correctness budget, not a performance threshold, and does not reduce the seed count, sequence count or operation count.

1. **Pipeline / planner:** interleave appends, replacements, configuration/document switches, resets, and one-shot parsing. Compare every frame with an independent full engine parse, then compare the retained planner with complete `buildBlocks` planning.
2. **Contribution / aggregation:** update three chunks across two registries, remove definitions, switch documents, deactivate/re-register chunks, and replace pipeline configuration. Compare persistent publication with a fresh registry, full parse, and new publisher at each step. Also assert that repeated commits do not increase the version and that release empties registry state and labels.
3. **Turn-taking coordinator:** compare with a separate model containing only order, reference counts, and a done set. Check predecessor blocking, repeated registration, completion, release, and revival within a microtask. Finally check that state is empty and an unsubscribed observer receives no further notifications.

Reconstruction comparisons primarily detect stale state and invalidation mistakes across frames. A defect shared by both uses of a pure aggregation algorithm may escape that comparison, so numbering, backlinks, and ownership also have independent assertions with explicit expected results. This is neither exhaustive coverage of Markdown/state sequences nor a long-running memory stress test.

## Testing event order across adapters

A final snapshot can hide a transient error or a missing notification. For a timing regression, first show that the competing operations actually started. Control when each one finishes and check what the user can see between steps. Include a positive case so that a component that never renders cannot pass.

- **Turn-taking.** `documentQueue.test.ts` drives the real React scope cache and core coordinator for one document and three chunks. Its 12 cases combine three timings for A's cleanup (before B reads, between read and commit, or after commit), two completion states for B, and two ways for B to return (before or after its own cleanup). A release, its cleanup and the coalesced notification are separate steps.
- **Framework lifecycles.** The React hook tests let B report its own completion after the queue changes. An initially empty C must wait for a streaming B and display its text once B finishes, even when B finished at mount. Vue tests cover registration in DOM order, cancellation before the batch runs, and reactivation. These cases check progress after scheduled work drains for a bounded set of inputs. They make no claim about arbitrary scheduling or garbage collection.
- **Async resources.** Switching from source to preview and back starts a second preparation for the same key. Core covers both completion orders and both outcomes for each task. Only the second task can publish. React and Vue replay the same button clicks and check the DOM for premature success or a lost error. A superseded diagram download must also leave the replacement's retries intact.

Run the focused checks from the repository root after installation. Rebuild after changing core because the adapters import its built entries.

```bash
pnpm build
pnpm --filter @ai-markdown/core exec vitest run src/components/codeHighlight.test.ts src/components/diagram.test.ts
pnpm --filter @ai-markdown/react exec vitest run src/components/smoothStream/ src/rich/code-plain.dom.test.tsx
pnpm --filter @ai-markdown/vue exec vitest run src/smooth.test.ts src/rich/code-plain.dom.test.ts
```

When adding a case, replay a known failure or temporarily weaken the relevant guard and confirm the expected assertion fails. Keep the shortest distinguishing sequence. Expand the model only for an open question that these cases cannot answer.

## Reproducing failures and extending coverage

A fast-check failure reports the seed, shrink path, and minimized operation sequence. Build the artifacts first, then replay with the values from that failure. Apply the path only to its corresponding property:

```bash
CORE_SEQUENCE_SEED=20260909 CORE_SEQUENCE_RUNS=24 CORE_SEQUENCE_PATH='replace-with-reported-path' \
  pnpm --filter @ai-markdown/core exec vitest run src/stateSequences.test.ts \
  -t 'contribution/aggregate'
```

Remove `CORE_SEQUENCE_PATH` to rerun the complete seed. Increase `CORE_SEQUENCE_RUNS` for a larger local campaign. The formal gate clears all three variables and always uses the defaults committed in source, preventing a developer's replay settings from silently reducing CI coverage.

When adding public state or cache dependencies, add the corresponding operations and explicit assertions. Update the coverage table for new modules. No coverage percentage is claimed here: the evidence consists of behavioral contracts and assertions; a line/branch coverage report has not yet been generated.
