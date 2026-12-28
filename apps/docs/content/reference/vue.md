# @ai-markdown/vue

Vue components, composables and types for rendering streaming Markdown.

- **Streaming** - finished blocks are reused, and most updates parse only the end.
- **Built in** - GFM, math, emoji, line breaks and sanitized HTML.
- **Slots or components** - replace any element from the template or with a component.
- **Server rendering** - works with SSR, hydration, `<KeepAlive>` and `<Suspense>`.

<span id="requirements-and-dependencies"></span>

## Installation

Requires Vue 3.5.13 or a later 3.x release.

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles katex
```

- `core` and `engine` are installed automatically at the same version.
- `@ai-markdown/styles` is optional. Use the same version as this package.
- Add `mermaid@^12.4.1` for an entry that draws Mermaid diagrams.
- Version `3.10.0` has different plugin imports and theme props. See [Migration](../guides/framework-transition.md#vue-adapter-migration).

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

- Pass all text received so far as `content`, not only the latest piece.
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

The package also exports `package.json`. Other paths are internal. `components`, `components/code` and `components/code/plain` also export `CodeLanguageFormat`, `resolveCodeHighlightLanguage` and `createPierreHighlightAdapter`.

## Component props

Only `content` is required on the default export `AIMarkdown`. Use kebab-case in templates, such as `:document-id`. Keep [`Typography` and `ExtraStyles`](#typography-and-theme) capitalized with `v-bind="theme"`.

| Prop                                                                                                                                                           | Type                                | Default             | Description                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `content` <a id="prop-content" href="#prop-content" aria-label="Link to content">#</a>                                                                         | `string`                            | Required            | All Markdown text received so far                                                                                                           |
| `streaming` <a id="prop-streaming" href="#prop-streaming" aria-label="Link to streaming">#</a>                                                                 | `boolean`                           | `false`             | Whether more text is coming. Controls the cursor and is passed to custom components and slots                                               |
| `documentId` <a id="prop-document-id" href="#prop-document-id" aria-label="Link to documentId">#</a>                                                           | `string`                            | `useId()`           | Shared ID for [split rendering](#multiple-chunks-in-one-document). Omit it or pass an empty string for an automatic ID                      |
| `documentIndex` <a id="prop-document-index" href="#prop-document-index" aria-label="Link to documentIndex">#</a>                                               | `number`                            | Page order          | Order for shared references and footnotes. Does not affect smooth output                                                                    |
| `fontSize` <a id="prop-font-size" href="#prop-font-size" aria-label="Link to fontSize">#</a>                                                                   | `string \| number`                  | `0.9375rem`         | CSS length, or a number in pixels                                                                                                           |
| `variant` <a id="prop-variant" href="#prop-variant" aria-label="Link to variant">#</a>                                                                         | `AIMarkdownVariant`                 | `'default'`         | Name of the typography variant                                                                                                              |
| `colorScheme` <a id="prop-color-scheme" href="#prop-color-scheme" aria-label="Link to colorScheme">#</a>                                                       | `AIMarkdownColorScheme`             | `'light'`           | Color scheme. The stylesheet includes `light` and `dark`                                                                                    |
| `Typography` <a id="prop-typography" href="#prop-typography" aria-label="Link to Typography">#</a>                                                             | `AIMarkdownTypographyComponent`     | `DefaultTypography` | Typography component around the content, with the theme props it declares                                                                   |
| `ExtraStyles` <a id="prop-extra-styles" href="#prop-extra-styles" aria-label="Link to ExtraStyles">#</a>                                                       | `AIMarkdownExtraStylesComponent`    | —                   | Another wrapper inside `Typography`                                                                                                         |
| `math` <a id="prop-math" href="#prop-math" aria-label="Link to math">#</a>                                                                                     | `boolean`                           | `true`              | [Math and chemistry](../guides/markdown-features.md?framework=vue#math-and-incomplete-input), including unfinished formulas while streaming |
| `blockMemo` <a id="prop-block-memo" href="#prop-block-memo" aria-label="Link to blockMemo">#</a>                                                               | `boolean`                           | `true`              | Reuse finished blocks. `false` converts everything on each update and resolves references only within this section                          |
| `incrementalParse` <a id="prop-incremental-parse" href="#prop-incremental-parse" aria-label="Link to incrementalParse">#</a>                                   | `IncrementalParseMode`              | `true`              | Browser [incremental parsing](#incremental-parsing). Accepts `true`, `'conservative'` or `false`                                            |
| `preserveOrphanReferences` <a id="prop-preserve-orphan-references" href="#prop-preserve-orphan-references" aria-label="Link to preserveOrphanReferences">#</a> | `boolean`                           | `true`              | Keep footnote definitions without a reference. `AIMarkdownDocuments` overrides it                                                           |
| `enginePlugins` <a id="prop-engine-plugins" href="#prop-engine-plugins" aria-label="Link to enginePlugins">#</a>                                               | `readonly AIMarkdownEnginePlugin[]` | All five            | Selection of the built-in [plugins](../guides/markdown-features.md?framework=vue#selectable-engine-plugins)                                 |
| `contentPreprocessors` <a id="prop-content-preprocessors" href="#prop-content-preprocessors" aria-label="Link to contentPreprocessors">#</a>                   | `AIMDContentPreprocessor[]`         | `[]`                | Synchronous [text transforms](../guides/content-preprocessors.md?framework=vue), after LaTeX normalization                                  |
| `sanitizeSchema` <a id="prop-sanitize-schema" href="#prop-sanitize-schema" aria-label="Link to sanitizeSchema">#</a>                                           | `SanitizeSchema`                    | Built-in schema     | Allowed HTML. Derive a changed copy with [`extendSanitizeSchema`](../guides/url-sanitization.md?framework=vue)                              |
| `urlTransform` <a id="prop-url-transform" href="#prop-url-transform" aria-label="Link to urlTransform">#</a>                                                   | `UrlTransform \| null`              | Safe protocols      | [URL rule](../guides/url-sanitization.md?framework=vue) for each attribute, after sanitization                                              |
| `accessibilityLabels` <a id="prop-accessibility-labels" href="#prop-accessibility-labels" aria-label="Link to accessibilityLabels">#</a>                       | `AIMarkdownAccessibilityLabels`     | English             | [Accessible names](../guides/interface-text.md?framework=vue#accessible-names) of footnotes and tasks without text                          |
| `customComponents` <a id="prop-custom-components" href="#prop-custom-components" aria-label="Link to customComponents">#</a>                                   | `AIMarkdownCustomComponents`        | `{}`                | Map from tags to [Vue components](#custom-vue-components-and-slots)                                                                         |
| `metadata` <a id="prop-metadata" href="#prop-metadata" aria-label="Link to metadata">#</a>                                                                     | `TMetadata`                         | `undefined`         | Data for custom components and slots. `TMetadata` defaults to `AIMarkdownMetadata`                                                          |
| `streamingCursor` <a id="prop-streaming-cursor" href="#prop-streaming-cursor" aria-label="Link to streamingCursor">#</a>                                       | `Component`                         | —                   | Component shown at the end of the text while streaming, such as `AIMarkdownStreamingCursor`                                                 |

TypeScript accepts `null` only for `urlTransform`. At runtime, `null` for `content` or `documentId` acts like an empty string.

### Incremental parsing

`incrementalParse` changes how much text is parsed again on each update. The output is the same with every value:

- **`true`** - can reuse text with unresolved references such as `[1]`. Adding or removing a definition triggers a full parse. If an append changes only a URL or title, the engine can re-render just the blocks that cite that definition in the retained text.
- **`'conservative'`** - keeps text only up to the first reference without a finished definition. Slower when a message cites sources before it defines them. Use it to rule out a parsing problem.
- **`false`** - parses the whole text on every update.

`blockMemo: false` also turns incremental parsing off. Switching `blockMemo` remounts components inside blocks and resets their local state. Replacing text usually requires a full parse. Server rendering always does.

<span id="finished-blocks"></span>
<span id="what-updates-finished-blocks"></span>

### Updates of finished blocks

With `blockMemo`, new text renders only the blocks it changes. Finished blocks render again in these cases:

- **Component map** - its content differs. An equal map in a new object changes nothing. Editing a plain object in place is not noticed.
- **Slot function** - it is new. Vue creates one on each parent render for slots with `v-if`, a dynamic name or a `v-for` variable. Only blocks that use the slot render.
- **`urlTransform`** - the function is new. Keep it stable.
- **Reactive data** - a value read in a slot or in `urlTransform` changes. Plain variables are not tracked.

A change to `streaming` or `metadata` updates mapped components that declare that prop and functional components without a `props` option. A slot that reads the value makes its whole block render again.

In `3.13.2` and earlier, any slot or custom `urlTransform` converts all blocks on every update.

### Development warnings

Development builds warn about:

- configuration props that are recreated on every render
- unknown or duplicate `enginePlugins`
- an invalid UTF-16 character in `documentId`
- a smooth section that waits about ten seconds for one without progress

<span id="typography-and-theme"></span>
<span id="typography-and-theme-components"></span>

### `Typography` and `ExtraStyles`

Create `const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope })` and pass `<AIMarkdown v-bind="theme" :content="text" />`.

- **Props** - `Typography` receives the `fontSize`, `variant` and `colorScheme` props it declares. A functional component without a `props` option receives all three. `ExtraStyles` receives only the default slot.
- **Attributes** - `class`, `style` and `--aimd-font-size-root` go to the root of `Typography`. With multiple roots or `inheritAttrs: false`, bind `$attrs` to the chosen element.
- **No wrapper** - pass `Fragment` for either wrapper. When `Typography` is `Fragment`, apply `class` and `style` to a parent element.

See [Styling](../guides/custom-typography.md?framework=vue) for examples.

<span id="smooth-streaming-and-turn-taking"></span>

## `<AIMarkdownSmoothStream>`

Reveals new text at an even pace. Text present on mount appears at once. Replacements appear at once unless the section is still queued.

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

| Prop                                                                                                                                 | Type                 | Default      | Description                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------- | ------------ | ------------------------------------------------------------------------------------------------------- |
| `smoothPacing` <a id="prop-smooth-pacing" href="#prop-smooth-pacing" aria-label="Link to smoothPacing">#</a>                         | `SmoothStreamPacing` | `'balanced'` | `'smooth'`, `'balanced'` or `'responsive'`. Can change during a stream                                  |
| `smoothCoordination` <a id="prop-smooth-coordination" href="#prop-smooth-coordination" aria-label="Link to smoothCoordination">#</a> | `boolean`            | `true`       | Take turns with other smooth sections of the same document                                              |
| `smoothWaiting` <a id="prop-smooth-waiting" href="#prop-smooth-waiting" aria-label="Link to smoothWaiting">#</a>                     | `boolean`            | `false`      | Keep the place of an empty section in the queue. Clear it when input starts, ends empty, fails or stops |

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

Inside `AIMarkdownDocuments`, sections that mount empty with the same `document-id` take turns in registration order. Sections mounted or reactivated in the same update join in page order. Use a new `key` to queue a new message.

See [Smooth output](../guides/smooth-streaming.md?framework=vue#reveal-sections-in-order).

<span id="cursor-behavior"></span>

## `<AIMarkdownStreamingCursor>`

Pass it as `:streaming-cursor="AIMarkdownStreamingCursor"`. Its only prop is `indicator`, a component that receives `height`, `width` and `lastMutationAt`. See [Streaming cursor](../guides/streaming-cursor.md?framework=vue).

<span id="multiple-chunks-in-one-document"></span>
<span id="split-rendering"></span>

## `<AIMarkdownDocuments>`

Shares footnotes and link definitions between sections with the same explicit `document-id` and `blockMemo` enabled. It adds no element to the page.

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

| Prop                                                                                                                                                                                            | Type      | Default | Description                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------- | --------------------------------------------------------------------------------- |
| `smoothTurnTaking` <a id="documents-smooth-turn-taking" href="#documents-smooth-turn-taking" aria-label="Link to smoothTurnTaking">#</a>                                                        | `boolean` | `true`  | Reveal smooth sections one after another. `false` lets each one run on its own    |
| `preserveOrphanReferences` <a id="documents-preserve-orphan-references" href="#documents-preserve-orphan-references" aria-label="Link to preserveOrphanReferences of AIMarkdownDocuments">#</a> | `boolean` | `true`  | Keep footnote definitions without a reference. Overrides the prop of each section |

- **Order** - page order when a section mounts. Set `documentIndex` on every section for `<Teleport>`, or when keyed sections move.
- **Complete syntax** - a code block or table cannot continue in the next section.
- **Server rendering** - references to other sections resolve after mount.
- **Nesting** - throws in development. Production builds log an error and use the outer wrapper.

See [Split rendering](../guides/documents-and-references.md?framework=vue) for footnotes, IDs and missing definitions.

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

- **Other elements** - use `pre` for `MarkdownCodeBlock` and `img` for `MarkdownImage`. See [Optional components](../guides/optional-components.md?framework=vue).
- **Button text** - pass `labels` to a factory, for example `createMarkdownTable({ labels: { copy: 'Copy table' } })`. See [Localization and accessibility](../guides/interface-text.md?framework=vue) for every label.
- **Your own interface** - see [Component toolkit](../guides/component-toolkit.md).

## Composable reference

Call them in `setup`. Returned refs are read-only.

### `useSmoothStream`

```ts
function useSmoothStream(input: MaybeRefOrGetter<UseSmoothStreamOptions>): UseSmoothStreamResult;
```

To follow changes, pass a [getter](../guides/smooth-streaming.md?framework=vue#complete-example), a ref or a reactive object. Copying `props.content` into a plain object in `setup` captures only its initial value.

| Option            | Type                 | Description                                                     |
| ----------------- | -------------------- | --------------------------------------------------------------- |
| `content`         | `string`             | Required. All text received so far                              |
| `streaming`       | `boolean`            | Whether more text is coming. Default `false`                    |
| `pacing`          | `SmoothStreamPacing` | Default `'balanced'`                                            |
| `onDrained`       | `() => void`         | Same rules as [`smoothDrained`](#smoothdrained)                 |
| `now`, `schedule` | Functions            | Replace the clock and the frame scheduler, for example in tests |

| Result                            | Description                                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `content: ComputedRef<string>`    | The visible text                                                                                                                   |
| `streaming: ComputedRef<boolean>` | `true` while the source is streaming or text is still being revealed                                                               |
| `flush(): void`                   | Reveals confirmed text. A live stream can hold back the last character. No effect before mount or while deactivated by `KeepAlive` |

### `useDocumentSmoothStream`

```ts
function useDocumentSmoothStream(source: MaybeRefOrGetter<UseDocumentSmoothStreamOptions>): UseSmoothStreamResult;
```

Adds turns within a document. It returns the same members and accepts two more options:

| Option       | Type      | Description                                                          |
| ------------ | --------- | -------------------------------------------------------------------- |
| `documentId` | `string`  | Required for turns, together with an `AIMarkdownDocuments` wrapper   |
| `waiting`    | `boolean` | Keep the place in the queue while waiting for input. Default `false` |

While queued, `content` is empty, `streaming` is `false` and `flush()` has no effect. A nonempty replacement received while queued can still trigger `onDrained` once revealed.

<span id="context-composables"></span>

### `useAIMarkdown`

```ts
function useAIMarkdown<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(): AIMarkdownAggregate<TMetadata>;
```

Returns `{ document, metadata, state, theme, behaviors }`, the results of the next five composables. All six work only in components rendered inside `AIMarkdown`.

`state`, `theme` and `behaviors` are reactive objects. Use `toRef(state, 'streaming')` instead of destructuring.

### `useAIMarkdownState`

Returns `streaming` and the groups from `AIMarkdownStateProvider`. Under `AIMarkdownSmoothStream`, `streaming` follows [smooth output](#usedocumentsmoothstream) and is `false` while queued.

### `useAIMarkdownTheme`

Returns `fontSize`, `variant` and `colorScheme`. A numeric font size is returned in pixels, such as `16px`.

### `useAIMarkdownMetadata`

```ts
function useAIMarkdownMetadata<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(): ComputedRef<
  TMetadata | undefined
>;
```

Returns the `metadata` prop. The type argument is not checked at runtime.

### `useAIMarkdownBehaviors`

Returns the component’s `math`, `blockMemo`, `incrementalParse` and `preserveOrphanReferences` props with defaults, plus the groups from `AIMarkdownBehaviorsProvider`. The document wrapper can override the orphan policy. SSR and `blockMemo: false` always use full parsing.

### `useAIMarkdownDocument`

Returns four computed refs: `documentId`, `documentIdExplicit`, `clobberPrefix` (the prefix of anchor IDs) and `scope` (the same object for sections of one document).

### `useDocumentRegistry`

```ts
function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit?: MaybeRefOrGetter<boolean | undefined>
): ComputedRef<Registry | null>;
```

To read [shared references](../guides/api/document-registry.md?framework=vue), pass a known ID directly. The second argument defaults to `true`. Inside `AIMarkdown`, pass both refs below to distinguish automatic IDs.

Watch the ref for registry changes and subscribe to the current registry for definition updates.

```ts
import { onMounted, shallowRef, watch } from 'vue';
import { useAIMarkdownDocument, useDocumentRegistry } from '@ai-markdown/vue';

export function useSourceUrl(label: string) {
  const { documentId, documentIdExplicit } = useAIMarkdownDocument();
  const registry = useDocumentRegistry(documentId, documentIdExplicit);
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

The ref holds `null` outside the wrapper, for an empty ID or when `documentIdExplicit` is `false`. During SSR a registry can exist but has no contributions. Apply a [URL rule](../guides/url-sanitization.md?framework=vue) before rendering the raw URL.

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
import { MarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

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

- An inner group replaces the whole outer group of the same name. Narrow groups such as `state.chat` from `object | undefined` before reading their fields.
- Options set in `createMarkdownCodeBlock` take precedence over the `codeBlock` group.
- The state provider reserves `streaming`. The behaviors provider reserves `math`, `blockMemo`, `incrementalParse` and `preserveOrphanReferences`.

<span id="api-and-distribution"></span>

## Functions, constants and types

- **Props groups** - `defineTheme`, `defineBehaviors` and `definePipeline` return typed, frozen objects for `v-bind`. See [Configuration](../guides/configuration.md?framework=vue).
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
- **Not included** - the Mantine integration is for React only, and the automated tests do not include Nuxt. See the [Nuxt setup](../guides/vue-ssr.md#nuxt).
- **Tests** - see [Validation and measurements](../guides/verification.md) and [Development commands](../guides/development-commands.md).

See [Packages](../guides/getting-started.md) for the other packages.
