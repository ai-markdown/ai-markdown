# @ai-markdown/react-mantine

[Quick start](https://ai-markdown.github.io/docs/guides/quick-start/?framework=mantine) · [API reference](https://ai-markdown.github.io/docs/react/mantine/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/react/mantine/) · [Examples](https://ai-markdown.github.io/examples/)

[![@ai-markdown/react-mantine stable](https://img.shields.io/npm/v/@ai-markdown/react-mantine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine?activeTab=versions)
[![@ai-markdown/react-mantine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react-mantine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/react-mantine)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](#compatibility)
[![Mantine 9](https://img.shields.io/badge/Mantine-9-339af0?logo=mantine&logoColor=white)](#compatibility)

Render streaming Markdown in a Mantine 9 app. This React integration uses your Mantine theme and adds code highlighting, copy controls, JSON formatting and Mermaid diagrams.

## Installation

Use Mantine 9 with compatible versions of React 19 and React DOM 19.

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  @mantine/core @mantine/hooks @mantine/code-highlight \
  highlight.js katex mermaid@^12.4.1
```

Match `@ai-markdown/react-mantine` to `@ai-markdown/react`. In an existing Mantine app, add only missing Mantine packages at the same version as `@mantine/core`. For Shiki or an entry without Mermaid, see [Compatibility](#compatibility).

## Quick Start

Save this as `Answer.tsx` and render `<Answer />`. If your app already has a `MantineProvider`, keep it and place `CodeHighlightAdapterProvider` inside it.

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

You should see a bold **world**, a typeset formula and a highlighted JavaScript block with a copy button. Create the adapter once and keep the CSS imports in this order. The highlight.js theme sets the code colors, and Mantine controls the background and spacing.

## Streaming updates

Keep the providers in place. Pass the whole message so far as `content` and the request's pending state as `streaming`.

```tsx
<MantineAIMarkdown content={content} streaming={pending} />
```

Append new pieces or replace the text with each complete snapshot. Set `streaming` to `false` on completion, cancellation or error. See the [Mantine chat example](https://ai-markdown.github.io/docs/guides/chat/?framework=mantine) for a complete request.

## Documentation

| Task                               | Mantine guides                                                                                                                                                                                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Match the app's color scheme       | [Light and dark code themes](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#light-and-dark-themes)                                                                                                                    |
| Configure highlighting             | [Highlighters](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#highlighters) · [Language detection while streaming](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#behavior-while-streaming) |
| Customize one language             | [Language renderers](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#custom-rendering-for-a-language)                                                                                                                  |
| Add CSV download or image previews | [Tables and images](https://ai-markdown.github.io/docs/react/mantine/#custom-components)                                                                                                                                                        |
| Look up an API                     | [Mantine props](https://ai-markdown.github.io/docs/react/mantine/#props) · [Inherited React props](https://ai-markdown.github.io/docs/guides/api/react-props/)                                                                                  |

A language on the fence takes precedence. For unlabelled code, the [detector](https://ai-markdown.github.io/docs/plugins/code-language-detector/) leaves uncertain snippets plain. Set `codeBlock={{ autoDetectUnknownLanguage: false }}` to skip detection. Replacing `pre` replaces the entire code block, including its toolbar and diagrams.

## Optional diagram engines

The default entry draws `mermaid` fences and keeps the last valid diagram during updates. Set `codeBlock.mermaidIntervalMs` to change the 300 ms update interval.

- To show source only, set `codeBlock={{ mermaidEngine: false }}`. The default entry still imports Mermaid.
- To use Pele or Ondine, [pass a loader](https://ai-markdown.github.io/docs/guides/diagrams/?framework=mantine#use-another-engine). The default entry falls back to Mermaid for unsupported diagram types unless you set `mermaidFallback: false`.

## Compatibility

- Use React and React DOM 19 and check the peer requirements of your Mantine version. For example, Mantine 9.9.1 requires `^19.2.0`. Builds and server rendering require Node.js `>=22.12.0`.
- **KaTeX** is required even without formulas. Only formulas need its stylesheet.
- **highlight.js** is optional with another adapter. For Shiki, set `codeBlock.languageFormat` to `MantineLanguageFormat.Shiki`.
- **Mermaid** is needed for the default and `components` entries. To [build without Mermaid](https://ai-markdown.github.io/docs/guides/diagrams/?framework=mantine#leave-mermaid-out), use `createMantineAIMarkdown` from `@ai-markdown/react-mantine/independent`.
- **Styles** for typography, diagrams and the cursor come from `@ai-markdown/react-mantine/styles.css`. For tables, images or custom language previews, add [`@ai-markdown/styles`](https://ai-markdown.github.io/docs/styles/#mantine) at the same version as `@ai-markdown/react`.

## License

MIT
