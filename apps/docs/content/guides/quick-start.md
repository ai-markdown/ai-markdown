# Quick start

Install the packages for your framework, render a message and update it as text arrives. Your tab selection carries over to other pages.

To parse Markdown or generate HTML in Node.js, start with [Engine and Core without a framework](engine-and-core.md).

<span id="set-up-without-diagrams"></span>

## Installation

- Install KaTeX even if your content has no formulas.
- Servers and build tools need Node `>=22.12.0`.
- With npm, pass the same package list to `npm install`.

<!-- framework-tabs -->

**React**

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

Requires React and React DOM 19.

**Vue**

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

Requires Vue 3.5.13 or a later Vue 3 release. `@ai-markdown/vue@3.13.2` also accepts older 3.5 patches, but unmounting the smooth streaming component can throw there.

For an upgrade from `3.10.0` or earlier, see the [Vue migration](framework-transition.md#vue-adapter-migration).

**React + Mantine**

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19.2.0 react-dom@^19.2.0 \
  @mantine/core@^9 @mantine/hooks@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

- In an existing Mantine 9 app, check the peer dependencies of your version. For example, Mantine 9.9.1 requires React and React DOM `^19.2.0`.
- Keep `@mantine/core`, `@mantine/hooks` and `@mantine/code-highlight` on the same version.
- Keep `@ai-markdown/react-mantine` and `@ai-markdown/react` on the same version.
- Install `mermaid` for the default entry. Without it, some bundlers fail while Vite builds the app without working diagrams. See [Leave Mermaid out](diagrams.md?framework=mantine#leave-mermaid-out).

<!-- /framework-tabs -->

<span id="what-each-stylesheet-does"></span>

## Render Markdown

<!-- framework-tabs -->

**React**

`Answer.tsx`

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export function Answer() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

This component also works in a server component, for example in Next.js, because its props are plain strings. Start the file with `'use client'` when it uses state, callbacks or custom components. See [React server rendering](react-ssr.md#use-a-client-boundary-in-rsc-applications).

**Vue**

`Answer.vue`

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
</script>

<template>
  <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />
</template>
```

**React + Mantine**

`Answer.tsx`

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

If the app already has a `MantineProvider`, add only `CodeHighlightAdapterProvider` inside it. In apps with React Server Components, keep `'use client'` because the adapter contains functions.

Keep the stylesheets in this order:

| Stylesheet                              | Contents                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `highlight.js/styles/github.css`        | Code colors for light pages. See [light and dark themes](code-blocks.md#light-and-dark-themes) for dark mode |
| `@mantine/core/styles.css`              | Mantine base styles                                                                                          |
| `@mantine/code-highlight/styles.css`    | Code block layout and controls                                                                               |
| `@ai-markdown/react-mantine/styles.css` | Markdown spacing, diagrams and cursor. Replaces `markdown.css`                                               |

<!-- /framework-tabs -->

The page shows a bold **world** and a typeset formula. The KaTeX stylesheet is needed only for formulas.

<span id="update-the-answer"></span>

## Streaming updates

Keep all text received so far in state and append each new piece. This example receives a message in two pieces.

<!-- framework-tabs -->

**React**

Replace `Answer.tsx`.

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

**Vue**

Replace `Answer.vue`.

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

const first = 'Mean: $\\frac{a+b';
const rest = '}{2}$';
const content = ref(first);
</script>

<template>
  <AIMarkdown :content="content" :streaming="content === first" />
  <button type="button" :disabled="content !== first" @click="content += rest">Receive the rest</button>
</template>
```

**React + Mantine**

In `Answer.tsx`, add `import { useState } from 'react';` after `'use client'`. Replace the rest of the file starting at `const content`.

```tsx
const first = 'Mean: $\\frac{a+b';
const rest = '}{2}$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} streaming={content === first} />
        <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
          Receive the rest
        </button>
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

The first piece shows a [formula preview](incomplete-markdown.md#formulas) with just the numerator `a+b`. Click the button to add the denominator `2` and set `streaming` to `false`.

- Use one component per message, however many pieces arrive.
- If the SDK sends the full text every time, assign it instead of appending.
- For a live stream, use the [request state](streaming-input.md#finish-cancel-and-start-again) for `streaming`. Set it to `true` while receiving text and `false` when the request finishes, stops or fails.
- `streaming` controls formula previews, diagrams and the optional [cursor](streaming-cursor.md). [Incremental parsing](rendering-and-performance.md) is on by default.

<span id="choose-your-next-task"></span>
<span id="next-steps-in-react"></span>
<span id="next-steps-in-vue"></span>
<span id="next-steps-with-mantine"></span>

## Next steps

- [Streaming chat](chat.md): connect your endpoint or the Vercel AI SDK, with stop, retry and error handling.
- [Smooth output](smooth-streaming.md) and [streaming cursor](streaming-cursor.md)
- [Code blocks](code-blocks.md), [diagrams](diagrams.md), [tables](tables.md) and [images](images.md): highlighting, copy buttons, CSV download and previews.
- [Styling](custom-typography.md) and [custom components](custom-components.md)
- [Mantine color scheme](../reference/react-mantine.md#color-scheme-integration)
- Server rendering: [React](react-ssr.md) or [Vue](vue-ssr.md)
- API: [React](../reference/react.md), [Vue](../reference/vue.md) or [Mantine](../reference/react-mantine.md)
