# Vue reference

Vue 3 Markdown rendering built on the framework-independent `@ai-markdown/core` and `@ai-markdown/engine`. The adapter renders Vue VNodes with server rendering and hydration, shared theme tokens, replaceable typography, scoped document references, component and slot customization, smooth streaming and a measured streaming cursor.

Vue and React ship on the same release train and share the engine, core and styles packages.

**Check your adapter version.** This reference uses the Vue API introduced in `3.11.0`. Run `pnpm list @ai-markdown/vue` to check your installation. If you have `3.10.0`, keep importing plugins from `@ai-markdown/vue` and read the [Vue migration guide](../guides/framework-transition.md#vue-adapter-migration) before upgrading.

## Requirements and dependencies

- Vue **3.5.13 or later within Vue 3** (`^3.5.13`). The adapter uses `useId()` for application-local IDs that match between server rendering and hydration. Earlier Vue 3 minors do not provide this API.
- Node `>=22.12.0` for server/build consumers; verification records identify the actual tested Node version.
- Modern browsers with `ResizeObserver`, `MutationObserver`, `requestAnimationFrame` and Web Crypto `getRandomValues`. A secure context is not required: the adapter does not use `crypto.randomUUID`, so plain `http://` origins render. Without Web Crypto at all the cross-chunk placeholder credential degrades to a unique but non-secret value and development builds log one `console.error` per mounted chunk. The browser acceptance suite runs Chromium, Firefox and WebKit; this is not a claim that every browser/version has been exercised.
- `@ai-markdown/core` and `@ai-markdown/engine` are ordinary dependencies at the exact release-train version. Applications do not need to install them separately. Vue remains a peer and is external to both ESM and CJS output.
- KaTeX is a required peer (`^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`). Install `katex` in your application and import its stylesheet only when displaying math.
- Mermaid is an optional peer (`^12.4.1`). Install it when you register the default rich code block, which renders Mermaid diagrams.

To install the version tagged `latest` on npm, run the following command.

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

Import components and composables from `@ai-markdown/vue` and plugin values from `@ai-markdown/vue/plugins`. See [Getting started](../guides/getting-started.md) for the package map and React/Vue API differences.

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

| Prop                       | Default                   | Contract                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content`                  | Required                  | Complete accumulated string. A runtime value of `null` renders empty.                                                                                                                                                                                          |
| `documentId`               | Vue `useId()`             | Only a nonempty string identifies a shared document. Omitted, `null` and empty IDs use an automatic ID and stay standalone.                                                                                                                                    |
| `documentIndex`            | DOM order at registration | Explicit ordering override for coordinated references and footnotes.                                                                                                                                                                                           |
| `fontSize`                 | `0.9375rem`               | CSS length or number in pixels. Empty string and null use the default.                                                                                                                                                                                         |
| `variant`                  | `default`                 | Open typography variant name                                                                                                                                                                                                                                   |
| `colorScheme`              | `light`                   | Open scheme name. The stylesheet includes light and dark.                                                                                                                                                                                                      |
| `Typography`               | `DefaultTypography`       | Component receiving the resolved theme props it declares and the default slot                                                                                                                                                                                  |
| `ExtraStyles`              | —                         | Component wrapping the default slot inside the typography shell                                                                                                                                                                                                |
| `streaming`                | `false`                   | Passed to custom components and element slots, controls cursor visibility                                                                                                                                                                                      |
| `math`                     | `true`                    | Enables LaTeX and mhchem, including [progressive layout](../guides/markdown-features.md#math-and-incomplete-input) when `streaming` is true.                                                                                                                   |
| `blockMemo`                | `true`                    | Reuses converted blocks. Set to `false` to fully parse and convert each chunk, resolve references locally and render its own footnotes.                                                                                                                        |
| `incrementalParse`         | `true`                    | Ignored when `blockMemo` is false. Uses verified retained-prefix parsing in the browser. Server rendering uses the full pipeline. `'conservative'` drops the optimistic strategies (see the React `incrementalParse` prop); `false` parses every frame in full |
| `preserveOrphanReferences` | `true` standalone         | Preserve unreferenced footnote definitions; inside `AIMarkdownDocuments` the wrapper's policy wins over this prop, see [below](#multiple-chunks-in-one-document)                                                                                               |
| `enginePlugins`            | All five shipped plugins  | Sealed catalog selection; membership changes, canonical ordering does not                                                                                                                                                                                      |
| `contentPreprocessors`     | `[]`                      | Synchronous string transforms after built-in LaTeX normalization                                                                                                                                                                                               |
| `sanitizeSchema`           | Library schema            | Treat as immutable; derive a fresh schema with `extendSanitizeSchema`                                                                                                                                                                                          |
| `accessibilityLabels`      | English                   | [Accessible names](../guides/documents-and-references.md#accessible-names) for footnotes and tasks without text.                                                                                                                                               |
| `urlTransform`             | Safe default transform    | Final attribute-specific URL policy after sanitization                                                                                                                                                                                                         |
| `customComponents`         | `{}`                      | Tag-to-Vue-component mapping                                                                                                                                                                                                                                   |
| `metadata`                 | `undefined`               | Application-owned `AIMarkdownMetadata` object passed to components and scoped slots                                                                                                                                                                            |
| `streamingCursor`          | —                         | Component to mount while streaming. Pass `AIMarkdownStreamingCursor` or a shell bound to a custom indicator.                                                                                                                                                   |

Vue compares ordinary `customComponents` maps by content, as React does: an equal map in a new object keeps finished blocks and component instances. To change a mapping, pass a new object or use a reactive one: editing a plain object in place is not noticed. Finished blocks do not call slots or `urlTransform` again while these stay the same. Vue passes a new slot on every parent render when a template slot has a `v-if` or a dynamic name, or reads a `v-for` variable. The same applies to every template slot of a renderer inside a component that calls its own slot from a render function or JSX instead of `<slot />`, and to an inline function in `h()`. The blocks that use such a slot then render again. Each block tracks the reactive data they read while it converts, so a change updates the blocks that use it. A plain variable is not tracked: use a `ref`, or pass a new function. Changes to `streaming` and `metadata` render only the components that declare them, and update the slots that read them. Switching `blockMemo` remounts components inside the blocks. While streaming with memoization, a definition at the source tail gets a hidden marker even when the cursor is omitted. With memoization disabled, a configured cursor follows the body tail.

Development builds warn about repeatedly recreated configuration props, unsealed or duplicate `enginePlugins` entries, an unpaired UTF-16 surrogate in `documentId`, and a smooth chunk blocked behind a predecessor with no reveal progress for about ten seconds. Keep component and callback references stable, use the exported plugins once each, check the source of the ID, and clear `streaming` when the producer finishes.

`DefaultTypography` renders `div.aimd-typography-root`. A custom typography component receives `fontSize`, `variant` and `colorScheme` only if it declares them as props; a functional component without a `props` option receives all three. With `defineAsyncComponent`, the resolved component receives its declared theme props on the first render, including during SSR. The renderer passes the inline `--aimd-font-size-root`, `class` and `style` through to a single-root typography component. A multi-root shell or one with `inheritAttrs: false` can bind `$attrs` to its chosen element. Keep the rendered blocks and cursor together in the default slot. The cursor provides its own positioning wrapper.

Use `const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope })` and `<AIMarkdown v-bind="theme" :content="text" />`. In an in-DOM template, register `ai-markdown` explicitly and use the same object binding with a closing tag. See the [migration guide](../guides/framework-transition.md#vue-adapter-migration) for component keys, imports and composables.

Call `useAIMarkdownTheme()` and `useAIMarkdownState()` in a descendant’s setup. Read `theme.fontSize`, `theme.variant`, `theme.colorScheme` and `state.streaming` from the returned read-only objects. `useAIMarkdownMetadata<T>()` returns a read-only computed ref to the current metadata prop (`undefined` when omitted). Read `metadata.value` in script. All three composables throw outside an `AIMarkdown` instance.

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
    { content: '**Hello**' },
    {
      strong: ({ children, metadata }: MarkdownElementContext) =>
        h('strong', { title: String(metadata ?? '') }, children),
    }
  );
```

An element slot takes precedence over the matching `customComponents` entry. Markdown text is not interpreted as a Vue template. The adapter rejects event attributes and DOM insertion properties even if a broadened sanitizer admits them. Custom components and slots are trusted application code and are responsible for their own output policy.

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

Chunks are intentionally complete logical Markdown sections. A code fence, table row or other syntax construct split across arbitrary transport chunks is not joined by the registry. Prefer one accumulated `content` unless the application genuinely needs independently mounted sections.

By default, a chunk takes its place among the connected DOM nodes when it registers. This puts a remounted row back in page order, even in a virtualized list. Set `documentIndex` on every chunk if the roots cannot be compared, keyed sections move without remounting, the typography node is missing at registration, or `<Teleport>` displays the content elsewhere.

References may precede definitions. The shared registry supplies canonical link/image destinations, global footnote numbering and occurrence IDs. The last chunk in registry order renders the aggregate footer; `documentIndex` can change that order. Updating/removing a definition updates readers; switching `documentId` releases the old registration. Different IDs and different provider instances remain independent.

Nesting `AIMarkdownDocuments` throws in development. In production it logs an error and uses the outer wrapper. Use sibling wrappers for separate scopes or distinct document IDs within one wrapper. Footnote IDs come from the document ID, so documents shown on the same page need distinct IDs even in separate wrappers.

Footnote IDs and their backreferences start with `${id}-user-content-`, where `id` is the shortened, URL-encoded document ID.

The aggregate footer follows the orphan policy in force for each chunk. `AIMarkdownDocuments` accepts `preserveOrphanReferences` (default `true`) and applies it to every chunk under it, so a definition whose reference never arrives (a stream that stops early, a chunk that is never mounted) stays in the footer. The wrapper value wins over each chunk's own `preserveOrphanReferences`; both adapters resolve the wrapper value first, so this matches React's `<AIMarkdownDocuments>`. Outside the wrapper the chunk prop applies and defaults to `true`.

SSR renders each chunk’s local content and local footnote numbers without registering or publishing contributions. The first hydration render uses the same path. Cross-chunk resolution becomes available after mounted contributions commit. Consequently, a definition supplied only by another chunk is not pre-resolved in server HTML. If server-only output needs fully resolved references, render the complete document through one component.

## Smooth streaming and turn-taking

`AIMarkdownSmoothStream` accepts the base props plus `smoothPacing` (`smooth`, `balanced`, `responsive`), `smoothCoordination` (default `true`), and `smoothWaiting` (default `false`). Its initial content is shown completely, including SSR and remounts. Future appends animate. Finishing the source drains the remaining reveal before clearing the rendered streaming state. Replacements snap rather than replaying unrelated content.

Inside `AIMarkdownDocuments`, explicitly named smooth chunks share a turn-taking coordinator. A chunk mounted empty waits until earlier registered smooth chunks finish. A chunk mounted with content does not hide already visible text. Completion is sticky for the current registration: a later resumed stream does not re-gate successors. Chunks that mount or reactivate in the same update join the queue together, after earlier registrations. Within that group, connected anchors follow page order, followed by chunks without a connected anchor. `documentIndex` controls reference ordering only.

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';

const content = ref('');
const finished = ref(false);
// Append decoded transport data to content.value; set finished.value on completion.
</script>

<template>
  <AIMarkdownSmoothStream
    :content="content"
    :streaming="!finished"
    :streaming-cursor="AIMarkdownStreamingCursor"
    smooth-pacing="responsive"
    document-id="answer-1"
  />
</template>
```

Set `smoothWaiting` to reserve this chunk’s turn before input arrives. Clear it when input starts or an empty result completes. A queued chunk renders empty and keeps its place in the document until its turn.

The component emits `smoothDrained` (`@smooth-drained` in a template) once when a reveal backlog drains. Both smooth composables accept the `onDrained` callback.

Call `useSmoothStream` or `useDocumentSmoothStream` during setup. Pass a plain object for fixed inputs, or a reactive object, ref or [getter over live state](../guides/vue-streaming.md#build-a-custom-wrapper-with-a-live-getter) for updates. Reading `props.content` into a plain object once captures its initial value. The returned `content` and `streaming` are read-only computed refs. Use `.value` in render functions and let templates unwrap top-level refs.

## Composable reference

Import the composables and input types from `@ai-markdown/vue`.

| Input field  | Type                 | Default / contract                                                                                                                                |
| ------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content`    | `string`             | Required complete accumulated source                                                                                                              |
| `streaming`  | `boolean`            | Omitted means the producer is not active                                                                                                          |
| `pacing`     | `SmoothStreamPacing` | `smooth`, `balanced`, or `responsive`; omitted uses the engine's balanced preset                                                                  |
| `onDrained`  | `() => void`         | Called when a reveal backlog drains.                                                                                                              |
| `documentId` | `string`             | Document variant only. Turn-taking requires an explicit ID and an `AIMarkdownDocuments` wrapper with `smoothTurnTaking` enabled (default `true`). |
| `waiting`    | `boolean`            | Document variant only. Reserve the turn while awaiting input (default `false`).                                                                   |

`UseSmoothStreamOptions` contains the first four fields. `UseDocumentSmoothStreamOptions` adds `documentId` and `waiting`, which reserves a turn before input arrives. Both functions accept `MaybeRefOrGetter<Input>`.

| Returned member                   | Contract                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `content: ComputedRef<string>`    | Read-only visible source; templates unwrap top-level refs and render functions use `.value`                                                |
| `streaming: ComputedRef<boolean>` | False while pending. Otherwise true while the producer is active or the reveal is draining                                                 |
| `flush(): void`                   | Reveals available text, subject to live grapheme hold-back. Has no effect before mount, while queued, or while deactivated by `KeepAlive`. |

Controllers and watchers are created on mount and released on unmount. Initial/SSR content is complete. Changing pacing updates the existing controller's live options. The document variant releases its previous coordinator subscription when document identity or coordination eligibility changes.

Omit `documentId` from the composable input to pace independently. On the component, `:smooth-coordination="false"` opts out of turn-taking while retaining the underlying renderer’s document ID for references.

Call `useAIMarkdownDocument()` inside `AIMarkdown`. Its four computed refs expose the resolved `documentId`, whether that ID is explicit (`documentIdExplicit`), the anchor prefix (`clobberPrefix`) and the document identity (`scope`). Chunks with the same explicit ID under one `AIMarkdownDocuments` share a scope. Other renderers have their own.

Pass `document.documentId` and `document.documentIdExplicit` to `useDocumentRegistry`. Its computed ref holds a registry or `null` for an automatic ID, an empty ID or a missing wrapper. You can also pass a known ID directly under the wrapper. Watch registry identity and use `subscribe` or `subscribeLabel` for changes within it. Dispose subscriptions in the watch cleanup. Chunks publish contributions on the client.

## Slots and context types

| Slot                                         | Context and behavior                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| An HTML element name such as `strong` or `a` | Receives `MarkdownElementContext`; takes precedence over the matching `customComponents` entry |

`MarkdownElementContext` contains `node` (the render-owned HAST element), `properties` (sanitized element properties), `children` (converted Vue children), `streaming` (boolean), and `metadata` (unknown application data).

`customComponents` also accepts a native target such as `{ h1: "h2" }` or Vue’s `Fragment` to keep just the children. Passing `Fragment` as `Typography` or `ExtraStyles` keeps the content without adding a wrapper. A `Fragment` typography shell has no root for `class`, `style` or listeners. Bind them to an outer element instead.

`AIMarkdownCustomComponents` maps native Vue element names to components, native tags or `Fragment`. The `customComponents` prop also accepts entries set to `undefined`, which keep the default rendering of that tag. Mapped components receive element attributes, plus whichever of `node`, `streaming` and `metadata` they declare as props, with converted children in their default slot. `MarkdownElementSlot` is a function from `MarkdownElementContext` to a Vue child value. See [custom rendering](../guides/vue-customization.md) for complete examples.

`AIMarkdownDocuments` accepts its default slot and renders a fragment. Both props in `AIMarkdownDocumentsProps` default to `true`. Set `smoothTurnTaking` to `false` to release queued chunks and let them reveal independently. The wrapper’s `preserveOrphanReferences` controls the orphan policy for every chunk under it and wins over each chunk's own prop; see [Multiple chunks in one document](#multiple-chunks-in-one-document). It owns the document scope, rather than adding a layout element.

## Application state and shared configuration

Use `AIMarkdownStateProvider` for live application state and `AIMarkdownBehaviorsProvider` for wrapper options. Place them around `AIMarkdown`. Each provider takes a `value` object keyed by group name. An inner group replaces the entire outer group of the same name. Omit that group to inherit it again. The renderer owns `streaming`, `blockMemo`, `incrementalParse` and `preserveOrphanReferences`.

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

In a descendant's setup, `useAIMarkdown()` returns `{ document, metadata, state, theme, behaviors }`. Use `useAIMarkdownState()` or `useAIMarkdownBehaviors()` for just one channel. Narrow application groups such as `state.chat` to the type your wrapper supplies. Read fields in a render function or use `toRef(state, 'streaming')` to track a primitive. Destructuring a primitive in setup takes a snapshot.

`defineTheme`, `defineBehaviors` and `definePipeline` check keys and shallow-freeze reusable prop objects. `defineBehaviors` configures the renderer's behavior switches. The provider carries additional groups. `useStableValue` takes a value or ref and returns a computed ref that reuses equal values. A function is a value here. For a reactive calculation, pass a computed ref. `useStableRecord` accepts an object, ref or getter plus a fixed `AIMarkdownStabilityPolicy` per key. Choose `DEEP_EQUAL` for equal snapshots, `WARN_ONLY` to diagnose changing references in development or `PASS_THROUGH` to forward a value unchanged.

## Cursor behavior

The cursor is opt-in in both React and Vue. In Vue, pass `:streaming-cursor="AIMarkdownStreamingCursor"` to show the default indicator while streaming. The default cursor blinks as a dot. After five seconds without content mutations it becomes a spinning ring, then returns to a dot when content changes. Without `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`, the dot and stalled ring are visible and static. Import either stylesheet to animate them.

The cursor measures the final visible prose text using DOM ranges and follows content mutation, resizing and scrolling. Code, math, image and unsupported element tails hide it rather than anchoring to an earlier paragraph. An unfinished image hides it like a finished one: its "Generating…" pill declares `data-aimd-cursor="deny"`. Shared `deriveTailSignal` identifies invisible link definitions and footnote-definition tails; a footnote cursor is shown only when its actual footer is in this component. Observers and animation frames are released on unmount. The default animation respects reduced motion.

A component in `customComponents` can overrule the tag-based decision for the element it renders with `data-aimd-cursor`: `allow` lets the cursor follow text into a tag that is not a prose container, and `deny` keeps it out of one that is, hiding the cursor while that element is the tail. The attribute falls through to a component's single root element. React and Vue share the tag allowlist. Both enter table cells and require `allow` to enter a `div`. See [cursor entry for your own elements](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370); `CURSOR_ENTRY_ATTRIBUTE` and the `CursorEntry` type are exported from `@ai-markdown/vue`.

```ts
import { defineComponent, h } from 'vue';
import type { AIMarkdownCustomComponents } from '@ai-markdown/vue';

const components: AIMarkdownCustomComponents = {
  // An <aside> is not a prose container by tag; this one holds prose.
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

Import `AIMarkdown` (also the default), the document and streaming components, providers, composables, configuration helpers and types from `@ai-markdown/vue`. Import the plugin catalog from `@ai-markdown/vue/plugins`. For direct calls to `preprocessLaTeX`, declare `@ai-markdown/engine` as a dependency and import from there. The renderer already runs LaTeX normalization. See the [checked public declaration](../../../../tooling/api-reports/vue.api.txt) for signatures.

ESM and CJS each have development and production entries, with matching declaration files. Vue, core and engine remain external. There is no React peer, React context or `use client` directive. The public package exposes its root, `plugins`, the optional `components` entries (see [code blocks, diagrams, images and tables](../guides/rich-components.md)) and `package.json`; lifecycle helpers and the HAST converter are implementation details. Vue shares the core pipeline and contribution sessions with React and uses the same core rules to decide which blocks to reuse.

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

Vue supports `<KeepAlive>` and `<Suspense>`. A cached chunk leaves the document, giving up its footnote numbers, the shared footer and its smooth-stream turn. On activation it returns to its page position. An admitted chunk with unchanged input resumes from its retained prefix and keeps its remaining drain time. A static edit made while a finished stream is cached appears in full on activation without emitting `smoothDrained`. A queued chunk still waits for admission. An async chunk under `<Suspense>` joins in page order when its branch resolves.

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

These are bounded browser regressions, not an engine equivalence soak or a proof of unlimited-session memory stability. Forced-GC ownership checks remain Chromium-specific; Firefox/WebKit run the functional hydration, reference, customization, smooth-stream and cursor paths through `pnpm test:vue-browser:compat`. The browser suite also exercises `<KeepAlive>` deactivation and `<Suspense>` hydration. The engine's separate eight-leg campaign does not substitute for these Vue lifecycle checks.
