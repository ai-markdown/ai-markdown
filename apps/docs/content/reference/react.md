# React components and entry points

Find what `@ai-markdown/react` exports, which path to import it from, and which component owns a prop. If you have not rendered anything yet, start with the [React quick start](../guides/quick-start.md?framework=react). Vue 3.5 has its own [reference](vue.md).

> **Upgrading?** For code written before 3.0.0, see [package migration](../guides/framework-transition.md). For the 1.x `config` object, see the [v2 migration guide](../guides/migrating-to-v2.md).

## Find an import

### The nine import paths

These are all the public JavaScript entries of the package. A deeper path that is not in this table is internal.

| Import path                                      | Main exports                                                                           | Use it to                                                                             | Mermaid                            |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------- |
| `@ai-markdown/react`                             | `AIMarkdown`, `AIMarkdownSmoothStream`, `AIMarkdownDocuments`, hooks, providers, types | [Render an answer](#quick-start)                                                      | Not imported                       |
| `@ai-markdown/react/plugins`                     | `highlight`, `definitionList`, `smartypants`, `pangu`, `removeComments`                | [Choose optional syntax](#engine-plugins)                                             | Not imported                       |
| `@ai-markdown/react/components`                  | `MarkdownCodeBlock`, `MarkdownImage`, `MarkdownTable` and their factories              | Register all three together                                                           | Bundlers may resolve it            |
| `@ai-markdown/react/components/code`             | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `loadMermaid`                          | [Show code and Mermaid diagrams](../guides/diagrams.md)                               | Default engine, loaded on demand   |
| `@ai-markdown/react/components/code/plain`       | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `useCodeBlock`, `useCodeHighlight`     | [Show code without a diagram engine](../guides/code-blocks.md)                        | Not imported                       |
| `@ai-markdown/react/components/code/independent` | `createMarkdownCodeBlock`, `createPeleLoader`, `createOndineLoader`                    | [Choose the diagram engine yourself](../guides/diagrams.md#use-another-engine)        | Only if your own loader imports it |
| `@ai-markdown/react/components/image`            | `MarkdownImage`, `createMarkdownImage`                                                 | [Preview images](../guides/images.md)                                                 | Not imported                       |
| `@ai-markdown/react/components/table`            | `MarkdownTable`, `createMarkdownTable`                                                 | [Copy a table or download it as CSV](../guides/tables.md)                             | Not imported                       |
| `@ai-markdown/react/components/diagram`          | `useDiagram`, `DiagramViewport`                                                        | [Build your own diagram view](../guides/component-toolkit.md#custom-ui-and-lifecycle) | Not imported; you pass a loader    |

CSS is separate. Import it from [`@ai-markdown/styles`](../../../../packages/styles/README.md); no JavaScript entry adds it for you.

### Look up a symbol

| Symbol                                                                 | Import from                    | Where it is explained                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `AIMarkdown` (default and named export)                                | root                           | [Quick start](#quick-start) · [all props](../guides/api/react-props.md)                                                                    |
| `AIMarkdownSmoothStream`, `onSmoothDrained`                            | root                           | [Smooth output](#aimarkdownsmoothstream)                                                                                                   |
| `useSmoothStream`, `useDocumentSmoothStream`, `onDrained`              | root                           | [Pacing hooks](../guides/api/react-hooks.md#pacing-hooks)                                                                                  |
| `AIMarkdownStreamingCursor`                                            | root                           | [Streaming cursor](#aimarkdownstreamingcursor)                                                                                             |
| `AIMarkdownDocuments`, `useDocumentRegistry`                           | root                           | [Cross-chunk coordination](#cross-chunk-coordination)                                                                                      |
| `useAIMarkdownState`, `useAIMarkdownTheme` and the other context hooks | root                           | [React hooks](../guides/api/react-hooks.md#hooks)                                                                                          |
| `AIMarkdownBehaviorsProvider`, `AIMarkdownStateProvider`               | root                           | [Additive providers](../guides/api/react-hooks.md#additive-providers)                                                                      |
| `defineTheme`, `defineBehaviors`, `definePipeline`                     | root                           | [Behavior props](#behavior-props) · [typed fragments](../guides/typescript-generics.md#check-fragments-without-widening-away-useful-types) |
| `defaultUrlTransform`, `extendSanitizeSchema`                          | root                           | [URL schemes and sanitization](#custom-url-schemes-and-sanitization)                                                                       |
| `defaultEnginePlugins`, `pangu` and the other plugins                  | `/plugins`                     | [Engine plugins](#engine-plugins)                                                                                                          |
| `MarkdownTable`                                                        | `/components/table`            | [Tables](../guides/tables.md)                                                                                                              |
| `MarkdownImage`                                                        | `/components/image`            | [Image preview](../guides/images.md)                                                                                                       |
| `MarkdownCodeBlock`                                                    | `/components/code` or `/plain` | [Code blocks](../guides/code-blocks.md) · [Diagrams](../guides/diagrams.md)                                                                |

For every name, including types, see [Exported API](#exported-api).

<span id="peer-dependencies"></span>
<span id="css-dependencies"></span>

## Installation

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

Do not add `core` or `engine`: the adapter depends on matching versions of both. `@ai-markdown/styles` is optional; when you import its CSS, use the same version as the adapter. Add `mermaid@^12.4.1` only for the code block entry that draws diagrams (`/components/code` or `/components`).

No JavaScript entry imports CSS. Import `@ai-markdown/styles/markdown.css` for the default typography, and `katex/dist/katex.min.css` when you show formulas. Use the same KaTeX version on the server, in the browser and for its CSS. [Packages and compatibility](../guides/getting-started.md#peer-dependencies) lists every peer range.

## Quick Start

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

function App() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

"world" appears in bold and the equation is typeset. Leave out the KaTeX stylesheet if your content has no math.

<span id="features"></span>

### What the base component renders

GFM, formulas, emoji, line breaks and sanitized HTML, with the five [engine plugins](#engine-plugins) on. [Markdown features](../guides/markdown-features.md) shows an example of each construct. Tables, images and fenced code stay plain until you register a [rich component](#rich-components).

## Props API Reference

### `AIMarkdownProps<TMetadata>`

[React props](../guides/api/react-props.md) lists every prop of `<AIMarkdown>` with its type, default and conditions. Wrapper authors should also use that page as the prop-name registry.

Three other components have props of their own. These are not `<AIMarkdown>` props:

| Component                     | Own props                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `<AIMarkdownSmoothStream>`    | [`smoothPacing`, `onSmoothDrained`, `smoothCoordination`, `smoothWaiting`](#aimarkdownsmoothstream) |
| `<AIMarkdownStreamingCursor>` | [`indicator`](#aimarkdownstreamingcursor)                                                           |
| `<AIMarkdownDocuments>`       | [`preserveOrphanReferences`, `smoothTurnTaking`, `children`](#aimarkdowndocuments-props)            |

To localize footnotes and unnamed tasks, pass [`accessibilityLabels`](../guides/interface-text.md#accessible-names).

<span id="streaming-example"></span>

## Streaming Support

```tsx
function StreamingAnswer({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return <AIMarkdown content={content} streaming={isStreaming} />;
}
```

`content` is the whole answer so far, not the latest delta. Use one renderer per answer and keep it mounted while the text grows. [`streaming`](../guides/api/react-props.md#streaming) follows the state of the source. For a complete client, see [Streaming chat](../guides/chat.md?framework=react) and [Read SSE events](../guides/reading-sse.md).

### `<AIMarkdownSmoothStream>`

Replace `<AIMarkdown>` with this component when network bursts make the text jump. It takes every `<AIMarkdown>` prop, plus four of its own:

| Prop                 | Type                                     | Default      | Effect                                                                                              |
| -------------------- | ---------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------- |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | Trades steadier output against staying closer to the source                                         |
| `onSmoothDrained`    | `() => void`                             | –            | Called when the source has ended and the remaining text has been revealed                           |
| `smoothCoordination` | `boolean`                                | `true`       | `false` lets this chunk reveal without waiting for its turn in a shared document                    |
| `smoothWaiting`      | `boolean`                                | `false`      | Holds the place of an empty chunk in a shared document until its input starts or it completes empty |

```tsx
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

interface AnswerProps {
  text: string;
  receiving: boolean;
  onShown: () => void;
}

export function Answer({ text, receiving, onShown }: AnswerProps) {
  return (
    <AIMarkdownSmoothStream
      content={text}
      streaming={receiving}
      streamingCursor={AIMarkdownStreamingCursor}
      onSmoothDrained={onShown}
    />
  );
}
```

Save the answer when the request completes, not when `onSmoothDrained` runs: the callback stays silent when there was nothing left to reveal. When another component has to render the text, use the [hook](../guides/api/react-hooks.md#pacing-hooks) instead, not both. [Smooth output](../guides/smooth-streaming.md) explains pacing, turns and the callback.

### `<AIMarkdownStreamingCursor>`

Pass the component itself to the `streamingCursor` prop, as above. It mounts only while the renderer's `streaming` is `true`. The built-in dot turns into a spinning ring after five seconds without a content change. The animation comes from `@ai-markdown/styles/cursor.css`, which `markdown.css` and `@ai-markdown/react-mantine/styles.css` already include.

Its only prop is `indicator`, a component that draws a different mark. The slot passes no props, so bind `indicator` in a small component at module scope; see [custom indicators](../guides/streaming-cursor.md#custom-indicators).

Do not append a cursor character to `content`: it changes the Markdown source and can end up inside code or math. The built-in cursor hides after code, math and images. Your own elements can opt in or out with [`data-aimd-cursor`](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370).

## Cross-chunk Coordination

When one answer is shown by several `<AIMarkdown>` instances, wrap them in `<AIMarkdownDocuments>` and pass the **same** `documentId` to each. Footnotes, link references and image references then resolve across the chunks:

```tsx
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';

<AIMarkdownDocuments>
  {message.chunks.map((chunk) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

Without the wrapper, each `<AIMarkdown>` resolves references only within its own content. Each chunk must be complete Markdown on its own: the wrapper does not rejoin a fence, table or paragraph that was cut in two. See [Split answers and shared references](../guides/documents-and-references.md).

### Chunks that mount out of order (virtualized lists)

By default, a chunk takes its place among the connected DOM nodes when it registers. This puts a remounted row back in page order, even in a virtualized list.

Set `documentIndex` on **every chunk** when their DOM roots cannot be compared, when keyed rows move without remounting, or when the typography node is missing at registration. Also supply indices if React custom typography does not attach its ref to a DOM element (including class components), or if a portal displays the content elsewhere.

For example, pass the logical row index when a virtualizer positions rows independently of DOM order.

```tsx
<AIMarkdownDocuments>
  {message.chunks.map((chunk, i) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} documentIndex={i} />
  ))}
</AIMarkdownDocuments>
```

React supports `<Activity>`. A hidden chunk leaves the document, giving up its footnote numbers, the shared footer and its smooth-stream turn. When shown, it returns to its page position. An admitted chunk with unchanged input resumes from its retained prefix and keeps its remaining drain time. A static edit made while a finished stream is hidden appears in full on return without calling `onSmoothDrained`. A queued chunk keeps waiting for its turn.

### `<AIMarkdownDocuments>` Props

| Prop                       | Type        | Default | Description                                                                                                                                                                                                                                                                                                         |
| -------------------------- | ----------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preserveOrphanReferences` | `boolean`   | `true`  | Controls orphan-reference protection for every chunk under this wrapper. Unconditionally overrides each chunk's `preserveOrphanReferences` prop. Does not gate cross-chunk coordination itself (that's gated by wrapper + `documentId`).                                                                            |
| `smoothTurnTaking`         | `boolean`   | `true`  | Wrapper-level switch for smooth-stream turn-taking: when `true`, `<AIMarkdownSmoothStream>` chunks sharing this `documentId` type one at a time in mount order. `false` lets every chunk pace independently. See [smooth streaming → turn-taking](../guides/smooth-streaming.md#multi-chunk-documents-turn-taking). |
| `children`                 | `ReactNode` | -       | The `<AIMarkdown>` instances to coordinate. Do not nest document wrappers: development throws; production logs an error and renders children using the outer wrapper.                                                                                                                                               |

### `useDocumentRegistry(documentId)`

The full signature is `useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean): Registry | null`. The second argument defaults to `true`; pass `false` when the identity was generated automatically rather than supplied for coordination.

Returns the provider-owned registry for the ID, or `null` outside `<AIMarkdownDocuments>`, for an empty/undefined ID, or when `documentIdExplicit` is false. The read-only `Registry` type is exported; the hook does not register a chunk or subscribe the component to registry changes.

For reactive reads, pair a registry subscription with cleanup through React's external-store API; see [Reactive registry reads](../guides/api/document-registry.md#subscribe-to-changes). Treat returned definitions and snapshots as borrowed data. Provider and renderer lifecycle owns registration and release; a consumer of this read hook must not mutate registry internals.

```tsx
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

function MyHelper({ documentId }: { documentId: string }) {
  const registry: Registry | null = useDocumentRegistry(documentId);
  // null when no <AIMarkdownDocuments> ancestor — treat as "run standalone".
}
```

## Rich components

Rich components replace the renderer of one HTML element through `customComponents`, for example `customComponents={{ table: MarkdownTable }}`. Import only the ones you need, together with their stylesheet.

| Element | Component           | What it adds                                                                                |
| ------- | ------------------- | ------------------------------------------------------------------------------------------- |
| `table` | `MarkdownTable`     | [Copy a table or download it as CSV](../guides/tables.md)                                   |
| `img`   | `MarkdownImage`     | [Loading and error states, fullscreen preview](../guides/images.md)                         |
| `pre`   | `MarkdownCodeBlock` | [Copy and highlight code](../guides/code-blocks.md), [draw diagrams](../guides/diagrams.md) |

Each has a factory for options, such as `createMarkdownTable`. In the `/components/code/independent` entry the factory requires `mermaidEngine`: a loader for the engine you choose, or `false` to show Mermaid fences as code. To register all three, see [Optional components](../guides/optional-components.md).

## Engine Plugins

The [`enginePlugins`](../guides/api/react-props.md#engineplugins) prop accepts only the objects exported from `@ai-markdown/react/plugins`: `highlight`, `definitionList`, `removeComments`, `smartypants` and `pangu`. All five are on by default. [Markdown features](../guides/markdown-features.md#selectable-engine-plugins) shows what each one does to a sample.

### Example: Selective Plugins

An array **replaces the whole selection**. This one keeps two plugins and turns the other three off:

```tsx
import AIMarkdown from '@ai-markdown/react';
import { highlight, smartypants } from '@ai-markdown/react/plugins';

const PLUGINS = [highlight, smartypants]; // module scope — stable reference

<AIMarkdown content={markdown} enginePlugins={PLUGINS} />;
```

To turn off a single plugin, filter the default set:

```tsx
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const PLUGINS = defaultEnginePlugins.filter((p) => p !== pangu);
```

- The order of the array has no effect. Duplicates are dropped, with a warning in development.
- Other remark or rehype plugins are ignored, with a warning in development: incremental parsing has to know every syntax it may cut. Use `contentPreprocessors` or `customComponents` to extend content.
- Plugin objects cannot be serialized. Store `plugin.name` (typed as `AIMarkdownEnginePluginName`) and map it back to the exported object when you load the configuration.

## Behavior Props

[`math`](../guides/api/react-props.md#math), [`blockMemo`](../guides/api/react-props.md#blockmemo), [`incrementalParse`](../guides/api/react-props.md#incrementalparse) and [`preserveOrphanReferences`](../guides/api/react-props.md#preserveorphanreferences) control how the renderer works. All default to `true`, and most applications leave them alone. Pass them directly, or keep them together with `defineBehaviors`:

```tsx
import AIMarkdown, { defineBehaviors } from '@ai-markdown/react';

const plain = defineBehaviors({ math: false });

<AIMarkdown content={markdown} {...plain} />;
```

`defineTheme` and `definePipeline` do the same for the [other props](../guides/configuration.md#configure-one-answer-or-share-a-setup).

<span id="reference-stability-and-the-cache"></span>
<span id="regex-escaping-for-------in-scheme-names"></span>
<span id="inspecting-the-default-schema"></span>
<span id="api-stability-of-urltransform-and-sanitizeschema"></span>
<span id="the-two-gate-model"></span>
<span id="allowing-a-custom-scheme"></span>
<span id="extendsanitizeschemadraft--schema--void"></span>

## Custom URL Schemes and Sanitization

A URL passes two checks: `sanitizeSchema` first, then `urlTransform`. By default `http`, `https`, `irc`, `ircs`, `mailto`, `xmpp` and relative URLs stay, within the limits the schema sets for each attribute. A private scheme such as `myapp:` needs both checks to allow it. [Links and HTML safety](../guides/url-sanitization.md) has the [complete example](../guides/url-sanitization.md#allowing-a-custom-scheme) and shows [where a URL was lost](../guides/url-sanitization.md#find-where-a-url-was-lost).

| Export                 | Signature                                                                         | Use it to                                                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extendSanitizeSchema` | `(modifier: (draft: SanitizeSchema) => SanitizeSchema \| void) => SanitizeSchema` | Change a deep copy of the default schema. The default also lets highlights, math and cross-chunk references through, so do not write one from scratch |
| `defaultUrlTransform`  | `UrlTransform`: `(url, key, node) => string \| null \| undefined`                 | Fall back to the default rules in your own `urlTransform`                                                                                             |

Keep both values at module scope, or memoize them. A new `urlTransform` function on every render discards the block cache.

## Hooks

<span id="the-five-narrow-hooks"></span>
<span id="useaimarkdown--the-aggregate"></span>
<span id="useaimarkdownmetadatatmetadata"></span>
<span id="usestablevaluetvalue-t"></span>
<span id="usestablerecordrecord-table"></span>

Components rendered inside `<AIMarkdown>` can read its theme, streaming state, document, behaviors and metadata. [Choose a hook by the state you need](../guides/api/react-hooks.md#choose-a-hook).

## Additive Providers

<span id="group-key-registry"></span>

`AIMarkdownBehaviorsProvider` and `AIMarkdownStateProvider` carry a wrapper's own options to its components. Place them outside `<AIMarkdown>`; see [additive providers](../guides/api/react-hooks.md#additive-providers).

<span id="injected-css-custom-properties"></span>
<span id="customization-tokens"></span>
<span id="custom-typography-component"></span>
<span id="extra-styles-wrapper"></span>

## Typography and Styling

Change the look in the smallest place that works:

| To change                                    | Use                                                                                                                                             | Guide                                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Sizes, spacing, fonts and colors             | CSS variables such as `--aimd-color-anchor` in your own stylesheet                                                                              | [CSS design tokens](../guides/design-tokens.md)                               |
| The root element                             | The `Typography` prop. The component receives `children`, `ref`, `fontSize`, `variant`, `colorScheme` and `style` (`AIMarkdownTypographyProps`) | [Custom typography](../guides/custom-typography.md)                           |
| A CSS scope or a provider around the content | The `ExtraStyles` prop. The component receives `children` (`AIMarkdownExtraStylesProps`)                                                        | [The `ExtraStyles` slot](../guides/custom-typography.md#the-extrastyles-slot) |

### Built-in Default Typography

`DefaultTypography` renders one `<div>` around the content. The attributes follow the `variant` and `colorScheme` props, and the variable follows `fontSize`:

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="width: 100%; font-size: 0.9375rem; --aimd-font-size-root: 0.9375rem"
>
  <!-- markdown content -->
</div>
```

The rules for this markup are in `@ai-markdown/styles/markdown.css`.

<span id="typescript-generics"></span>
<span id="content-preprocessors"></span>
<span id="metadata"></span>

## Custom Components

Three props connect the content to your application:

| Prop                                                                        | What it does                                                                                                | Guide                                                                                     |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`customComponents`](../guides/api/react-props.md#customcomponents)         | Replaces an HTML element, such as `a` or `img`, with your component                                         | [Custom components](../guides/custom-components.md)                                       |
| [`metadata`](../guides/api/react-props.md#metadata)                         | Gives those components a message ID, a callback or other data. `<AIMarkdown<ChatMetadata>>` checks its type | [Message data](../guides/metadata-context.md) · [Types](../guides/typescript-generics.md) |
| [`contentPreprocessors`](../guides/api/react-props.md#contentpreprocessors) | Changes the text before it is parsed                                                                        | [Change text before parsing](../guides/content-preprocessors.md)                          |

## Package family

| Package                                                                                        | Role                                                                                                                                   | Version policy                                            |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | Framework-independent sessions, block planning, contributions and smooth coordination                                                  | Release train; exact engine dependency                    |
| [`@ai-markdown/react`](react.md)                                                               | The React renderer — `<AIMarkdown>`, `<AIMarkdownSmoothStream>`, `<AIMarkdownDocuments>`, hooks, providers                             | Release train                                             |
| [`@ai-markdown/vue`](vue.md)                                                                   | Vue 3.5 renderer — components, scoped slots, SSR/hydration and smooth composables                                                      | Release train; exact core and engine dependencies         |
| [`@ai-markdown/react-mantine`](react-mantine.md)                                               | Mantine UI bindings — themed typography, code-highlight tabs, Mermaid, color-scheme wiring                                             | Release train; same-version React peer                    |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | Framework-agnostic engine — incremental parsing, LaTeX preprocessing, plugin pipeline, cross-chunk registry                            | Release train; pinned exactly by shared core and adapters |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | Framework-independent stylesheets — design tokens, default typography, rich-component look; installed by applications that import them | Release train                                             |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | rehype plugin that renders math with the application's KaTeX installation                                                              | Independent semver                                        |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | remark plugin for `==mark==` highlight syntax                                                                                          | Independent semver                                        |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | Shared language detection for unlabelled code blocks and mapping of fence languages to Shiki or highlight.js names, used by core       | Independent semver                                        |

## Compatibility

| Item           | Requirement                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React          | ^19.0.0 (`react`, `react-dom` peer dependencies)                                                                                                                                                 |
| KaTeX          | `^0.16`, `^0.17`, `^0.18.2` or `^0.19` (required)                                                                                                                                                |
| Node           | `>=22.12.0` (`engines.node`)                                                                                                                                                                     |
| Module formats | ESM and CJS, TypeScript types for both, `sideEffects` declared                                                                                                                                   |
| Runtimes       | Browser, Node, edge/workers; server rendering via `renderToString`, and the bundle keeps its `"use client"` directive for React Server Components apps — see [React SSR](../guides/react-ssr.md) |
| Bundling       | ESM/CJS artifacts and declared side effects; selecting fewer plugins disables their pipeline behavior, but does not guarantee their dependencies disappear from the bundle                       |

## Architecture Overview

From outside to inside, `<AIMarkdown>` renders:

1. Two internal providers for its five contexts: metadata, document, state, theme and behaviors.
2. `Typography`, the root element.
3. `ExtraStyles`, if you pass one.
4. The parsed content.

Each context notifies only its own subscribers, so a change of `streaming` does not re-render a component that reads only the theme.

## Exported API

Everything in this list comes from `@ai-markdown/react` unless a heading names another path. For the rich component entries, see [the nine import paths](#the-nine-import-paths).

### Default Export

- `AIMarkdown` -- the main component (memoized); also available as a named export

### Components

- `DefaultTypography` renders the default shell from `fontSize`, `variant` and `colorScheme`. It attaches the typography `ref` to its root element for document ordering.
- `AIMarkdownDocuments` -- optional outer wrapper enabling cross-chunk coordination
- `AIMarkdownStreamingCursor` -- built-in inline cursor for the `streamingCursor` slot
- `CURSOR_ENTRY_ATTRIBUTE` -- the `data-aimd-cursor` attribute name; its values are the `CursorEntry` type
- `AIMarkdownSmoothStream` -- `<AIMarkdown>` plus typewriter pacing (`smooth*` props); chunks sharing a `documentId` under `<AIMarkdownDocuments>` reveal turn-by-turn (one typewriter, one cursor); see [smooth streaming](../guides/smooth-streaming.md)

### Providers

- `AIMarkdownBehaviorsProvider` -- additive transport for wrapper/app behavior groups (stack outside `<AIMarkdown>`)
- `AIMarkdownStateProvider` -- additive transport for extension lifecycle-state groups

### Hooks

- `useAIMarkdownState()`, `useAIMarkdownTheme()`, `useAIMarkdownDocument()`, `useAIMarkdownBehaviors()`, `useAIMarkdownMetadata<T>()` -- the five narrow hooks
- `useAIMarkdown()` -- the aggregate (subscribes to all five contexts)
- `useDocumentRegistry()` -- access to the cross-chunk document registry
- `useSmoothStream()` -- typewriter pacing as a hook; returns a props-shaped `{ content, streaming, flush }` that spreads into any wrapper
- `useDocumentSmoothStream()` -- `useSmoothStream` plus document turn-taking (`waiting` reserves an empty slot before input): pass a `documentId` and, under `<AIMarkdownDocuments>`, chunks reveal in mount order (one typewriter, one cursor); degrades to plain `useSmoothStream` without one
- `useStableValue()` -- keeps a value's reference stable
- `useStableRecord()` -- the stability firewall, for wrapper authors

### Factories

- `defineTheme`, `defineBehaviors`, `definePipeline` -- frozen, typed, reference-stable flat prop fragments (identity + types + `Object.freeze`, zero logic)
- `createRemendPreprocessor()` -- opt-in streaming tail-repair factory for `contentPreprocessors` (effect enabled by including it in the preprocessor array)
- `createSmoothStreamController()` -- the framework-free pacing core beneath `useSmoothStream` (no React/DOM dependency); accepts advanced numeric overrides on top of the pacing presets
- `SMOOTH_STREAM_PACING_PRESETS` -- the frozen parameter bundles behind the three `smoothPacing` presets

### Constants and Helpers

- `defaultUrlTransform` -- the library's built-in URL-allowlist transform; compose with this when supplying a custom `urlTransform`
- `extendSanitizeSchema((draft) => Schema | void)` -- mutate-and-return factory that produces a sanitize schema from a deep clone of the library default; preserves cross-chunk and KaTeX invariants
- `AIMarkdownStabilityPolicy` -- policy enum for `useStableRecord` tables (`DEEP_EQUAL` / `WARN_ONLY` / `PASS_THROUGH`)

### `@ai-markdown/react/plugins` (subpath)

- `highlight`, `definitionList`, `smartypants`, `pangu`, `removeComments` -- the sealed engine plugin singletons
- `defaultEnginePlugins` -- all five, the shipped default selection

### Types

- `AIMarkdownProps`
- `AIMarkdownDocumentsProps`
- `AIMarkdownCustomComponents`
- `AIMarkdownMetadata`
- `AIMarkdownEnginePlugin`, `AIMarkdownEnginePluginName` -- sealed plugin type + its name union (the serialization escape hatch)
- `AIMarkdownTypographyProps`
- `AIMarkdownTypographyComponent`
- `AIMarkdownExtraStylesProps`
- `AIMarkdownExtraStylesComponent`
- `AIMarkdownVariant`
- `AIMarkdownColorScheme`
- `AIMDContentPreprocessor`, `RemendPreprocessorOptions`
- `AIMarkdownThemeProps`, `AIMarkdownBehaviorProps`, `AIMarkdownPipelineProps` -- the `define*` factory input types
- `AIMarkdownStabilityTable` -- table type for `useStableRecord`
- Context payload types: `AIMarkdownDocumentInfo`, `AIMarkdownThemeInfo`, `AIMarkdownStateCore`, `AIMarkdownBehaviorsCore`, `AIMarkdownStateGroups`, `AIMarkdownBehaviorGroups`, `AIMarkdownExtensionGroups`, `AIMarkdownAggregate`
- Streaming cursor types: `AIMarkdownStreamingCursorProps`, `AIMarkdownStreamingIndicatorProps`, `AIMarkdownStreamingIndicatorComponent`
- Smooth streaming types: `AIMarkdownSmoothStreamProps`, `SmoothStreamController`, `SmoothStreamOptions`, `SmoothStreamPacing`, `SmoothStreamPacingParams`, `UseSmoothStreamOptions`, `UseSmoothStreamResult`, `UseDocumentSmoothStreamOptions`
- `AIMarkdownAccessibilityLabels`, `CursorEntry`, `IncrementalParseMode` -- value types of `accessibilityLabels`, `data-aimd-cursor` and `incrementalParse`
- `UrlTransform`, `SanitizeSchema` -- prop-type aliases for the URL handling props (track upstream `react-markdown` / `rehype-sanitize` shapes)
- Cross-chunk registry types: `Registry`, `ChunkData`, `FootnoteDef`, `LinkDef`, `RefRecord`, `RefKind`

<span id="documentation"></span>

## Integration checks and implementation boundaries

Check the plain renderer with its CSS first. Then add one thing at a time: tokens, `customComponents`, metadata, and last a schema or URL policy. A missing style is then easy to tell from a parsing or sanitizing result.

- **Streaming.** Keep component keys stable and end `streaming` on success, cancellation and failure. A finished block can still re-render through its own state, context or store subscriptions.
- **Coordination.** Test a definition that arrives late and a chunk that remounts. The server and the first hydrated frame resolve only local definitions; shared ones follow once effects have run. An auto-generated id never joins a shared document.
- **URL policy.** A reference resolved across chunks follows the policy of the chunk that shows it. The registry returns raw URLs, so apply your policy before rendering them in a sidebar of your own.

For measurements, see [verification](../guides/verification.md) and [Performance](../guides/rendering-and-performance.md). To build on the adapter, see [React integrations](../guides/extending-via-subpackage.md) and the [architecture](../guides/architecture.md). The public inputs are resolved in [`src/index.tsx`](../../../../packages/react/src/index.tsx); rendering lives in [`MarkdownContent`](../../../../packages/react/src/components/MarkdownContent.tsx).

## License

MIT
