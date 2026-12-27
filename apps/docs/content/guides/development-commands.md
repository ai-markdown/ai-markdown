# Development commands

Run every command here from the repository root. If you only want to use AI Markdown in an application, start with the [introduction](../index.md) instead.

## Set up the checkout

Use the Node version in `.nvmrc` and the pnpm version in the `packageManager` field of `package.json`, then install:

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox webkit
```

The second command is needed only for browser suites and the full preflight. Docker is needed only for visual regression. Public packages live under `packages/*`; Storybook apps, documentation, shared tooling, corpus and benchmarks are private workspaces.

## Start from your change

Run the smallest check that can fail for your change, then widen it before you open a pull request.

| Change                                                           | Run first                                                                                                 | Where to look                                                                                                                               | Then                                                                                                                                                                                     |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text in a Chinese guide                                          | `pnpm build:docs`, then `pnpm test:docs`                                                                  | The terminal names the page and the broken link or anchor. Read the result with `pnpm preview:docs`                                         | `pnpm format:check`. No package build is needed                                                                                                                                          |
| A shared session, such as `packages/core/src/pipelineSession.ts` | `pnpm test:core-contracts`                                                                                | A failed sequence prints its seed, path and shortest steps; see [core testing](core-testing.md#reproducing-failures-and-extending-coverage) | `pnpm build`, then `pnpm --filter @ai-markdown/react test` and `pnpm --filter @ai-markdown/vue test`. After committing, `pnpm check:soak-impact` names the soak legs a release will need |
| A rich component, such as `packages/react/src/rich/table.tsx`    | `pnpm storybook:react`, then `pnpm build` and `pnpm --filter @ai-markdown/react exec vitest run src/rich` | Try the component in **Customization/Rich Components**. Test failures print the DOM                                                         | `pnpm test:storybook:react` and `pnpm test:rich-components`. If you changed shared code in `packages/core/src/components`, run the Vue tests too                                         |

If a public export or type changed, also run `pnpm build` and `pnpm check:public-api`, and update the [public option docs](documentation-site.md#when-a-public-option-changes).

## Everyday development

| Command                                       | Scope and prerequisites                                                                                                                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm storybook`                              | Start React, Vue and the composition entry using workspace source. No package build required.                                                                                                  |
| `pnpm storybook:react` / `pnpm storybook:vue` | Start one renderer catalog.                                                                                                                                                                    |
| `pnpm build`                                  | Build the eight public packages that have a build step and execute their distribution assertions; `@ai-markdown/styles` ships its source files. Excludes Storybook and benchmark applications. |
| `pnpm lint` / `pnpm lint:fix`                 | Check ESLint rules / apply available fixes.                                                                                                                                                    |
| `pnpm format:check` / `pnpm format`           | Check formatting / rewrite files with Prettier.                                                                                                                                                |
| `pnpm typecheck`                              | Run both workspace and Storybook typechecks. Build packages first.                                                                                                                             |
| `pnpm typecheck:packages`                     | Recursive workspace typechecks, including public packages, corpus and benchmark applications.                                                                                                  |
| `pnpm typecheck:storybook`                    | Storybook configuration, stories, shared tooling and root Vitest configuration.                                                                                                                |
| `pnpm test:unit`                              | Recursive workspace unit suites using each package's own configuration. Build packages first. Does not run Storybook browser suites.                                                           |

`test:unit` clears `CORE_SEQUENCE_SEED`, `CORE_SEQUENCE_PATH` and `CORE_SEQUENCE_RUNS` so aggregate gates use the committed core sequence budget. For a targeted replay, use the core package test directly as described in [core testing](core-testing.md). The root Vitest configuration remains available for focused runs, but CI and preflight use `test:unit` followed by the separate Storybook suites.

## Focused validation

| Command                         | What it validates                                                                                                                                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check:overrides`          | Workspace dependency override configuration.                                                                                                                                                             |
| `pnpm check:public-api`         | Public declaration snapshots for engine, core, React, React plugins, Mantine and Vue, plus boundary rules. Requires a build; `node scripts/check-public-api.mjs --update` rewrites snapshots for review. |
| `pnpm test:core-contracts`      | Standalone core gate: build its dependency closure, check types and run all core tests with protected sequence settings.                                                                                 |
| `pnpm test:command-control`     | Preflight fail-fast behavior, build reuse and protected unit-test settings.                                                                                                                              |
| `pnpm test:dependency-security` | Verify installed dependency security patches against attack cases and normal behavior; see [Security Policy](../../../../SECURITY.md#dependency-security-patches).                                       |
| `pnpm test:soak-control`        | Soak runner control logic and change-impact classification. Does not start soak.                                                                                                                         |
| `pnpm test:release-control`     | Release authentication and publishing control logic. Does not publish packages.                                                                                                                          |
| `pnpm packcheck`                | attw and publint checks for all public package distributions. Requires a build.                                                                                                                          |
| `pnpm test:packed-consumers`    | Pack and install packages into an isolated consumer, then validate runtime and type entry points. Requires a build and dependency installation access.                                                   |
| `pnpm test:rich-components`     | Check packed React and Vue components in Chromium and verify host KaTeX styles, fonts and layout in Chromium, Firefox and WebKit. Requires a build and dependency installation access.                   |
| `pnpm test:document-lifetime`   | React concurrent document ownership and garbage-collection regression in Chromium.                                                                                                                       |
| `pnpm test:vue-browser`         | Vue SSR, hydration and browser adapter regressions in Chromium.                                                                                                                                          |
| `pnpm check:corpus`             | Validate the corpus documents against the built engine. Requires a build.                                                                                                                                |
| `pnpm check:diagram-boundaries` | Independent diagram and code entries never import an optional engine. Requires a build.                                                                                                                  |
| `pnpm test:benchmark-control`   | Cleanup of preview servers and browsers used by the benchmark runners.                                                                                                                                   |
| `pnpm test:perf-control`        | Comparison rules of the bounded performance check. Does not open a browser.                                                                                                                              |

For the full browser suite, install the browsers with `pnpm exec playwright install chromium firefox webkit`. Adapter browser checks require built package dependencies; the Vue check also reads its generated CSS.

## Single packages

| Package                | Command                                                               | Notes                                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| core                   | `pnpm --filter @ai-markdown/core test`                                | Build first, because the distribution tests load the built files. The [architecture](architecture.md) lists the source files                                                                             |
| engine                 | `pnpm --filter @ai-markdown/engine fuzz:splice`                       | Compares incremental results with full parses. Every known difference is kept as a fixed test. The numbers in `src/experiments/prefixFreeze/README.md` describe the first study, not the current scanner |
| remark-mark-highlight  | `pnpm --filter @ai-markdown/remark-mark-highlight test`               | Compares 50 cases with the original package, without GFM. Add a parsing and a round-trip example to every syntax change                                                                                  |
| remark-mark-highlight  | `node packages/remark-mark-highlight/scripts/audit-serialization.mjs` | Checks the writer on generated input. Build first                                                                                                                                                        |
| code-language-detector | See [Language detection rules](language-detection-rules.md)           | Benchmarks and new rules                                                                                                                                                                                 |

## Documentation

| Command             | What it runs                                                                            |
| ------------------- | --------------------------------------------------------------------------------------- |
| `pnpm dev:docs`     | Development server for the documentation site.                                          |
| `pnpm check:docs`   | Astro content and configuration diagnostics.                                            |
| `pnpm build:docs`   | Static site and search index in `apps/docs/dist/`.                                      |
| `pnpm test:docs`    | Source and navigation tests, then links and anchors in the existing build. Build first. |
| `pnpm preview:docs` | Serve the existing build, including search.                                             |

None of these needs a package build. See [documentation site](documentation-site.md) for page sources and deployment.

## Storybook validation and export

| Command                                                 | What it runs                                                                                                                                                                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:storybook`                                   | React/Mantine and Vue browser story suites, sequentially.                                                                                                                                            |
| `pnpm test:storybook:react` / `pnpm test:storybook:vue` | One renderer's browser story suite.                                                                                                                                                                  |
| `pnpm test:storybook:dev`                               | Process-supervisor regressions, development composition, source/CSS updates and shutdown checks. Ports 6006–6008 must be free. Temporarily edits and restores source files; run in an idle checkout. |
| `pnpm build:storybook`                                  | Build public packages, then generate the composed static site.                                                                                                                                       |
| `pnpm build:storybook --skip-build`                     | Reuse packages already built from the current source. Only skips the package build, not the site build. Do not use with stale or missing distributions.                                              |
| `pnpm test:storybook:site`                              | Verify an existing static export under a nested deployment path, including navigation, Controls and isolated iframes.                                                                                |
| `pnpm test:storybook:visual`                            | Compare reviewed screenshots in a pinned Linux Playwright container (requires Docker and a static Storybook build).                                                                                  |

For a public documentation export, use `STORYBOOK_DOCS_EXPORT=1 pnpm build:storybook`.

## Full local preflight

```bash
pnpm preflight
```

Preflight stops at the first failed step. It checks configuration and, on a release candidate, compares committed independent package versions with npm. After lint and formatting checks, it builds public packages once and immediately runs `check:corpus` against the built engine. This catches stale corpus documents before the longer tests.

Preflight then checks types, public API snapshots and diagram entry boundaries, runs control and unit tests, and validates packed distributions and external consumers. It runs browser stories, exports and verifies the static Storybook, checks development mode, and runs the React lifetime, rich-component and Vue browser regressions, the last also in Firefox and WebKit.

It does not build or test the documentation site, run the dark-theme story suites or compare screenshots. CI does. Run `pnpm build:docs`, `pnpm test:docs`, `STORYBOOK_TEST_THEME=dark pnpm test:storybook` or `pnpm test:storybook:visual` yourself when your change concerns them.

The build, workspace typecheck and unit steps cover the same core checks as the standalone core gate without rebuilding and rerunning core. CI retains a separate core-only job to verify that this package can be validated independently. Release validation uses the shared unit and typecheck commands too.

Preflight requires installed Chromium, Firefox and WebKit, free Storybook ports, an idle checkout and access to the npm registry. It does not install dependencies, change versions, publish packages, run performance benchmarks or start a long soak. It is not a substitute for the release workflow's soak decision and approval.

## Soak

Run these from the repository root. Substitute the IDs printed by `run` or `status`.

| Command                                         | Purpose                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check:soak-coverage`                      | Validate the coverage map.                                                                                                                        |
| `pnpm test:soak-smoke`                          | Check all 11 legs with fixed inputs after building the packages.                                                                                  |
| `pnpm check:soak-impact`                        | Explain changes since the previous train tag. Use `--base` and `--head` for a custom audit.                                                       |
| `pnpm soak plan`                                | Preview affected suites, reusable evidence and blockers offline.                                                                                  |
| `pnpm soak run`                                 | Prepare an isolated checkout and run the required plans. Add `--workers 8` to cap local workers or `--host infra:6` to opt in a trusted SSH host. |
| `pnpm soak status --watch`                      | Observe this project's batches across worktrees. Use `--json` with `pnpm --silent` for scripts.                                                   |
| `pnpm soak pause --batch BATCH_ID`              | Stop new dispatches and drain active work. Add `--now` to interrupt those tasks.                                                                  |
| `pnpm soak resume --batch BATCH_ID`             | Reconcile attempts and continue the original work. Specify any SSH hosts again.                                                                   |
| `pnpm soak verify RUN_ID`                       | Check one package's archive offline.                                                                                                              |
| `pnpm soak replay --failure FAILURE_ID`         | Reproduce a recorded failure.                                                                                                                     |
| `pnpm check:release-soak --tag TAG`             | Check release evidence and outstanding issues. Repeat with `--check CHECK_ID` before approval.                                                    |
| `pnpm check:reused-versions [ref]`              | Check independently versioned packages against npm. The default reference is `HEAD`.                                                              |
| `pnpm check:reused-versions:candidate [ref]`    | Run the reuse check when the train version has not yet been published.                                                                            |
| `pnpm --filter @ai-markdown/engine fuzz:splice` | Run the focused splice fuzz test.                                                                                                                 |

See [soak coverage](soak-coverage.md) for budgets, failure handling, remote workers, backups and approval.

## Performance and versions

| Command                                | Purpose                                                                                                                                                                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm bench:unit`                      | Vitest microbenchmarks; currently the LaTeX preprocessor.                                                                                                                                                                                   |
| `pnpm bench:web`                       | Production browser benchmark scenarios.                                                                                                                                                                                                     |
| `pnpm bench:web:selftest`              | Validate the browser benchmark harness itself.                                                                                                                                                                                              |
| `pnpm bench:web:scale`                 | Document-size scaling with delivery every 24 characters.                                                                                                                                                                                    |
| `pnpm bench:web:scale:cold`            | Document-size scaling with one complete update.                                                                                                                                                                                             |
| `pnpm bench:web:scale:steps`           | Document-size scaling with exactly 100 updates.                                                                                                                                                                                             |
| `pnpm bench:streaming`                 | Focused React and Vue streaming measurements against built packages.                                                                                                                                                                        |
| `pnpm bench:code-prefix`               | Node microbenchmark for growing JSON code blocks.                                                                                                                                                                                           |
| `pnpm bench:sentinel --baseline <dir>` | Compare the current React and Vue packages with another built checkout on this machine.                                                                                                                                                     |
| `pnpm version-packages <version>`      | Rewrite the root and six release-train package versions and related references. The highlight plugin, rehype-katex and code language detector have independent versions. Does not publish; follow with lockfile synchronization and review. |

Choose a tool with [Run benchmarks](benchmarking.md), and read the [browser benchmark guide](../../../../benchmarks/README.md) before interpreting results. Publishing to npm belongs to the [release workflow](releasing.md).

## Compatibility aliases

These older names still work. Use the canonical names in new documentation and CI:

| Existing command      | Canonical command     |
| --------------------- | --------------------- |
| `build-storybook`     | `build:storybook`     |
| `test:storybook-dev`  | `test:storybook:dev`  |
| `test:storybook-site` | `test:storybook:site` |
| `bench`               | `bench:unit`          |

`typecheck` now covers both workspaces and Storybook. Use `typecheck:storybook` for the old narrower scope. No ambiguous root `test` alias is provided: choose unit, Storybook, adapter or full preflight explicitly.

## Stable v3 compatibility

`pnpm test:vue-browser:compat` runs the Vue hydration, reference, customization, smooth-stream, cursor and unmount contracts in Firefox and WebKit. Install them with `pnpm exec playwright install firefox webkit --with-deps`. The Chromium command retains its additional forced-GC stress checks. Both CI and Release also run packed consumers on Node 22.12.0, 24.22.3 and 26.13.1; the first is the declared runtime lower bound. These jobs use actual tarballs outside the workspace.
