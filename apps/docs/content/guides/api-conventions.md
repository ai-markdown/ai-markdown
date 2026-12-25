# API conventions and stability

Use this page to check whether you can rely on an import, where a default is documented, and what may change in a minor version. It also compares the React and Vue APIs. For a specific task, use the [guide directory](../index.md).

<span id="check-whether-an-import-is-public"></span>

## Public import paths

An import is public when its path is listed in the package's `exports` and its type declarations export the name. List the paths of an installed package with Node:

```bash
node -p "Object.keys(require('@ai-markdown/react/package.json').exports).join('\n')"
```

| Import                                | Can you rely on it?                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| `@ai-markdown/react/components/table` | Yes. `./components/table` is in the list.                                               |
| `@ai-markdown/react/dist/index.js`    | No. It is not in the list, and Node reports `ERR_PACKAGE_PATH_NOT_EXPORTED`.            |
| A file under `packages/react/src/`    | No. Source files can move or change in any release, even when GitHub search finds them. |

Adapters do not re-export everything from the shared packages. To call an engine function such as `preprocessLaTeX`, add `@ai-markdown/engine` to your own dependencies at the version of your adapter, and import it from there.

<span id="find-a-default-or-an-option"></span>

## Defaults and options

| You are looking for                   | Reference                                                              |
| ------------------------------------- | ---------------------------------------------------------------------- |
| A React prop or its default           | [React props](api/react-props.md)                                      |
| A React hook or provider              | [React hooks](api/react-hooks.md)                                      |
| A Vue prop, event, slot or composable | [Vue reference](../reference/vue.md)                                   |
| What Mantine adds or overrides        | [Mantine reference](../reference/react-mantine.md#props-api-reference) |
| The five engine plugins               | [Markdown features](markdown-features.md#selectable-engine-plugins)    |
| A CSS variable                        | [Design tokens](design-tokens.md)                                      |
| A stylesheet                          | [`@ai-markdown/styles`](../../../../packages/styles/README.md)         |
| A core or engine function             | [Core and engine contracts](api/core-engine-contracts.md)              |

## Stability policy

Public APIs follow semantic versioning from 3.0.0. Upgrade the release-train packages together. The table below describes the stable React API policy; earlier prereleases may have different contracts. Vue has a separate public prop/type surface documented in its [reference](../reference/vue.md).

| Surface                                                                                                              | Stability under minor versions                                                      |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Component props (`AIMarkdownProps`, `MantineAIMarkdownProps`)                                                        | Stable. Additions are non-breaking; renames/removals require a major bump           |
| Hook signatures (the five narrow hooks, `useAIMarkdown`, `useDocumentRegistry`, `useStableValue`, `useStableRecord`) | Stable                                                                              |
| Flat prop **names** and **roles** (incl. the sealed plugin names)                                                    | Stable                                                                              |
| Flat prop **default values**                                                                                         | May shift under minor bumps as defaults evolve — override what you need locked      |
| CSS custom property **names** (e.g. `--aimd-spacing-md`)                                                             | Stable                                                                              |
| CSS custom property **default values**                                                                               | May shift under minor bumps as the visual design evolves                            |
| `UrlTransform`, `SanitizeSchema` types                                                                               | Track upstream `react-markdown` / `rehype-sanitize`; may change with their majors   |
| `Registry` interface                                                                                                 | Stable read-only surface; mutator methods are intentionally not exported            |
| Internal byte-for-byte HTML output                                                                                   | Not stable — prefer semantic assertions for application tests; use semantic queries |
| Everything exported by `@ai-markdown/engine`                                                                         | Stable documented public contracts from 3.0.0 — see below                           |

If your application depends on a default, set the value yourself.

**Read the release notes before a minor upgrade too.** The table states the general policy, and some 3.x minors made exceptions. For example, [3.8.0](release-highlights.md#380), [3.9.0](release-highlights.md#390) and [3.11.0](release-highlights.md#3110) contain breaking changes. Each entry says what to change.

## React and Vue differences

The two adapters share parsing and most option names. The table shows where the same task is written differently.

| Task                                          | React / React Mantine                                                   | Vue                                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Render current source                         | `content={content}`                                                     | `:content="content"`                                                             |
| Set producer state                            | `streaming={streaming}`                                                 | `:streaming="streaming"`                                                         |
| Select engine features                        | Catalog from `@ai-markdown/react/plugins`                               | Catalog from `@ai-markdown/vue/plugins`                                          |
| Replace HTML element rendering                | `customComponents` map of React components                              | `customComponents` map or named element slots; slot wins                         |
| Read metadata and stream state                | `useAIMarkdownMetadata`, `useAIMarkdownState`                           | Same composable names, plus element props and slot context                       |
| Style the wrapper                             | Props `Typography`, `ExtraStyles`, `fontSize`, `variant`, `colorScheme` | The same names. In a template, pass the two components with `v-bind="theme"`     |
| Show streaming cursor                         | Opt in with `streamingCursor={AIMarkdownStreamingCursor}`               | Opt in with `:streaming-cursor="AIMarkdownStreamingCursor"`                      |
| Smooth a source                               | `AIMarkdownSmoothStream`, hooks accepting current option objects        | `AIMarkdownSmoothStream`, setup composables accepting live getters               |
| Show UI while a smooth message waits its turn | Application-rendered; `smoothWaiting` only reserves the queue position  | Empty renderer holds its place. Render any waiting UI in the application.        |
| Share references                              | React `AIMarkdownDocuments` with explicit `documentId`                  | Vue `AIMarkdownDocuments` with explicit `document-id`                            |
| Retain orphan references                      | Renderer prop and document-provider policy                              | Renderer prop (default `true`) and `AIMarkdownDocuments` policy (default `true`) |
| Know when smooth text has caught up           | `onSmoothDrained` callback on `AIMarkdownSmoothStream`                  | `@smooth-drained` event on `AIMarkdownSmoothStream`                              |

The dot and stalled ring use `@ai-markdown/styles/cursor.css` for motion and remain visible without it. Both `@ai-markdown/styles/markdown.css` and `@ai-markdown/react-mantine/styles.css` include the animation.

Both adapters enable incremental parsing by default on the client. They share the same configuration for `enginePlugins`, `contentPreprocessors`, `sanitizeSchema` and `urlTransform`. Keep arrays and policy objects stable until configuration changes. Providing `enginePlugins` replaces the entire enabled set. Choose entries from the catalog.

## Check a version difference

When an example does not match what you see:

1. Run `pnpm list "@ai-markdown/*"` to get the installed version.
2. Look for the feature in the [release history](release-highlights.md). These guides follow the `main` branch, so an entry under [Unreleased](release-highlights.md#unreleased) is not on npm yet.
3. Read the declarations of the installed package in your editor. They describe that exact version.
4. Open the repository at the matching tag for its source and README, such as [`v3.13.2`](https://github.com/ai-markdown/ai-markdown/tree/v3.13.2).

The minimum Vue version is a current example. [Choose packages and check compatibility](getting-started.md#published-release-and-main) lists what the published package accepts and what `main` requires.

## Shared packages

`@ai-markdown/core` owns framework-independent sessions, planning, contributions and smooth coordination; `@ai-markdown/engine` owns parsing, tree algorithms and registry primitives. Both are public packages with explicit exports. Installing `@ai-markdown/react` or `@ai-markdown/vue` resolves both as exact-version dependencies. Adapter authors can use them directly, keeping the six release-train packages (styles, engine, core, react, vue and react-mantine) aligned at the same exact train version. Breaking changes to their documented public contracts require a new major version; the React package supplies the component and hook API used in the application guides. The documented contracts themselves are listed in [Core and engine contracts](api/core-engine-contracts.md).

<span id="conventions-used-in-the-guides"></span>

## Documentation conventions

- **Code blocks** are labeled by purpose. Complete recipes include their required imports; smaller fragments assume the surrounding application values, and wrapper templates use explicitly named placeholder modules. Install the package peers and import required CSS before using them.
- **Footguns** sections, where present, collect anti-patterns and stability traps. For symptoms and fixes across adapters, see [Troubleshooting](troubleshooting.md).
- `// ✅` and `// ⚠️` callouts mark recommended vs anti-pattern code lines.
- Where a behavior is shared by `@ai-markdown/react` and `@ai-markdown/react-mantine`, the example uses `AIMarkdown` (React adapter); apply identically to `MantineAIMarkdown`.

## Reporting issues with these docs

If you find a documented API that doesn't behave as described, or a customization recipe that breaks at a version boundary, please open an issue with:

- the document name and section,
- the exact package version (`@ai-markdown/react@x.y.z` …),
- a minimal reproduction,
- the observed vs expected behavior.

Issue tracker: <https://github.com/ai-markdown/ai-markdown/issues>

<span id="reading-the-implementation-alongside-the-guides"></span>

## Source code

Follow a value through its owner before changing its documentation. Public props are resolved in the React adapter; syntax and incremental algorithms belong to engine; pipeline sessions, plans and contribution orchestration belong to shared core; React providers, effects, and cached element construction belong to the React adapter; Mantine owns its code presentation and group defaults. An export in engine is not automatically a supported React API.

| Question                                   | Implementation to inspect                                | Guide to keep aligned                      |
| ------------------------------------------ | -------------------------------------------------------- | ------------------------------------------ |
| What does an omitted prop do?              | React prop resolver and the wrapper's parameter defaults | Package props reference, migration guide   |
| When can an old parse or block be reused?  | Incremental advance, block planner, MarkdownContent      | Architecture, streaming and performance    |
| Which chunk owns a reference?              | Document registry and consuming placeholder              | Cross-chunk coordination, URL sanitization |
| What text is displayed or copied?          | Engine preprocessor chain and Mantine code renderer      | Content preprocessors, Mantine reference   |
| When is a streamed result complete?        | Transport state, smooth controller, document queue       | Chat example, smooth streaming             |
| What proves an optimization was exercised? | Coverage map, oracle tests, soak manifests               | Soak coverage, experimental record         |

When contributing documentation, retain useful examples and historical measurements, but identify their version and scope. Verify current API names, defaults, relative links, and commands against this checkout. A successful build establishes that package artifacts compile; it does not by itself validate every prose claim or performance estimate.
