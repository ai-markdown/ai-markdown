# Quick start

Install the package, show one Markdown answer, then update it as more text arrives. Pick your framework once, and the tabs on other pages follow it.

## Installation

<!-- framework-tabs -->

**React**

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

Use React and React DOM 19.

**Vue**

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

Use Vue 3.5.13 or a later Vue 3 release. `@ai-markdown/vue@3.13.2` still accepts `^3.5.0`, so your package manager may not warn about an older patch. On those older patches, unmounting the smooth streaming component can throw an error.

Upgrading from `3.10.0` or earlier? Follow the [Vue migration guide](framework-transition.md#vue-adapter-migration), because plugin imports and theme props changed in `3.11.0`.

**React + Mantine**

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

Use React and React DOM 19 with Mantine 9. Keep `@ai-markdown/react-mantine` and `@ai-markdown/react` on the same version. In an existing Mantine app, add only the packages you don't have.

<span id="set-up-without-diagrams"></span>

Bundlers need `mermaid` even if your answers contain no diagrams, because the default component can draw them. To leave it out, use the [setup without diagrams](mantine-code-blocks.md#highlight-code-without-diagrams).

<!-- /framework-tabs -->

With npm, run `npm install` with the same package list. KaTeX is a required peer dependency. Servers and build tools that load the packages need Node `>=22.12.0`.

## Render Markdown

Save this file and render `<Answer />` on a page:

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

In Next.js or another React Server Components app, start the file with `'use client'` and import the stylesheets where your framework allows global CSS. See [React SSR](react-ssr.md#use-a-client-boundary-in-rsc-applications).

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

You also get a code block labelled `js`, with colors. If your app already has a `MantineProvider`, keep that one and add `CodeHighlightAdapterProvider` inside it. Create the adapter outside the component.

<span id="what-each-stylesheet-does"></span>

Keep the stylesheets in this order:

| Stylesheet                              | What it provides                                                                                                                               |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `highlight.js/styles/github.css`        | Code colors for a light page. Import it first, so that Mantine controls the background and spacing. For a dark mode, load a dark theme as well |
| `@mantine/core/styles.css`              | Mantine's base styles                                                                                                                          |
| `@mantine/code-highlight/styles.css`    | The code block's layout and controls                                                                                                           |
| `@ai-markdown/react-mantine/styles.css` | Markdown spacing, diagrams and the streaming cursor. It replaces `@ai-markdown/styles`                                                         |

<!-- /framework-tabs -->

You should see a bold **world** and a typeset formula. The KaTeX stylesheet lays out the formula, so you can leave it out if you never show math.

## Update the answer

Keep the complete text in state and add each new piece to it. This version receives an answer in two parts:

<!-- framework-tabs -->

**React**

Replace `Answer.tsx`:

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

At first you see `Rain **to`, because the bold phrase is unfinished. Select **Receive the rest** and the same paragraph becomes "Rain **today**." followed by a formula. Both parts belong to one answer, so they stay in one component.

If your SDK sends the full text every time, assign it instead of adding it.

In a real chat, also set the `streaming` prop to `true` while the answer is being generated and to `false` when it ends. The cursor, formula previews and diagrams use it to know that more text may come. The page updates whenever `content` changes, with or without it.

<span id="choose-your-next-task"></span>
<span id="next-steps-in-react"></span>
<span id="next-steps-in-vue"></span>
<span id="next-steps-with-mantine"></span>

## Next steps

| You want to                                    | Read                                                                                                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connect a chat endpoint, with stop and errors  | [React chat](streaming-chat-example.md) · [Vue chat](vue-streaming.md) · [chat with Mantine](streaming-chat-example.md#render-with-mantine)                         |
| Smooth the text or show a cursor               | [Smooth output](smooth-streaming.md) · [streaming cursor](streaming-cursor.md)                                                                                      |
| Highlight code and let readers copy it         | [Code blocks](code-blocks.md)                                                                                                                                       |
| Add table download, diagrams or image previews | [Diagrams, images and tables](rich-components.md) · [Mantine diagrams](mantine-code-blocks.md)                                                                      |
| Change how an element looks or works           | [React components](custom-components.md) · [Vue components and slots](vue-customization.md) · [Mantine components](../reference/react-mantine.md#custom-components) |
| Follow your Mantine color scheme               | [Color scheme integration](../reference/react-mantine.md#color-scheme-integration)                                                                                  |
| Render on the server                           | [React](react-ssr.md) · [Vue, with `<KeepAlive>` and `<Suspense>`](vue-ssr.md)                                                                                      |
| Look up a prop or import                       | [React](../reference/react.md) · [Vue](../reference/vue.md) · [Mantine](../reference/react-mantine.md)                                                              |

In React and Vue, tables have no buttons and fenced code stays plain until you add those components.
