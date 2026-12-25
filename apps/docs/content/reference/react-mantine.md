# Mantine reference

`@ai-markdown/react-mantine` adds Mantine presentation to the React renderer: theme-aware typography, expandable highlighted code, source-preserving JSON formatting, and Mermaid diagrams. Its `MantineAIMarkdown` wrapper accepts the React adapter's props and adds one `codeBlock` behavior group.

Parsing, URL policy, metadata, and cross-chunk references remain engine/React adapter responsibilities. The integration supplies default slots and a `pre` renderer; caller overrides take precedence. Set up the stylesheet imports and both providers in the quick start before using the code-block features. If you replace `pre`, your component takes over the formatting, copy, highlighting, and diagram behavior described here.

> **Upgrading from 1.x?** v2.0.0 removes the 1.x object-based `config` channel — the Mantine code-block options move to a flat `codeBlock` prop, and the render-state hook is replaced by narrow hooks plus `useMantineCodeBlockOptions()`. See the [migration guide](https://ai-markdown.github.io/docs/guides/migrating-to-v2/).

## What It Adds to the React Adapter

- **Mantine typography** -- markdown content is wrapped in Mantine's `<Typography>` so it inherits the active theme's font family, line height, and color tokens
- **Syntax highlighting** -- code blocks render via `@mantine/code-highlight` with the adapter you provide (highlight.js or Shiki), with language-labelled tabs, expand/collapse, and optional language detection for unlabelled blocks through `@ai-markdown/code-language-detector`
- **Mermaid diagrams** -- fenced `mermaid` code blocks render as interactive SVG diagrams with dark/light theme support, source toggle, copy, and open-in-new-window
- **JSON pretty-print** -- fenced `json` code blocks are validated and formatted with 2-space indent while retaining numeric tokens, duplicate keys, and key order; string values that are themselves JSON documents (an object or array — the tool-call transcript shape) are expanded too, recursively; primitive-looking strings (`"true"`, `"123"`) are left as written
- **Automatic color scheme** -- follows the active `MantineProvider`; under `auto` the system preference is read on the first client frame (server output is light), and the result is forwarded to the core renderer when no explicit `colorScheme` prop is supplied
- **Mantine-scoped CSS** -- extra-styles wrapper overrides Mantine spacing/font-size custom properties to use relative `em` units, giving consistent scaling at any base font size

All React adapter features (GFM, LaTeX math, CJK support, streaming, metadata context, content preprocessors, custom components, cross-chunk coordination via `<AIMarkdownDocuments>`) are inherited unchanged from `@ai-markdown/react`. See the [React reference](react.md) for the base API.

## Import paths

| Import path                                              | Main exports                                                                    | Imports Mermaid |
| -------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------- |
| `@ai-markdown/react-mantine`                             | `MantineAIMarkdown` (default), typography, hooks, option types and defaults     | Yes             |
| `@ai-markdown/react-mantine/styles.css`                  | Styles for the typography, diagrams, streaming cursor and generating-image chip | No              |
| `@ai-markdown/react-mantine/components`                  | `MarkdownCodeBlock`, `MarkdownImage`, `MarkdownTable` and their factories       | Yes             |
| `@ai-markdown/react-mantine/independent`                 | `createMantineAIMarkdown`, `createMarkdownCodeBlock`, engine loaders            | No              |
| `@ai-markdown/react-mantine/components/code/independent` | `createMarkdownCodeBlock`, engine loaders                                       | No              |

The two independent paths need an explicit `mermaidEngine`: a loader, or `false` to show `mermaid` fences as source code. [Choose an entry](../guides/diagrams.md?framework=mantine#leave-mermaid-out) has a complete example of each. The import paths under `@ai-markdown/react` remain available, for example [`components/table`](../guides/optional-components.md#import-the-styles).

## Package family

| Package                                                                                                    | Role                                                                                                                                          | Version policy                                            |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [`@ai-markdown/core`](https://www.npmjs.com/package/@ai-markdown/core)                                     | Framework-independent sessions, block planning, contributions and smooth coordination                                                         | Release train; exact engine dependency                    |
| [`@ai-markdown/react`](https://www.npmjs.com/package/@ai-markdown/react)                                   | The React renderer — `<AIMarkdown>`, `<AIMarkdownSmoothStream>`, `<AIMarkdownDocuments>`, hooks, providers                                    | Release train                                             |
| [`@ai-markdown/vue`](https://www.npmjs.com/package/@ai-markdown/vue)                                       | Vue 3.5 renderer — components, scoped slots, SSR/hydration and smooth composables                                                             | Release train; exact core and engine dependencies         |
| [`@ai-markdown/react-mantine`](https://www.npmjs.com/package/@ai-markdown/react-mantine)                   | Mantine UI bindings — themed typography, code-highlight tabs, Mermaid, color-scheme wiring                                                    | Release train; same-version React peer                    |
| [`@ai-markdown/engine`](https://www.npmjs.com/package/@ai-markdown/engine)                                 | Framework-agnostic engine — incremental parsing, LaTeX preprocessing, plugin pipeline, cross-chunk registry                                   | Release train; pinned exactly by shared core and adapters |
| [`@ai-markdown/styles`](https://www.npmjs.com/package/@ai-markdown/styles)                                 | Framework-independent stylesheets — design tokens, default typography, rich-component look; installed by applications that import them        | Release train                                             |
| [`@ai-markdown/rehype-katex`](https://www.npmjs.com/package/@ai-markdown/rehype-katex)                     | rehype plugin that renders math with the application's KaTeX installation                                                                     | Independent semver                                        |
| [`@ai-markdown/remark-mark-highlight`](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight)   | remark plugin for `==mark==` highlight syntax                                                                                                 | Independent semver                                        |
| [`@ai-markdown/code-language-detector`](https://www.npmjs.com/package/@ai-markdown/code-language-detector) | Heuristic language detection for unlabelled code blocks, and fence language names mapped to Shiki or highlight.js names; a dependency of core | Independent semver                                        |

## Compatibility

| Item           | Requirement                                                                                              |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| Mantine        | `@mantine/core` ^9 and `@mantine/code-highlight` ^9 (peer dependencies)                                  |
| KaTeX          | `^0.16.0`, `^0.17.0`, `^0.18.2` or `^0.19.0` (required peer; its stylesheet is needed only to show math) |
| Mermaid        | `^12.4.1` (optional peer; needed by the root and `components` entries)                                   |
| highlight.js   | ^11.11.2 (optional peer; never imported by the package — needed only for Mantine's highlight.js adapter) |
| React          | ^19.0.0                                                                                                  |
| Node           | `>=22.12.0` (`engines.node`)                                                                             |
| Module formats | ESM and CJS with types; the compiled stylesheet is exported as `@ai-markdown/react-mantine/styles.css`   |
| React adapter  | [The same version](#peer-dependencies); upgrade both packages together                                   |

## Installation

```bash
# npm
npm install @ai-markdown/react-mantine @ai-markdown/react

# pnpm
pnpm add @ai-markdown/react-mantine @ai-markdown/react

# yarn
yarn add @ai-markdown/react-mantine @ai-markdown/react
```

The commands above add the integration and its React peer. For a new React application, also install the other peers. KaTeX is required even if you show no math:

```bash
pnpm add react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 highlight.js@^11.11.2 katex mermaid@^12.4.1
```

Mantine builds on the React adapter, which stays a peer. It depends directly on `@ai-markdown/core` and `@ai-markdown/engine` for the code-block logic and types it shares with the other adapters; the package manager installs both. Vue applications use the [Vue adapter](vue.md); this integration provides React components only.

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

`mermaid` is declared optional (`peerDependenciesMeta`): install it when you use the default entry, `components` or the Mermaid fallback, and omit it when you use only the independent entries with another engine or `false`. `highlight.js` is declared optional as well: the package contains no import of it, so a build without it succeeds; install it only for Mantine's highlight.js adapter. Language auto-detection does not use it: it runs on `@ai-markdown/code-language-detector`, a dependency of `@ai-markdown/core` that installs along with it.

### CSS Dependencies

Import the stylesheets in your application entry point, in this order:

```tsx
// highlight.js theme (code colors; not needed with Shiki)
import 'highlight.js/styles/github.css';

// Mantine core styles (required)
import '@mantine/core/styles.css';

// Mantine code highlight styles (required for code blocks)
import '@mantine/code-highlight/styles.css';

// Mantine AI Markdown styles (required for extra styles + Mermaid)
import '@ai-markdown/react-mantine/styles.css';

// KaTeX styles (required for LaTeX math rendering)
import 'katex/dist/katex.min.css';
```

The highlight.js theme comes first so that Mantine keeps control of the code block's background and spacing. Without a theme, the code is marked up but has no colors. `github.css` is a light theme; load a dark one as well if your application has a dark mode.

When you register the image or table component, or a custom language renderer, also install `@ai-markdown/styles` at the same version and import `@ai-markdown/styles/components.css` for their neutral look; see [rich components](../guides/optional-components.md#import-the-styles).

## Quick Start

With the [stylesheets](#css-dependencies) loaded:

```tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const highlightJsAdapter = createHighlightJsAdapter(hljs);

function App() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={highlightJsAdapter}>
        <MantineAIMarkdown content="Hello **world**! Math: $E = mc^2$" />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

### Streaming Example

```tsx
function StreamingChat({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return <MantineAIMarkdown content={content} streaming={isStreaming} />;
}
```

## Props API Reference

### `MantineAIMarkdownProps<TMetadata>`

Mantine inherits `math` (default `true`). Use `defineMantineBehaviors({ math: false })` to turn off [math, chemistry and streaming previews](../guides/markdown-features.md#math-and-incomplete-input) together.

`MantineAIMarkdownProps<TMetadata>` extends `AIMarkdownProps<TMetadata>` -- every React adapter prop (`enginePlugins`, `blockMemo`, `incrementalParse`, `preserveOrphanReferences`, `streamingCursor`, …) is supported, plus the Mantine-specific `codeBlock` prop. The table below lists the props with a Mantine-specific default override or addition (props not listed here inherit React adapter defaults unchanged — see the [React props reference](../guides/api/react-props.md)).

To localize footnotes and unnamed tasks, pass [`accessibilityLabels`](../guides/interface-text.md#accessible-names).

| Prop               | Type                                     | Default                          | Description                                                                                                                                                                                       |
| ------------------ | ---------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `colorScheme`      | `AIMarkdownColorScheme`                  | Auto-detected                    | Color scheme. When omitted, follows the `MantineProvider`: its `light`/`dark`, or under `auto` the system preference (light on the server).                                                       |
| `customComponents` | `AIMarkdownCustomComponents`             | Mantine defaults                 | Component overrides, merged with Mantine's built-in `<pre>` handler. Caller overrides take precedence -- including `pre` here disables Mantine's code-block features.                             |
| `Typography`       | `AIMarkdownTypographyComponent`          | `MantineAIMarkdownTypography`    | Typography wrapper component.                                                                                                                                                                     |
| `ExtraStyles`      | `AIMarkdownExtraStylesComponent`         | `MantineAIMDefaultExtraStyles`   | Extra style wrapper rendered between typography and content.                                                                                                                                      |
| `codeBlock`        | `OptionalInput<MantineCodeBlockOptions>` | `defaultMantineCodeBlockOptions` | Code-block behavior group (Mantine-specific). The group value replaces atomically; omitted fields resolve to the shipped defaults inside `useMantineCodeBlockOptions()`. `null` counts as absent. |

## Configuration

The `codeBlock` prop transports a partial behavior group. An absent or null group contributes no `codeBlock` key, so an outer `AIMarkdownBehaviorsProvider` can supply it. A present group replaces an outer group atomically: `{ defaultExpanded: false }` does not inherit the outer group's other fields. The narrow hook fills omitted fields from package defaults.

For `createMantineAIMarkdown(options)`, each explicit factory option wins over the corresponding field in the selected group. Leave an option unset at the factory to configure it per instance.

During streaming, a failed render keeps the last successful preview. When streaming ends or a static update changes the source, a failed render shows the current source, the error message and a retry button.

### `codeBlock` (`OptionalInput<MantineCodeBlockOptions>`)

| Field                       | Type                                   | Default                             | Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------- | -------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `defaultExpanded`           | `boolean`                              | `true`                              | Initial expanded state; false starts long blocks collapsed with an expand action                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `autoDetectUnknownLanguage` | `boolean`                              | `true`                              | Identify an unannotated block's language with `@ai-markdown/code-language-detector`, synchronously during render (server rendering included). A block the detector abstains on stays plaintext labelled "unknown"; the detector never overrides an explicit fence language                                                                                                                                                                                                                                                                                     |
| `languageFormat`            | `CodeLanguageResolver`                 | `MantineLanguageFormat.HighlightJs` | The names languages are handed to the highlighter in; match it to the adapter in your `CodeHighlightAdapterProvider` (`HighlightJs` or `Shiki`), or pass a function from language name to language name. Applies to a language written on the fence and to a detected one: under highlight.js ` ```objc ` is highlighted as `objectivec` and ` ```txt ` as `plaintext`, and under Shiki ` ```Makefile ` as `make`. The tab label keeps the name as written (lower-cased), or the detected language's own name. An unrecognised value falls back to the default |
| `formatJson`                | `boolean`                              | `true`                              | Format valid JSON for display while preserving numeric tokens, duplicate keys, and order                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `expandNestedJson`          | `boolean`                              | `true`                              | While formatting, expand string values that contain JSON objects or arrays                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `highlightIntervalMs`       | `number`                               | `50`                                | Coalesce appended code display updates during streaming; zero displays every update                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `mermaidIntervalMs`         | `number`                               | `300`                               | Shortest time between two mermaid render attempts of one block while its source is appended; a rewrite and the end of the stream are not delayed, and the final source renders unless the diagram on screen came from it; zero attempts every update                                                                                                                                                                                                                                                                                                           |
| `highlighter`               | `CodeHighlightAdapter`                 | `undefined`                         | A neutral highlighter adapter used in place of the one in `CodeHighlightAdapterProvider`. It brings its own language names, so `languageFormat` does not apply. See [shared code highlighting](../guides/code-blocks.md#choose-a-highlighter)                                                                                                                                                                                                                                                                                                                  |
| `mermaidEngine`             | `DiagramEngineLoader \| false`         | Mermaid                             | The engine for `mermaid` fences. `false` shows them as source. Required by the independent factories, where there is no default. See [Choose an entry](../guides/diagrams.md?framework=mantine#leave-mermaid-out)                                                                                                                                                                                                                                                                                                                                              |
| `mermaidFallback`           | `boolean`                              | `true`                              | On the default entry, let Mermaid draw a diagram type that the chosen engine recognizes but does not support. No effect on independent entries                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `mermaidTheme`              | `MermaidTheme`                         | `undefined`                         | Mermaid theme: a family (`redux-color`, `redux`, `neo`, `base`) that follows the color scheme, or `{ light, dark }` with a theme name or `{ theme, themeVariables }` per side. Unset keeps Mermaid's per-type themes, paired with dark ones in dark mode. Themes set through `mermaid.initialize` are not used. See [Mermaid theme and look](../guides/diagrams.md#theme-and-look)                                                                                                                                                                             |
| `mermaidLook`               | `MermaidLook`                          | `undefined`                         | Mermaid look: `classic`, `handDrawn` or `neo`. Unset keeps Mermaid's per-type looks. Looks set through `mermaid.initialize` are not used                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `labels`                    | `LabelsOption<MantineCodeBlockLabels>` | English                             | Text of the code block: a partial object, or a function returning one that is called on every render. See [text and translation](../guides/interface-text.md?framework=mantine)                                                                                                                                                                                                                                                                                                                                                                                |
| `mermaidLabels`             | `LabelsOption<MantineMermaidLabels>`   | English                             | Text of the Mermaid block, in the same form                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Explicit undefined fields retain their shipped defaults. Both intervals must be finite and non-negative; invalid values fall back to the defaults (50 ms and 300 ms). Do not assume that null is a supported value for individual fields merely because null at the group boundary counts as absent: no individual field accepts `null`. The `MermaidTheme` and `MermaidLook` types are exported from `@ai-markdown/react-mantine`, `@ai-markdown/react-mantine/components` and `@ai-markdown/core/components`.

### Example: Collapsed Code Blocks

```tsx
<MantineAIMarkdown content={markdown} codeBlock={{ defaultExpanded: false }} />
```

The omitted options resolve to the defaults in the table. To keep JSON structure exactly as written apart from whitespace, set `expandNestedJson: false`; to display the original JSON text, set `formatJson: false`. Neither setting changes what the copy button copies.

For a stable reusable fragment, use the widened factory:

```tsx
import { defineMantineBehaviors } from '@ai-markdown/react-mantine';

const BEHAVIORS = defineMantineBehaviors({
  blockMemo: true,
  codeBlock: { defaultExpanded: false, expandNestedJson: false },
});

<MantineAIMarkdown content={markdown} {...BEHAVIORS} streaming={isStreaming} />;
```

The factory provides types and shallow freezing, not default resolution or recursive merging. Runtime props placed after a spread win in ordinary JSX order. Behavior-group defaults are applied only by `useMantineCodeBlockOptions()`, so custom code renderers should read that hook rather than reproduce the table locally.

## Hooks

### `useMantineCodeBlockOptions()`

Narrow hook for the `codeBlock` behavior group -- the single place the group's type assertion and defaults live. Returns `ResolvedMantineCodeBlockOptions`: the caller-passed group merged over `defaultMantineCodeBlockOptions`, with `labels` and `mermaidLabels` passed through as given (each component merges them over its own defaults when it renders).

```tsx
import { useMantineCodeBlockOptions } from '@ai-markdown/react-mantine';

function MyCodeBlock() {
  const { defaultExpanded, autoDetectUnknownLanguage } = useMantineCodeBlockOptions();
  // ...
}
```

For everything else (streaming state, theme, document ids, core behavior switches), use the React adapter's narrow hooks directly -- `useAIMarkdownState()`, `useAIMarkdownTheme()`, `useAIMarkdownDocument()`, `useAIMarkdownBehaviors()` -- or the aggregate `useAIMarkdown()` for low-frequency components. See the [React hooks reference](../guides/api/react-hooks.md#hooks).

```tsx
import { useAIMarkdownState, useAIMarkdownTheme } from '@ai-markdown/react';
import { useMantineCodeBlockOptions } from '@ai-markdown/react-mantine';

function MyCodeBlock() {
  const { streaming } = useAIMarkdownState();
  const { colorScheme } = useAIMarkdownTheme();
  const { defaultExpanded } = useMantineCodeBlockOptions();
  // ...
}
```

### `useMantineAIMarkdownMetadata<TMetadata>()`

Typed wrapper around the core `useAIMarkdownMetadata`, defaulting `TMetadata` to `MantineAIMarkdownMetadata`. Metadata lives in a separate React context from render state, so metadata updates do not cause re-renders in components that only consume render state.

```tsx
import { useMantineAIMarkdownMetadata } from '@ai-markdown/react-mantine';

function MyComponent() {
  const metadata = useMantineAIMarkdownMetadata<{ messageId: string }>();
  // ...
}
```

## Typography and Styling

### `MantineAIMarkdownTypography`

Default typography wrapper. Renders Mantine's `<Typography>` with `w="100%"` and `fz={fontSize}`, so all rendered markdown inherits the active theme's font family, line height, and color tokens. Receives the `style` prop carrying the React adapter's CSS custom properties (`--aimd-font-size-root`) and forwards it onto the Mantine root. The wrapper attaches the typography `ref` to that same element for document ordering.

Replace it via the `Typography` prop when you need different theming, but consider extending rather than replacing -- the wrapper is intentionally minimal.

### `MantineAIMDefaultExtraStyles`

Default `ExtraStyles` wrapper. Renders a `<div className="aimd-mantine-extra-styles">` that activates the package's scoped CSS overrides:

- Mantine spacing and font-size CSS custom properties switched to relative `em` units (consistent scaling at any base font size)
- Heading, list, paragraph, blockquote, and inline-code spacing tuned for AI-generated markdown
- Definition list layout

Import `@ai-markdown/react-mantine/styles.css` in your app entry. Pass a custom `ExtraStyles` prop to replace the typography styles wrapper. The stylesheet also includes the streaming cursor animation and generating-image chip styles.

## Code Block Rendering

<span id="code-highlight-adapter"></span>
<span id="language-auto-detection"></span>
<span id="preloading-the-on-demand-assets"></span>

See [Code Block Rendering](../guides/code-blocks.md?framework=mantine#options) for the rendering behavior and configuration examples.

## Mermaid Diagrams

See [Mermaid Diagrams](../guides/diagrams.md?framework=mantine) for the rendering behavior and configuration examples.

## Color Scheme Integration

`MantineAIMarkdown` resolves its color scheme in this order:

1. Explicit non-null `colorScheme` prop
   (`undefined` and `null` both follow the provider)
2. The active `MantineProvider`'s scheme: `light` or `dark` as set, or under `auto` the system `prefers-color-scheme` query, read on the first client frame through `useSyncExternalStore` (server output is light; hydration re-renders to the client value without a mismatch). Mantine's own `useComputedColorScheme` is not used because it seeds `auto` with its default and reads the query in an effect, which committed a light frame first on dark systems.

```tsx
// Follows Mantine's color scheme automatically
<MantineAIMarkdown content={markdown} />

// Explicit override
<MantineAIMarkdown content={markdown} colorScheme="dark" />
```

The resolved color scheme is forwarded to:

- The core `<AIMarkdown>` for typography theming
- Mermaid diagram rendering (the light or dark side of the Mermaid theme)

## Custom Components

Caller-provided `customComponents` are merged on top of the Mantine defaults; caller overrides take precedence:

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

const customComponents: AIMarkdownCustomComponents = {
  // Keep the other attributes: footnote links need their id and labels.
  a: ({ node, href, children, ...props }) => {
    const external = /^https?:\/\//i.test(href ?? '');
    return (
      <a {...props} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => <img src={src} alt={alt} loading="lazy" />,
};

<MantineAIMarkdown content={markdown} customComponents={customComponents} />;
```

To override the default `<pre>` handler (and lose built-in code highlighting, Mermaid, and JSON pretty-print support), include `pre` in your custom components. See [Replace `pre` or restore it](../guides/code-blocks.md?framework=mantine#show-a-language-with-your-own-component) for the way back and for adding a single language.

## Cross-Chunk Coordination

`<MantineAIMarkdown>` participates in cross-chunk coordination identically to `<AIMarkdown>`. Wrap multiple chunks in `<AIMarkdownDocuments>` (from `@ai-markdown/react`) and share `documentId` to coordinate footnotes, link references, and image references across chunks:

```tsx
import { AIMarkdownDocuments } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<AIMarkdownDocuments>
  {message.chunks.map((c, i) => (
    <MantineAIMarkdown key={i} content={c} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

See the [React reference's cross-chunk section](react.md#cross-chunk-coordination) for the full `<AIMarkdownDocuments>` API and `useDocumentRegistry` hook.

## Smooth Streaming

Typewriter pacing composes with `<MantineAIMarkdown>` through the React adapter's `useSmoothStream` hook — its result is props-shaped, so it spreads straight in:

```tsx
import { useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

function ChatMessage({ markdown, pending }: { markdown: string; pending: boolean }) {
  const smooth = useSmoothStream({ content: markdown, streaming: pending, pacing: 'balanced' });
  return <MantineAIMarkdown {...smooth} />;
}
```

For multi-chunk documents under `<AIMarkdownDocuments>`, swap in `useDocumentSmoothStream` and chunks sharing a `documentId` reveal turn-by-turn (one typewriter, one cursor). Pass the SAME id to the hook and the component — the hook can't cross-check the two:

```tsx
import { useDocumentSmoothStream } from '@ai-markdown/react';

function ChatChunk({ id, markdown, pending }: { id: string; markdown: string; pending: boolean }) {
  const smooth = useDocumentSmoothStream({ documentId: id, content: markdown, streaming: pending });
  return <MantineAIMarkdown {...smooth} documentId={id} />;
}
```

See [apps/docs/content/guides/smooth-streaming.md](https://ai-markdown.github.io/docs/guides/smooth-streaming/) for the pacing model, presets, and footguns.

## Architecture Overview

`<MantineAIMarkdown>` wraps `<AIMarkdown>` with these defaults:

| Prop                   | Value                                                                    |
| ---------------------- | ------------------------------------------------------------------------ |
| `Typography`           | `MantineAIMarkdownTypography`, around Mantine's `<Typography>`           |
| `ExtraStyles`          | `MantineAIMDefaultExtraStyles`, which scopes the CSS for em-based tokens |
| `customComponents.pre` | `MarkdownCodeBlock`: highlighting, Mermaid and formatted JSON            |
| `colorScheme`          | The scheme of the Mantine provider or the system, unless you set one     |

Caller-provided `Typography`, `ExtraStyles`, and `customComponents` props override the Mantine defaults at their respective slots. Inside the wrapped `<AIMarkdown>`, the rest of the render pipeline (the five per-system contexts, content preprocessors, remark/rehype plugin chain) is identical to the standalone React adapter -- see the [React architecture overview](react.md#architecture-overview).

## Exported API

The root entry exports everything below unless another path is named.

### Default Export

- `MantineAIMarkdown` -- the main component (memoized)

### Components

- `MantineAIMarkdownTypography` -- Mantine-themed typography wrapper
- `MantineAIMDefaultExtraStyles` -- default extra styles wrapper with Mantine CSS scoping

### Types

- `MantineAIMarkdownProps`
- `MantineAIMarkdownMetadata`
- `MantineCodeBlockOptions` -- the `codeBlock` group shape
- `ResolvedMantineCodeBlockOptions` -- what `useMantineCodeBlockOptions()` returns
- `MantineCodeBlockLabels`, `MantineMermaidLabels` -- text of the code block and of the Mermaid block
- `MantineBehaviorProps` -- input type of `defineMantineBehaviors`
- `MermaidTheme`, `MermaidThemeName`, `MermaidThemeSide`, `MermaidLook` -- types of the `mermaidTheme` and `mermaidLook` options
- `MantineMarkdownCodeBlockOptions` -- options of `createMarkdownCodeBlock`, from `components` and both independent entries
- `DiagramEngineLoader` -- type of a `mermaidEngine` loader, from `components/code/independent`

### Constants

- `defaultMantineCodeBlockOptions` -- shipped defaults of the `codeBlock` behavior group (frozen)
- `defaultMantineCodeBlockLabels`, `defaultMantineMermaidLabels` -- the English text (frozen)

### Enums

- `MantineLanguageFormat` -- the value of `codeBlock.languageFormat`: `HighlightJs` (`'highlight-js'`, the default) or `Shiki` (`'shiki'`)

### Asset helpers

- `preloadMantineCodeAssets(load?): Promise<void>` -- starts the lazy Mermaid import, or the loader you pass; idempotent, with renderer fallback if loading fails
- `preloadDiagramEngine(load): Promise<void>`, from both independent entries -- loads the given engine; rejects if loading fails

### Factories

- `createMantineAIMarkdown(options)`, from the `independent` entry -- returns a renderer with the props of `MantineAIMarkdown`. `options.mermaidEngine` is required: a loader or `false`
- `createMarkdownCodeBlock(options)` -- returns a `pre` component. Optional options and Mermaid by default from `components`; `mermaidEngine` required from `independent` and `components/code/independent`
- `createPeleLoader(load, options?)`, `createOndineLoader(load, options?)` -- engine loaders for `mermaidEngine`, from both independent entries
- `defineMantineBehaviors()` -- widened behaviors factory (core behavior fields + `codeBlock`); identity + types + `Object.freeze`, zero logic

### Hooks

- `useMantineCodeBlockOptions()` -- typed access to the `codeBlock` group with defaults applied
- `useMantineAIMarkdownMetadata<TMetadata>()` -- typed metadata access

## Documentation

Everything below applies unchanged through `<MantineAIMarkdown>`; the mantine-specific parts are the sections above.

| Guide                                                                                                                                                                                                                                             | What it covers                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Streaming & performance](https://ai-markdown.github.io/docs/guides/rendering-and-performance/)                                                                                                                                                   | Block memoization, incremental (prefix-freeze) parsing, what to pass while tokens arrive |
| [Smooth streaming](https://ai-markdown.github.io/docs/guides/smooth-streaming/)                                                                                                                                                                   | `<AIMarkdownSmoothStream>` typewriter reveal, pacing presets, document turn-taking       |
| [Streaming cursor](https://ai-markdown.github.io/docs/guides/streaming-cursor/)                                                                                                                                                                   | The overlay cursor that tracks the streaming tail                                        |
| [Cross-chunk coordination](https://ai-markdown.github.io/docs/guides/documents-and-references/)                                                                                                                                                   | `<AIMarkdownDocuments>`, footnotes and link references across chunks, the registry       |
| [URL sanitization & custom schemes](https://ai-markdown.github.io/docs/guides/url-sanitization/)                                                                                                                                                  | The two-gate model, `urlTransform`, `extendSanitizeSchema`                               |
| [Custom components](https://ai-markdown.github.io/docs/guides/custom-components/) · [Custom typography](https://ai-markdown.github.io/docs/guides/custom-typography/) · [Design tokens](https://ai-markdown.github.io/docs/guides/design-tokens/) | Swapping renderers, theming, the `--aimd-*` variables                                    |
| [CJK typography](https://ai-markdown.github.io/docs/guides/cjk-typography/)                                                                                                                                                                       | Line breaking, spacing, pangu                                                            |
| [Metadata context](https://ai-markdown.github.io/docs/guides/metadata-context/) · [TypeScript generics](https://ai-markdown.github.io/docs/guides/typescript-generics/)                                                                           | Passing typed metadata to custom components                                              |
| [Content preprocessors](https://ai-markdown.github.io/docs/guides/content-preprocessors/)                                                                                                                                                         | Rewriting the source before it parses                                                    |
| [Extending via subpackage](https://ai-markdown.github.io/docs/guides/extending-via-subpackage/)                                                                                                                                                   | Building your own UI-kit binding (the mantine package is the reference)                  |
| [Architecture](https://ai-markdown.github.io/docs/guides/architecture/) · [Benchmark](https://ai-markdown.github.io/docs/guides/benchmark/)                                                                                                       | How the packages fit together, measured numbers                                          |
| [Migrating to v2](https://ai-markdown.github.io/docs/guides/migrating-to-v2/) · [Release highlights](https://ai-markdown.github.io/docs/guides/release-highlights/)                                                                               | Old → new API mapping, what changed per version                                          |

## React Adapter

For base features, configuration options, content preprocessors, TypeScript generics, and architecture details, see the [React reference](react.md).

## Streaming code: source, display, and asynchronous work

See [Streaming code: source, display, and asynchronous work](../guides/code-blocks.md?framework=mantine#while-code-is-still-arriving) for the rendering behavior and configuration examples.

## Verify an application setup

Check light and dark schemes, a known language, an unannotated block, JSON with a large numeric literal, a nested JSON string, and a Mermaid fence that is incomplete before becoming valid. Copy each source and compare its whitespace with the original. Then replace a block with different content of the same length, complete a stream during a pending highlight interval, and change the theme after a diagram has rendered.

For custom wrappers, test an outer behavior provider both with an absent `codeBlock` prop and a present partial group. For multiple logical chunks, use the same React `AIMarkdownDocuments` wrapper and explicit document ids; no Mantine-specific registry exists. Smooth presentation composes through the React adapter's hooks, whose returned streaming state includes the reveal drain.

See [`src/createMantineMarkdown.tsx`](../../../../packages/react-mantine/src/createMantineMarkdown.tsx) for wrapper precedence and [`src/defs.tsx`](../../../../packages/react-mantine/src/defs.tsx) for the authoritative group defaults. This reference describes the presentation layer; the [React reference](react.md) remains the reference for inherited parsing and coordination behavior.

## License

MIT
