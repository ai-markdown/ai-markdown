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

默认按分块注册时已连接的 DOM 节点顺序排列。即使虚拟列表中的行先后乱序挂载，重新挂载的行也会回到页面上的对应位置。

如果各分块所在的根节点无法比较先后、只按 key 移动章节而不重新挂载、注册时排版节点尚不存在，或通过 `<Teleport>` 把内容显示在别处，请给每个分块设置 `documentIndex`。

示例中，key 标识章节，索引表示它在数组中的当前位置，即使重新排列数组也能按新顺序编号。只有同一容器内使用相同非空 ID 的分块才会协调。

引用可以先于定义出现。已挂载的贡献提供规范的链接目标、全局脚注编号和出现序号 ID。切换 `documentId` 会释放旧注册，卸载会释放贡献与订阅。

<span id="vue-specific-behavior"></span>

## Vue 特有行为

每个组件独立解析传入的源文本。跨分块共享引用和脚注需要开启 `blockMemo`。默认保留未被引用的脚注。在文档容器内，容器的 `preserveOrphanReferences` 设置优先于各分块自身的设置。

嵌套 `AIMarkdownDocuments` 会在开发环境抛出异常。在生产环境会记录错误，内层容器不起作用，分块仍归外层管理。需要隔离文档时，可使用并列的容器，也可以在同一容器内使用不同的文档 ID。

<span id="coordinate-smooth-sections"></span>

## 让章节依次显示

在同一容器内为每个需要控制节奏的章节使用 `AIMarkdownSmoothStream`，并为各参与者传入相同的显式文档 ID。`smoothCoordination` 默认为 `true`，也可以通过 `useDocumentSmoothStream` 接入自定义封装层。

- 空内容挂载的章节需要等前面已注册的平滑章节停止生成并显示完毕。
- 已有内容的章节挂载时，已有内容保持可见。
- 显示轮次按注册顺序分配。同一次更新中挂载或重新激活的分块按页面顺序注册，缺少锚点或锚点未连接的分块排在最后。`documentIndex` 只控制引用顺序。
- 同一次注册完成后不会重新排队。需要开始全新队列时，应使用新的组件身份。
- `:smooth-coordination="false"` 关闭轮流呈现，但保留基础渲染器的文档引用身份。

排队中的分块渲染为空，在文档中保留自己的位置，直到轮到它显示。输入尚未到达时，可用 `smoothWaiting` 预留轮次。在容器上设置 `:smooth-turn-taking="false"` 可让各分块独立显示。详见 [Vue 流式指南](vue-streaming.md)。

<span id="account-for-server-rendering"></span>

## 考虑服务端渲染

SSR 和首次水合只渲染本地内容与本地脚注，不发布贡献；跨章节的定义在已挂载的贡献提交后才可用。如果纯服务端输出就必须包含已解析的引用，请用一个组件渲染完整文档。

支持的边界见 [Vue 服务端渲染（SSR）与生命周期](vue-ssr.md)；晚到定义、定义替换、文档切换和隔离的示例见 [Vue 示例](storybook:vue/)。
