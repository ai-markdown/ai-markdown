# Vue 快速开始

用 Vue 单文件组件显示一条 Markdown 回答，再随着新文本到达更新它。

请使用 Vue 3.5.13 或更高的 Vue 3 版本。`@ai-markdown/vue@3.13.2` 仍接受 `^3.5.0`，所以 Vue 补丁版本较旧时，包管理器可能不会提示。在这些旧版本中，卸载平滑流式组件时可能报错。加载这个包的服务端和构建工具需要 Node `>=22.12.0`。

<span id="installation"></span>

## 安装

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

使用 npm 时，把同一组包名交给 `npm install`。`@ai-markdown/vue` 会自动安装 Core 和 Engine。KaTeX 是必需的对等依赖。图表是可选功能，这里不用安装 Mermaid。

<span id="render-markdown"></span>

## 渲染 Markdown

把下面的代码保存为 `Answer.vue`，在页面中渲染 `<Answer />`：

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

一开始显示 `Rain **to`，因为粗体还没写完。点击 **Receive the rest** 后，同一个段落变成“Rain **today**.”，后面跟着一条公式。

`markdown.css` 提供正文样式。KaTeX 样式表负责公式排版，从不显示公式的应用可以不引入。

<span id="update-the-answer"></span>

## 更新回答

这个例子把完整文本放在一个 `ref` 里，用 `content += rest` 接上新的一段。应用每收到一段都可以这样做。如果 SDK 每次给出的是全文，就在脚本中用 `content.value = text` 直接赋值。

两部分属于同一条回答，所以始终只用一个 `<AIMarkdown>`。在真实的聊天中，还要绑定 `:streaming="streaming"`，并在回答结束前让它保持 `true`。光标、公式预览和图表等功能据此判断后面是否还有文字。无论是否绑定它，`content` 变化时页面都会更新。

<span id="choose-your-next-task"></span>
<span id="下一步"></span>
<span id="next-steps-in-vue"></span>

## 接下来在 Vue 中做什么

- **接入聊天接口**：[制作 `ChatMessage.vue`](vue-streaming.md#stream-a-chat-response-over-sse)，包含停止和错误处理。
- **平滑显示文字或显示光标**：[使用平滑组件](vue-streaming.md#smooth-the-visible-output)，或者[开启光标](streaming-cursor.md)。
- **添加表格下载、代码高亮或图表**：[只注册需要的组件](rich-components.md#vue)。不注册时，表格没有按钮，代码围栏显示为普通文本。
- **改变某个元素**：[使用 Vue 组件或插槽](vue-customization.md)。
- **在服务端渲染，或使用 `<KeepAlive>`、`<Suspense>`**：[Vue SSR 与生命周期](vue-ssr.md)。
- **查询属性、事件或组合式函数**：[Vue 参考](../reference/vue.md)。

正在从 `3.10.0` 或更早版本升级？`3.11.0` 改变了插件导入路径和主题属性。先运行 `pnpm list @ai-markdown/vue` 确认版本，再按 [Vue 迁移指南](framework-transition.md#vue-adapter-migration)操作。
