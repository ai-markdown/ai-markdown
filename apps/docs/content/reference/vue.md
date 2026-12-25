# Vue reference

Look up an import, prop, event, slot or composable of `@ai-markdown/vue`. To get a first answer on screen, start with the [Vue quick start](../guides/vue-quick-start.md); for a chat answer, continue with [Vue streaming](../guides/vue-streaming.md).

Every import path, prop and slot below has a `#` link that you can copy and share. It opens the same entry in English and Chinese.

**Check your adapter version.** This reference uses the Vue API introduced in `3.11.0`. Run `pnpm list @ai-markdown/vue` to check your installation. If you have `3.10.0`, keep importing plugins from `@ai-markdown/vue` and read the [Vue migration guide](../guides/framework-transition.md#vue-adapter-migration) before upgrading.

## Requirements and dependencies

- Vue **3.5.13 or later within Vue 3** (`^3.5.13`). The adapter uses `useId()` for application-local IDs that match between server rendering and hydration. Releases up to `3.13.2` also accept earlier 3.5 patches, but unmounting `AIMarkdownSmoothStream` can throw there. Upgrade Vue to 3.5.13 or later with those releases too.
- Node `>=22.12.0` for server/build consumers; verification records identify the actual tested Node version.
- Modern browsers with `ResizeObserver`, `MutationObserver`, `requestAnimationFrame` and Web Crypto `getRandomValues`. A secure context is not required: the adapter does not use `crypto.randomUUID`, so plain `http://` origins render. Without Web Crypto at all the cross-chunk placeholder credential degrades to a unique but non-secret value and development builds log one `console.error` per mounted chunk. The browser acceptance suite runs Chromium, Firefox and WebKit; this is not a claim that every browser/version has been exercised.
- `@ai-markdown/core` and `@ai-markdown/engine` are ordinary dependencies at the exact release-train version. Applications do not need to install them separately. Vue remains a peer and is external to both ESM and CJS output.
- KaTeX is a required peer (`^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`). Install `katex` in your application and import its stylesheet only when displaying math.
- Mermaid is an optional peer (`^12.4.1`). Install it when you register the default rich code block, which renders Mermaid diagrams.

To install the version tagged `latest` on npm, run the following command.

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

See [Getting started](../guides/getting-started.md) for the package map and React/Vue API differences.

## Import paths

The package has nine public import paths.

| Import path                                                                                                                                                                          | Main exports                                                                                                                                                                  | Mermaid                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `@ai-markdown/vue` <a id="entry-root" href="#entry-root" aria-label="Link to @ai-markdown/vue">#</a>                                                                                 | `AIMarkdown` (also the default export), `AIMarkdownDocuments`, `AIMarkdownSmoothStream`, `AIMarkdownStreamingCursor`, providers, composables, configuration helpers and types | Not used                                            |
| `@ai-markdown/vue/plugins` <a id="entry-plugins" href="#entry-plugins" aria-label="Link to @ai-markdown/vue/plugins">#</a>                                                           | `highlight`, `definitionList`, `smartypants`, `pangu`, `removeComments`, `defaultEnginePlugins`                                                                               | Not used                                            |
| `@ai-markdown/vue/components` <a id="entry-components" href="#entry-components" aria-label="Link to @ai-markdown/vue/components">#</a>                                               | `MarkdownCodeBlock`, `MarkdownImage`, `MarkdownTable`, their `create…` factories and `preloadCodeAssets`                                                                      | Install `mermaid`                                   |
| `@ai-markdown/vue/components/code` <a id="entry-code" href="#entry-code" aria-label="Link to @ai-markdown/vue/components/code">#</a>                                                 | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `preloadCodeAssets`, `loadMermaid`, `createPeleLoader`, `createOndineLoader`                                                  | Install `mermaid`                                   |
| `@ai-markdown/vue/components/code/plain` <a id="entry-code-plain" href="#entry-code-plain" aria-label="Link to @ai-markdown/vue/components/code/plain">#</a>                         | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `useCodeBlock`, `useCodeHighlight`                                                                                            | Not used. Diagram fences stay source code           |
| `@ai-markdown/vue/components/code/independent` <a id="entry-code-independent" href="#entry-code-independent" aria-label="Link to @ai-markdown/vue/components/code/independent">#</a> | `createMarkdownCodeBlock`, `createPeleLoader`, `createOndineLoader`, `preloadDiagramEngine`                                                                                   | Not used. Pass `mermaidEngine` yourself, or `false` |
| `@ai-markdown/vue/components/image` <a id="entry-image" href="#entry-image" aria-label="Link to @ai-markdown/vue/components/image">#</a>                                             | `MarkdownImage`, `createMarkdownImage`                                                                                                                                        | Not used                                            |
| `@ai-markdown/vue/components/table` <a id="entry-table" href="#entry-table" aria-label="Link to @ai-markdown/vue/components/table">#</a>                                             | `MarkdownTable`, `createMarkdownTable`                                                                                                                                        | Not used                                            |
| `@ai-markdown/vue/components/diagram` <a id="entry-diagram" href="#entry-diagram" aria-label="Link to @ai-markdown/vue/components/diagram">#</a>                                     | `useDiagram`, `DiagramViewport`, `createPeleLoader`, `createOndineLoader`, `preloadDiagramEngine`                                                                             | Not used. Pass a loader yourself                    |

`components`, `components/code` and `components/code/plain` also export `CodeLanguageFormat`, `resolveCodeHighlightLanguage` and `createPierreHighlightAdapter` for [code highlighting](../guides/rich-components.md#shared-code-highlighting). Files under `dist/` and `src/` are not public. For exact signatures, see [API and distribution](#api-and-distribution).

### Code, image, table and diagram components

`AIMarkdown` renders code, images and tables without extra imports. Import a component when you want its controls, then register it for the matching tag. This adds copy and CSV download to tables only:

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

| Tag     | Component           | Smallest import path                                                              |
| ------- | ------------------- | --------------------------------------------------------------------------------- |
| `pre`   | `MarkdownCodeBlock` | `components/code/plain` without diagrams, `components/code` with Mermaid diagrams |
| `img`   | `MarkdownImage`     | `components/image`                                                                |
| `table` | `MarkdownTable`     | `components/table`                                                                |

`components/diagram` is for building your own diagram interface, so it has no component to register directly. Use `useDiagram` and `DiagramViewport` in a component of your own. See [registering all three](../guides/rich-components.md#vue), [imports without Mermaid](../guides/rich-components.md#imports-without-mermaid), [diagram interfaces](../guides/rich-components.md#custom-ui-and-lifecycle) and the [Styles reference](../../../../packages/styles/README.md) for smaller stylesheets.

## Minimal component

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const content = ref('# Answer\n\n**Markdown**, $x^2$ and 中文.');
</script>

<template>
  <AIMarkdown :content="content" />
</template>
```

Pass the **complete accumulated Markdown string**. Append decoded network data to your application state; the renderer does not own Fetch, SSE framing, UTF-8 decoding, cancellation or retries. Replacing the string is supported and invalidates retained parsing when necessary. `streaming` controls UI state; it is not the switch that enables incremental parsing.

Import `@ai-markdown/styles/markdown.css` for design tokens, default typography and cursor animation. Import KaTeX CSS separately for math.

## Component props

These props belong to `AIMarkdown`. `AIMarkdownSmoothStream` accepts them too and adds [three of its own](#smooth-stream-props). In a template, write them in kebab-case, such as `:document-id` and `:custom-components`. The exceptions are `Typography` and `ExtraStyles`, which you pass [in an object with `v-bind`](#typography-and-theme).

| Prop                                                                                                                                                           | Default                   | Contract                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content` <a id="prop-content" href="#prop-content" aria-label="Link to content">#</a>                                                                         | Required                  | Complete accumulated string. A runtime value of `null` renders empty.                                                                                                                                                                                                             |
| `documentId` <a id="prop-document-id" href="#prop-document-id" aria-label="Link to documentId">#</a>                                                           | Vue `useId()`             | Only a nonempty string identifies a shared document. Omitted, `null` and empty IDs use an automatic ID and stay standalone.                                                                                                                                                       |
| `documentIndex` <a id="prop-document-index" href="#prop-document-index" aria-label="Link to documentIndex">#</a>                                               | DOM order at registration | Explicit ordering override for coordinated references and footnotes.                                                                                                                                                                                                              |
| `fontSize` <a id="prop-font-size" href="#prop-font-size" aria-label="Link to fontSize">#</a>                                                                   | `0.9375rem`               | CSS length or number in pixels. Empty string and null use the default.                                                                                                                                                                                                            |
| `variant` <a id="prop-variant" href="#prop-variant" aria-label="Link to variant">#</a>                                                                         | `default`                 | Open typography variant name                                                                                                                                                                                                                                                      |
| `colorScheme` <a id="prop-color-scheme" href="#prop-color-scheme" aria-label="Link to colorScheme">#</a>                                                       | `light`                   | Open scheme name. The stylesheet includes light and dark.                                                                                                                                                                                                                         |
| `Typography` <a id="prop-typography" href="#prop-typography" aria-label="Link to Typography">#</a>                                                             | `DefaultTypography`       | Component receiving the resolved theme props it declares and the default slot                                                                                                                                                                                                     |
| `ExtraStyles` <a id="prop-extra-styles" href="#prop-extra-styles" aria-label="Link to ExtraStyles">#</a>                                                       | —                         | Component wrapping the default slot inside the typography shell                                                                                                                                                                                                                   |
| `streaming` <a id="prop-streaming" href="#prop-streaming" aria-label="Link to streaming">#</a>                                                                 | `false`                   | Passed to custom components and element slots, controls cursor visibility                                                                                                                                                                                                         |
| `math` <a id="prop-math" href="#prop-math" aria-label="Link to math">#</a>                                                                                     | `true`                    | Enables LaTeX and mhchem, including [progressive layout](../guides/markdown-features.md#math-and-incomplete-input) when `streaming` is true.                                                                                                                                      |
| `blockMemo` <a id="prop-block-memo" href="#prop-block-memo" aria-label="Link to blockMemo">#</a>                                                               | `true`                    | Reuses converted blocks. Set to `false` to fully parse and convert each chunk, resolve references locally and render its own footnotes.                                                                                                                                           |
| `incrementalParse` <a id="prop-incremental-parse" href="#prop-incremental-parse" aria-label="Link to incrementalParse">#</a>                                   | `true`                    | Ignored when `blockMemo` is false. Uses verified retained-prefix parsing in the browser. Server rendering uses the full pipeline. `'conservative'` drops the optimistic strategies ([details](../guides/api/react-props.md#incrementalparse)); `false` parses every frame in full |
| `preserveOrphanReferences` <a id="prop-preserve-orphan-references" href="#prop-preserve-orphan-references" aria-label="Link to preserveOrphanReferences">#</a> | `true` standalone         | Preserve unreferenced footnote definitions; inside `AIMarkdownDocuments` the wrapper's policy wins over this prop, see [below](#multiple-chunks-in-one-document)                                                                                                                  |
| `enginePlugins` <a id="prop-engine-plugins" href="#prop-engine-plugins" aria-label="Link to enginePlugins">#</a>                                               | All five shipped plugins  | Sealed catalog selection; membership changes, canonical ordering does not                                                                                                                                                                                                         |
| `contentPreprocessors` <a id="prop-content-preprocessors" href="#prop-content-preprocessors" aria-label="Link to contentPreprocessors">#</a>                   | `[]`                      | Synchronous string transforms after built-in LaTeX normalization                                                                                                                                                                                                                  |
| `sanitizeSchema` <a id="prop-sanitize-schema" href="#prop-sanitize-schema" aria-label="Link to sanitizeSchema">#</a>                                           | Library schema            | Treat as immutable; derive a fresh schema with `extendSanitizeSchema`                                                                                                                                                                                                             |
| `accessibilityLabels` <a id="prop-accessibility-labels" href="#prop-accessibility-labels" aria-label="Link to accessibilityLabels">#</a>                       | English                   | [Accessible names](../guides/documents-and-references.md#accessible-names) for footnotes and tasks without text.                                                                                                                                                                  |
| `urlTransform` <a id="prop-url-transform" href="#prop-url-transform" aria-label="Link to urlTransform">#</a>                                                   | Safe default transform    | Final attribute-specific URL policy after sanitization                                                                                                                                                                                                                            |
| `customComponents` <a id="prop-custom-components" href="#prop-custom-components" aria-label="Link to customComponents">#</a>                                   | `{}`                      | Tag-to-Vue-component mapping                                                                                                                                                                                                                                                      |
| `metadata` <a id="prop-metadata" href="#prop-metadata" aria-label="Link to metadata">#</a>                                                                     | `undefined`               | Application-owned `AIMarkdownMetadata` object passed to components and scoped slots                                                                                                                                                                                               |
| `streamingCursor` <a id="prop-streaming-cursor" href="#prop-streaming-cursor" aria-label="Link to streamingCursor">#</a>                                       | —                         | Component to mount while streaming. Pass `AIMarkdownStreamingCursor` or a shell bound to a custom indicator.                                                                                                                                                                      |

<span id="finished-blocks"></span>

### What updates finished blocks

These rules apply to versions after 3.13.2. In 3.13.2 and earlier, any slot or custom `urlTransform` makes every append convert all blocks again, and changes to `streaming` or `metadata` also render components that do not declare them.

With `blockMemo` enabled, an append renders only the blocks it changes. Earlier blocks render again for these reasons:

- **Another component map.** Maps are compared by content, as in React: an equal map in a new object keeps finished blocks and component instances. To change a mapping, pass a new object or use a reactive one. Editing a plain object in place is not noticed.
- **A new slot function.** Vue passes a new slot on every parent render when a template slot has a `v-if` or a dynamic name, or reads a `v-for` variable. The same applies to every template slot of a renderer inside a component that calls its own slot from a render function or JSX instead of `<slot />`, and to an inline function in `h()`. Only the blocks that use such a slot render again.
- **A new `urlTransform`.** Keep the function stable unless its rules change.
- **Reactive data.** Each block tracks the reactive data that slots and `urlTransform` read while it converts, so a change updates the blocks that use it. A plain variable is not tracked: use a `ref`, or pass a new function.

Changes to `streaming` and `metadata` render only the components that declare them, and update the slots that read them. Switching `blockMemo` remounts components inside the blocks.

While streaming with memoization, a definition at the source tail gets a hidden marker even when the cursor is omitted. With memoization disabled, a configured cursor follows the body tail.

### Development warnings

Development builds warn about repeatedly recreated configuration props, unsealed or duplicate `enginePlugins` entries, an unpaired UTF-16 surrogate in `documentId`, and a smooth chunk blocked behind a predecessor with no reveal progress for about ten seconds. Keep component and callback references stable, use the exported plugins once each, check the source of the ID, and clear `streaming` when the producer finishes.

<span id="typography-and-theme"></span>

### Typography and theme components

`DefaultTypography` renders `div.aimd-typography-root`. A custom typography component receives `fontSize`, `variant` and `colorScheme` only if it declares them as props; a functional component without a `props` option receives all three. With `defineAsyncComponent`, the resolved component receives its declared theme props on the first render, including during SSR. The renderer passes the inline `--aimd-font-size-root`, `class` and `style` through to a single-root typography component. A multi-root shell or one with `inheritAttrs: false` can bind `$attrs` to its chosen element. Keep the rendered blocks and cursor together in the default slot. The cursor provides its own positioning wrapper.

Use `const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope })` and `<AIMarkdown v-bind="theme" :content="text" />`. In an in-DOM template, register `ai-markdown` explicitly and use the same object binding with a closing tag. See the [migration guide](../guides/framework-transition.md#vue-adapter-migration) for component keys, imports and composables. A component rendered inside can read the resolved values with [`useAIMarkdownTheme`](#useaimarkdowntheme).

## Custom Vue components and slots

A mapped component receives the sanitized element attributes. The context values `node`, `streaming` and `metadata` are passed only to a component that declares them as props (an array or object `props` option, including one inherited through `extends` or `mixins`); a component that declares none receives no context, so nothing falls through to its root element as a stray attribute. A functional component without a `props` option receives every value as a prop, so it also renders again when `streaming` or `metadata` changes. The default slot contains converted Vue children. Forward attributes deliberately; framework event handlers belong to your component code, not Markdown attributes.

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import CodeBlock from './CodeBlock.vue';
const components = { code: CodeBlock };
</script>

<template>
  <AIMarkdown content="Use `const answer = 42` here." :custom-components="components" :metadata="{ messageId: 'a' }" />
</template>
```

For arbitrary VNode children, a render-function slot is often simpler than a template loop:

```ts
import { h } from 'vue';
import AIMarkdown, { type MarkdownElementContext } from '@ai-markdown/vue';

const render = () =>
  h(
    AIMarkdown,
    { content: '**Hello**', metadata: { title: 'Answer preview' } },
    {
      strong: ({ children, metadata }: MarkdownElementContext) => h('strong', { title: metadata?.title }, children),
    }
  );
```

Markdown text is not interpreted as a Vue template. The adapter rejects event attributes and DOM insertion properties even if a broadened sanitizer admits them. Custom components and slots are trusted application code and are responsible for their own output policy.

## Slots and context types

| Slot                                                                                                                                                                          | Where you write it                              | Receives                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------- |
| Element slot, such as `#a` or `#strong` <a id="slot-element" href="#slot-element" aria-label="Link to element slots">#</a>                                                    | Inside `AIMarkdown` or `AIMarkdownSmoothStream` | `MarkdownElementContext`. Return the replacement for that element |
| Default slot of a mapped component <a id="slot-mapped-default" href="#slot-mapped-default" aria-label="Link to the default slot of a mapped component">#</a>                  | `<slot />` in your component                    | Nothing. It outputs the rendered children                         |
| Default slot of `Typography` and `ExtraStyles` <a id="slot-theme-default" href="#slot-theme-default" aria-label="Link to the default slot of theme components">#</a>          | `<slot />` in your component                    | Nothing. It outputs all blocks and the cursor                     |
| Default slot of `AIMarkdownDocuments` and the providers <a id="slot-documents-default" href="#slot-documents-default" aria-label="Link to the default slot of wrappers">#</a> | Around the renderers                            | Nothing                                                           |

An element slot takes precedence over the matching `customComponents` entry. `AIMarkdown` has no default slot: pass Markdown through `content`. See [how a slot compares with a mapped component](../guides/vue-customization.md#choose-between-a-component-and-a-slot).

`MarkdownElementContext` contains `node` (the render-owned HAST element), `properties` (sanitized element properties), `children` (converted Vue children), `streaming` (boolean), and `metadata` (your `metadata` prop, or `undefined`).

`customComponents` also accepts a native target such as `{ h1: "h2" }` or Vue’s `Fragment` to keep just the children. Passing `Fragment` as `Typography` or `ExtraStyles` keeps the content without adding a wrapper. A `Fragment` typography shell has no root for `class`, `style` or listeners. Bind them to an outer element instead.

`AIMarkdownCustomComponents` maps native Vue element names to components, native tags or `Fragment`. The `customComponents` prop also accepts entries set to `undefined`, which keep the default rendering of that tag. Mapped components receive element attributes, plus whichever of `node`, `streaming` and `metadata` they declare as props, with converted children in their default slot. `MarkdownElementSlot` is a function from `MarkdownElementContext` to a Vue child value. See [custom rendering](../guides/vue-customization.md) for complete examples.

## Multiple chunks in one document

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
const chunks = ['A claim[^source] and [site][url].', '[^source]: Shared citation\n\n[url]: https://example.com'];
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown
      v-for="(chunk, index) in chunks"
      :key="index"
      :content="chunk"
      document-id="answer-1"
      :document-index="index"
    />
  </AIMarkdownDocuments>
</template>
```

| Wrapper prop                                                                                                                                                                                    | Default | Contract                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `smoothTurnTaking` <a id="documents-smooth-turn-taking" href="#documents-smooth-turn-taking" aria-label="Link to smoothTurnTaking">#</a>                                                        | `true`  | Smooth chunks of one document take turns. `false` releases queued chunks and lets them reveal independently |
| `preserveOrphanReferences` <a id="documents-preserve-orphan-references" href="#documents-preserve-orphan-references" aria-label="Link to preserveOrphanReferences of AIMarkdownDocuments">#</a> | `true`  | Keeps unreferenced footnote definitions, for every chunk under the wrapper. Wins over each chunk’s own prop |

`AIMarkdownDocuments` renders a fragment, so it adds no layout element. Only chunks with the same nonempty `document-id` under one wrapper work together.

Chunks are intentionally complete logical Markdown sections. A code fence, table row or other syntax construct split across arbitrary transport chunks is not joined by the registry. Prefer one accumulated `content` unless the application genuinely needs independently mounted sections.

By default, a chunk takes its place among the connected DOM nodes when it registers. This puts a remounted row back in page order, even in a virtualized list. Set `documentIndex` on every chunk if the roots cannot be compared, keyed sections move without remounting, the typography node is missing at registration, or `<Teleport>` displays the content elsewhere.

References may precede definitions. The shared registry supplies canonical link/image destinations, global footnote numbering and occurrence IDs. The last chunk in registry order renders the aggregate footer; `documentIndex` can change that order. Updating/removing a definition updates readers; switching `documentId` releases the old registration. Different IDs and different provider instances remain independent.

Nesting `AIMarkdownDocuments` throws in development. In production it logs an error and uses the outer wrapper. Use sibling wrappers for separate scopes or distinct document IDs within one wrapper. Footnote IDs come from the document ID, so documents shown on the same page need distinct IDs even in separate wrappers.

Footnote IDs and their backreferences start with `${id}-user-content-`, where `id` is the shortened, URL-encoded document ID.

The aggregate footer follows the wrapper’s orphan policy. By default, a definition whose reference never arrives (a stream that stops early, a chunk that is never mounted) stays in the footer. Outside a wrapper, each chunk’s own `preserveOrphanReferences` applies. React resolves the two values in the same order.

SSR renders each chunk’s local content and local footnote numbers without registering or publishing contributions. The first hydration render uses the same path. Cross-chunk resolution becomes available after mounted contributions commit. Consequently, a definition supplied only by another chunk is not pre-resolved in server HTML. If server-only output needs fully resolved references, render the complete document through one component.

## Smooth streaming and turn-taking

`AIMarkdownSmoothStream` paces how appended text appears. Its initial content is shown completely, including SSR and remounts. Future appends animate. Finishing the source drains the remaining reveal before clearing the rendered streaming state. Replacements snap rather than replaying unrelated content.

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
    document-id="answer-1"
    @smooth-drained="emit('shown')"
  />
</template>
```

### Smooth stream props

These are added to all [component props](#component-props).

| Prop                                                                                                                                 | Default    | Contract                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| `smoothPacing` <a id="prop-smooth-pacing" href="#prop-smooth-pacing" aria-label="Link to smoothPacing">#</a>                         | `balanced` | `smooth`, `balanced` or `responsive`. Can change during a stream                                                    |
| `smoothCoordination` <a id="prop-smooth-coordination" href="#prop-smooth-coordination" aria-label="Link to smoothCoordination">#</a> | `true`     | Take turns with other smooth chunks of the same document. `false` opts out and keeps the document ID for references |
| `smoothWaiting` <a id="prop-smooth-waiting" href="#prop-smooth-waiting" aria-label="Link to smoothWaiting">#</a>                     | `false`    | Reserve this chunk’s turn before input arrives. Clear it when input starts or an empty result completes             |

### `smoothDrained`

`AIMarkdownSmoothStream` emits one event, without arguments, when all pending text has been revealed. Its name depends on where you write it:

| Where                                           | Name              | Example                                                                      |
| ----------------------------------------------- | ----------------- | ---------------------------------------------------------------------------- |
| Component in a template                         | `@smooth-drained` | `<AIMarkdownSmoothStream @smooth-drained="showActions" … />`                 |
| Component in `h()` or JSX                       | `onSmoothDrained` | `h(AIMarkdownSmoothStream, { content, onSmoothDrained: showActions })`       |
| `useSmoothStream` and `useDocumentSmoothStream` | `onDrained`       | `useSmoothStream(() => ({ content: source.value, onDrained: showActions }))` |

While `streaming` is true, the last character is held back because it may still change, so the event normally arrives after the source finishes. If the stream later resumes, the next completed reveal emits again.

The event does **not** fire when there was nothing to reveal: an answer that was complete when it mounted, a replacement, or an edit after the stream ended. Do not use it as the only sign that an answer is complete. It also fires just before Vue updates the DOM for the last characters; call `await nextTick()` first if you measure the page.

### Turn-taking

Inside `AIMarkdownDocuments`, explicitly named smooth chunks share a turn-taking coordinator. A chunk mounted empty waits until earlier registered smooth chunks finish. A queued chunk renders empty and keeps its place in the document until its turn. A chunk mounted with content does not hide already visible text.

Completion is sticky for the current registration: a later resumed stream does not re-gate successors. Chunks that mount or reactivate in the same update join the queue together, after earlier registrations. Within that group, connected anchors follow page order, followed by chunks without a connected anchor. `documentIndex` controls reference ordering only.

## Composable reference

Import the composables and their input types from `@ai-markdown/vue`. Call them in `setup`. Returned refs are read-only: use `.value` in script and render functions, and let templates unwrap top-level refs.

### `useSmoothStream`

```ts
function useSmoothStream(input: MaybeRefOrGetter<UseSmoothStreamOptions>): UseSmoothStreamResult;
```

Paces one text without document coordination. Pass a plain object for fixed inputs, or a reactive object, ref or [getter over live state](../guides/vue-streaming.md#build-a-custom-wrapper-with-a-live-getter) for updates. Reading `props.content` into a plain object once captures its initial value.

| Input field | Type                 | Default and contract                                                                           |
| ----------- | -------------------- | ---------------------------------------------------------------------------------------------- |
| `content`   | `string`             | Required complete accumulated source                                                           |
| `streaming` | `boolean`            | Omitted means the producer is not active                                                       |
| `pacing`    | `SmoothStreamPacing` | `smooth`, `balanced`, or `responsive`; omitted uses the engine's balanced preset               |
| `onDrained` | `() => void`         | Called when a reveal backlog drains, under the same rules as [`smoothDrained`](#smoothdrained) |

`UseSmoothStreamResult` contains:

| Returned member                   | Contract                                                                                                                                  |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `content: ComputedRef<string>`    | Visible source                                                                                                                            |
| `streaming: ComputedRef<boolean>` | False while pending. Otherwise true while the producer is active or the reveal is draining                                                |
| `flush(): void`                   | Reveals available text, subject to live grapheme hold-back. Has no effect before mount, while queued, or while deactivated by `KeepAlive` |

Controllers and watchers are created on mount and released on unmount. Initial/SSR content is complete. Changing pacing updates the existing controller's live options.

### `useDocumentSmoothStream`

```ts
function useDocumentSmoothStream(source: MaybeRefOrGetter<UseDocumentSmoothStreamOptions>): UseSmoothStreamResult;
```

Adds turn-taking to `useSmoothStream`. It accepts the same fields and two more, and returns the same members.

| Input field  | Type      | Default and contract                                                                                                                                     |
| ------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `documentId` | `string`  | Turn-taking requires an explicit ID and an `AIMarkdownDocuments` wrapper with `smoothTurnTaking` enabled (default `true`). Omit it to pace independently |
| `waiting`    | `boolean` | Reserve the turn while awaiting input (default `false`)                                                                                                  |

It releases its previous coordinator subscription when document identity or coordination eligibility changes.

<span id="context-composables"></span>

### `useAIMarkdown`

```ts
function useAIMarkdown<TMetadata>(): AIMarkdownAggregate<TMetadata>;
```

Returns `{ document, metadata, state, theme, behaviors }`, the results of the five composables below. Call any of them in the setup of a component rendered inside `AIMarkdown`; outside they throw. Use a single one when you need just one channel.

`state`, `theme` and `behaviors` are read-only objects. Read their fields in a template or render function, or use `toRef(state, 'streaming')` to track a primitive. Destructuring a primitive in setup takes a snapshot.

### `useAIMarkdownState`

Returns `streaming` and the [application groups](#application-state-and-shared-configuration) from `AIMarkdownStateProvider`. Narrow a group such as `state.chat` to the type your wrapper supplies. Under `AIMarkdownSmoothStream`, `streaming` stays true until the visible text has caught up.

### `useAIMarkdownTheme`

Returns the resolved `fontSize`, `variant` and `colorScheme`. A numeric font size is returned in pixels, such as `16px`.

### `useAIMarkdownMetadata`

```ts
function useAIMarkdownMetadata<TMetadata>(): ComputedRef<TMetadata | undefined>;
```

Returns a computed ref to the current `metadata` prop, `undefined` when omitted. Read `metadata.value` in script. The type argument describes your data; it does not check it.

### `useAIMarkdownBehaviors`

Returns `math`, `blockMemo`, `incrementalParse` and `preserveOrphanReferences` as set on the renderer, and the groups from `AIMarkdownBehaviorsProvider`.

### `useAIMarkdownDocument`

Returns four computed refs: the resolved `documentId`, whether that ID is explicit (`documentIdExplicit`), the anchor prefix (`clobberPrefix`) and the document identity (`scope`). Chunks with the same explicit ID under one `AIMarkdownDocuments` share a scope. Other renderers have their own.

### `useDocumentRegistry`

```ts
function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit?: MaybeRefOrGetter<boolean | undefined>
): ComputedRef<Registry | null>;
```

Reads the shared definitions of a document. Pass a known ID anywhere under `AIMarkdownDocuments`. Inside a renderer, pass `document.documentId` and `document.documentIdExplicit` from `useAIMarkdownDocument`. The result is `null` for an automatic ID, an empty ID or a missing wrapper.

The ref changes only when the registry itself does. Use `subscribe` or `subscribeLabel` for changes within it:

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

Chunks publish on the client, so the value is empty during SSR. The URL comes straight from the Markdown source: apply your own [URL policy](../guides/url-sanitization.md) before you render it.

### `useStableValue`

```ts
function useStableValue<T>(value: MaybeRef<T>): ComputedRef<T>;
```

Reuses the previous value while the new one is equal. A function is a value here. For a reactive calculation, pass a computed ref.

### `useStableRecord`

```ts
function useStableRecord<T extends object>(
  record: MaybeRefOrGetter<T>,
  table: AIMarkdownStabilityTable<T>
): ComputedRef<T>;
```

Applies one fixed `AIMarkdownStabilityPolicy` per key. Choose `DEEP_EQUAL` for equal snapshots, `WARN_ONLY` to diagnose changing references in development or `PASS_THROUGH` to forward a value unchanged.

## Application state and shared configuration

Use `AIMarkdownStateProvider` for live application state and `AIMarkdownBehaviorsProvider` for wrapper options. Place them around `AIMarkdown`. Each provider takes a `value` object keyed by group name. An inner group replaces the entire outer group of the same name. Omit that group to inherit it again. The renderer owns `streaming`, `math`, `blockMemo`, `incrementalParse` and `preserveOrphanReferences`.

```vue
<script setup lang="ts">
import { reactive } from 'vue';
import { AIMarkdown, AIMarkdownBehaviorsProvider, AIMarkdownStateProvider, definePipeline } from '@ai-markdown/vue';
import { createMarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/vue/components';

defineProps<{ content: string }>();
const state = { chat: reactive({ aborted: false }) };
const behaviors = { codeBlock: reactive({ defaultExpanded: false, highlightIntervalMs: 100 }) };
const pipeline = definePipeline({
  customComponents: {
    pre: createMarkdownCodeBlock({ highlightIntervalMs: 0 }),
    img: MarkdownImage,
    table: MarkdownTable,
  },
});
</script>

<template>
  <AIMarkdownStateProvider :value="state">
    <AIMarkdownBehaviorsProvider :value="behaviors">
      <AIMarkdown v-bind="pipeline" :content="content" />
    </AIMarkdownBehaviorsProvider>
  </AIMarkdownStateProvider>
</template>
```

Here the code block inherits `defaultExpanded: false`. Its own `highlightIntervalMs: 0` wins over the group's `100`. Each option is resolved independently after group selection. To override one UI element, spread `pipeline.customComponents` into a new map, then supply that tag. A wrapper around a prior implementation should capture that component before replacing the entry.

Read the groups in a descendant with [`useAIMarkdownState`](#useaimarkdownstate) or [`useAIMarkdownBehaviors`](#useaimarkdownbehaviors).

`defineTheme`, `defineBehaviors` and `definePipeline` check keys and shallow-freeze reusable prop objects. `defineBehaviors` configures the renderer's behavior switches. The provider carries additional groups.

## Cursor behavior

The cursor is opt-in in both React and Vue. In Vue, pass `:streaming-cursor="AIMarkdownStreamingCursor"` to show the default indicator while streaming. The default cursor blinks as a dot. After five seconds without content mutations it becomes a spinning ring, then returns to a dot when content changes. Without `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`, the dot and stalled ring are visible and static. Import either stylesheet to animate them.

The cursor measures the final visible prose text using DOM ranges and follows content mutation, resizing and scrolling. Code, math, image and unsupported element tails hide it rather than anchoring to an earlier paragraph. An unfinished image hides it like a finished one: its "Generating…" pill declares `data-aimd-cursor="deny"`. Shared `deriveTailSignal` identifies invisible link definitions and footnote-definition tails; a footnote cursor is shown only when its actual footer is in this component. Observers and animation frames are released on unmount. The default animation respects reduced motion.

A component in `customComponents` can overrule the tag-based decision for the element it renders with `data-aimd-cursor`: `allow` lets the cursor follow text into a tag that is not a prose container, and `deny` keeps it out of one that is, hiding the cursor while that element is the tail. The attribute falls through to a component's single root element. React and Vue share the tag allowlist. Both enter table cells and require `allow` to enter a `div`. See [cursor entry for your own elements](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370); `CURSOR_ENTRY_ATTRIBUTE` and the `CursorEntry` type are exported from `@ai-markdown/vue`.

This component renders a quotation as an `<aside>`. By its tag an `<aside>` is not a prose container, so it declares `allow`:

```ts
import { defineComponent, h } from 'vue';
import type { AIMarkdownCustomComponents } from '@ai-markdown/vue';

const components: AIMarkdownCustomComponents = {
  blockquote: defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('aside', { class: 'callout', 'data-aimd-cursor': 'allow' }, slots.default?.()),
  }),
};
```

The shell accepts an `indicator` component of type `AIMarkdownStreamingIndicatorComponent`. It passes the indicator `height` and `width` in pixels and `lastMutationAt`, the `performance.now()` timestamp when the indicator appeared or content last changed. The prop types are `AIMarkdownStreamingCursorProps` and `AIMarkdownStreamingIndicatorProps`. See the [custom indicator example](../guides/streaming-cursor.md#custom-indicators).

## API and distribution

[Import paths](#import-paths) lists every public entry. The [checked public declaration](../../../../tooling/api-reports/vue.api.txt) contains the signatures of the root entry; the reports for the other entries are in the same folder. For direct calls to `preprocessLaTeX`, declare `@ai-markdown/engine` as a dependency and import from there. The renderer already runs LaTeX normalization.

ESM and CJS each have development and production entries, with matching declaration files. Vue, core and engine remain external. There is no React peer, React context or `use client` directive. Lifecycle helpers and the HAST converter are implementation details. Vue shares the core pipeline and contribution sessions with React and uses the same core rules to decide which blocks to reuse.

## Verification and scope

```bash
pnpm build
pnpm --filter @ai-markdown/vue typecheck
pnpm --filter @ai-markdown/vue test
pnpm test:vue-browser
pnpm test:vue-browser:compat
pnpm check:public-api
pnpm test:packed-consumers
```

Unit tests exercise SSR, sanitization, custom rendering and lifecycle publication/release. Browser tests cover standalone hydration, cross-chunk references, document switching, customization, smooth waiting and draining, and cursor layout. Packed consumers load ESM/CJS in both export conditions, compile installed declarations and resolve CSS outside the workspace.

Vue supports `<KeepAlive>` and `<Suspense>`. See what happens to footnotes, turns and partly revealed text when a section is [cached and restored](../guides/vue-ssr.md#keepalive) or [loaded behind Suspense](../guides/vue-ssr.md#suspense).

This implementation does not claim React/Mantine UI parity: Mantine remains React-only. Base Markdown rendering in Vue leaves code fences as code text; the optional `@ai-markdown/vue/components` entries add the code block with Mermaid, the image preview and the table. Nuxt-specific packaging requires separate verification. Parsing correctness continues to use the repository's shared oracle and release soak gates.

## Interactive examples

Run `pnpm storybook:vue` from the repository root. The development launcher resolves package source and styles directly for live updates on port 6008; `pnpm storybook` also starts React and the combined entry on port 6006.

The chapter names and order follow the React catalog. Start with **Streaming/Streaming Basics**, then **Incremental Parsing**, **Smooth Streaming**, **Streaming Cursor**, **Turn Taking** and **Error Recovery** for the corresponding lifecycle contracts. **Documents/Cross-Chunk Coordination** covers late definitions and repeated footnotes; **Definition Lifecycle** covers updates and isolation. **Basics/Engine Plugins** demonstrates reactive plugin selection. **Customization/Custom Components** and **Metadata** cover mapping, scoped slots and context; **URL Sanitization**, **Content Preprocessors** and **Orphan References** cover output policies. Each chapter includes usage notes and browser assertions; relevant examples expose editable Controls.

The typography shell and rich components read the same instance theme. Each rich root sets `data-aimd-variant`, `data-aimd-color-scheme` and inline `--aimd-font-size-root`, including under custom typography.

Explore **Customization/Theming** for examples of both wrappers and the shared tokens.

General examples read corpus excerpts. Cross-chunk and plugin syntax fixtures remain purpose-built to isolate their contracts. See the [catalog guide](https://ai-markdown.github.io/docs/guides/storybook/) for comparable React examples and run `pnpm test:storybook:vue` to verify the Vue stories in Chromium.

## Browser stress verification

After building the workspace, run `pnpm test:vue-browser` from the repository root. This command is included in CI, release verification, and local preflight. It checks hydration, cross-chunk references, custom rendering, smooth-stream turn-taking, and cursor placement in Chromium.

The same command keeps a document provider mounted through 24 document lifecycles and 288 append updates. It checks that queued chunks wait for their predecessor, completion drains correctly, cancelling a producing predecessor releases its successor, replacement and document switches update the rendered result, and unmount releases every instrumented document subscription. Weak references to actual registries and smooth coordinators must clear after forced garbage collection while the provider remains mounted. This catches retained document state without relying on a noisy absolute heap-size threshold.

These are bounded browser regressions, not an engine equivalence soak or a proof of unlimited-session memory stability. Forced-GC ownership checks remain Chromium-specific; Firefox/WebKit run the functional hydration, reference, customization, smooth-stream and cursor paths through `pnpm test:vue-browser:compat`. The browser suite also exercises `<KeepAlive>` deactivation and `<Suspense>` hydration. The separate eleven-leg soak campaign, which includes a Vue leg, does not substitute for these Vue lifecycle checks.
