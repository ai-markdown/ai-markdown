# From ai-react-markdown to ai-markdown

Check which packages your application uses, then follow the matching row:

```sh
pnpm list "@ai-react-markdown/*" "@ai-markdown/*"
```

| Installed now                                                                      | Follow                                                                                                                              |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `@ai-react-markdown/*` 1.x                                                         | [Upgrade from 1.x](migrating-to-v2.md) first, then return here                                                                      |
| `@ai-react-markdown/core` 2.x                                                      | [React](#react-installation-and-api-continuity)                                                                                     |
| `@ai-react-markdown/mantine` 2.x                                                   | [React](#react-installation-and-api-continuity), then [Mantine](#mantine-integration)                                               |
| `@ai-markdown/vue` 3.10.0                                                          | [Vue 3.10.0 to 3.11.0](#vue-adapter-migration)                                                                                      |
| `@ai-markdown/vue` before 3.10.0                                                   | The [upgrade notes](release-highlights.md#check-before-you-upgrade) from your version to 3.10.0, then [Vue](#vue-adapter-migration) |
| `@ai-markdown/react` or `react-mantine` 3.x, or `@ai-markdown/vue` 3.11.0 or later | No package rename. Read the [upgrade notes](release-highlights.md#check-before-you-upgrade)                                         |

The package migration covers legacy `2.14.1` to stable `3.0.0` under `@ai-markdown`. The Vue section covers breaking changes from `3.10.0` to `3.11.0`. If your target is newer, read the later [release entries](release-highlights.md) as well. For current versions, peer ranges and installation commands, use [Getting started](getting-started.md).

The stylesheet imports on this page use `@ai-markdown/styles`, which is published from 3.8.0. They require `@ai-markdown/react` or `@ai-markdown/vue` 3.8.0 or later. A 3.x release before 3.8.0 ships its stylesheets inside the framework package; follow the README of the version you install.

<span id="find-a-failed-import-or-prop"></span>

## Look up an error

Look up the import or prop that your build, type checker or page no longer accepts:

| Old import or prop                                                        | Use instead                                                 | Details                                                 |
| ------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| Anything from `@ai-react-markdown/*`                                      | The matching `@ai-markdown/*` package                       | [Package mapping](#package-and-import-mapping)          |
| `AIMarkdown` from `@ai-markdown/core`                                     | `@ai-markdown/react`. The new `core` contains no components | [Package mapping](#package-and-import-mapping)          |
| `@ai-markdown/react/typography/*.css`, `@ai-markdown/vue/styles.css`      | `@ai-markdown/styles/markdown.css`, from 3.8.0              | [Styles package](../../../../packages/styles/README.md) |
| `defaultEnginePlugins`, `pangu` and other plugins from `@ai-markdown/vue` | `@ai-markdown/vue/plugins`, from 3.11.0                     | [Vue migration](#vue-adapter-migration)                 |
| `preprocessLaTeX` from `@ai-markdown/vue`                                 | `@ai-markdown/engine`, from 3.11.0                          | [Vue migration](#vue-adapter-migration)                 |
| `typography` and `extraStyles` in Vue, ignored without an error           | `Typography` and `ExtraStyles`, from 3.11.0                 | [Vue migration](#vue-adapter-migration)                 |
| `components` on the Vue renderer                                          | `customComponents`, from 3.9.0                              | [3.9.0 notes](release-highlights.md#vue-upgrade-notes)  |

## Package and import mapping

| Legacy package or path                          | New package or path                     | Responsibility                                                                                     |
| ----------------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `@ai-react-markdown/engine`                     | `@ai-markdown/engine`                   | Grammar, tree transforms, incremental algorithms, registry and URL primitives                      |
| Private `@ai-react-markdown/runtime`            | `@ai-markdown/core`                     | Sessions, plans, committed contributions, aggregate HAST and reveal coordination                   |
| `@ai-react-markdown/core`                       | `@ai-markdown/react`                    | React components, hooks, contexts, node caches and DOM integration                                 |
| `@ai-react-markdown/core/plugins`               | `@ai-markdown/react/plugins`            | React-facing plugin and preprocessing exports                                                      |
| `@ai-react-markdown/core/typography/<name>.css` | `@ai-markdown/styles/markdown.css`      | Default typography stylesheet, in the separately installed `@ai-markdown/styles` (3.8.0 and later) |
| `@ai-react-markdown/mantine`                    | `@ai-markdown/react-mantine`            | Mantine typography and code/diagram presentation                                                   |
| `@ai-react-markdown/mantine/styles.css`         | `@ai-markdown/react-mantine/styles.css` | Mantine integration stylesheet                                                                     |
| `@ai-react-markdown/remark-mark-highlight`      | `@ai-markdown/remark-mark-highlight`    | Independently versioned unified plugin                                                             |

**The old React core becomes `react`, not the new shared `core`.** Applications should install the framework package. Engine and shared core are normal dependencies and arrive automatically. Custom adapter authors can depend on both explicitly. No alias wrapper joins the old and new graphs; update application imports and integration dependencies together.

Vue has no legacy React import mapping. Install `@ai-markdown/vue` and `@ai-markdown/styles` with Vue `^3.5.13`, import `@ai-markdown/styles/markdown.css`, and use the [Vue setup](getting-started.md#vue-35). React components and hooks cannot be migrated by substituting `/vue` in every import.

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

Your component keeps its props:

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} />;
}
```

Continue passing the complete accumulated Markdown string. `AIMarkdown`, the narrow hooks, `AIMarkdownDocuments`, component slots and flat configuration names retain their React API. The default typography stylesheet is `@ai-markdown/styles/markdown.css`. Import `createRemendPreprocessor` from the React root and sealed plugin objects from `@ai-markdown/react/plugins`. The `/plugins` entry exports the catalog and its types, not preprocessors. The [Vue migration](#vue-adapter-migration) covers the corresponding imports for both Vue versions.

React 19 is the supported initial peer range. ESM/CJS, development/production conditions, declarations and the React `use client` directive are retained. KaTeX is a required peer. Install `katex` in your application and import its stylesheet only when displaying math. Custom renderers must still apply the documented final-element URL policy.

<span id="mantine-integration"></span>

## Mantine migration

```bash
pnpm remove @ai-react-markdown/mantine
pnpm add @ai-markdown/react @ai-markdown/react-mantine
```

Keep the existing React 19, Mantine 9 and highlight.js peers. The initial 3.0.0 integration declared the React adapter peer `^3.0.0`; later releases may raise the minimum. Upgrade the two together using the current reference. Import `@ai-markdown/react-mantine/styles.css` after the Mantine styles and retain the providers shown in the [Mantine reference](../reference/react-mantine.md). `MantineAIMarkdown`, `codeBlock` and caller slot precedence are unchanged.

The integration remains React-specific; it cannot render Vue nodes. Mermaid loading and the optional math stylesheet follow the existing integration behavior.

<span id="vue-adapter-migration"></span>

## Vue migration

**Upgrading from `3.10.0` to `3.11.0` changes the Vue API.** Check the installed version with `pnpm list @ai-markdown/vue`. If you still use `3.10.0`, keep the old imports and lowercase theme props. Update the package, configuration and consuming code together. Vue keeps named slots, lifecycle hooks and reactive refs.

**Plugin imports.** In `3.10.0` the Vue root exports the catalog. That version has no `/plugins` entry.

```ts
// 3.10.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

In `3.11.0` import `highlight`, `definitionList`, `smartypants`, `pangu`, `removeComments` and `defaultEnginePlugins` from `@ai-markdown/vue/plugins`. Both entries export the types `AIMarkdownEnginePlugin` and `AIMarkdownEnginePluginName`.

```ts
// 3.11.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue/plugins';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

To check the new import, save this as `check-vue.mjs` in your application and run `node check-vue.mjs`:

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

The first line of output is `<p>今天 rain</p>`. The second, without `pangu`, is `<p>今天rain</p>`. If the `/plugins` import fails, the installed version is still older than `3.11.0`.

**LaTeX preprocessing.** The renderer already normalizes math. If you call `preprocessLaTeX` directly, move the import from `@ai-markdown/vue` to `@ai-markdown/engine` and add `@ai-markdown/engine@3.11.0` to your application dependencies.

**Theme components.** Replace `typography` and `extraStyles` with `Typography` and `ExtraStyles` in configuration objects, `h()` and wrappers. In Vue templates, bind the object to preserve case. Other props still use ordinary Vue spelling such as `:font-size` and `:custom-components`.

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

For a one-off use, write `v-bind="{ Typography: ArticleShell, ExtraStyles: QuoteScope }"`. The object form works in single-file and in-DOM templates, including projects using `vue/attribute-hyphenation`. Direct `:Typography` and `:ExtraStyles` bindings require exact case in a compiled template. A browser lowercases in-DOM attribute names. The old `:typography` and `:extra-styles` bindings are ignored. Use Vue’s `Fragment` to omit either wrapper. When the outer wrapper is a fragment, place classes, styles and listeners on a parent element.

When the browser parses the template directly, register `app.component('ai-markdown', AIMarkdown)` and write `<ai-markdown v-bind="theme" :content="content"></ai-markdown>`. Explicit registration keeps the `AI` acronym from being resolved as `Ai`.

| Vue `3.10.0`                                            | Vue `3.11.0`                                                                                                                                                                                                      |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SmoothStreamInput` and `DocumentSmoothStreamInput`     | `UseSmoothStreamOptions` and `UseDocumentSmoothStreamOptions`. Omit `smoothCoordination` for the default or pass a boolean.                                                                                       |
| `MarkdownComponents`                                    | `AIMarkdownCustomComponents`, keyed by native tags. Each entry takes a Vue component, native tag, `Fragment` or `undefined`.                                                                                      |
| `MarkdownComponentProps`                                | Use `MarkdownCodeBlockProps`, `MarkdownImageProps` or `MarkdownTableProps` from `@ai-markdown/vue/components`. Use `MarkdownElementContext` for a slot and the `useAIMarkdown*` composables for context in setup. |
| `metadata: 1`                                           | Use `metadata: { value: 1 }` and read the field on the object. Use `AIMarkdownProps<MyMetadata>` for local typing or augment `AIMarkdownMetadata` in `@ai-markdown/vue` for shared fields.                        |
| Readonly `contentPreprocessors` array                   | Copy once with `[...preprocessors]` when defining the pipeline.                                                                                                                                                   |
| `block.value.text` from `useCodeBlock`                  | Destructure `{ text, language, generation }` and read `text.value` in script.                                                                                                                                     |
| `highlight.result.value.status` from `useCodeHighlight` | Destructure `{ language, status, result, error, retry }`. Read `status.value` and `result.value` separately. Call `retry()` directly.                                                                             |

**Element overrides.** Forward `properties` from a slot or `$attrs` from a component. Table cell alignment becomes `style.textAlign`, taking precedence over a conflicting inline style. A column with no explicit alignment keeps the host’s styling. To inspect the original alignment or style string, read `node.properties`. Override `sup`, `a` and `img` for footnotes and references. Both adapters reserve their internal placeholder names.

**Component state.** With `blockMemo` enabled, positioned top-level blocks keep their source-offset keys. Inline siblings use the original tag and its occurrence within the parent. Changing from `a` to `em` now remounts even when both map to the same component. With `blockMemo` disabled, the top level also uses tag and occurrence, so changing the length of an earlier paragraph alone keeps later instances mounted.

## Cross-chunk references and SSR

**Check footnote links when upgrading to `3.11.0`.** React and Vue reserve suffixes such as `-2` and `-3` for repeated references. When a label itself ends in `-N` (an integer of 2 or more without leading zeros), the generated ID encodes the final hyphen as `%2d`. For `[^note-2]` the definition ID now ends in `fn-note%2d2` instead of `fn-note-2`, and the reference ID ends in `fnref-note%2d2` instead of `fnref-note-2`. Update hand-written deep links, selectors and snapshots, keeping the document prefix. Markdown source and generated backlinks need no edits.

Keep the existing logical `documentId`, stable chunk identity and document ordering when changing imports. `AIMarkdownDocuments` still scopes coordination. Registration and contribution publication occur in committed lifecycle work; parsing and planning must not publish. A discarded concurrent render cannot retain a permanently owned document scope.

SSR does not run the registration effects and retains local footnote behavior. The host chooses one-shot parsing for server output; a later client frame must establish its own session and registration. Do not serialize a mutable registry or planner from one request into another. Stable v3 retains the React SSR behavior; Vue also supports server rendering and initial hydration before mounted coordination becomes active.

## Check the upgraded application

1. **One version.** Run `pnpm list "@ai-react-markdown/*" "@ai-markdown/*"` again. No `@ai-react-markdown` package should remain in the application, and the adapter, styles and Mantine packages should have the same version. The standalone plugins have their own version numbers.
2. **Styles.** Open a page with a heading, a table and a formula. An old stylesheet import can disappear without a type error.
3. **First screen.** With server rendering, compare the server HTML with the hydrated page. See [React SSR](react-ssr.md#check-the-first-frames-before-release) or [Vue SSR](vue-ssr.md).
4. **Shared references.** In an answer with several sections, click a link whose definition is in another section, and a footnote and its backlink. Also open any saved footnote links.
5. **A running answer.** Stop one answer, start another, and check that the text appears once.

## Background

The rest of this page records how the packages were split and first published. You do not need it to upgrade an application.

### Status of the legacy packages

The GitHub repository has moved to `ai-markdown/ai-markdown`. Package names, directory ownership and shared-core distribution changed together. React components, hooks, configuration names and stylesheet behavior kept their existing shape. The first beta established the new package boundaries. Beta.2 added the Vue adapter and narrowed the advanced engine/core APIs.

All published versions of the four legacy `@ai-react-markdown` packages now carry package-specific migration notices. Existing versions and Git tags remain available; their dist-tags and tarballs are unchanged. The legacy line receives no new features; critical fixes are considered as needed.

### Shared core ownership

The legacy split extracted reusable computation before changing public imports. The new core now ships separately, with an explicit export list, instead of being bundled into React. Engine and core are exact-version dependencies of the adapter. They do not import React, Vue or DOM APIs; adapters may consume engine directly without routing every primitive through a core re-export.

Core owns pipeline sessions, phantom preparation, block planning, contribution fingerprints, post-transform body harvesting, aggregate footnote HAST, smooth queue state and source-tail classification. It returns syntax trees and coordination facts. React owns nodes, cached React output, context subscriptions, provenance credentials, lifecycle timing, final placeholder conversion and DOM cursor measurement.

`createRegistry` exposes engine's `RegistryController` write contract without private subscriber/refcount containers. Core's contribution publisher requires only a `ContributionRegistry` capability. `createSmoothCoordinator` exposes documented state and methods through `SmoothCoordinator`. These type boundaries do not deep-freeze returned values. The [core README](../../../../packages/core/README.md) documents ownership, invalidation and read-only snapshot rules.

### Public API and release policy

Engine, core, react and react-mantine started one version train at `3.0.0-beta.1`; Vue joined at `3.0.0-beta.2`. All five follow the stable `3.0.0` train on npm `latest`. The highlight plugin remains on its independent 1.x line; the existing rehype/raw forks retain their own repositories and upstream-related versions. Subsequent prereleases must not move npm `latest` or become stable GitHub releases. Vue’s first publication retained the initial `latest → 3.0.0-beta.2` mapping by maintainer decision; that historical mapping is superseded by stable publication. The [release record](release-highlights.md#300-beta2--vue-35-adapter-and-explicit-shared-apis) documents that exception.

Documented engine/core contracts follow semantic versioning from 3.0.0. Test fixtures and implementation containers are excluded from the public root. Framework apps should avoid importing source paths or undocumented helpers. Release verification includes signature review, supported consumer checks and the complete release gate. See the [shared API contracts](api/core-engine-contracts.md) and [architecture guide](architecture.md).

The repository transfer and first publication of all five train packages are complete. npm registry metadata checked on 2026-09-11 reports `latest → 3.0.0` for [engine](https://registry.npmjs.org/@ai-markdown%2Fengine), [core](https://registry.npmjs.org/@ai-markdown%2Fcore), [React](https://registry.npmjs.org/@ai-markdown%2Freact), [Vue](https://registry.npmjs.org/@ai-markdown%2Fvue) and [Mantine](https://registry.npmjs.org/@ai-markdown%2Freact-mantine). Publishing additional packages still requires package-specific credentials and trusted-publisher setup; repository ownership alone does not configure it.

### Validation and second-framework limits

Shared-core tests load production/development ESM and CJS in fresh Node processes, reject framework resolution and execute parsing/planning without browser globals. Session tests compare incremental output with a full engine pipeline and cover reset, fallback and explicit contribution timing. React tests cover node identity, SSR, Strict Mode, coordination and browser interaction. Published artifacts must additionally resolve outside the workspace, including declarations, plugin entries and CSS paths.

The [Vue adapter](../reference/vue.md) now consumes the same preparation contracts and supplies VNode conversion, scoped references, SSR hydration, component/slot extension and streaming UI. It requires Vue `^3.5.13`; its first stable release was 3.0.0. The former prototype is archived. See the [API contracts](api/core-engine-contracts.md) for stable contracts and the advanced API changes since beta.1.

Vue is part of the published stable release train. Functional integration checks cover Chromium, Firefox and WebKit; forced-GC lifecycle checks remain Chromium-specific. Nuxt-specific packaging requires separate verification.

React `<Activity>` and Vue `<KeepAlive>` support coordinated chunks. A hidden or cached chunk leaves the numbering, footer and smooth queue until shown again in its page position. An admitted chunk resumes from its retained progress, while a queued chunk waits for its turn. Vue `<Suspense>` also supports async chunks that register when their branch resolves.

### Documentation site

Use the [documentation site](https://ai-markdown.github.io/docs/) for current integration guides and API references, and package READMEs for minimal setup.

Package READMEs continue to include complete installation, minimal examples, environment requirements and important limitations. Legacy 1.x-to-2.x guidance remains historical material; new users should start with the current framework README and this migration guide.
