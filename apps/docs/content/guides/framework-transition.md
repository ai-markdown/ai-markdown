# Migration

Move from `@ai-react-markdown` to `@ai-markdown`, or upgrade `@ai-markdown/vue` from `3.10.0` to `3.11.0`. List the installed packages first:

```sh
pnpm list "@ai-react-markdown/*" "@ai-markdown/*"
```

| Installed                                 | Follow                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `@ai-react-markdown/*` 1.x                | [Upgrading from 1.x](migrating-to-v2.md), then this page                                                           |
| `@ai-react-markdown/core` 2.x             | [React migration](#react-migration)                                                                                |
| `@ai-react-markdown/mantine` 2.x          | [React migration](#react-migration) and [Mantine migration](#mantine-migration)                                    |
| `@ai-markdown/vue` 3.10.0                 | [Vue migration](#vue-migration)                                                                                    |
| `@ai-markdown/vue` before 3.10.0          | [Upgrade notes](release-highlights.md#check-before-you-upgrade) up to 3.10.0, then [Vue migration](#vue-migration) |
| `@ai-markdown/*` 3.x, Vue 3.11.0 or later | [Upgrade notes](release-highlights.md#check-before-you-upgrade) only                                               |

- **Current release** - Check the [installation requirements](getting-started.md#installation) and [upgrade notes](release-highlights.md#check-before-you-upgrade) before running the React and Mantine commands below.
- **2.14.1 to 3.0.0** - Follow the [3.0.0 migration guide](https://github.com/ai-markdown/ai-markdown/blob/v3.0.0/docs/framework-transition.md) and pin `@ai-markdown/react` and, if used, `@ai-markdown/react-mantine` to `3.0.0`. Before 3.8.0, import the default CSS from `@ai-markdown/react/typography/default.css` and skip `@ai-markdown/styles`.

<span id="find-a-failed-import-or-prop"></span>

## Look up an error

| Old import or prop                                                        | Use instead                                                 | Details                                                 |
| ------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| Imports from `@ai-react-markdown/*`                                       | The matching `@ai-markdown/*` package                       | [Package mapping](#package-and-import-mapping)          |
| `AIMarkdown` from `@ai-markdown/core`                                     | `@ai-markdown/react`. The new `core` contains no components | [Package mapping](#package-and-import-mapping)          |
| `@ai-markdown/react/typography/*.css`, `@ai-markdown/vue/styles.css`      | `@ai-markdown/styles/markdown.css`, from 3.8.0              | [Styles package](../../../../packages/styles/README.md) |
| `defaultEnginePlugins`, `pangu` and other plugins from `@ai-markdown/vue` | `@ai-markdown/vue/plugins`, from 3.11.0                     | [Vue migration](#vue-migration)                         |
| `preprocessLaTeX` from `@ai-markdown/vue`                                 | `@ai-markdown/engine`, from 3.11.0                          | [Vue migration](#vue-migration)                         |
| `typography` and `extraStyles` in Vue (ignored without an error)          | `Typography` and `ExtraStyles`, from 3.11.0                 | [Vue migration](#vue-migration)                         |
| `components` on the Vue renderer                                          | `customComponents`, from 3.9.0                              | [3.9.0 notes](release-highlights.md#vue-upgrade-notes)  |

## Package and import mapping

| Old                                             | New                                                  |
| ----------------------------------------------- | ---------------------------------------------------- |
| `@ai-react-markdown/core`                       | `@ai-markdown/react`                                 |
| `@ai-react-markdown/core/plugins`               | `@ai-markdown/react/plugins`                         |
| `@ai-react-markdown/core/typography/<name>.css` | `@ai-markdown/styles/markdown.css` (3.8.0 and later) |
| `@ai-react-markdown/mantine`                    | `@ai-markdown/react-mantine`                         |
| `@ai-react-markdown/mantine/styles.css`         | `@ai-markdown/react-mantine/styles.css`              |
| `@ai-react-markdown/engine`                     | `@ai-markdown/engine`                                |
| `@ai-react-markdown/runtime` (private)          | `@ai-markdown/core`                                  |
| `@ai-react-markdown/remark-mark-highlight`      | `@ai-markdown/remark-mark-highlight`                 |

- The old `core` is now `react`. The new `core` contains no components.
- The framework package installs `core` and `engine`. If you import either directly, add it to your dependencies at the same version.
- Old and new packages do not work together. Change all imports in one step.
- React components cannot be migrated to Vue by changing the import path. Start with the [Vue quick start](quick-start.md?framework=vue).

<span id="react-installation-and-api-continuity"></span>

## React migration

```bash
pnpm remove @ai-react-markdown/core
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

Change the imports:

```diff
-import AIMarkdown from '@ai-react-markdown/core';
-import { defaultEnginePlugins, pangu } from '@ai-react-markdown/core/plugins';
-import '@ai-react-markdown/core/typography/default.css';
+import AIMarkdown from '@ai-markdown/react';
+import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';
+import '@ai-markdown/styles/markdown.css';
```

- Components, hooks and prop names stay the same.
- React 19 is required.
- `createRemendPreprocessor` comes from `@ai-markdown/react`, plugins from `@ai-markdown/react/plugins`.
- For formulas, import `katex/dist/katex.min.css` before `@ai-markdown/styles/markdown.css`.

<span id="mantine-integration"></span>

## Mantine migration

Since 3.5.0, applications using the default diagram renderer must install `mermaid`. The current release uses Mermaid 12. For the independent entries, see [Leave Mermaid out](diagrams.md?framework=mantine#leave-mermaid-out).

```bash
pnpm remove @ai-react-markdown/mantine
pnpm add @ai-markdown/react @ai-markdown/react-mantine mermaid@^12.4.1
```

- Check React 19, Mantine 9 and your highlighter against the [Mantine installation requirements](../reference/react-mantine.md#installation).
- Use the same version of `@ai-markdown/react` and `@ai-markdown/react-mantine`.
- Import `@ai-markdown/react-mantine/styles.css` after the Mantine styles, and keep the existing providers.
- `MantineAIMarkdown` and its `codeBlock` prop stay the same.

<span id="vue-adapter-migration"></span>

## Vue migration

Version `3.11.0` contains breaking changes for applications on `3.10.0`. Update the package, configuration and imports together.

### Plugin imports

Plugins moved from the root to `@ai-markdown/vue/plugins`:

```ts
// 3.10.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

```ts
// 3.11.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue/plugins';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

The types `AIMarkdownEnginePlugin` and `AIMarkdownEnginePluginName` are available from both paths.

To check the new import, save this as `check-vue.mjs` and run `node check-vue.mjs`:

```js
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import AIMarkdown from '@ai-markdown/vue';
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue/plugins';

const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

for (const enginePlugins of [defaultEnginePlugins, withoutPangu]) {
  const app = createSSRApp({ render: () => h(AIMarkdown, { content: '今天rain', enginePlugins }) });
  console.log((await renderToString(app)).match(/<p>.*<\/p>/)?.[0]);
}
```

It prints `<p>今天 rain</p>` and, without `pangu`, `<p>今天rain</p>`. If `@ai-markdown/vue/plugins` cannot be found, check that `@ai-markdown/vue` is at least `3.11.0`.

### LaTeX preprocessing

Import `preprocessLaTeX` from `@ai-markdown/engine` and install it at the same version as `@ai-markdown/vue`. The renderer normalizes formulas itself, so most applications do not need it.

### Theme components

`typography` and `extraStyles` are now `Typography` and `ExtraStyles`. In templates, bind them as an object to keep the capital letters:

```vue
<script setup lang="ts">
import AIMarkdown, { defineTheme, type AIMarkdownCustomComponents } from '@ai-markdown/vue';
import ArticleShell from './ArticleShell.vue';
import QuoteScope from './QuoteScope.vue';

defineProps<{ content: string }>();
const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope });
const components: AIMarkdownCustomComponents = { h1: 'h2' };
</script>

<template>
  <AIMarkdown v-bind="theme" :content="content" :font-size="16" :custom-components="components" />
</template>
```

- For a single use, write `v-bind="{ Typography: ArticleShell, ExtraStyles: QuoteScope }"`.
- `:Typography` works only in compiled templates. Browsers lowercase attribute names in in-DOM templates.
- `:typography` and `:extra-styles` are ignored.
- Use Vue's `Fragment` to omit a wrapper. Without the outer wrapper, put classes, styles and listeners on a parent element.
- In in-DOM templates, register `app.component('ai-markdown', AIMarkdown)` and use `<ai-markdown>`.

### Types and composables

| Vue `3.10.0`                                            | Vue `3.11.0`                                                                                                                                                                                   |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SmoothStreamInput`, `DocumentSmoothStreamInput`        | `UseSmoothStreamOptions`, `UseDocumentSmoothStreamOptions`. Omit `documentId` in `useDocumentSmoothStream` to reveal a section independently                                                   |
| `smoothCoordination: null` on `AIMarkdownSmoothStream`  | Omit this prop or pass a boolean. Neither composable accepts this option                                                                                                                       |
| `MarkdownComponents`                                    | `AIMarkdownCustomComponents`, keyed by tag. Values are a component, a tag, `Fragment` or `undefined`                                                                                           |
| `MarkdownComponentProps`                                | `MarkdownCodeBlockProps`, `MarkdownImageProps` or `MarkdownTableProps` from `@ai-markdown/vue/components`. Use `MarkdownElementContext` in slots and the `useAIMarkdown*` composables in setup |
| `metadata: 1`                                           | `metadata: { value: 1 }`. Type it with `AIMarkdownProps<MyMetadata>`, or extend `AIMarkdownMetadata`                                                                                           |
| Readonly `contentPreprocessors`                         | Copy it once: `[...preprocessors]`                                                                                                                                                             |
| `block.value.text` from `useCodeBlock`                  | `const { text, language, generation } = useCodeBlock(…)`, then `text.value`                                                                                                                    |
| `highlight.result.value.status` from `useCodeHighlight` | `const { language, status, result, error, retry } = useCodeHighlight(…)`, then `status.value` and `result.value`                                                                               |

### Element overrides

- Forward `properties` in a slot and `$attrs` in a component.
- Table alignment is passed as `style.textAlign` and overrides a conflicting inline style. The original value is in `node.properties`.
- For footnotes and references, override `sup`, `a` and `img`.
- Changing one inline tag to another, such as `a` to `em`, now remounts the component even if both use the same one.

<span id="cross-chunk-references-and-ssr"></span>

## Footnote links

From `3.11.0`, React and Vue reserve suffixes such as `-2` and `-3` for repeated references. Check the generated IDs for two kinds of labels.

- Labels ending in `-N`, where N is an integer of at least 2 with no leading zeros. For `[^note-2]`, the definition and reference IDs now end in `fn-note%2d2` and `fnref-note%2d2`. `[^note-02]` is unchanged.
- Labels containing literal percent escapes. Check the emitted ID before editing links. For example, `note%20two` becomes `note%2520two`, while `note%41` stays the same.

Update hand-written links, selectors and snapshots. Markdown content and generated return links need no change. Keep `documentId`, keys and the order of sections as they are.

<span id="check-the-upgraded-application"></span>

## Verification

- Run `pnpm list "@ai-react-markdown/*" "@ai-markdown/*"` again. No old package remains, and the adapter, styles and Mantine packages have the same version. The standalone plugins have their own versions.
- Open a page with a heading, a table and a formula to check the styles.
- With server rendering, check hydration in [React](react-ssr.md#check-the-first-frames-before-release) or [Vue](vue-ssr.md).
- With several sections, test links, footnotes and return links between sections.
- Stop a message and start another. Its text appears once.

<span id="background"></span>
<span id="status-of-the-legacy-packages"></span>
<span id="shared-core-ownership"></span>
<span id="public-api-and-release-policy"></span>
<span id="validation-and-second-framework-limits"></span>
<span id="documentation-site"></span>

## Old packages

The `@ai-react-markdown` packages remain on npm with a migration notice. They receive no new features, and critical fixes only when needed. For the history of the new packages, see the [release notes](release-highlights.md#300-beta2--vue-35-adapter-and-explicit-shared-apis).

The former private `runtime` is now published as `@ai-markdown/core`. See [Shared core and framework adapters](architecture.md#shared-core-and-framework-adapters) for package responsibilities.

The [3.0 compatibility contract](releasing-3.0.md#compatibility-contract) records which frameworks that release supported. For new adapters, see [Core and Engine contracts](api/core-engine-contracts.md).
