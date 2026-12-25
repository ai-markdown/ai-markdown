# React quick start

Render a Markdown answer in React, then update it as more text arrives.

You need React and React DOM 19. Servers and build tools that load the package need Node `>=22.12.0`.

## Installation

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

With npm, run `npm install` with the same package list. `@ai-markdown/react` installs Core and Engine for you. KaTeX is a required peer dependency. Diagrams are optional, so you don't need Mermaid here.

## Render Markdown

Save this as `Answer.tsx` and render `<Answer />` on a page:

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

export function Answer() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

You should see a bold **world** and a typeset formula. `markdown.css` styles the text. The KaTeX stylesheet lays out the formula, so you can leave it out if you never show math.

In Next.js or another React Server Components app, put the component in a file that starts with `'use client'` and import the stylesheets where your framework allows global CSS. See [React SSR](react-ssr.md#use-a-client-boundary-in-rsc-applications).

## Update the answer

Keep the complete text in state and add each new piece to it. Replace `Answer.tsx` with this version, which receives an answer in two parts:

```tsx
import { useState } from 'react';
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const first = 'Rain **to';
const rest = 'day**. Distance: $d = vt$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <>
      <AIMarkdown content={content} />
      <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
        Receive the rest
      </button>
    </>
  );
}
```

At first you see `Rain **to`, because the bold phrase is unfinished. Select **Receive the rest** and the same paragraph becomes "Rain **today**." followed by a formula. Both parts belong to one answer, so they stay in one `<AIMarkdown>`.

In a real chat, also pass `streaming={true}` while the answer is being generated and `streaming={false}` when it ends. This tells features such as the cursor, formula previews and diagrams that more text may come. The page updates whenever `content` changes, with or without it.

<span id="choose-your-next-task"></span>

## Next steps in React

- **Connect a chat endpoint:** [build a streaming chat message](streaming-chat-example.md) with stop and error handling.
- **Add table download, highlighted code or diagrams:** [register only the components you need](rich-components.md). Without them, tables have no buttons and fenced code stays plain.
- **Change an element:** [use your own React component](custom-components.md).
- **Render on the server:** [match the server and first client render](react-ssr.md).
- **Look up a prop or import:** [React reference](../reference/react.md).
