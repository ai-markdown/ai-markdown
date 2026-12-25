# Quick start

Install a package, render a message and update it as text arrives. Examples have a tab for each framework. Select one once, and the other pages use it too.

<span id="set-up-without-diagrams"></span>

## Installation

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
  react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

- Requires React 19 and Mantine 9. In an existing Mantine app, add only the missing packages.
- Keep `@ai-markdown/react-mantine` and `@ai-markdown/react` on the same version.
- `mermaid` is needed at build time even without diagrams. To leave it out, see [Leave Mermaid out](diagrams.md?framework=mantine#leave-mermaid-out).

<!-- /framework-tabs -->

- KaTeX is a required peer dependency.
- Servers and build tools need Node `>=22.12.0`.
- With npm, pass the same package list to `npm install`.

<span id="what-each-stylesheet-does"></span>

## Render Markdown

<!-- framework-tabs -->

**React**

`Answer.tsx`

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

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
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';
</script>

<template>
  <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />
</template>
```

**React + Mantine**

`Answer.tsx`

```tsx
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

If the app already has a `MantineProvider`, add only `CodeHighlightAdapterProvider` inside it.

Keep the stylesheets in this order:

| Stylesheet                              | Contents                                                                                                     |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `highlight.js/styles/github.css`        | Code colors for light pages. See [light and dark themes](code-blocks.md#light-and-dark-themes) for dark mode |
| `@mantine/core/styles.css`              | Mantine base styles                                                                                          |
| `@mantine/code-highlight/styles.css`    | Code block layout and controls                                                                               |
| `@ai-markdown/react-mantine/styles.css` | Markdown spacing, diagrams and cursor. Replaces `@ai-markdown/styles`                                        |

<!-- /framework-tabs -->

The page shows a bold **world** and a typeset formula. The KaTeX stylesheet is needed only for formulas.

<span id="update-the-answer"></span>

## Streaming updates

Keep all text received so far in state and append each new piece:

<!-- framework-tabs -->

**React**

Replace `Answer.tsx`. In a React Server Components app, add `'use client'` at the top:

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

**Vue**

Replace `Answer.vue`:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const first = 'Rain **to';
const rest = 'day**. Distance: $d = vt$';
const content = ref(first);
</script>

<template>
  <AIMarkdown :content="content" />
  <button type="button" :disabled="content !== first" @click="content += rest">Receive the rest</button>
</template>
```

**React + Mantine**

In `Answer.tsx`, add `import { useState } from 'react';` and replace everything from `const content` on:

```tsx
const first = 'Rain **to';
const rest = 'day**. Distance: $d = vt$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} />
        <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
          Receive the rest
        </button>
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

`Rain **to` becomes "Rain **today**." in the same paragraph after the click.

- Use one component per message, however many pieces arrive.
- If the SDK sends the full text every time, assign it instead of appending.
- Set `streaming` to `true` while text is arriving and to `false` when it ends. The [cursor](streaming-cursor.md), [formula preview](incomplete-markdown.md) and diagrams use it.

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
