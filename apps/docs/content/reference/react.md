# @ai-markdown/react

React components, hooks and types for rendering streaming Markdown.

- **Streaming** - reuses finished blocks and reparses only the tail when possible.
- **Built in** - GFM, math, emoji, line breaks and sanitized HTML.
- **Optional components** - highlighted code, diagrams, tables and images from separate import paths.
- **Customizable** - elements, styles, safety rules and text preprocessing.

<span id="peer-dependencies"></span>
<span id="css-dependencies"></span>

## Installation

Requires React 19 and React DOM 19.

```bash
pnpm add @ai-markdown/react @ai-markdown/styles katex
```

- `core` and `engine` are installed automatically at the same version.
- `@ai-markdown/styles` is optional. Use the same version as this package.
- For `components` or `components/code`, run `pnpm add mermaid@^12.4.1`.

<span id="quick-start"></span>
<span id="features"></span>
<span id="what-the-base-component-renders"></span>
<span id="streaming-example"></span>
<span id="streaming-support"></span>

## Usage

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export function Answer({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return <AIMarkdown content={content} streaming={isStreaming} />;
}
```

- Pass all text received so far as `content`, not only the latest piece.
- Set `streaming` to `false` on completion, errors and stop.
- No JavaScript entry loads CSS. The KaTeX stylesheet is needed only for math.

See [Streaming chat](../guides/chat.md?framework=react) for a complete example.

<span id="find-an-import"></span>
<span id="the-nine-import-paths"></span>
<span id="look-up-a-symbol"></span>
<span id="exported-api"></span>
<span id="default-export"></span>

## Import paths

| Import path                                      | Main exports                                                                                      | Mermaid                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `@ai-markdown/react`                             | `AIMarkdown`, `AIMarkdownSmoothStream`, `AIMarkdownDocuments`, hooks, providers, types            | Not imported                        |
| `@ai-markdown/react/plugins`                     | [Engine plugins](#engine-plugins)                                                                 | Not imported                        |
| `@ai-markdown/react/components`                  | `MarkdownCodeBlock`, `MarkdownImage`, `MarkdownTable` and their factories                         | Must be installed                   |
| `@ai-markdown/react/components/code`             | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `loadMermaid`, `preloadCodeAssets`                | Must be installed; loaded on demand |
| `@ai-markdown/react/components/code/plain`       | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `useCodeBlock`, `useCodeHighlight`                | Not imported                        |
| `@ai-markdown/react/components/code/independent` | `createMarkdownCodeBlock`, `createPeleLoader`, `createOndineLoader`, `preloadDiagramEngine`       | Only through your own loader        |
| `@ai-markdown/react/components/image`            | `MarkdownImage`, `createMarkdownImage`                                                            | Not imported                        |
| `@ai-markdown/react/components/table`            | `MarkdownTable`, `createMarkdownTable`                                                            | Not imported                        |
| `@ai-markdown/react/components/diagram`          | `useDiagram`, `DiagramViewport`, `createPeleLoader`, `createOndineLoader`, `preloadDiagramEngine` | Only through your own loader        |

`components`, `components/code` and `components/code/plain` also export `CodeLanguageFormat`, `resolveCodeHighlightLanguage` and `createPierreHighlightAdapter`. When using `components/code/independent`, import these helpers from `components/code/plain` to keep Mermaid out of the bundle.

<span id="props-api-reference"></span>
<span id="aimarkdownpropstmetadata"></span>

## Components

### `<AIMarkdown>`

The default export, also available by name. [React props](../guides/api/react-props.md) lists every prop with its type and default.

### `<AIMarkdownSmoothStream>`

Reveals text at an even pace. It accepts every `<AIMarkdown>` prop and four more:

| Name                 | Type                                     | Default      | Description                                                                                    |
| -------------------- | ---------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------- |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | Reveal pace. Can change during a stream                                                        |
| `onSmoothDrained`    | `() => void`                             | —            | Runs just before the last characters reach the DOM                                             |
| `smoothCoordination` | `boolean`                                | `true`       | Take turns with other smooth sections of the same document                                     |
| `smoothWaiting`      | `boolean`                                | `false`      | Reserves a place for an empty section. Clear it when input starts or an empty result completes |

```tsx
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';

<AIMarkdownSmoothStream
  content={content}
  streaming={isStreaming}
  streamingCursor={AIMarkdownStreamingCursor}
  onSmoothDrained={showActions}
/>;
```

- `onSmoothDrained` runs only when there was text left to reveal. To scroll or measure, use `requestAnimationFrame` inside the [completion callback](../guides/smooth-streaming.md#completion-callback).
- To [reveal sections in order](../guides/smooth-streaming.md#reveal-sections-in-order), mount them with empty `content` and the same `documentId` inside `<AIMarkdownDocuments>`. Keep the ID fixed while mounted.

### `<AIMarkdownStreamingCursor>`

Pass it to `streamingCursor`. Its only prop is `indicator`, a component that replaces the default dot. See [Streaming cursor](../guides/streaming-cursor.md).

<span id="cross-chunk-coordination"></span>
<span id="aimarkdowndocuments-props"></span>

### `<AIMarkdownDocuments>`

Shares footnotes and link definitions between sections with the same `documentId`:

```tsx
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';

<AIMarkdownDocuments>
  {message.chunks.map((chunk) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

| Name                       | Type        | Default | Description                                                                       |
| -------------------------- | ----------- | ------- | --------------------------------------------------------------------------------- |
| `children`                 | `ReactNode` | —       | The `<AIMarkdown>` instances to connect                                           |
| `preserveOrphanReferences` | `boolean`   | `true`  | Keep footnote definitions without a reference. Overrides the prop of each section |
| `smoothTurnTaking`         | `boolean`   | `true`  | Reveal smooth sections one after another. `false` lets each one run on its own    |

Do not nest this component. Development builds throw an error; production builds log it and use the outer one. See [Split rendering](../guides/documents-and-references.md).

<span id="chunks-that-mount-out-of-order-virtualized-lists"></span>

#### Section order

Footnotes follow DOM order by default. Smooth output follows mount order. Set `documentIndex` on every section to specify footnote order in these cases:

- A virtualized list positions rows independently of the DOM order.
- Rows with a `key` move without being mounted again.
- A portal shows the content elsewhere.
- A custom `Typography` component does not attach its `ref` to an element.

Hiding a section with `<Activity>` releases its footnote numbers and its place in the queue. When shown again, an active section resumes from its visible text if its input is unchanged. A queued section keeps waiting.

<span id="built-in-default-typography"></span>

### `DefaultTypography`

The default typography component. Its root element has these attributes, which follow `variant`, `colorScheme` and `fontSize`:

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

<span id="the-five-narrow-hooks"></span>
<span id="useaimarkdown--the-aggregate"></span>
<span id="useaimarkdownmetadatatmetadata"></span>
<span id="usestablevaluetvalue-t"></span>
<span id="usestablerecordrecord-table"></span>
<span id="hooks-1"></span>

## Hooks

| Hook                               | Returns                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `useAIMarkdownState()`             | `streaming` and extension state groups                                                   |
| `useAIMarkdownTheme()`             | `fontSize`, `variant`, `colorScheme`                                                     |
| `useAIMarkdownDocument()`          | `documentId`, `documentIdExplicit`, `clobberPrefix`, `scope`                             |
| `useAIMarkdownBehaviors()`         | `math`, `blockMemo`, `incrementalParse`, `preserveOrphanReferences` and extension groups |
| `useAIMarkdownMetadata<T>()`       | The `metadata` prop, or `undefined`                                                      |
| `useAIMarkdown()`                  | All five values. Updates when any of them changes                                        |
| `useDocumentRegistry(id)`          | The [shared references](../guides/api/document-registry.md) of a document, or `null`     |
| `useSmoothStream(options)`         | `content`, `streaming` and `flush` for [smooth output](../guides/smooth-streaming.md)    |
| `useDocumentSmoothStream(options)` | The same, taking turns within a document                                                 |
| `useStableValue(value)`            | The previous value while the new one is equal                                            |
| `useStableRecord(record, table)`   | A record stabilized by one policy per key                                                |

The first six work only in components rendered inside `<AIMarkdown>`. See [React hooks](../guides/api/react-hooks.md) for options and examples.

### `useDocumentRegistry(documentId)`

```ts
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

export function useSources(documentId: string): Registry | null {
  return useDocumentRegistry(documentId);
}
```

- **Signature** - `useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean)`. The second argument defaults to `true`.
- **`null`** - outside `<AIMarkdownDocuments>`, for an empty ID, or when `documentIdExplicit` is `false`.
- **Read only** - the hook does not subscribe to changes. See [Subscribe to updates](../guides/api/document-registry.md#subscribe-to-changes).

<span id="group-key-registry"></span>
<span id="providers"></span>

## Additive providers

`AIMarkdownBehaviorsProvider` and `AIMarkdownStateProvider` pass the options of a wrapper to its components. Place them around `<AIMarkdown>`. See [Additive providers](../guides/api/react-hooks.md#additive-providers).

<span id="factories"></span>
<span id="constants-and-helpers"></span>

## Functions and constants

| Export                                             | Description                                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `defineTheme`, `defineBehaviors`, `definePipeline` | Typed, frozen groups of props to share between components. See [Configuration](../guides/configuration.md) |
| `createRemendPreprocessor(options?)`               | Repairs [incomplete Markdown](../guides/incomplete-markdown.md). Remove it when streaming ends             |
| `extendSanitizeSchema(modifier)`                   | Changes a copy of the default [sanitize schema](../guides/url-sanitization.md)                             |
| `defaultUrlTransform(url, key, node)`              | The default URL rule, to call from your own `urlTransform`                                                 |
| `createSmoothStreamController(options?)`           | The pacing controller behind the hooks, without React                                                      |
| `SMOOTH_STREAM_PACING_PRESETS`                     | Values of the three pacing presets                                                                         |
| `AIMarkdownStabilityPolicy`                        | `DEEP_EQUAL`, `WARN_ONLY` and `PASS_THROUGH`, for `useStableRecord`                                        |
| `CURSOR_ENTRY_ATTRIBUTE`                           | The attribute name [`data-aimd-cursor`](../guides/streaming-cursor.md)                                     |

<span id="example-selective-plugins"></span>
<span id="ai-markdownreactplugins-subpath"></span>

## Engine plugins

`highlight`, `definitionList`, `removeComments`, `smartypants` and `pangu` are all on by default. A list passed to `enginePlugins` replaces the whole selection:

```tsx
import AIMarkdown from '@ai-markdown/react';
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

// Define the list once, at module level.
const PLUGINS = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

<AIMarkdown content={markdown} enginePlugins={PLUGINS} />;
```

- The order of the list has no effect.
- Other remark and rehype plugins are ignored, with a warning in development.
- To store a selection, save `plugin.name` and map it back to the exported plugin.

See [Markdown and math](../guides/markdown-features.md#selectable-engine-plugins) for the effect of each plugin.

<span id="rich-components"></span>

## Optional components

Register a component in `customComponents`, for example `customComponents={{ table: MarkdownTable }}`:

| Element | Component           | Features                                                                                    |
| ------- | ------------------- | ------------------------------------------------------------------------------------------- |
| `pre`   | `MarkdownCodeBlock` | [Copy and highlight code](../guides/code-blocks.md), [draw diagrams](../guides/diagrams.md) |
| `img`   | `MarkdownImage`     | [Loading states and fullscreen preview](../guides/images.md)                                |
| `table` | `MarkdownTable`     | [Copy and CSV download](../guides/tables.md)                                                |

Each has a factory for options, such as `createMarkdownTable`. See [Optional components](../guides/optional-components.md).

<span id="behavior-props"></span>
<span id="reference-stability-and-the-cache"></span>
<span id="regex-escaping-for-------in-scheme-names"></span>
<span id="inspecting-the-default-schema"></span>
<span id="api-stability-of-urltransform-and-sanitizeschema"></span>
<span id="the-two-gate-model"></span>
<span id="allowing-a-custom-scheme"></span>
<span id="extendsanitizeschemadraft--schema--void"></span>
<span id="custom-url-schemes-and-sanitization"></span>
<span id="injected-css-custom-properties"></span>
<span id="customization-tokens"></span>
<span id="custom-typography-component"></span>
<span id="extra-styles-wrapper"></span>
<span id="typography-and-styling"></span>
<span id="content-preprocessors"></span>
<span id="metadata"></span>
<span id="custom-components"></span>

## Customization

| To change                           | Use                                                                 | Guide                                                          |
| ----------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------- |
| Elements such as links and headings | `customComponents`                                                  | [Custom components](../guides/custom-components.md)            |
| Data for those components           | `metadata`                                                          | [Metadata](../guides/metadata-context.md)                      |
| Text before parsing                 | `contentPreprocessors`                                              | [Content preprocessing](../guides/content-preprocessors.md)    |
| Sizes, spacing, fonts and colors    | CSS variables                                                       | [Design tokens](../guides/design-tokens.md)                    |
| The root element                    | `Typography`, `ExtraStyles`                                         | [Styling](../guides/custom-typography.md)                      |
| Allowed HTML and URLs               | `sanitizeSchema`, then `urlTransform`                               | [Links and HTML safety](../guides/url-sanitization.md)         |
| Rendering behavior                  | `math`, `blockMemo`, `incrementalParse`, `preserveOrphanReferences` | [React props](../guides/api/react-props.md#rendering-strategy) |

<span id="typescript-generics"></span>

## Types

See [React types](../guides/typescript-generics.md) for typed metadata, component maps and generic wrappers.

| Used for            | Types                                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Props               | `AIMarkdownProps`, `AIMarkdownSmoothStreamProps`, `AIMarkdownDocumentsProps`, `AIMarkdownMetadata`, `AIMarkdownCustomComponents`, `AIMarkdownAccessibilityLabels`, `IncrementalParseMode`                                              |
| Styling             | `AIMarkdownTypographyProps`, `AIMarkdownTypographyComponent`, `AIMarkdownExtraStylesProps`, `AIMarkdownExtraStylesComponent`, `AIMarkdownVariant`, `AIMarkdownColorScheme`                                                             |
| Parsing and safety  | `AIMDContentPreprocessor`, `RemendPreprocessorOptions`, `AIMarkdownEnginePlugin`, `AIMarkdownEnginePluginName`, `SanitizeSchema`, `UrlTransform`                                                                                       |
| `define*` functions | `AIMarkdownThemeProps`, `AIMarkdownBehaviorProps`, `AIMarkdownPipelineProps`                                                                                                                                                           |
| Hooks               | `AIMarkdownAggregate`, `AIMarkdownDocumentInfo`, `AIMarkdownThemeInfo`, `AIMarkdownStateCore`, `AIMarkdownBehaviorsCore`, `AIMarkdownStateGroups`, `AIMarkdownBehaviorGroups`, `AIMarkdownExtensionGroups`, `AIMarkdownStabilityTable` |
| Streaming cursor    | `AIMarkdownStreamingCursorProps`, `AIMarkdownStreamingIndicatorProps`, `AIMarkdownStreamingIndicatorComponent`, `CursorEntry`                                                                                                          |
| Smooth output       | `SmoothStreamPacing`, `SmoothStreamPacingParams`, `SmoothStreamOptions`, `SmoothStreamController`, `UseSmoothStreamOptions`, `UseSmoothStreamResult`, `UseDocumentSmoothStreamOptions`                                                 |
| Shared references   | `Registry`, `ChunkData`, `FootnoteDef`, `LinkDef`, `RefRecord`, `RefKind`                                                                                                                                                              |

<span id="architecture-overview"></span>
<span id="documentation"></span>
<span id="integration-checks-and-implementation-boundaries"></span>
<span id="license"></span>

## Compatibility

| Item         | Requirement                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| React        | `^19.0.0` for `react` and `react-dom`                                                                                   |
| KaTeX        | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0`, required                                                              |
| Mermaid      | `^12.4.1`, optional                                                                                                     |
| Node         | `>=22.12.0`                                                                                                             |
| Formats      | ESM and CommonJS, with TypeScript types                                                                                 |
| Environments | Browsers, Node and edge runtimes. The bundle keeps `"use client"` for [React Server Components](../guides/react-ssr.md) |
| License      | MIT                                                                                                                     |

For code written before 3.0.0, see [Migration](../guides/framework-transition.md) and [Upgrading from 1.x](../guides/migrating-to-v2.md).

<span id="package-family"></span>

## Related packages

See [Packages](../guides/getting-started.md) for the other packages.
