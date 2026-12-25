# Vue quick start

Render a Markdown answer in a Vue single-file component, then update it as more text arrives.

Use Vue 3.5.13 or a later Vue 3 release. `@ai-markdown/vue@3.13.2` still accepts `^3.5.0`, so your package manager may not warn about an older patch. On those older patches, unmounting the smooth streaming component can throw an error. Servers and build tools that load the package need Node `>=22.12.0`.

## Installation

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

With npm, run `npm install` with the same package list. `@ai-markdown/vue` installs Core and Engine for you. KaTeX is a required peer dependency. Diagrams are optional, so you don't need Mermaid here.

## Render Markdown

Save this as `Answer.vue` and render `<Answer />` on a page:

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

At first you see `Rain **to`, because the bold phrase is unfinished. Select **Receive the rest** and the same paragraph becomes "Rain **today**." followed by a formula.

`markdown.css` styles the text. The KaTeX stylesheet lays out the formula, so you can leave it out if you never show math.

## Update the answer

The example keeps the complete text in one `ref` and adds the new piece with `content += rest`. Do the same for each piece your application receives. If your SDK sends the full text every time, assign it with `content.value = text` in the script.

Both parts belong to one answer, so they stay in one `<AIMarkdown>`. In a real chat, also bind `:streaming="streaming"` and keep that value `true` until the answer ends. This tells features such as the cursor, formula previews and diagrams that more text may come. The page updates whenever `content` changes, with or without it.

<span id="choose-your-next-task"></span>

## Next steps in Vue

- **Connect a chat endpoint:** [build `ChatMessage.vue`](vue-streaming.md#stream-a-chat-response-over-sse) with stop and error handling.
- **Smooth the text or show a cursor:** [use the smooth component](vue-streaming.md#smooth-the-visible-output) or [turn on the cursor](streaming-cursor.md).
- **Add table download, highlighted code or diagrams:** [register only the components you need](rich-components.md#vue). Without them, tables have no buttons and fenced code stays plain.
- **Change an element:** [use a Vue component or a slot](vue-customization.md).
- **Render on the server, or use `<KeepAlive>` or `<Suspense>`:** [Vue SSR and lifecycle](vue-ssr.md).
- **Look up a prop, event or composable:** [Vue reference](../reference/vue.md).

Upgrading from `3.10.0` or earlier? Plugin imports and theme props changed in `3.11.0`. Run `pnpm list @ai-markdown/vue` to check your version, then follow the [Vue migration guide](framework-transition.md#vue-adapter-migration).
