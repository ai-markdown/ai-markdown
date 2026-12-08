# Vue reference

Vue 3 Markdown rendering built on the framework-independent `@ai-markdown/core` and `@ai-markdown/engine`. The adapter renders Vue VNodes with server rendering and hydration, shared theme tokens, replaceable typography, scoped document references, component and slot customization, smooth streaming and a measured streaming cursor.

Vue and React ship on the same release train and share the engine, core and styles packages.

## Requirements and dependencies

- Vue **3.5 or later within Vue 3** (`^3.5.0`). The adapter uses `useId()` for application-local IDs that match between server rendering and hydration. Earlier Vue 3 minors do not provide this API.
- Node `>=22.12.0` for server/build consumers; verification records identify the actual tested Node version.
- Modern browsers with `ResizeObserver`, `MutationObserver`, `requestAnimationFrame` and Web Crypto `getRandomValues`. A secure context is not required: the adapter does not use `crypto.randomUUID`, so plain `http://` origins render. Without Web Crypto at all the cross-chunk placeholder credential degrades to a unique but non-secret value and development builds log one `console.error` per mounted chunk. The browser acceptance suite runs Chromium, Firefox and WebKit; this is not a claim that every browser/version has been exercised.
- `@ai-markdown/core` and `@ai-markdown/engine` are ordinary dependencies at the exact release-train version. Applications do not need to install them separately. Vue remains a peer and is external to both ESM and CJS output.
- KaTeX is an optional peer (`^0.16 || ^0.17 || ^0.18.2`). Declare it directly when importing its stylesheet rather than depending on hoisting.
- Mermaid is an optional peer (`^11.17.2`). Install it when you register the default rich code block, which renders Mermaid diagrams.

Install the stable release:

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.0 katex
```

See [Getting started](https://ai-markdown.github.io/docs/guides/getting-started/) for the package map and React/Vue API differences. The Vue package exposes its helpers from the root; it has no `/plugins` entry.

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

| Prop                       | Default                  | Contract                                                                                                                                                                                                                   |
| -------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content`                  | Required                 | Complete current source string                                                                                                                                                                                             |
| `documentId`               | Vue `useId()`            | Explicit IDs coordinate only inside `AIMarkdownDocuments`; generated IDs stay standalone                                                                                                                                   |
| `documentIndex`            | Mount order              | Optional ordering hint for the reference registry; supply it for reordered/remounted logical chunks                                                                                                                        |
| `fontSize`                 | `0.9375rem`              | CSS length or number in pixels. Empty string and null use the default.                                                                                                                                                     |
| `variant`                  | `default`                | Open typography variant name                                                                                                                                                                                               |
| `colorScheme`              | `light`                  | Open scheme name. The stylesheet includes light and dark.                                                                                                                                                                  |
| `typography`               | `DefaultTypography`      | Component receiving the resolved theme props it declares and the default slot                                                                                                                                              |
| `extraStyles`              | —                        | Component wrapping the default slot inside the typography shell                                                                                                                                                            |
| `streaming`                | `false`                  | Passed to custom components and element slots, controls cursor visibility                                                                                                                                                  |
| `incrementalParse`         | `true`                   | Uses verified retained-prefix parsing in the browser; a server render uses the full pipeline. `'conservative'` drops the optimistic strategies (see the React `incrementalParse` prop); `false` parses every frame in full |
| `preserveOrphanReferences` | `false` standalone       | Preserve unreferenced footnote definitions; inside `AIMarkdownDocuments` the wrapper's policy wins over this prop, see [below](#multiple-chunks-in-one-document)                                                           |
| `enginePlugins`            | All five shipped plugins | Sealed catalog selection; membership changes, canonical ordering does not                                                                                                                                                  |
| `contentPreprocessors`     | `[]`                     | Synchronous string transforms after built-in LaTeX normalization                                                                                                                                                           |
| `sanitizeSchema`           | Library schema           | Treat as immutable; derive a fresh schema with `extendSanitizeSchema`                                                                                                                                                      |
| `urlTransform`             | Safe default transform   | Final attribute-specific URL policy after sanitization                                                                                                                                                                     |
| `components`               | `{}`                     | Tag-to-Vue-component mapping                                                                                                                                                                                               |
| `metadata`                 | `undefined`              | Application-owned value passed to mapped components and scoped element slots                                                                                                                                               |
| `streamingCursor`          | —                        | Component to mount while streaming. Pass `AIMarkdownStreamingCursor` or a shell bound to a custom indicator.                                                                                                               |

`DefaultTypography` renders `div.aimd-typography-root`. A custom typography component receives `fontSize`, `variant` and `colorScheme` only if it declares them as props; a functional component without a `props` option receives all three. The renderer passes the inline `--aimd-font-size-root`, `class` and `style` through to a single-root typography component. A multi-root shell or one with `inheritAttrs: false` can bind `$attrs` to its chosen element. Keep the rendered blocks and cursor together in the default slot. The cursor provides its own positioning wrapper.

Call `useAIMarkdownTheme()` and `useAIMarkdownState()` in a descendant’s setup. Read `theme.fontSize`, `theme.variant`, `theme.colorScheme` and `state.streaming` from the returned read-only objects. `useAIMarkdownMetadata<T>()` returns a read-only computed ref to the current metadata prop (`undefined` when omitted). Read `metadata.value` in script. All three composables throw outside an `AIMarkdown` instance.

## Custom Vue components and slots

A mapped component receives the sanitized element attributes. The context values `node`, `streaming` and `metadata` are passed only to a component that declares them as props (an array or object `props` option, including one inherited through `extends` or `mixins`); a component that declares none receives no context, so nothing falls through to its root element as a stray attribute. A functional component without a `props` option receives every value as a prop. The default slot contains converted Vue children. Forward attributes deliberately; framework event handlers belong to your component code, not Markdown attributes.

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import CodeBlock from './CodeBlock.vue';
const components = { code: CodeBlock };
</script>

<template>
  <AIMarkdown content="Use `const answer = 42` here." :components="components" :metadata="{ messageId: 'a' }" />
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

An element slot takes precedence over the matching `components` entry. Markdown text is not interpreted as a Vue template. The adapter rejects event attributes and DOM insertion properties even if a broadened sanitizer admits them. Custom components and slots are trusted application code and are responsible for their own output policy.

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

References may precede definitions. The shared registry supplies canonical link/image destinations, global footnote numbering and occurrence IDs. The last chunk in registry order renders the aggregate footer; `documentIndex` can change that order. Updating/removing a definition updates readers; switching `documentId` releases the old registration. Different IDs and different provider instances remain independent.

The aggregate footer follows the orphan policy in force for each chunk. `AIMarkdownDocuments` accepts `preserveOrphanReferences` (default `true`) and applies it to every chunk under it, so a definition whose reference never arrives (a stream that stops early, a chunk that is never mounted) stays in the footer. The wrapper value wins over each chunk's own `preserveOrphanReferences`; both adapters resolve the wrapper value first, so this matches React's `<AIMarkdownDocuments>`. Outside the wrapper the chunk prop applies and defaults to `false`.

SSR renders each chunk's local content and local footnotes without registering or publishing contributions. The first hydration render uses the same path. Cross-chunk resolution becomes available after mounted contributions commit. Consequently, a definition supplied only by another chunk is not pre-resolved in server HTML. If server-only output needs fully resolved references, render the complete document through one component.

## Smooth streaming and turn-taking

`AIMarkdownSmoothStream` accepts the base props plus `pacing` (`smooth`, `balanced`, `responsive`) and `coordinate` (default `true`). Its initial content is shown completely, including SSR and remounts. Future appends animate. Finishing the source drains the remaining reveal before clearing the rendered streaming state. Replacements snap rather than replaying unrelated content.

Inside `AIMarkdownDocuments`, explicitly named smooth chunks share a turn-taking coordinator. A chunk mounted empty waits until earlier registered smooth chunks finish. A chunk mounted with content does not hide already visible text. Completion is sticky for the current registration: a later resumed stream does not re-gate successors. Reveal order is mount order; `documentIndex` orders references, not smooth turns.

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
    pacing="responsive"
    document-id="answer-1"
  >
    <template #waiting><span>Waiting for the previous section…</span></template>
  </AIMarkdownSmoothStream>
</template>
```

The `waiting` slot is used only when this component is inside `AIMarkdownDocuments` and an earlier smooth chunk is still producing or draining. The standalone example above does not enter that waiting state.

The component exposes `flush()` through its template ref. Flushing respects the engine's grapheme hold-back while the source is live; it does not pretend that an unfinished grapheme is complete.

For your own wrapper, call `useSmoothStream` or `useDocumentSmoothStream` during setup with a getter returning current string/boolean values. Read `.value` from application refs inside that getter; see the [complete wrapper example](../guides/vue-streaming.md#build-a-custom-wrapper-with-a-live-getter). Returned `content` and `streaming` are read-only computed refs; the document variant also returns `pending`. Pass `.value` in render functions and let templates unwrap refs. Always pass a getter over live state rather than capturing a one-time object snapshot.

## Composable reference

Import both composables and their input types from `@ai-markdown/vue`. Call them during component setup; a getter supplies live configuration rather than a one-time snapshot.

| Input field  | Type                 | Default / contract                                                                      |
| ------------ | -------------------- | --------------------------------------------------------------------------------------- |
| `content`    | `string`             | Required complete accumulated source                                                    |
| `streaming`  | `boolean`            | Omitted means the producer is not active                                                |
| `pacing`     | `SmoothStreamPacing` | `smooth`, `balanced`, or `responsive`; omitted uses the engine's balanced preset        |
| `documentId` | `string`             | Document variant only; an explicit ID inside `AIMarkdownDocuments` enables coordination |
| `coordinate` | `boolean`            | Document variant only; `false` opts out, otherwise eligible participants coordinate     |

`SmoothStreamInput` contains the first three fields. `DocumentSmoothStreamInput` extends it with document identity and coordination. Both functions take `input: () => Input`.

| Returned member                   | Contract                                                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `content: ComputedRef<string>`    | Read-only visible source; templates unwrap top-level refs and render functions use `.value`                    |
| `streaming: ComputedRef<boolean>` | True while the producer is active or the visible source still differs from the input                           |
| `flush(): void`                   | Reveals available text; before mounting there is no controller to flush; live grapheme hold-back still applies |
| `pending: ComputedRef<boolean>`   | Document variant only; true while an empty-at-mount participant waits for its turn                             |

Controllers and watchers are created on mount and released on unmount. Initial/SSR content is complete. Changing pacing updates the existing controller's live options. The document variant releases its previous coordinator subscription when document identity or coordination eligibility changes.

`AIMarkdownSmoothStream` applies these results to `AIMarkdown`. Its extra props are `pacing` (default `balanced`) and `coordinate` (default `true`), and its template ref exposes `flush()`. It does not emit a completion event; use the returned computed state in a custom composable wrapper when your application needs to observe reveal completion.

`useAIMarkdownDocument()` is for components rendered by `AIMarkdown`, such as an entry in `components`. Call it in their setup. It returns `{ documentId, scope }`, both computed refs: the resolved document ID, and an object that identifies the document. Renderers that share a `documentId` inside `AIMarkdownDocuments` share one `scope`; any other renderer has its own. It throws outside `AIMarkdown`.

## Slots and context types

| Slot                                         | Context and behavior                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| An HTML element name such as `strong` or `a` | Receives `MarkdownElementContext`; takes precedence over the matching `components` entry          |
| `waiting`                                    | Smooth component only; no slot props; replaces the renderer while document turn-taking is pending |

`MarkdownElementContext` contains `node` (the render-owned HAST element), `properties` (sanitized element properties), `children` (converted Vue children), `streaming` (boolean), and `metadata` (unknown application data).

`MarkdownComponents` is a read-only tag-to-Vue-component map. The `components` prop also accepts entries set to `undefined`, which keep the default rendering of that tag. Mapped components receive element attributes, plus whichever of `node`, `streaming` and `metadata` they declare as props, with converted children in their default slot. `MarkdownElementSlot` is a function from `MarkdownElementContext` to a Vue child value. See [custom rendering](../guides/vue-customization.md) for complete examples.

`AIMarkdownDocuments` accepts its default slot and renders a fragment. Its one prop, `preserveOrphanReferences` (`AIMarkdownDocumentsProps`, default `true`), is the orphan policy for every chunk under it and wins over each chunk's own prop; see [Multiple chunks in one document](#multiple-chunks-in-one-document). It owns the document scope, rather than adding a layout element.

## Cursor behavior

The cursor is opt-in in both React and Vue. In Vue, pass `:streaming-cursor="AIMarkdownStreamingCursor"` to show the default indicator while streaming. The default cursor blinks as a dot. After five seconds without content mutations it becomes a spinning ring, then returns to a dot when content changes. Without `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`, the dot and stalled ring are visible and static. Import either stylesheet to animate them.

The cursor measures the final visible prose text using DOM ranges and follows content mutation, resizing and scrolling. Code, math, image and unsupported element tails hide it rather than anchoring to an earlier paragraph. An unfinished image hides it like a finished one: its "Generating…" pill declares `data-aimd-cursor="deny"`. Shared `deriveTailSignal` identifies invisible link definitions and footnote-definition tails; a footnote cursor is shown only when its actual footer is in this component. Observers and animation frames are released on unmount. The default animation respects reduced motion.

A component in `components` can overrule the tag-based decision for the element it renders with `data-aimd-cursor`: `allow` lets the cursor follow text into a tag that is not a prose container, and `deny` keeps it out of one that is, hiding the cursor while that element is the tail. The attribute falls through to a component's single root element. React and Vue share the tag allowlist. Both enter table cells and require `allow` to enter a `div`. See [cursor entry for your own elements](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370); `CURSOR_ENTRY_ATTRIBUTE` and the `CursorEntry` type are exported from `@ai-markdown/vue`.

```ts
import { defineComponent, h } from 'vue';
import type { MarkdownComponents } from '@ai-markdown/vue';

const components: MarkdownComponents = {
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

The root exports `AIMarkdown` (also default), `AIMarkdownDocuments`, `AIMarkdownSmoothStream`, `AIMarkdownStreamingCursor`, `DefaultTypography`, `useSmoothStream`, `useDocumentSmoothStream`, `useAIMarkdownDocument`, `useAIMarkdownTheme`, `useAIMarkdownState` and `useAIMarkdownMetadata`, plus their prop/context/input types, and `CURSOR_ENTRY_ATTRIBUTE` with its `CursorEntry` type. It re-exports the sealed plugin catalog, LaTeX/remend preprocessor factories, schema extension and default URL policy. See the [checked public declaration](../../../../tooling/api-reports/vue.api.txt) for exact names and signatures.

ESM and CJS each have development and production entries, with matching declaration files. Vue, core and engine remain external. There is no React peer, React context or `use client` directive. The public package exposes its root, the optional `components` entries (see [code blocks, diagrams, images and tables](../guides/rich-components.md)) and `package.json`; lifecycle helpers and the HAST converter are implementation details. The adapter shares the core pipeline sessions and contribution preparation with React but not its block planner or per-block render cache: each frame's HAST is converted to VNodes whole and Vue's patcher diffs the result.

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

Unit tests exercise SSR, sanitization, custom rendering and lifecycle publication/release. Browser tests cover three adapter integration paths: standalone hydration; cross-chunk references and document switching; customization, smooth waiting/drain and cursor layout. Packed consumers load ESM/CJS in both export conditions, compile installed declarations and resolve CSS outside the workspace.

This implementation does not claim React/Mantine UI parity: Mantine remains React-only. Base Markdown rendering in Vue leaves code fences as code text; the optional `@ai-markdown/vue/components` entries add the code block with Mermaid, the image preview and the table. Nuxt-specific packaging and KeepAlive/Suspense combinations require their own integration coverage before being advertised. Parsing correctness continues to use the repository's shared oracle and release soak gates.

## Interactive examples

Run `pnpm storybook:vue` from the repository root. The development launcher resolves package source and styles directly for live updates on port 6008; `pnpm storybook` also starts React and the combined entry on port 6006.

The chapter names and order follow the React catalog. Start with **Streaming/Streaming Basics**, then **Incremental Parsing**, **Smooth Streaming**, **Streaming Cursor**, **Turn Taking** and **Error Recovery** for the corresponding lifecycle contracts. **Documents/Cross-Chunk Coordination** covers late definitions and repeated footnotes; **Definition Lifecycle** covers updates and isolation. **Basics/Engine Plugins** demonstrates reactive plugin selection. **Customization/Custom Components** and **Metadata** cover mapping, scoped slots and context; **URL Sanitization**, **Content Preprocessors** and **Orphan References** cover output policies. Each chapter includes usage notes and browser assertions; relevant examples expose editable Controls.

The typography shell and rich components read the same instance theme. Each rich root sets `data-aimd-variant`, `data-aimd-color-scheme` and inline `--aimd-font-size-root`, including under custom typography.

Explore **Customization/Theming** for examples of both wrappers and the shared tokens.

General examples read corpus excerpts. Cross-chunk and plugin syntax fixtures remain purpose-built to isolate their contracts. See the [catalog guide](https://ai-markdown.github.io/docs/guides/storybook/) for comparable React examples and run `pnpm test:storybook:vue` to verify the Vue stories in Chromium.

## Browser stress verification

After building the workspace, run `pnpm test:vue-browser` from the repository root. This command is included in CI, release verification, and local preflight. It checks hydration, cross-chunk references, custom rendering, smooth-stream turn-taking, and cursor placement in Chromium.

The same command keeps a document provider mounted through 24 document lifecycles and 288 append updates. It checks that queued chunks wait for their predecessor, completion drains correctly, cancelling a producing predecessor releases its successor, replacement and document switches update the rendered result, and unmount releases every instrumented document subscription. Weak references to actual registries and smooth coordinators must clear after forced garbage collection while the provider remains mounted. This catches retained document state without relying on a noisy absolute heap-size threshold.

These are bounded browser regressions, not an engine equivalence soak or a proof of unlimited-session memory stability. Forced-GC ownership checks remain Chromium-specific; Firefox/WebKit run the functional hydration, reference, customization, smooth-stream and cursor paths through `pnpm test:vue-browser:compat`. These checks do not establish Nuxt, KeepAlive or Suspense integration. The engine's separate six-leg campaign does not substitute for these Vue lifecycle checks.
