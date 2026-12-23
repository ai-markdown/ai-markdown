# Vue 快速开始

使用 Vue `^3.5.13`。服务端与构建环境需要 Node `>=22.12.0`。Vue 3.5 提供了用于服务端与水合标识对齐的 `useId()` API。

从 `3.10.0` 升级到 `3.11.0` 时，请一起更新插件导入路径和排版属性。用 `pnpm list @ai-markdown/vue` 确认当前版本，按 [Vue 迁移指南](framework-transition.md#vue-adapter-migration) 操作。

<span id="installation"></span>

## 安装

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

<span id="render-markdown"></span>

## 渲染 Markdown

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

将累积的完整字符串作为 `content` 传入。由应用负责数据分帧、请求取消与重试。React 和 Vue 共用默认排版和设计变量。React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。KaTeX CSS 需单独引入。

Vue 适配器使用 `customComponents` 选项和具名元素插槽进行定制。在后代组件的 setup 中调用 `useAIMarkdown()`，可以读取文档、元数据、状态、主题和行为。配置 Provider 和复用组件映射的方法见[共享配置](../reference/vue.md#application-state-and-shared-configuration)。Nuxt 专用打包仍需单独验证。

Vue 支持 `<KeepAlive>` 和 `<Suspense>`。分块被缓存时会暂时退出文档，不占用脚注编号、不渲染汇总脚注区，并让出平滑流式输出的轮次。重新激活后，分块回到页面上的对应位置。已经轮到的分块从上次显示的位置继续，仍在排队的分块则继续等待。`<Suspense>` 中的异步分块在分支就绪后按页面位置加入文档。

<span id="choose-your-next-task"></span>

## 下一步

[流式渲染](vue-streaming.md)、[自定义渲染](vue-customization.md)、[服务端渲染与生命周期](vue-ssr.md)，或查看 [Vue 参考](../reference/vue.md)。
