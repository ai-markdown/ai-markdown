# @ai-markdown/vue

Vue components, composables and types for rendering streaming Markdown.

- **Streaming** - finished blocks are reused, and only the new end is parsed.
- **Built in** - GFM, math, emoji, line breaks and sanitized HTML.
- **Slots or components** - replace any element from the template or with a component.
- **Server rendering** - works with SSR, hydration, `<KeepAlive>` and `<Suspense>`.

<span id="requirements-and-dependencies"></span>

## Installation

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

- `core` and `engine` are installed automatically at the same version.
- `@ai-markdown/styles` is optional. Use the same version as this package.
- Add `mermaid@^12.4.1` for an entry that draws Mermaid diagrams.
- Version `3.10.0` has different plugin imports and theme props. See the [Vue migration](../guides/framework-transition.md#vue-adapter-migration).

<span id="minimal-component"></span>

## Usage

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

defineProps<{ content: string; streaming: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" />
</template>
```

- Pass the whole text so far as `content`, not only the latest piece.
- Set `streaming` to `false` on completion, errors and stop.
- No JavaScript entry loads CSS. The KaTeX stylesheet is needed only for math.

See [Streaming chat](../guides/chat.md?framework=vue) for a complete example.

## Import paths

| Import path                                                                                                                                                                          | Main exports                                                                                                                 | Mermaid                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `@ai-markdown/vue` <a id="entry-root" href="#entry-root" aria-label="Link to @ai-markdown/vue">#</a>                                                                                 | `AIMarkdown` (default), `AIMarkdownSmoothStream`, `AIMarkdownDocuments`, composables, providers, types                       | Not imported                        |
| `@ai-markdown/vue/plugins` <a id="entry-plugins" href="#entry-plugins" aria-label="Link to @ai-markdown/vue/plugins">#</a>                                                           | `highlight`, `definitionList`, `removeComments`, `smartypants`, `pangu`, `defaultEnginePlugins`                              | Not imported                        |
| `@ai-markdown/vue/components` <a id="entry-components" href="#entry-components" aria-label="Link to @ai-markdown/vue/components">#</a>                                               | `MarkdownCodeBlock`, `MarkdownImage`, `MarkdownTable`, their factories and `preloadCodeAssets`                               | Must be installed                   |
| `@ai-markdown/vue/components/code` <a id="entry-code" href="#entry-code" aria-label="Link to @ai-markdown/vue/components/code">#</a>                                                 | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `preloadCodeAssets`, `loadMermaid`, `createPeleLoader`, `createOndineLoader` | Must be installed; loaded on demand |
| `@ai-markdown/vue/components/code/plain` <a id="entry-code-plain" href="#entry-code-plain" aria-label="Link to @ai-markdown/vue/components/code/plain">#</a>                         | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `useCodeBlock`, `useCodeHighlight`                                           | Not imported                        |
| `@ai-markdown/vue/components/code/independent` <a id="entry-code-independent" href="#entry-code-independent" aria-label="Link to @ai-markdown/vue/components/code/independent">#</a> | `createMarkdownCodeBlock`, `createPeleLoader`, `createOndineLoader`, `preloadDiagramEngine`                                  | Only through your own loader        |
| `@ai-markdown/vue/components/image` <a id="entry-image" href="#entry-image" aria-label="Link to @ai-markdown/vue/components/image">#</a>                                             | `MarkdownImage`, `createMarkdownImage`                                                                                       | Not imported                        |
| `@ai-markdown/vue/components/table` <a id="entry-table" href="#entry-table" aria-label="Link to @ai-markdown/vue/components/table">#</a>                                             | `MarkdownTable`, `createMarkdownTable`                                                                                       | Not imported                        |
| `@ai-markdown/vue/components/diagram` <a id="entry-diagram" href="#entry-diagram" aria-label="Link to @ai-markdown/vue/components/diagram">#</a>                                     | `useDiagram`, `DiagramViewport`, `createPeleLoader`, `createOndineLoader`, `preloadDiagramEngine`                            | Only through your own loader        |

Other paths in the package are internal. `components`, `components/code` and `components/code/plain` also export `CodeLanguageFormat`, `resolveCodeHighlightLanguage` and `createPierreHighlightAdapter`.

## Component props

Props of `AIMarkdown`, the default export. In templates, write them in kebab-case, such as `:document-id`.

| Prop                                                                                                                                                           | Default             | Description                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `content` <a id="prop-content" href="#prop-content" aria-label="Link to content">#</a>                                                                         | Required            | The whole Markdown text so far. `null` renders nothing                                                                                                                                                       |
| `streaming` <a id="prop-streaming" href="#prop-streaming" aria-label="Link to streaming">#</a>                                                                 | `false`             | Whether more text is coming. Controls the cursor and is passed to custom components and slots                                                                                                                |
| `documentId` <a id="prop-document-id" href="#prop-document-id" aria-label="Link to documentId">#</a>                                                           | `useId()`           | Shared ID for [split rendering](#multiple-chunks-in-one-document). Omitted, `null` and empty values use an automatic ID                                                                                      |
| `documentIndex` <a id="prop-document-index" href="#prop-document-index" aria-label="Link to documentIndex">#</a>                                               | Page order          | Order of this section among those with the same `documentId`                                                                                                                                                 |
| `fontSize` <a id="prop-font-size" href="#prop-font-size" aria-label="Link to fontSize">#</a>                                                                   | `0.9375rem`         | CSS length, or a number in pixels                                                                                                                                                                            |
| `variant` <a id="prop-variant" href="#prop-variant" aria-label="Link to variant">#</a>                                                                         | `'default'`         | Name of the typography variant                                                                                                                                                                               |
| `colorScheme` <a id="prop-color-scheme" href="#prop-color-scheme" aria-label="Link to colorScheme">#</a>                                                       | `'light'`           | Color scheme. The stylesheet includes `light` and `dark`                                                                                                                                                     |
| `Typography` <a id="prop-typography" href="#prop-typography" aria-label="Link to Typography">#</a>                                                             | `DefaultTypography` | Component around the content, with the theme props it declares                                                                                                                                               |
| `ExtraStyles` <a id="prop-extra-styles" href="#prop-extra-styles" aria-label="Link to ExtraStyles">#</a>                                                       | —                   | Another wrapper inside `Typography`                                                                                                                                                                          |
| `math` <a id="prop-math" href="#prop-math" aria-label="Link to math">#</a>                                                                                     | `true`              | [Math and chemistry](../guides/markdown-features.md#math-and-incomplete-input), including unfinished formulas while streaming                                                                                |
| `blockMemo` <a id="prop-block-memo" href="#prop-block-memo" aria-label="Link to blockMemo">#</a>                                                               | `true`              | Reuse finished blocks. `false` converts everything on each update and resolves references only within this section                                                                                           |
| `incrementalParse` <a id="prop-incremental-parse" href="#prop-incremental-parse" aria-label="Link to incrementalParse">#</a>                                   | `true`              | Parse only the new end in the browser. [`'conservative'`](../guides/api/react-props.md#incrementalparse) drops the optimistic strategies, `false` parses the whole text. Ignored when `blockMemo` is `false` |
| `preserveOrphanReferences` <a id="prop-preserve-orphan-references" href="#prop-preserve-orphan-references" aria-label="Link to preserveOrphanReferences">#</a> | `true`              | Keep footnote definitions without a reference. `AIMarkdownDocuments` overrides it                                                                                                                            |
| `enginePlugins` <a id="prop-engine-plugins" href="#prop-engine-plugins" aria-label="Link to enginePlugins">#</a>                                               | All five            | Selection of the built-in [plugins](../guides/markdown-features.md#selectable-engine-plugins)                                                                                                                |
| `contentPreprocessors` <a id="prop-content-preprocessors" href="#prop-content-preprocessors" aria-label="Link to contentPreprocessors">#</a>                   | `[]`                | Synchronous [text transforms](../guides/content-preprocessors.md), after LaTeX normalization                                                                                                                 |
| `sanitizeSchema` <a id="prop-sanitize-schema" href="#prop-sanitize-schema" aria-label="Link to sanitizeSchema">#</a>                                           | Built-in schema     | Allowed HTML. Derive a changed copy with [`extendSanitizeSchema`](../guides/url-sanitization.md)                                                                                                             |
| `urlTransform` <a id="prop-url-transform" href="#prop-url-transform" aria-label="Link to urlTransform">#</a>                                                   | Safe protocols      | [URL rule](../guides/url-sanitization.md) for each attribute, after sanitization                                                                                                                             |
| `accessibilityLabels` <a id="prop-accessibility-labels" href="#prop-accessibility-labels" aria-label="Link to accessibilityLabels">#</a>                       | English             | [Accessible names](../guides/interface-text.md#accessible-names) of footnotes and tasks without text                                                                                                         |
| `customComponents` <a id="prop-custom-components" href="#prop-custom-components" aria-label="Link to customComponents">#</a>                                   | `{}`                | Map from tags to [Vue components](#custom-vue-components-and-slots)                                                                                                                                          |
| `metadata` <a id="prop-metadata" href="#prop-metadata" aria-label="Link to metadata">#</a>                                                                     | `undefined`         | Your data for custom components and slots                                                                                                                                                                    |
| `streamingCursor` <a id="prop-streaming-cursor" href="#prop-streaming-cursor" aria-label="Link to streamingCursor">#</a>                                       | —                   | Component shown at the end of the text while streaming, such as `AIMarkdownStreamingCursor`                                                                                                                  |

<span id="finished-blocks"></span>
<span id="what-updates-finished-blocks"></span>

### Updates of finished blocks

With `blockMemo`, new text renders only the blocks it changes. Finished blocks render again in these cases:

- **Component map** - its content differs. An equal map in a new object changes nothing. Editing a plain object in place is not noticed.
- **Slot function** - it is new. Vue creates one on each parent render for slots with `v-if`, a dynamic name or a `v-for` variable. Only blocks that use the slot render.
- **`urlTransform`** - the function is new. Keep it stable.
- **Reactive data** - a value read in a slot or in `urlTransform` changes. Plain variables are not tracked.

Changes of `streaming` and `metadata` render only the components and slots that read them. In `3.13.2` and earlier, any slot or custom `urlTransform` converts all blocks on every update.

### Development warnings

Development builds warn about:

- configuration props that are recreated on every render
- unknown or duplicate `enginePlugins`
- an invalid UTF-16 character in `documentId`
- a smooth section that waits about ten seconds for one without progress

<span id="typography-and-theme"></span>
<span id="typography-and-theme-components"></span>

### `Typography` and `ExtraStyles`

Pass both in an object with `v-bind`, for example `<AIMarkdown v-bind="theme" :content="text" />` with `const theme = defineTheme({ Typography: ArticleShell })`.

- **Props** - the component receives `fontSize`, `variant` and `colorScheme` if it declares them.
- **Attributes** - `class`, `style` and `--aimd-font-size-root` go to the root element. With several roots, bind `$attrs` to one of them.
- **No wrapper** - pass `Fragment`. `class` and `style` then have no element to apply to.

See [Styling](../guides/custom-typography.md) for examples.

<span id="smooth-streaming-and-turn-taking"></span>

## `<AIMarkdownSmoothStream>`

Reveals text at an even pace. Text present on mount appears at once, and replaced text is shown without animation.

```vue
<script setup lang="ts">
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';

defineProps<{ content: string; streaming: boolean }>();
const emit = defineEmits<{ shown: [] }>();
</script>

<template>
  <AIMarkdownSmoothStream
    :content="content"
    :streaming="streaming"
    :streaming-cursor="AIMarkdownStreamingCursor"
    smooth-pacing="responsive"
    @smooth-drained="emit('shown')"
  />
</template>
```

### Smooth stream props

It accepts all [component props](#component-props) and three more:

| Prop                                                                                                                                 | Default      | Description                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------ | --------------------------------------------------------------------------------------- |
| `smoothPacing` <a id="prop-smooth-pacing" href="#prop-smooth-pacing" aria-label="Link to smoothPacing">#</a>                         | `'balanced'` | `'smooth'`, `'balanced'` or `'responsive'`. Can change during a stream                  |
| `smoothCoordination` <a id="prop-smooth-coordination" href="#prop-smooth-coordination" aria-label="Link to smoothCoordination">#</a> | `true`       | Take turns with other smooth sections of the same document                              |
| `smoothWaiting` <a id="prop-smooth-waiting" href="#prop-smooth-waiting" aria-label="Link to smoothWaiting">#</a>                     | `false`      | Reserve the turn of an empty section. Clear it when input starts or the result is empty |

### `smoothDrained`

Emitted without arguments when the source has ended and the remaining text is visible.

| Used in                                      | Name              |
| -------------------------------------------- | ----------------- |
| Template                                     | `@smooth-drained` |
| `h()` or JSX                                 | `onSmoothDrained` |
| `useSmoothStream`, `useDocumentSmoothStream` | `onDrained`       |

- It is not emitted when there was nothing left to reveal, so do not use it as the only sign of completion.
- It is emitted just before the last DOM update. Call `await nextTick()` before measuring.
- A stream that resumes emits it again.

### Turn-taking

Inside `AIMarkdownDocuments`, smooth sections with the same `document-id` appear one after another. A waiting section renders empty. See [Smooth output](../guides/smooth-streaming.md).

<span id="cursor-behavior"></span>

## `<AIMarkdownStreamingCursor>`

Pass it as `:streaming-cursor="AIMarkdownStreamingCursor"`. Its only prop is `indicator`, a component that receives `height`, `width` and `lastMutationAt`. See [Streaming cursor](../guides/streaming-cursor.md).

<span id="multiple-chunks-in-one-document"></span>
<span id="split-rendering"></span>

## `<AIMarkdownDocuments>`

Shares footnotes and link definitions between sections with the same `document-id`. It adds no element to the page.

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';

const chunks = ['A claim[^source] and [site][url].', '[^source]: Shared citation\n\n[url]: https://example.com'];
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown v-for="(chunk, index) in chunks" :key="index" :content="chunk" document-id="answer-1" />
  </AIMarkdownDocuments>
</template>
```

| Prop                                                                                                                                                                                            | Default | Description                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------- |
| `smoothTurnTaking` <a id="documents-smooth-turn-taking" href="#documents-smooth-turn-taking" aria-label="Link to smoothTurnTaking">#</a>                                                        | `true`  | Reveal smooth sections one after another. `false` lets each one run on its own    |
| `preserveOrphanReferences` <a id="documents-preserve-orphan-references" href="#documents-preserve-orphan-references" aria-label="Link to preserveOrphanReferences of AIMarkdownDocuments">#</a> | `true`  | Keep footnote definitions without a reference. Overrides the prop of each section |

- **Order** - page order when a section mounts. Set `documentIndex` on every section for `<Teleport>`, or when keyed sections move.
- **Complete syntax** - a code block or table cannot continue in the next section.
- **Server rendering** - references to other sections resolve after mount.
- **Nesting** - throws in development. Production builds log an error and use the outer wrapper.

See [Split rendering](../guides/documents-and-references.md) for footnotes, IDs and missing definitions.

## Custom Vue components and slots

Replace an element with a slot, or with a component in `customComponents`. A slot takes precedence.

```vue
<script setup lang="ts">
import type { FunctionalComponent, VNodeChild } from 'vue';
import AIMarkdown from '@ai-markdown/vue';

defineProps<{ content: string }>();
const Children: FunctionalComponent<{ nodes: VNodeChild[] }> = (props) => props.nodes;
Children.props = ['nodes'];
</script>

<template>
  <AIMarkdown :content="content">
    <template #strong="{ children }">
      <strong class="key-term"><Children :nodes="children" /></strong>
    </template>
  </AIMarkdown>
</template>
```

`children` is an array of rendered nodes, which the small `Children` component outputs. Rules for components in `customComponents`:

- **Attributes** - a component receives the sanitized attributes of the element, and its children in the default slot.
- **Context** - `node`, `streaming` and `metadata` are passed only if declared as props. A functional component without `props` receives all three.
- **Other targets** - map to a tag, such as `{ h1: 'h2' }`, or to `Fragment` to keep only the children.
- **Safety** - Markdown is never compiled as a template, and event attributes are always removed.

See [Custom components](../guides/custom-components.md?framework=vue) for more examples.

### Slots and context types

| Slot                                                                                                                                                                          | Location                                    | Receives                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------ |
| Element slot, such as `#a` <a id="slot-element" href="#slot-element" aria-label="Link to element slots">#</a>                                                                 | In `AIMarkdown` or `AIMarkdownSmoothStream` | `MarkdownElementContext`                   |
| Default slot of a mapped component <a id="slot-mapped-default" href="#slot-mapped-default" aria-label="Link to the default slot of a mapped component">#</a>                  | `<slot />` in your component                | Nothing. Outputs the children              |
| Default slot of `Typography` and `ExtraStyles` <a id="slot-theme-default" href="#slot-theme-default" aria-label="Link to the default slot of theme components">#</a>          | `<slot />` in your component                | Nothing. Outputs all blocks and the cursor |
| Default slot of `AIMarkdownDocuments` and the providers <a id="slot-documents-default" href="#slot-documents-default" aria-label="Link to the default slot of wrappers">#</a> | Around the renderers                        | Nothing                                    |

`MarkdownElementContext` has these fields:

| Field        | Description                         |
| ------------ | ----------------------------------- |
| `node`       | The HAST element                    |
| `properties` | Sanitized attributes                |
| `children`   | Rendered children                   |
| `streaming`  | The `streaming` prop                |
| `metadata`   | The `metadata` prop, or `undefined` |

<span id="code-image-table-and-diagram-components"></span>

### Optional components

Import a component and register it for its tag. This adds copy and CSV download to tables:

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

defineProps<{ content: string }>();
const components = { table: MarkdownTable };
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

Use `pre` for `MarkdownCodeBlock` and `img` for `MarkdownImage`. See [Optional components](../guides/optional-components.md) and [Component toolkit](../guides/component-toolkit.md).

## Composable reference

Call them in `setup`. Returned refs are read-only.

### `useSmoothStream`

```ts
function useSmoothStream(input: MaybeRefOrGetter<UseSmoothStreamOptions>): UseSmoothStreamResult;
```

Paces one text. Pass a [getter](../guides/smooth-streaming.md#build-a-custom-wrapper-with-a-live-getter) or a reactive object so that updates arrive.

| Option            | Type                 | Description                                                     |
| ----------------- | -------------------- | --------------------------------------------------------------- |
| `content`         | `string`             | Required. The whole text so far                                 |
| `streaming`       | `boolean`            | Whether more text is coming. Default `false`                    |
| `pacing`          | `SmoothStreamPacing` | Default `'balanced'`                                            |
| `onDrained`       | `() => void`         | Same rules as [`smoothDrained`](#smoothdrained)                 |
| `now`, `schedule` | Functions            | Replace the clock and the frame scheduler, for example in tests |

| Result                            | Description                                                                                                 |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `content: ComputedRef<string>`    | The visible text                                                                                            |
| `streaming: ComputedRef<boolean>` | `true` until the visible text has caught up; `false` while waiting for a turn                               |
| `flush(): void`                   | Shows the available text at once. No effect before mount, while waiting, or when deactivated by `KeepAlive` |

### `useDocumentSmoothStream`

```ts
function useDocumentSmoothStream(source: MaybeRefOrGetter<UseDocumentSmoothStreamOptions>): UseSmoothStreamResult;
```

Adds turns within a document. It returns the same members and accepts two more options:

| Option       | Type      | Description                                                        |
| ------------ | --------- | ------------------------------------------------------------------ |
| `documentId` | `string`  | Required for turns, together with an `AIMarkdownDocuments` wrapper |
| `waiting`    | `boolean` | Reserve the turn while waiting for input. Default `false`          |

<span id="context-composables"></span>

### `useAIMarkdown`

```ts
function useAIMarkdown<TMetadata>(): AIMarkdownAggregate<TMetadata>;
```

Returns `{ document, metadata, state, theme, behaviors }`, the results of the next five composables. All six work only in components rendered inside `AIMarkdown`.

`state`, `theme` and `behaviors` are reactive objects. Use `toRef(state, 'streaming')` instead of destructuring.

### `useAIMarkdownState`

Returns `streaming` and the groups from `AIMarkdownStateProvider`. Under `AIMarkdownSmoothStream`, `streaming` stays `true` until the visible text has caught up.

### `useAIMarkdownTheme`

Returns `fontSize`, `variant` and `colorScheme`. A numeric font size is returned in pixels, such as `16px`.

### `useAIMarkdownMetadata`

```ts
function useAIMarkdownMetadata<TMetadata>(): ComputedRef<TMetadata | undefined>;
```

Returns the `metadata` prop. The type argument is not checked at runtime.

### `useAIMarkdownBehaviors`

Returns `math`, `blockMemo`, `incrementalParse`, `preserveOrphanReferences` and the groups from `AIMarkdownBehaviorsProvider`.

### `useAIMarkdownDocument`

Returns four computed refs: `documentId`, `documentIdExplicit`, `clobberPrefix` (the prefix of anchor IDs) and `scope` (the same object for sections of one document).

### `useDocumentRegistry`

```ts
function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit?: MaybeRefOrGetter<boolean | undefined>
): ComputedRef<Registry | null>;
```

Reads the [shared references](../guides/api/document-registry.md) of a document. It returns `null` without a wrapper, or for an empty or automatic ID. Subscribe to follow changes:

```ts
import { onMounted, shallowRef, watch } from 'vue';
import { useDocumentRegistry } from '@ai-markdown/vue';

export function useSourceUrl(documentId: string, label: string) {
  const registry = useDocumentRegistry(documentId);
  const url = shallowRef<string>();
  onMounted(() => {
    watch(
      registry,
      (current, _previous, onCleanup) => {
        const read = () => {
          url.value = current?.resolveLinkDef(label)?.url;
        };
        read();
        if (current) onCleanup(current.subscribeLabel('link', label, read));
      },
      { immediate: true }
    );
  });
  return url;
}
```

The value is empty during SSR. The URL is unprocessed: apply your own [URL rule](../guides/url-sanitization.md) before rendering it.

### `useStableValue`

```ts
function useStableValue<T>(value: MaybeRef<T>): ComputedRef<T>;
```

Returns the previous value while the new one is equal. Pass a computed ref for a calculation, not a getter.

### `useStableRecord`

```ts
function useStableRecord<T extends object>(
  record: MaybeRefOrGetter<T>,
  table: AIMarkdownStabilityTable<T>
): ComputedRef<T>;
```

Applies one `AIMarkdownStabilityPolicy` per key: `DEEP_EQUAL` keeps equal values, `WARN_ONLY` reports changing references in development, and `PASS_THROUGH` forwards the value.

<span id="application-state-and-shared-configuration"></span>

## Providers

`AIMarkdownStateProvider` passes application state and `AIMarkdownBehaviorsProvider` passes component options to everything rendered inside:

```vue
<script setup lang="ts">
import { reactive } from 'vue';
import { AIMarkdown, AIMarkdownBehaviorsProvider, AIMarkdownStateProvider } from '@ai-markdown/vue';
import { MarkdownCodeBlock } from '@ai-markdown/vue/components';

defineProps<{ content: string }>();
const state = { chat: reactive({ aborted: false }) };
const behaviors = { codeBlock: reactive({ defaultExpanded: false }) };
const components = { pre: MarkdownCodeBlock };
</script>

<template>
  <AIMarkdownStateProvider :value="state">
    <AIMarkdownBehaviorsProvider :value="behaviors">
      <AIMarkdown :content="content" :custom-components="components" />
    </AIMarkdownBehaviorsProvider>
  </AIMarkdownStateProvider>
</template>
```

- An inner group replaces the whole outer group of the same name.
- Options set in `createMarkdownCodeBlock` take precedence over the `codeBlock` group.
- The names `streaming`, `math`, `blockMemo`, `incrementalParse` and `preserveOrphanReferences` are reserved.

<span id="api-and-distribution"></span>

## Functions, constants and types

- **Props groups** - `defineTheme`, `defineBehaviors` and `definePipeline` return typed, frozen objects for `v-bind`. See [Configuration](../guides/configuration.md).
- **Text and safety** - `createRemendPreprocessor`, `extendSanitizeSchema`, `defaultUrlTransform`.
- **Pacing** - `createSmoothStreamController`, `SMOOTH_STREAM_PACING_PRESETS`.
- **Others** - `DefaultTypography`, `AIMarkdownStabilityPolicy`, `CURSOR_ENTRY_ATTRIBUTE`.

| Used for            | Types                                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Props               | `AIMarkdownProps`, `AIMarkdownSmoothStreamProps`, `AIMarkdownDocumentsProps`, `AIMarkdownMetadata`, `AIMarkdownCustomComponents`, `AIMarkdownAccessibilityLabels`, `IncrementalParseMode`                                              |
| Element slots       | `MarkdownElementContext`, `MarkdownElementSlot`                                                                                                                                                                                        |
| Styling             | `AIMarkdownTypographyProps`, `AIMarkdownTypographyComponent`, `AIMarkdownExtraStylesProps`, `AIMarkdownExtraStylesComponent`, `AIMarkdownVariant`, `AIMarkdownColorScheme`                                                             |
| Parsing and safety  | `AIMDContentPreprocessor`, `RemendPreprocessorOptions`, `AIMarkdownEnginePlugin`, `AIMarkdownEnginePluginName`, `SanitizeSchema`, `UrlTransform`                                                                                       |
| `define*` functions | `AIMarkdownThemeProps`, `AIMarkdownBehaviorProps`, `AIMarkdownPipelineProps`                                                                                                                                                           |
| Composables         | `AIMarkdownAggregate`, `AIMarkdownDocumentInfo`, `AIMarkdownThemeInfo`, `AIMarkdownStateCore`, `AIMarkdownBehaviorsCore`, `AIMarkdownStateGroups`, `AIMarkdownBehaviorGroups`, `AIMarkdownExtensionGroups`, `AIMarkdownStabilityTable` |
| Streaming cursor    | `AIMarkdownStreamingCursorProps`, `AIMarkdownStreamingIndicatorProps`, `AIMarkdownStreamingIndicatorComponent`, `CursorEntry`                                                                                                          |
| Smooth output       | `SmoothStreamPacing`, `SmoothStreamPacingParams`, `SmoothStreamOptions`, `SmoothStreamController`, `UseSmoothStreamOptions`, `UseSmoothStreamResult`, `UseDocumentSmoothStreamOptions`                                                 |
| Shared references   | `Registry`, `ChunkData`, `FootnoteDef`, `LinkDef`, `RefRecord`, `RefKind`                                                                                                                                                              |

The [type declarations](../../../../tooling/api-reports/vue.api.txt) contain every signature.

<span id="verification-and-scope"></span>
<span id="interactive-examples"></span>
<span id="browser-stress-verification"></span>

## Compatibility

| Item            | Requirement                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| Vue             | `^3.5.13`. Releases up to `3.13.2` accept earlier 3.5 versions, where unmounting `AIMarkdownSmoothStream` can throw |
| KaTeX           | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0`, required                                                          |
| Mermaid         | `^12.4.1`, optional                                                                                                 |
| Node            | `>=22.12.0`                                                                                                         |
| Browser APIs    | `ResizeObserver`, `MutationObserver`, `requestAnimationFrame` and `crypto.getRandomValues`. HTTPS is not required   |
| Tested browsers | Chromium, Firefox and WebKit                                                                                        |
| Formats         | ESM and CommonJS, with TypeScript types                                                                             |

- **Caching and async loading** - see [`<KeepAlive>`](../guides/vue-ssr.md#keepalive) and [`<Suspense>`](../guides/vue-ssr.md#suspense).
- **Not included** - the Mantine integration is for React only, and Nuxt is not tested.
- **Tests** - see [Validation and measurements](../guides/verification.md) and [Development commands](../guides/development-commands.md).

See [Packages](../guides/getting-started.md) for the other packages.
