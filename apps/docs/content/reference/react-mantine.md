# @ai-markdown/react-mantine

Mantine typography, code blocks and diagrams for the [React package](react.md).

- **Typography** - fonts, line height and colors follow the Mantine theme.
- **Code blocks** - highlighting, copy, expand and collapse, and formatted JSON.
- **Diagrams** - Mermaid diagrams in light and dark colors.
- **Same props** - every prop of the React component, and `codeBlock`.

## Installation

Use Mantine 9 with compatible versions of React 19 and React DOM 19.

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  @mantine/core @mantine/hooks @mantine/code-highlight \
  highlight.js katex mermaid@^12.4.1
```

- Check the React requirements of your Mantine version. For example, Mantine 9.9.1 requires React and React DOM `^19.2.0`.
- Match `@mantine/hooks` and `@mantine/code-highlight` to your `@mantine/core` version. Match `@ai-markdown/react-mantine` to `@ai-markdown/react`.
- For [tables and images](#custom-components) or a [custom language renderer](../guides/code-blocks.md?framework=mantine#custom-rendering-for-a-language), add `@ai-markdown/styles` at the same version as `@ai-markdown/react`.

### Peer dependencies

```json
{
  "react": "^19.0.0",
  "react-dom": "^19.0.0",
  "@ai-markdown/react": "3.13.4",
  "@mantine/core": "^9.0.0",
  "@mantine/code-highlight": "^9.0.0",
  "katex": "^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0",
  "highlight.js": "^11.11.2",
  "mermaid": "^12.4.1"
}
```

- **`highlight.js`** - optional, for Mantine's highlight.js adapter only.
- **`mermaid`** - install it for the default or `components` entry. Without it, some bundlers fail at build time and Vite can fail at diagram load time. To omit the package, use an [independent entry](../guides/diagrams.md?framework=mantine#leave-mermaid-out).
- **`katex`** - required even without math in the content.

### CSS dependencies

Import the stylesheets once, in this order:

```tsx
import 'highlight.js/styles/github.css'; // Code colors, not needed with Shiki
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css'; // Only for math
```

The highlight.js theme comes first so that Mantine controls the background and spacing. `github.css` is a light theme. For dark mode, see [Light and dark themes](../guides/code-blocks.md?framework=mantine#light-and-dark-themes).

<span id="quick-start"></span>
<span id="streaming-example"></span>

## Usage

```tsx
'use client';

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

Place both providers once near the root of the application. If the app already uses `MantineProvider`, add only `CodeHighlightAdapterProvider` inside it.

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
<span id="props-api-reference"></span>

## Props

`MantineAIMarkdown` accepts all [React props](../guides/api/react-props.md). These are added or have another default:

| Prop               | Type                                     | Default                           | Description                                           |
| ------------------ | ---------------------------------------- | --------------------------------- | ----------------------------------------------------- |
| `codeBlock`        | `OptionalInput<MantineCodeBlockOptions>` | See [options](#codeblock-options) | Options of the code block and its diagrams            |
| `colorScheme`      | `AIMarkdownColorScheme`                  | From `MantineProvider`            | Color scheme                                          |
| `Typography`       | `AIMarkdownTypographyComponent`          | `MantineAIMarkdownTypography`     | Typography component around the content               |
| `ExtraStyles`      | `AIMarkdownExtraStylesComponent`         | `MantineAIMDefaultExtraStyles`    | Another wrapper inside `Typography`                   |
| `customComponents` | `AIMarkdownCustomComponents`             | `{ pre: MarkdownCodeBlock }`      | Merged with the default. Your entries take precedence |

<span id="codeblock-optionalinputmantinecodeblockoptions"></span>

### `codeBlock` options

For the code block:

| Field                       | Type                                   | Default                             | Description                                                                                   |
| --------------------------- | -------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `defaultExpanded`           | `boolean`                              | `true`                              | `false` collapses every block                                                                 |
| `autoDetectUnknownLanguage` | `boolean`                              | `true`                              | [Detect the language](../guides/code-blocks.md#language-auto-detection) of unlabelled blocks  |
| `languageFormat`            | `CodeLanguageResolver`                 | `MantineLanguageFormat.HighlightJs` | [Language names](../guides/code-blocks.md#highlighter-language-names) of your Mantine adapter |
| `highlighter`               | `CodeHighlightAdapter`                 | `undefined`                         | A [shared highlighter](../guides/code-blocks.md#highlighters) instead of the Mantine adapter  |
| `formatJson`                | `boolean`                              | `true`                              | Indent valid JSON                                                                             |
| `expandNestedJson`          | `boolean`                              | `true`                              | Also expand strings that contain JSON                                                         |
| `highlightIntervalMs`       | `number`                               | `50`                                | Interval for displaying appended code while streaming                                         |
| `labels`                    | `LabelsOption<MantineCodeBlockLabels>` | English                             | [Text](../guides/interface-text.md?framework=mantine) of the code block                       |

For the [diagrams](../guides/diagrams.md?framework=mantine) in it:

| Field               | Type                                 | Default     | Description                                                                                          |
| ------------------- | ------------------------------------ | ----------- | ---------------------------------------------------------------------------------------------------- |
| `mermaidEngine`     | `DiagramEngineLoader \| false`       | Mermaid     | [Diagram engine](../guides/diagrams.md?framework=mantine#choose-an-engine). `false` shows the source |
| `mermaidFallback`   | `boolean`                            | `true`      | Let Mermaid draw types that the chosen engine does not support                                       |
| `mermaidTheme`      | `MermaidTheme`                       | `undefined` | [Theme](../guides/diagrams.md?framework=mantine#theme-and-look), or `{ light, dark }`                |
| `mermaidLook`       | `MermaidLook`                        | `undefined` | `classic`, `handDrawn` or `neo`                                                                      |
| `mermaidIntervalMs` | `number`                             | `300`       | Interval for drawing appended source while streaming                                                 |
| `mermaidLabels`     | `LabelsOption<MantineMermaidLabels>` | English     | Text of the diagram                                                                                  |

- **Collapsed blocks** - at most 320 pixels high, with a button that expands them. Short blocks get the button too.
- **JSON** - numbers, duplicate keys and order are kept.
- **Intervals** - `0` attempts every update. Replacing the source or ending the stream bypasses the interval. Invalid values use the defaults.
- **Independent entries** - the factories require `mermaidEngine` and ignore `mermaidFallback`.
- **`highlighter`** - turns `languageFormat` off.

How the values are combined:

- Omit `codeBlock` or pass `undefined` to inherit the group from an outer `AIMarkdownBehaviorsProvider`.
- A `codeBlock` object replaces the entire group. Missing or `undefined` fields use the defaults, so `{}` resets the group to its defaults.
- Each option set in `createMantineAIMarkdown` takes precedence over the corresponding field in the selected group.

<span id="example-collapsed-code-blocks"></span>

### Shared options

```tsx
import MantineAIMarkdown, { defineMantineBehaviors } from '@ai-markdown/react-mantine';

const BEHAVIORS = defineMantineBehaviors({
  codeBlock: { defaultExpanded: false, expandNestedJson: false },
});

<MantineAIMarkdown content={markdown} {...BEHAVIORS} />;
```

Ordinary code blocks copy the original source, even for formatted JSON. In the diagram source view, the copy button trims leading and trailing whitespace by default.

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
| `useMantineAIMarkdownMetadata<T>()`                                                              | The `metadata` prop, typed for wrapper components                               |
| `defineMantineBehaviors(values)`                                                                 | A typed, frozen group of behavior props with `codeBlock`                        |
| `preloadMantineCodeAssets(load?)`                                                                | Loads Mermaid, or the given engine, in advance                                  |
| `MantineAIMarkdownTypography`                                                                    | Mantine's `<Typography>` with the resolved font size. The default `Typography`  |
| `MantineAIMDefaultExtraStyles`                                                                   | Scopes the spacing and heading styles of the package. The default `ExtraStyles` |
| `MantineLanguageFormat`                                                                          | `HighlightJs` (`'highlight-js'`), `Shiki` (`'shiki'`), `Pierre` (`'pierre'`)    |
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

## Typography and styling

Pass `Typography` or `ExtraStyles` to replace the defaults. A custom `Typography` component must attach the `ref` it receives and apply `style`. See [Styling](../guides/custom-typography.md).

### Color scheme integration

Without `colorScheme`, the component follows `MantineProvider`. Under `auto` it uses the system setting in the browser and `light` on the server. Diagrams use the same scheme.

## Custom components

Tables and images can be [registered](../guides/optional-components.md) too. They use the React components. [Match the version](../guides/troubleshooting.md#the-build-cannot-find-ai-markdownstyles) of `@ai-markdown/styles` to `@ai-markdown/react`.

```bash
pnpm add @ai-markdown/styles
```

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/image.css';
import '@ai-markdown/styles/components/table.css';

const components = { img: MarkdownImage, table: MarkdownTable };

<MantineAIMarkdown content={markdown} customComponents={components} />;
```

An entry for `pre` replaces the whole Mantine code block. To change one language only, see [Custom rendering for a language](../guides/code-blocks.md?framework=mantine#custom-rendering-for-a-language).

## Smooth streaming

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

See [Packages](../guides/getting-started.md) for the other packages.
