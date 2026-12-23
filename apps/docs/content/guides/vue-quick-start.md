# Vue quick start

Use Vue `^3.5.13`. Server/build consumers need Node `>=22.12.0`. Vue 3.5 provides the `useId()` API used for server/hydration identity.

When upgrading from `3.10.0` to `3.11.0`, update plugin imports and theme props together. Check your version with `pnpm list @ai-markdown/vue` and follow the [Vue migration guide](framework-transition.md#vue-adapter-migration).

## Installation

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

## Render Markdown

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const content = ref('# Answer\n\n**Markdown**, $x^2$ and 中文.');
</script>

<template>
  <AIMarkdown :content="content" />
</template>
```

Pass the complete accumulated string as `content`. Your application owns transport framing, cancellation and retries. React and Vue share the default typography and design tokens. The cursor is opt-in in both React and Vue. In Vue, pass `:streaming-cursor="AIMarkdownStreamingCursor"` to show the default indicator while streaming. Without `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`, the dot and stalled ring are visible and static. Import either stylesheet to animate them. KaTeX CSS is separate.

Vue uses `customComponents` and named element slots for customization. Call `useAIMarkdown()` in a descendant’s setup for the document, metadata, state, theme and behaviors. See [shared configuration](../reference/vue.md#application-state-and-shared-configuration) to set up providers and reuse a component map. Nuxt-specific packaging requires separate integration coverage.

Vue supports `<KeepAlive>` and `<Suspense>`. A cached chunk leaves the document, giving up its footnote numbers, the shared footer and its smooth-stream turn. On activation it returns to its page position. A chunk already admitted to the stream resumes from its retained progress. A queued chunk still waits for admission. An async chunk under `<Suspense>` joins in page order when its branch resolves.

## Choose your next task

[Streaming](vue-streaming.md), [custom rendering](vue-customization.md), [SSR and lifecycle](vue-ssr.md), or the [Vue reference](../reference/vue.md).
