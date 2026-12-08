# Vue quick start

Use Vue `^3.5.0`. Server/build consumers need Node `>=22.12.0`. Vue 3.5 provides the `useId()` API used for server/hydration identity.

## Installation

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.0 katex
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

Vue uses `components` and named element slots for customization. Nested components can read the theme, streaming state and metadata with setup composables. Nuxt-specific packaging and KeepAlive/Suspense combinations require separate integration coverage.

## Choose your next task

[Streaming](vue-streaming.md), [custom rendering](vue-customization.md), [SSR and lifecycle](vue-ssr.md), or the [Vue reference](../reference/vue.md).
