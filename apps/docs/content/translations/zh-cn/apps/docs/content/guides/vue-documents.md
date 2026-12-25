# Vue 文档与引用

只有当一份逻辑文档需要由多个独立解析的渲染器展示时，才使用这种模式，例如正文段落之间穿插工具卡片。请先阅读[文档与引用](documents-and-references.md)；任意切分的网络 chunk 仍应累积成一个源字符串。

<span id="share-definitions-across-sections"></span>

## 在章节间共享定义

把各章节放进同一个 `AIMarkdownDocuments`，并设置相同的 `document-id`。在下面的例子里，来源晚于引用它的正文到达，之后还可以撤销：

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const sections = ref([{ id: 'claim', content: 'A claim[^source] and [site][url].' }]);
const hasSource = computed(() => sections.value.some((section) => section.id === 'source'));

function addSource(title: string, url: string) {
  sections.value.push({ id: 'source', content: `[^source]: ${title}\n\n[url]: ${url}` });
}
function withdrawSource() {
  sections.value = sections.value.filter((section) => section.id !== 'source');
}
</script>

<template>
  <button type="button" :disabled="hasSource" @click="addSource('Draft report', 'https://example.com/draft')">
    Add draft
  </button>
  <button type="button" :disabled="!hasSource" @click="withdrawSource">Withdraw</button>
  <button type="button" :disabled="hasSource" @click="addSource('Final report', 'https://example.com/final')">
    Add final
  </button>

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

<span id="add-and-withdraw-a-late-source"></span>

## 添加和撤销后到的来源

依次点击按钮。第一段的文本始终没有改动，其中的引用却会随来源变化：

| 步骤      | 第一段                                      | 脚注列表     |
| --------- | ------------------------------------------- | ------------ |
| 初始      | `[^source]` 和 `[site][url]` 显示为普通文本 | 无           |
| Add draft | 出现脚注标记 1，“site”链接到 `/draft`       | Draft report |
| Withdraw  | 恢复为普通文本                              | 无           |
| Add final | 出现脚注标记 1，“site”链接到 `/final`       | Final report |

来源只在所在章节挂载期间有效。用 `v-if` 移除、在虚拟列表中滚出可视范围，或被 `KeepAlive` 缓存，效果都与 **Withdraw** 相同。如果引用必须一直有效，请把定义放在始终挂载的章节里。

更改章节的 `document-id` 会释放原来的注册，它的定义随后归入新文档。

<span id="give-each-section-a-stable-identity"></span>

## 为章节使用稳定的标识

key 应当属于章节本身，例如数据库 ID。示例中，key 标识章节，索引表示它在数组中的当前位置，即使重新排列数组也能按新顺序编号。

默认按分块注册时已连接的 DOM 节点顺序排列。即使虚拟列表中的行先后乱序挂载，重新挂载的行也会回到页面上的对应位置。

如果各分块所在的根节点无法比较先后、只按 key 移动章节而不重新挂载、注册时排版节点尚不存在，或通过 `<Teleport>` 把内容显示在别处，请给每个分块设置 `documentIndex`。

<span id="vue-specific-behavior"></span>

## Vue 特有行为

每个组件独立解析传入的源文本。跨分块共享引用和脚注需要开启 `blockMemo`。默认保留未被引用的脚注。在文档容器内，容器的 `preserveOrphanReferences` 设置优先于各分块自身的设置。

嵌套 `AIMarkdownDocuments` 会在开发环境抛出异常。在生产环境会记录错误，内层容器不起作用，分块仍归外层管理。需要隔离文档时，可使用并列的容器，也可以在同一容器内使用不同的文档 ID。只有同一容器内使用相同非空 ID 的分块才会协调。

如果自己的组件要读取已注册的定义，例如来源面板，请使用 [`useDocumentRegistry`](../reference/vue.md#usedocumentregistry)。

<span id="coordinate-smooth-sections"></span>

## 让章节依次显示

在同一容器内为每个需要控制节奏的章节使用 `AIMarkdownSmoothStream`，并为各参与者传入相同的显式文档 ID。`smoothCoordination` 默认为 `true`，自定义封装层也可以通过 [`useDocumentSmoothStream`](../reference/vue.md#usedocumentsmoothstream) 加入轮流显示。

- 空内容挂载的章节需要等前面已注册的平滑章节停止生成并显示完毕。
- 已有内容的章节挂载时，已有内容保持可见。
- 显示轮次按注册顺序分配。同一次更新中挂载或重新激活的分块按页面顺序注册，缺少锚点或锚点未连接的分块排在最后。`documentIndex` 只控制引用顺序。
- 同一次注册完成后不会重新排队。需要开始全新队列时，应使用新的组件身份。
- `:smooth-coordination="false"` 关闭轮流显示，但保留基础渲染器的文档引用身份。

排队中的分块渲染为空，在文档中保留自己的位置，直到轮到它显示。输入尚未到达时，可用 `smoothWaiting` 预留轮次。在容器上设置 `:smooth-turn-taking="false"` 可让各分块独立显示。详见 [Vue 流式指南](vue-streaming.md)。

如果后面的章节一直空白，请检查前面每个章节的 `streaming` 是否都变为 `false`。有一个章节没有结束，队列就会停在那里。

<span id="cache-and-restore-a-section"></span>

## 缓存并恢复章节

被 `<KeepAlive>` 缓存的章节会退出文档，其余脚注重新编号，下一个平滑章节可以开始显示。恢复后，章节回到页面上的原位置，只显示了一部分的内容从停下的地方继续。可以运行 [KeepAlive 示例](vue-ssr.md#keepalive)查看效果。

<span id="account-for-server-rendering"></span>

## 考虑服务端渲染

SSR 和首次水合只渲染本地内容与本地脚注，不发布贡献；跨章节的定义在已挂载的贡献提交后才可用。两者的差别见[前两帧对照](vue-ssr.md#first-two-frames)。如果纯服务端输出就必须包含已解析的引用，请用一个组件渲染完整文档。

支持的边界见 [Vue 服务端渲染（SSR）与生命周期](vue-ssr.md)；晚到定义、定义替换、文档切换和隔离的示例见 [Vue 示例](storybook:vue/)。
