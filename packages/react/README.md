# @ai-markdown/react

[Documentation](https://ai-markdown.github.io/docs/react/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/react stable](https://img.shields.io/npm/v/@ai-markdown/react?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react?activeTab=versions)
[![@ai-markdown/react monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/react)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](#compatibility)

Render accumulated Markdown in React, including streaming responses, GFM, math and CJK text. Customize element renderers, typography and metadata, or use [Mantine](https://ai-markdown.github.io/docs/react/mantine/) for highlighted code and Mermaid diagrams. Vue applications use [@ai-markdown/vue](https://ai-markdown.github.io/docs/vue/).

## Compatibility

- React and React DOM `^19.0.0`.
- Node `>=22.12.0` for server/build consumers.
- ESM and CJS with TypeScript declarations. Core and engine are exact-version dependencies; applications do not install them separately.
- KaTeX is a required peer. Install it in your application and import its CSS when displaying math.
- The stylesheets are in `@ai-markdown/styles`, which is not a dependency of this package; it is declared as an optional peer of the same version. Install it to import the default typography (`@ai-markdown/styles/markdown.css`) or the rich-component styles. The cursor is opt-in in both React and Vue. Pass `streamingCursor={AIMarkdownStreamingCursor}` to show it. The dot and stalled ring use `@ai-markdown/styles/cursor.css` for motion and remain visible without it. Both `@ai-markdown/styles/markdown.css` and `@ai-markdown/react-mantine/styles.css` include the animation.
- `<AIMarkdownDocuments>` uses `WeakRef` and `FinalizationRegistry` (ES2021) when the runtime provides them, so a per-document scope resolved by a render that never commits can be garbage collected. On a runtime without them the wrapper keeps strong references instead: scopes are still released when their last chunk unmounts, but a scope resolved only by an abandoned render stays cached until a chunk registers into it and later releases it.

## Installation

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

## Quick Start

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

export function Answer() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

Pass the complete current string as `content`, appending decoded transport text to your application state. `streaming` describes producer state; incremental parsing is enabled separately by default. In a React Server Components application, use a client boundary and import global CSS from the location permitted by your host framework.

The exported `DefaultTypography` renders its theme props and attaches the typography `ref` to its root for automatic document ordering. Built-in rich components read the theme from context. Each root exposes `data-aimd-variant`, `data-aimd-color-scheme` and inline `--aimd-font-size-root`. Match the attributes in application CSS to override the shared tokens, including under custom typography.

## Documentation

- [Installation and API reference](https://ai-markdown.github.io/docs/react/): props, hooks, providers, public exports and compatibility details.
- [Streaming chat](https://ai-markdown.github.io/docs/guides/streaming-chat-example/) and [smooth streaming](https://ai-markdown.github.io/docs/guides/smooth-streaming/).
- [Documents and references](https://ai-markdown.github.io/docs/guides/documents-and-references/).
- [Custom components](https://ai-markdown.github.io/docs/guides/custom-components/) and [CSS tokens](https://ai-markdown.github.io/docs/guides/design-tokens/).
- [Package migration](https://ai-markdown.github.io/docs/guides/framework-transition/) from the former `@ai-react-markdown` scope.

The independent site owns the detailed API and guides. This README provides the package's minimal installation and usage path.

## Optional diagram engines

Mermaid remains the default; Pele and Ondine are optional adapters. Set `mermaidEngine`
to a loader or `false` to disable diagrams. Normal entries default to Mermaid fallback
only for an identified unsupported type; `mermaidFallback: false` disables it.
Engine-specific options belong to `createPeleLoader` / `createOndineLoader`.

Use `components/code/independent` to supply an engine without importing Mermaid.
`mermaidTheme` and `mermaidLook` set the theme and look of Mermaid diagrams.
React/Vue expose `useDiagram` and `DiagramViewport` at `components/diagram`.
Mantine's `independent` entry exports `createMantineAIMarkdown` for the same dependency isolation.
See the [complete guide](https://github.com/ai-markdown/ai-markdown/blob/main/apps/docs/content/guides/rich-components.md#mermaid-pele-and-ondine)
for setup, themes, lifetime contracts and support boundaries.

## License

MIT
