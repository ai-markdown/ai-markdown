# @ai-markdown/vue

[Quick start](https://ai-markdown.github.io/docs/guides/quick-start/?framework=vue) · [API reference](https://ai-markdown.github.io/docs/vue/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/vue/) · [Examples](https://ai-markdown.github.io/examples/)

[![@ai-markdown/vue stable](https://img.shields.io/npm/v/@ai-markdown/vue?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue?activeTab=versions)
[![@ai-markdown/vue monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/vue?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/vue)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

[![Vue ^3.5.13](https://img.shields.io/badge/Vue-%5E3.5.13-42b883?logo=vuedotjs&logoColor=white)](#requirements-and-dependencies)

Render Markdown as it arrives in a Vue 3 app. `AIMarkdown` previews unfinished formulas and reuses finished blocks. Customize the output with named slots or Vue components.

## Installation

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

Use Vue 3.5.13 or later in the 3.x series. Install `katex` even for messages without math. Only formulas need its stylesheet. Match `@ai-markdown/styles` to your `@ai-markdown/vue` version.

## Minimal component

Save this as `Answer.vue` and render `<Answer />`. It simulates two updates without a server.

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

Once the component mounts, the formula preview shows `a+b`. Click **Receive the rest** to see the fraction with `2` as the denominator.

## Streaming updates

For a live request, start with `const content = ref('')` and bind `:streaming` to the request's pending state. Keep one `AIMarkdown` per message and pass the full text so far as `:content="content"`.

| Data from your API       | Update the ref in `<script setup>` |
| ------------------------ | ---------------------------------- |
| A new piece of text      | `content.value += piece`           |
| The whole message so far | `content.value = snapshot`         |

Set `streaming` to `false` on completion, cancellation or error. For a saved message, use `<AIMarkdown content="Hello **world**!" />`.

See [Streaming chat](https://ai-markdown.github.io/docs/guides/chat/?framework=vue) for a working request with stop and retry, or [Read SSE events](https://ai-markdown.github.io/docs/guides/reading-sse/) to connect your own endpoint.

## Documentation

| Task                                           | Vue guides                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Show a cursor or smooth out bursts             | [`AIMarkdownStreamingCursor`](https://ai-markdown.github.io/docs/guides/streaming-cursor/?framework=vue) · [`AIMarkdownSmoothStream`](https://ai-markdown.github.io/docs/guides/smooth-streaming/?framework=vue)                            |
| Share links and footnotes across a tool call   | [`AIMarkdownDocuments`](https://ai-markdown.github.io/docs/guides/documents-and-references/?framework=vue)                                                                                                                                  |
| Replace a tag or read message metadata         | [Components and slots](https://ai-markdown.github.io/docs/guides/custom-components/?framework=vue) · [`useAIMarkdown()`](https://ai-markdown.github.io/docs/vue/#useaimarkdown)                                                             |
| Change fonts, spacing or the wrapper           | [Typography](https://ai-markdown.github.io/docs/guides/custom-typography/?framework=vue) · [CSS variables](https://ai-markdown.github.io/docs/guides/design-tokens/)                                                                        |
| Add highlighting, CSV export or image previews | [Code blocks](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=vue) · [Tables](https://ai-markdown.github.io/docs/guides/tables/?framework=vue) · [Images](https://ai-markdown.github.io/docs/guides/images/?framework=vue) |
| Look up an API                                 | [Props](https://ai-markdown.github.io/docs/vue/#component-props) · [Composables](https://ai-markdown.github.io/docs/vue/#composable-reference) · [Providers](https://ai-markdown.github.io/docs/vue/#providers)                             |

## Optional diagram engines

The base component works without Mermaid. For `@ai-markdown/vue/components` or `@ai-markdown/vue/components/code`, run `pnpm add mermaid@^12.4.1` and [register the code block](https://ai-markdown.github.io/docs/guides/diagrams/?framework=vue).

- For code without diagrams, import from `@ai-markdown/vue/components/code/plain`.
- For Pele or Ondine without Mermaid, use [`@ai-markdown/vue/components/code/independent`](https://ai-markdown.github.io/docs/guides/diagrams/?framework=vue#use-another-engine).

## Requirements and dependencies

- Builds and server rendering require Node.js `>=22.12.0`. The package ships ESM, CommonJS and TypeScript declarations.
- Core and Engine install automatically. You can omit `@ai-markdown/styles` if you supply all CSS yourself.
- For hydration, `<KeepAlive>`, `<Suspense>` and Nuxt setup, see [Vue server rendering](https://ai-markdown.github.io/docs/guides/vue-ssr/). The test suite does not cover Nuxt.
- Upgrading from an older adapter? Check [Vue migration](https://ai-markdown.github.io/docs/guides/framework-transition/#vue-adapter-migration) for changes to plugins, theme props and composables.

## License

MIT
