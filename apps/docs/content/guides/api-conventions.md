# API conventions

Which imports are public, what can change in a minor version, and how the React and Vue APIs differ.

<span id="check-whether-an-import-is-public"></span>

## Public import paths

An import is public when its path is listed in the `exports` of the package. List the paths of an installed package:

```bash
node -p "Object.keys(require('@ai-markdown/react/package.json').exports).join('\n')"
```

| Import                                | Public                                           |
| ------------------------------------- | ------------------------------------------------ |
| `@ai-markdown/react/components/table` | Yes, `./components/table` is listed              |
| `@ai-markdown/react/dist/index.js`    | No, Node reports `ERR_PACKAGE_PATH_NOT_EXPORTED` |
| Files under `packages/react/src/`     | No, they can change in any release               |

The framework packages do not re-export everything. To call an engine function such as `preprocessLaTeX`, install `@ai-markdown/engine` at the same version and import it from there.

<span id="find-a-default-or-an-option"></span>

## Defaults and options

| Topic                                 | Reference                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| React props                           | [React props](api/react-props.md)                                                 |
| React hooks and providers             | [React hooks](api/react-hooks.md)                                                 |
| Vue props, events, slots, composables | [`@ai-markdown/vue`](../reference/vue.md)                                         |
| Mantine                               | [`@ai-markdown/react-mantine`](../reference/react-mantine.md#props-api-reference) |
| Engine plugins                        | [Markdown and math](markdown-features.md)                                         |
| CSS variables                         | [Design tokens](design-tokens.md)                                                 |
| Stylesheets                           | [`@ai-markdown/styles`](../../../../packages/styles/README.md)                    |
| Core and engine functions             | [Core and Engine contracts](api/core-engine-contracts.md)                         |

<span id="moved-sections"></span>
<span id="a-note-on-stability"></span>

## Stability policy

Public APIs follow semantic versioning from 3.0.0. These minor versions are exceptions and contain breaking changes: [3.2.0](release-highlights.md#320), [3.4.0](release-highlights.md#340), [3.8.0](release-highlights.md#380), [3.9.0](release-highlights.md#390) and [3.11.0](release-highlights.md#3110). Read the [upgrade notes](release-highlights.md#check-before-you-upgrade) before a minor upgrade.

| API                                             | In a minor version                                                  |
| ----------------------------------------------- | ------------------------------------------------------------------- |
| Component props and plugin names                | Stable. New ones may be added                                       |
| Hooks and composables                           | Stable                                                              |
| Default values of props                         | May change                                                          |
| CSS variable names, such as `--aimd-spacing-md` | Stable                                                              |
| Default values of CSS variables                 | May change                                                          |
| `UrlTransform`, `SanitizeSchema`                | Follow the major versions of `react-markdown` and `rehype-sanitize` |
| `Registry`                                      | Stable, read-only                                                   |
| Documented exports of `@ai-markdown/engine`     | Stable                                                              |
| Exact HTML output                               | Not stable. Use semantic queries in tests                           |

Set a value yourself if your application depends on a default.

## React and Vue differences

Parsing and most option names are the same. These are written differently:

| Task                                | React and Mantine                             | Vue                                               |
| ----------------------------------- | --------------------------------------------- | ------------------------------------------------- |
| Pass content                        | `content={content}`                           | `:content="content"`                              |
| Set the streaming state             | `streaming={streaming}`                       | `:streaming="streaming"`                          |
| Import plugins                      | `@ai-markdown/react/plugins`                  | `@ai-markdown/vue/plugins`                        |
| Replace an element                  | `customComponents`                            | `customComponents` or a named slot. The slot wins |
| Read metadata and streaming state   | `useAIMarkdownMetadata`, `useAIMarkdownState` | The same composables, element props or slot props |
| Replace the typography component    | `Typography={MyTypography}`                   | `v-bind="theme"` with `Typography` in the object  |
| Show the cursor                     | `streamingCursor={AIMarkdownStreamingCursor}` | `:streaming-cursor="AIMarkdownStreamingCursor"`   |
| Smooth output in your own component | `useSmoothStream({ … })`                      | `useSmoothStream(() => ({ … }))` in `setup`       |
| React to finished smooth output     | `onSmoothDrained`                             | `@smooth-drained`                                 |
| Share references                    | `documentId` inside `AIMarkdownDocuments`     | `document-id` inside `AIMarkdownDocuments`        |

## Check a version difference

1. Run `pnpm list "@ai-markdown/*"` to get the installed version.
2. Look for the feature in the [release notes](release-highlights.md). This site follows the `main` branch, so entries under [Unreleased](release-highlights.md#unreleased) are not on npm yet.
3. Read the type declarations of the installed package in your editor.
4. Open the repository at the matching tag, such as [`v3.13.2`](https://github.com/ai-markdown/ai-markdown/tree/v3.13.2).

## Shared packages

`@ai-markdown/react` and `@ai-markdown/vue` install `@ai-markdown/core` and `@ai-markdown/engine` at the same exact version. Install them yourself only when your code imports them, and keep all release-train packages on one version. See the [package overview](getting-started.md).

<span id="conventions-used-in-the-guides"></span>
<span id="conventions-used-in-this-guide"></span>

## Documentation conventions

- Complete examples include their imports. Short snippets show only the changed line and use the values of the example above them.
- `// ✅` marks the recommended code, `// ⚠️` a mistake.
- Examples with `AIMarkdown` from React also apply to `MantineAIMarkdown`, unless a separate tab says otherwise.

## Reporting issues with these docs

Open an [issue](https://github.com/ai-markdown/ai-markdown/issues) with the page and section, the package version, a minimal reproduction, and the actual and expected behavior.

<span id="reading-the-implementation-alongside-the-guides"></span>

## Source code

| Topic                                      | Location                                                    |
| ------------------------------------------ | ----------------------------------------------------------- |
| Defaults of React props                    | `packages/react/src/resolveFlatProps.ts`                    |
| Syntax, preprocessing, incremental parsing | `packages/engine/src`                                       |
| Block reuse and sessions                   | `packages/core/src`                                         |
| Shared references                          | `packages/engine/src/components/documentRegistry.ts`        |
| Smooth output                              | `packages/engine/src/components/smoothStream/controller.ts` |
| Mantine code blocks                        | `packages/react-mantine/src`                                |

See [Architecture](architecture.md) for how the parts work together.
