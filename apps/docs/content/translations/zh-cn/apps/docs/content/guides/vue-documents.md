# Vue 文档与引用

只有当一份逻辑文档需要由多个独立解析的渲染器展示时，才使用这种模式。请先阅读[文档与引用](documents-and-references.md)；任意切分的网络 chunk 仍应累积成一个源字符串。

<span id="share-definitions-across-sections"></span>

## 在章节间共享定义

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const sections = ref([
  { id: 'claim', content: 'A claim[^source] and [site][url].' },
  { id: 'sources', content: '[^source]: Shared citation\n\n[url]: https://example.com' },
]);
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown
      v-for="(section, index) in sections"
      :key="section.id"
      :content="section.content"
      document-id="answer-1"
      :document-index="index"
    />
  </AIMarkdownDocuments>
</template>
```

稳定的 key 跟随章节身份，`documentIndex` 跟随章节当前位置。更新或删除 `sections` 中的条目，即可更新它们的贡献。显式 ID 只在当前容器内协调；另一个容器即使用了相同 ID，也属于独立文档。

引用可以先于定义出现。已挂载的贡献提供规范的链接目标、全局脚注编号和出现序号 ID。切换 `documentId` 会释放旧注册，卸载会释放贡献与订阅。

<span id="vue-specific-behavior"></span>

## Vue 特有行为

每个组件仍解析自己的字符串，容器不会拼接被截断的代码围栏、公式或表格。Vue 不暴露 React 的 `blockMemo`，协调并不依赖该 prop。`AIMarkdownDocuments` 接受 `preserveOrphanReferences`（默认 `true`），并应用于其下的每个章节，优先级高于各章节自身的 `preserveOrphanReferences`，与 React 的 `<AIMarkdownDocuments>` 一致；在容器之外，则使用渲染器自身的 prop，默认 `false`。

<span id="coordinate-smooth-sections"></span>

## 让章节依次显示

在同一容器内为每个需要控制节奏的章节使用 `AIMarkdownSmoothStream`，并为各参与者传入相同的显式文档 ID。`coordinate` 默认为 `true`，也可以通过 `useDocumentSmoothStream` 接入自定义封装层。

- 空内容挂载的章节需要等前面已注册的平滑章节停止生成并显示完毕。
- 已有内容的章节挂载时，已有内容保持可见。
- 显示顺序由注册顺序决定；`documentIndex` 只调整引用顺序，不调整显示轮次。
- 同一次注册完成后不会重新排队。需要开始全新队列时，应使用新的组件身份。
- `:coordinate="false"` 关闭轮流呈现，但保留基础渲染器的文档引用身份。

用 `waiting` 插槽显示排队中的内容，向活动的渲染器传入 `:streaming-cursor="AIMarkdownStreamingCursor"` 以显示光标。节奏控制和自定义组合式函数见 [Vue 流式指南](vue-streaming.md)。

<span id="account-for-server-rendering"></span>

## 考虑服务端渲染

SSR 和首次水合只渲染本地内容与本地脚注，不发布贡献；跨章节的定义在已挂载的贡献提交后才可用。如果纯服务端输出就必须包含已解析的引用，请用一个组件渲染完整文档。

支持的边界见 [Vue 服务端渲染（SSR）与生命周期](vue-ssr.md)；晚到定义、定义替换、文档切换和隔离的示例见 [Vue 示例](storybook:vue/)。
