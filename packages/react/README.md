# @ai-markdown/react

[Quick start](https://ai-markdown.github.io/docs/guides/quick-start/?framework=react) · [API reference](https://ai-markdown.github.io/docs/react/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/react/) · [Examples](https://ai-markdown.github.io/examples/)

[![@ai-markdown/react stable](https://img.shields.io/npm/v/@ai-markdown/react?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react?activeTab=versions)
[![@ai-markdown/react monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/react)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](#compatibility)

Render Markdown as it arrives in a React app. `AIMarkdown` previews unfinished formulas and reuses finished blocks. It supports GFM, KaTeX and CJK typography.

## Installation

Requires React 19 and React DOM 19.

```bash
pnpm add @ai-markdown/react @ai-markdown/styles katex
```

Install `katex` even for messages without math. Only formulas need its stylesheet. Use the same version of `@ai-markdown/styles` and `@ai-markdown/react` for the default typography.

## Quick Start

Save this as `Answer.tsx` and render `<Answer />`. It simulates two updates without a server.

```tsx
'use client';

import { useState } from 'react';
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

const first = 'Mean: $\\frac{a+b';
const rest = '}{2}$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <>
      <AIMarkdown content={content} streaming={content === first} />
      <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
        Receive the rest
      </button>
    </>
  );
}
```

Once the component mounts, the formula preview shows `a+b`. Click **Receive the rest** to see the fraction with `2` as the denominator.

## Streaming updates

For a live request, start with `useState('')` and pass the request's pending state as `streaming`. Keep one `AIMarkdown` per message and pass the full text so far as `content`.

| Data from your API       | Update React state                   |
| ------------------------ | ------------------------------------ |
| A new piece of text      | `setContent((text) => text + piece)` |
| The whole message so far | `setContent(snapshot)`               |

Set `streaming` to `false` on completion, cancellation or error. For a saved message, use `<AIMarkdown content="Hello **world**!" />`. Incremental parsing is on by default in the browser.

See [Streaming chat](https://ai-markdown.github.io/docs/guides/chat/?framework=react) for a working request with stop and retry, or [Read SSE events](https://ai-markdown.github.io/docs/guides/reading-sse/) to connect your own endpoint.

## Documentation

| Task                                           | React guides                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Show a cursor or smooth out bursts             | [`AIMarkdownStreamingCursor`](https://ai-markdown.github.io/docs/guides/streaming-cursor/?framework=react) · [`AIMarkdownSmoothStream`](https://ai-markdown.github.io/docs/guides/smooth-streaming/?framework=react)                                                       |
| Share links and footnotes across a tool call   | [`AIMarkdownDocuments`](https://ai-markdown.github.io/docs/guides/documents-and-references/?framework=react)                                                                                                                                                               |
| Customize tags, fonts or spacing               | [Custom components](https://ai-markdown.github.io/docs/guides/custom-components/?framework=react) · [Typography](https://ai-markdown.github.io/docs/guides/custom-typography/?framework=react) · [CSS variables](https://ai-markdown.github.io/docs/guides/design-tokens/) |
| Add highlighting, CSV export or image previews | [Code blocks](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=react) · [Tables](https://ai-markdown.github.io/docs/guides/tables/?framework=react) · [Images](https://ai-markdown.github.io/docs/guides/images/?framework=react)                          |
| Look up an API                                 | [Props](https://ai-markdown.github.io/docs/guides/api/react-props/) · [Hooks](https://ai-markdown.github.io/docs/guides/api/react-hooks/) · [Providers](https://ai-markdown.github.io/docs/react/#additive-providers)                                                      |

For Mantine 9 apps, [`@ai-markdown/react-mantine`](https://ai-markdown.github.io/docs/react/mantine/) includes themed typography, code blocks and diagrams.

## Optional diagram engines

The base component works without Mermaid. For `@ai-markdown/react/components` or `@ai-markdown/react/components/code`, run `pnpm add mermaid@^12.4.1` and [register the code block](https://ai-markdown.github.io/docs/guides/diagrams/?framework=react).

- For code without diagrams, import from `@ai-markdown/react/components/code/plain`.
- For Pele or Ondine without Mermaid, use [`@ai-markdown/react/components/code/independent`](https://ai-markdown.github.io/docs/guides/diagrams/?framework=react#use-another-engine).

## Compatibility

- Use React and React DOM `^19.0.0`. Builds and server rendering require Node.js `>=22.12.0`. The package ships ESM, CommonJS and TypeScript declarations.
- Core and Engine install automatically. You can omit `@ai-markdown/styles` if you supply all CSS yourself.
- In [React Server Components](https://ai-markdown.github.io/docs/guides/react-ssr/), keep state, callbacks and custom components behind a client boundary. A server component can pass plain text directly to `AIMarkdown`.
- `AIMarkdownDocuments` uses `WeakRef` and `FinalizationRegistry` when available. Without them, a document scope created by an abandoned render stays cached until a section registers and later releases it.
- To upgrade from `@ai-react-markdown`, see [Migration](https://ai-markdown.github.io/docs/guides/framework-transition/).

## License

MIT
