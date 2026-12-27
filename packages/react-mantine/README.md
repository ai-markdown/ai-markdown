# @ai-markdown/react-mantine

[Documentation](https://ai-markdown.github.io/docs/react/mantine/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/react-mantine stable](https://img.shields.io/npm/v/@ai-markdown/react-mantine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine?activeTab=versions)
[![@ai-markdown/react-mantine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react-mantine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/react-mantine)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](#compatibility)
[![Mantine 9](https://img.shields.io/badge/Mantine-9-339af0?logo=mantine&logoColor=white)](#compatibility)

Add Mantine presentation to the React Markdown renderer: themed typography, highlighted and expandable code, source-preserving JSON formatting, and Mermaid diagrams. Parsing, URL policy, metadata and document coordination follow the React adapter.

## Compatibility

- React and React DOM `^19.0.0`.
- Use the same 9.x version of `@mantine/core`, `@mantine/hooks` and `@mantine/code-highlight`. Check its React requirements. For example, Mantine 9.9.1 requires React and React DOM `^19.2.0`.
- highlight.js `^11.11.2` is an optional peer. The package never imports it; install it for Mantine's highlight.js adapter (the Quick Start). An app that highlights with another adapter (Shiki) can leave it out.
- `@ai-markdown/react` of the same version as a peer; upgrade the React adapter and integration together. See [the declared peer](./package.json).
- Node `>=22.12.0` for server/build consumers.
- This integration is React-only. Vue applications use `@ai-markdown/vue`.

## Installation

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19.2.0 react-dom@^19.2.0 \
  @mantine/core@^9 @mantine/hooks@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

- Install `katex` even if your content has no math. Only formulas need its stylesheet.
- Install `mermaid` for the default or `components` entry. Without it, some bundlers fail at build time and Vite can fail at diagram load time. To omit the package, use an [independent entry](https://ai-markdown.github.io/docs/guides/diagrams/?framework=mantine#leave-mermaid-out).
- For [tables and images](https://ai-markdown.github.io/docs/react/mantine/#custom-components) or a [custom language renderer](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#custom-rendering-for-a-language), add `@ai-markdown/styles` at the same version as `@ai-markdown/react`.

## Quick Start

```tsx
'use client';

import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css';

const adapter = createHighlightJsAdapter(hljs);
const content = 'Hello **world**! Math: $E = mc^2$\n\n~~~js\nconst minutes = 15;\n~~~';

export function Answer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

If the app already uses `MantineProvider`, add only `CodeHighlightAdapterProvider` inside it. Create the adapter once. For dark mode, see [Light and dark themes](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#light-and-dark-themes).

- **Typography** - Mantine supplies the theme. The integration stylesheet includes spacing, the streaming cursor and the placeholder for unfinished images.
- **Language detection** - the built-in [language detector](https://ai-markdown.github.io/docs/plugins/code-language-detector/) checks unlabelled fences during rendering, including on the server. Uncertain code stays plain without a language tab. Set `codeBlock={{ autoDetectUnknownLanguage: false }}` to skip detection.
- **Language names** - an explicit fence takes precedence. For example, `ObjC` appears as `objc` on the tab and reaches highlight.js as `objectivec`. For Mantine's Shiki adapter, set `codeBlock.languageFormat` to `MantineLanguageFormat.Shiki`.
- **Diagrams** - `codeBlock.mermaidIntervalMs` groups streamed updates every 300 ms by default. Set `codeBlock.mermaidTheme` and `codeBlock.mermaidLook` to change the appearance.
- **Custom components** - replacing `pre` also replaces formatting, copying, highlighting and diagrams.

## Documentation

- [Installation, props and exports](https://ai-markdown.github.io/docs/react/mantine/).
- [Code blocks](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine) and [diagrams](https://ai-markdown.github.io/docs/guides/diagrams/?framework=mantine).
- [Behavior while streaming](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#behavior-while-streaming) for copying, highlighting and language detection.
- [React API](https://ai-markdown.github.io/docs/react/) for inherited behavior.

The independent site owns the detailed API and guides. This README provides the package's minimal installation and usage path.

## Optional diagram engines

Mermaid is the default. Set `codeBlock.mermaidEngine` to a Pele or Ondine loader to change engines, or to `false` to show the source.

The default entry falls back to Mermaid only for an identified unsupported diagram type. Set `mermaidFallback: false` to turn off fallback.

To omit Mermaid entirely, use `createMantineAIMarkdown` from `@ai-markdown/react-mantine/independent`. See [Use another engine](https://ai-markdown.github.io/docs/guides/diagrams/?framework=mantine#use-another-engine) for loader options, colors and installation.

## License

MIT
