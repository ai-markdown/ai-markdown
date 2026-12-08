# Vue 快速开始

使用 Vue `^3.5.0`。服务端与构建环境需要 Node `>=22.12.0`。Vue 3.5 提供了用于服务端与水合标识对齐的 `useId()` API。

<span id="installation"></span>

## 安装

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.0 katex
```

<span id="render-markdown"></span>

## 渲染 Markdown

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/vue/styles.css';
import 'katex/dist/katex.min.css';

const content = ref('# Answer\n\n**Markdown**, $x^2$ and 中文.');
</script>

<template>
  <AIMarkdown :content="content" />
</template>
```

将累积的完整字符串作为 `content` 传入。由应用负责数据分帧、请求取消与重试。Vue 基础样式表提供代码块和表格样式。React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。KaTeX CSS 需单独引入。

Vue 适配器使用 `components` 选项和具名元素插槽进行定制。它不提供 React Context Hooks、`blockMemo` prop、React 排版变体或 Mantine 集成。Nuxt 特定的打包方式以及与 KeepAlive / Suspense 的组合需要单独的集成测试覆盖。

<span id="choose-your-next-task"></span>

## 下一步

[流式渲染](vue-streaming.md)、[自定义渲染](vue-customization.md)、[服务端渲染与生命周期](vue-ssr.md)，或查看 [Vue 参考](../reference/vue.md)。
