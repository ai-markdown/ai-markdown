# @ai-markdown/react-mantine

Mantine typography, code blocks and diagrams for the [React package](react.md).

- **Typography** - fonts, line height and colors follow the Mantine theme.
- **Code blocks** - highlighting, copy, expand and collapse, and formatted JSON.
- **Diagrams** - Mermaid diagrams in light and dark colors.
- **Same props** - every prop of the React component, and `codeBlock`.

## Installation

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 mermaid@^12.4.1 katex
```

### Peer Dependencies

```json
{
  "react": "^19.0.0",
  "react-dom": "^19.0.0",
  "@ai-markdown/react": "3.13.2",
  "@mantine/core": "^9.0.0",
  "@mantine/code-highlight": "^9.0.0",
  "katex": "^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0",
  "highlight.js": "^11.11.2",
  "mermaid": "^12.4.1"
}
```

- **`highlight.js`** - optional, for Mantine's highlight.js adapter only.
- **`mermaid`** - optional if you import only the two independent paths.
- **`katex`** - required even without math in the content.

### CSS Dependencies

Import the stylesheets once, in this order:

```tsx
import 'highlight.js/styles/github.css'; // Code colors, not needed with Shiki
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css'; // Only for math
```

The highlight.js theme comes first so that Mantine controls the background and spacing. `github.css` is a light theme; add a dark one for dark mode.

<span id="quick-start"></span>
<span id="streaming-example"></span>

## Usage

```tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const highlightJsAdapter = createHighlightJsAdapter(hljs);

export function Answer({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={highlightJsAdapter}>
        <MantineAIMarkdown content={content} streaming={isStreaming} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

Place both providers once near the root of the application. Without a highlighter adapter, code has no colors.

## Import paths

| Import path                                              | Main exports                                                                | Mermaid                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------- |
| `@ai-markdown/react-mantine`                             | `MantineAIMarkdown` (default), typography, hooks, option types and defaults | Must be installed            |
| `@ai-markdown/react-mantine/styles.css`                  | Styles of the typography, diagrams, cursor and loading images               | Not imported                 |
| `@ai-markdown/react-mantine/components`                  | `MarkdownCodeBlock`, `MarkdownImage`, `MarkdownTable` and their factories   | Must be installed            |
| `@ai-markdown/react-mantine/independent`                 | `createMantineAIMarkdown`, `createMarkdownCodeBlock`, engine loaders        | Only through your own loader |
| `@ai-markdown/react-mantine/components/code/independent` | `createMarkdownCodeBlock`, engine loaders                                   | Only through your own loader |

The independent paths need a `mermaidEngine`. See [Leave Mermaid out](../guides/diagrams.md?framework=mantine#leave-mermaid-out).

<span id="mantineaimarkdownpropstmetadata"></span>
<span id="configuration"></span>

## Props API Reference

`MantineAIMarkdown` accepts all [React props](../guides/api/react-props.md). These are added or have another default:

| Prop               | Type                                     | Default                           | Description                                           |
| ------------------ | ---------------------------------------- | --------------------------------- | ----------------------------------------------------- |
| `codeBlock`        | `OptionalInput<MantineCodeBlockOptions>` | See [options](#codeblock-options) | Options of the code block and its diagrams            |
| `colorScheme`      | `AIMarkdownColorScheme`                  | From `MantineProvider`            | Color scheme                                          |
| `Typography`       | `AIMarkdownTypographyComponent`          | `MantineAIMarkdownTypography`     | Component around the content                          |
| `ExtraStyles`      | `AIMarkdownExtraStylesComponent`         | `MantineAIMDefaultExtraStyles`    | Another wrapper inside `Typography`                   |
| `customComponents` | `AIMarkdownCustomComponents`             | `{ pre: MarkdownCodeBlock }`      | Merged with the default. Your entries take precedence |

<span id="codeblock-optionalinputmantinecodeblockoptions"></span>

### `codeBlock` options

| Field                       | Type                                   | Default                             | Description                                                                                                                                 |
| --------------------------- | -------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `defaultExpanded`           | `boolean`                              | `true`                              | Show long blocks in full. `false` collapses them with an expand button                                                                      |
| `autoDetectUnknownLanguage` | `boolean`                              | `true`                              | [Detect the language](../guides/code-blocks.md#language-auto-detection) of unlabelled blocks                                                |
| `languageFormat`            | `CodeLanguageResolver`                 | `MantineLanguageFormat.HighlightJs` | [Language names](../guides/code-blocks.md#highlighter-language-names) of your Mantine adapter: `HighlightJs`, `Shiki` or a function         |
| `formatJson`                | `boolean`                              | `true`                              | Indent valid JSON. Numbers, duplicate keys and order are kept                                                                               |
| `expandNestedJson`          | `boolean`                              | `true`                              | Also expand strings that contain JSON objects or arrays                                                                                     |
| `highlightIntervalMs`       | `number`                               | `50`                                | Shortest time between two updates of streaming code. `0` updates every time                                                                 |
| `mermaidIntervalMs`         | `number`                               | `300`                               | Shortest time between two renders of a streaming diagram. `0` tries every update. The final source is not delayed                           |
| `highlighter`               | `CodeHighlightAdapter`                 | `undefined`                         | A [shared highlighter](../guides/code-blocks.md#highlighters) instead of the Mantine adapter. `languageFormat` then has no effect           |
| `mermaidEngine`             | `DiagramEngineLoader \| false`         | Mermaid                             | [Diagram engine](../guides/diagrams.md?framework=mantine#choose-an-engine). `false` shows the source. Required by the independent factories |
| `mermaidFallback`           | `boolean`                              | `true`                              | Let Mermaid draw types that the chosen engine does not support. No effect on independent entries                                            |
| `mermaidTheme`              | `MermaidTheme`                         | `undefined`                         | [Theme](../guides/diagrams.md#theme-and-look): `redux-color`, `redux`, `neo`, `base` or `{ light, dark }`                                   |
| `mermaidLook`               | `MermaidLook`                          | `undefined`                         | `classic`, `handDrawn` or `neo`                                                                                                             |
| `labels`                    | `LabelsOption<MantineCodeBlockLabels>` | English                             | [Text](../guides/interface-text.md?framework=mantine) of the code block, as an object or a function                                         |
| `mermaidLabels`             | `LabelsOption<MantineMermaidLabels>`   | English                             | Text of the diagram, in the same form                                                                                                       |

- Omitted and `undefined` fields use the defaults. No field accepts `null`.
- Invalid intervals use the defaults.
- A `codeBlock` prop replaces the group of an outer `AIMarkdownBehaviorsProvider` as a whole. Omit it or pass `null` to use the outer group.
- Options passed to `createMantineAIMarkdown` take precedence over both.

<span id="example-collapsed-code-blocks"></span>

### Shared options

```tsx
import MantineAIMarkdown, { defineMantineBehaviors } from '@ai-markdown/react-mantine';

const BEHAVIORS = defineMantineBehaviors({
  codeBlock: { defaultExpanded: false, expandNestedJson: false },
});

<MantineAIMarkdown content={markdown} {...BEHAVIORS} />;
```

The copy button always copies the original code, also for formatted JSON.

<span id="hooks"></span>
<span id="usemantinecodeblockoptions"></span>
<span id="usemantineaimarkdownmetadatatmetadata"></span>
<span id="exported-api"></span>
<span id="default-export"></span>
<span id="constants"></span>
<span id="enums"></span>
<span id="asset-helpers"></span>
<span id="hooks-1"></span>

## Hooks and exports

These exports come from the package root. Use the [React hooks](../guides/api/react-hooks.md) for everything else.

| Export                                                                                           | Description                                                                     |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `useMantineCodeBlockOptions()`                                                                   | The `codeBlock` options with defaults applied, for custom code components       |
| `useMantineAIMarkdownMetadata<T>()`                                                              | The `metadata` prop, typed for Mantine wrappers                                 |
| `defineMantineBehaviors(values)`                                                                 | A typed, frozen group of behavior props with `codeBlock`                        |
| `preloadMantineCodeAssets(load?)`                                                                | Loads Mermaid, or the given engine, in advance                                  |
| `MantineAIMarkdownTypography`                                                                    | Mantine's `<Typography>` with the resolved font size. The default `Typography`  |
| `MantineAIMDefaultExtraStyles`                                                                   | Scopes the spacing and heading styles of the package. The default `ExtraStyles` |
| `MantineLanguageFormat`                                                                          | `HighlightJs` (`'highlight-js'`) and `Shiki` (`'shiki'`)                        |
| `defaultMantineCodeBlockOptions`, `defaultMantineCodeBlockLabels`, `defaultMantineMermaidLabels` | Frozen default options and text                                                 |

```tsx
import { useAIMarkdownState } from '@ai-markdown/react';
import { useMantineCodeBlockOptions } from '@ai-markdown/react-mantine';

function CodeStatus() {
  const { streaming } = useAIMarkdownState();
  const { defaultExpanded } = useMantineCodeBlockOptions();
  return <span>{streaming ? 'Writing' : defaultExpanded ? 'Expanded' : 'Collapsed'}</span>;
}
```

### Factories

| Export                                                           | Import path                             | Description                                                                     |
| ---------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------- |
| `createMantineAIMarkdown(options)`                               | `independent`                           | Creates a renderer. `mermaidEngine` is required: a loader or `false`            |
| `createMarkdownCodeBlock(options)`                               | `components` and both independent paths | Creates a `pre` component. `mermaidEngine` is required on the independent paths |
| `createPeleLoader`, `createOndineLoader`, `preloadDiagramEngine` | Both independent paths                  | Load [another engine](../guides/diagrams.md?framework=mantine#choose-an-engine) |

### Types

| Used for                                                      | Types                                                                                                          |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Props                                                         | `MantineAIMarkdownProps`, `MantineAIMarkdownMetadata`, `MantineBehaviorProps`                                  |
| Code block                                                    | `MantineCodeBlockOptions`, `ResolvedMantineCodeBlockOptions`, `MantineCodeBlockLabels`, `MantineMermaidLabels` |
| Diagrams                                                      | `MermaidTheme`, `MermaidThemeName`, `MermaidThemeSide`, `MermaidLook`                                          |
| From `components` and the independent paths                   | `MantineMarkdownCodeBlockOptions`                                                                              |
| From the `components` and `components/code/independent` paths | `MarkdownCodeBlockProps`, `CodeRendererInput`                                                                  |
| From `components/code/independent`                            | `DiagramEngineLoader`                                                                                          |

<span id="mantineaimarkdowntypography"></span>
<span id="mantineaimdefaultextrastyles"></span>
<span id="components"></span>

## Typography and Styling

Pass `Typography` or `ExtraStyles` to replace the defaults. A custom `Typography` component must attach the `ref` it receives and apply `style`. See [Styling](../guides/custom-typography.md).

### Color Scheme Integration

Without `colorScheme`, the component follows `MantineProvider`. Under `auto` it uses the system setting in the browser and `light` on the server. Diagrams use the same scheme.

## Custom Components

Tables and images can be [registered](../guides/optional-components.md) too. Their styles come from `@ai-markdown/styles`, installed at the same version:

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownTable } from '@ai-markdown/react-mantine/components';
import '@ai-markdown/styles/components.css';

const components = { table: MarkdownTable };

<MantineAIMarkdown content={markdown} customComponents={components} />;
```

An entry for `pre` replaces the whole Mantine code block. To change one language only, see [Custom rendering for a language](../guides/code-blocks.md?framework=mantine#custom-rendering-for-a-language).

## Smooth Streaming

Combine `useSmoothStream` from the React package with the Mantine component:

```tsx
import { useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

function ChatMessage({ markdown, pending }: { markdown: string; pending: boolean }) {
  const smooth = useSmoothStream({ content: markdown, streaming: pending });
  return <MantineAIMarkdown {...smooth} />;
}
```

Under `AIMarkdownDocuments`, use `useDocumentSmoothStream` and pass the same `documentId` to the hook and the component. See [Smooth output](../guides/smooth-streaming.md).

<span id="cross-chunk-coordination"></span>

## Split rendering

Wrap the sections in `AIMarkdownDocuments` from the React package:

```tsx
import { AIMarkdownDocuments } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<AIMarkdownDocuments>
  {message.chunks.map((chunk) => (
    <MantineAIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

See [Split rendering](../guides/documents-and-references.md).

<span id="code-block-rendering"></span>
<span id="code-highlight-adapter"></span>
<span id="language-auto-detection"></span>
<span id="preloading-the-on-demand-assets"></span>
<span id="mermaid-diagrams"></span>
<span id="streaming-code-source-display-and-asynchronous-work"></span>

## Code blocks and diagrams

- [Code blocks](../guides/code-blocks.md?framework=mantine): options, highlighters and [behavior while streaming](../guides/code-blocks.md?framework=mantine#behavior-while-streaming)
- [Diagrams](../guides/diagrams.md?framework=mantine): themes, engines and errors

<span id="documentation"></span>
<span id="verify-an-application-setup"></span>
<span id="license"></span>

## Compatibility

| Item                 | Requirement                                                |
| -------------------- | ---------------------------------------------------------- |
| React                | `^19.0.0`                                                  |
| Mantine              | `^9.0.0` for `@mantine/core` and `@mantine/code-highlight` |
| `@ai-markdown/react` | The same version. Upgrade both together                    |
| KaTeX                | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0`, required |
| Mermaid              | `^12.4.1`. Optional with the independent paths only        |
| highlight.js         | `^11.11.2`, only for Mantine's highlight.js adapter        |
| Node                 | `>=22.12.0`                                                |
| Formats              | ESM and CommonJS, with TypeScript types                    |
| License              | MIT                                                        |

For code written for 1.x, see [Upgrading from 1.x](../guides/migrating-to-v2.md).

<span id="what-it-adds-to-the-react-adapter"></span>
<span id="package-family"></span>
<span id="architecture-overview"></span>
<span id="react-adapter"></span>

## Related packages

| Package                                                                                        | Description                                                        |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [`@ai-markdown/react`](react.md)                                                               | React renderer                                                     |
| [`@ai-markdown/vue`](vue.md)                                                                   | Vue renderer                                                       |
| [`@ai-markdown/react-mantine`](react-mantine.md)                                               | Mantine integration for the React renderer                         |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | Stylesheets for the default typography and the optional components |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | Framework-independent logic for adapters                           |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | Markdown parsing and syntax trees                                  |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | Math for a unified pipeline                                        |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | `==mark==` syntax for a unified pipeline                           |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | Language detection and language names for highlighters             |
