# 介绍

AI Markdown 是 React 和 Vue 的 Markdown 组件，用来显示 AI 模型正在生成的消息。公式边接收边排版，已完成的内容通常不会重复渲染；消息被工具卡片隔开时，脚注和链接依然有效。

<span id="streaming-markdown"></span>
<span id="problems-it-solves"></span>

## 解决的问题

多数 Markdown 渲染器面向已经写完的文档。模型的输出却是一小段一小段到达的，随时可能停在半个公式或半条链接上。

| 问题                   | 解决办法                                                                                     | 使用方式                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 消息越长，更新越慢     | [保留已完成的块](guides/rendering-and-performance.md)，主要解析新增的末尾                    | 默认开启                                                  |
| 公式只写了一半         | [排版已经收到的部分](guides/incomplete-markdown.md#formulas)，收到 `$\frac{a` 时就能看到分子 | 设置 `streaming`                                          |
| 粗体、链接还没有闭合   | [显示时自动补全](guides/incomplete-markdown.md)，不改动原文                                  | 添加预处理器                                              |
| 文字忽快忽慢           | [按接收速度平稳显示](guides/smooth-streaming.md)，最多落后约 2.5 秒                          | 使用 `AIMarkdownSmoothStream`                             |
| 工具卡片把消息隔成几段 | [各分段共享链接定义](guides/documents-and-references.md)，脚注统一编号                       | 使用 `AIMarkdownDocuments`，各分段传入相同的 `documentId` |
| 图表代码还没写完       | [保留上一张有效的图](guides/diagrams.md)，直到下一张可以显示                                 | 注册代码块组件                                            |

<span id="measured-effect"></span>

### 实测效果

一条 2 万字符的消息，分 334 次更新收到：

| 框架  | 开启优化（默认） | 关闭优化 | 差距   |
| ----- | ---------------- | -------- | ------ |
| React | 0.76 秒          | 3.58 秒  | 4.7 倍 |
| Vue   | 0.79 秒          | 3.64 秒  | 4.6 倍 |

表中是解析和渲染这 334 次更新的总耗时，对比的是本库开启和关闭优化，不是与其他库比较。两种设置最终显示的文字相同；消息越短，差距越小。条件见[验证与实测](guides/verification.md#block-reuse)。仓库的测试还会在每一步更新后，核对文字、链接和脚注是否与[完整渲染的结果](guides/verification.md#output-consistency)相同。

<span id="usage"></span>
<span id="streaming-updates"></span>
<span id="build-a-streaming-experience"></span>
<span id="keep-it-updated-while-the-answer-arrives"></span>
<span id="构建流式体验"></span>
<span id="回答还在生成时持续更新"></span>

## 用法

把每次收到的文字追加到同一个字符串，再把整个字符串传给同一个组件：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

export function Message({ text, done }: { text: string; done: boolean }) {
  return <AIMarkdown content={text} streaming={!done} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

defineProps<{ text: string; done: boolean }>();
</script>

<template>
  <AIMarkdown :content="text" :streaming="!done" />
</template>
```

<!-- /framework-tabs -->

- 消息完成、停止或出错时，把 `streaming` 设为 `false`。
- 历史消息等已经完整的文本，不需要设置 `streaming`。
- 包含停止、重试和错误处理的完整组件，见[流式聊天](guides/chat.md)。

<nav class="framework-paths not-content" aria-label="快速开始">
  <a href="guides/quick-start.md?framework=react"><strong>React 19</strong><span>@ai-markdown/react</span></a>
  <a href="guides/quick-start.md?framework=vue"><strong>Vue 3.5</strong><span>@ai-markdown/vue</span></a>
  <a href="guides/quick-start.md?framework=mantine"><strong>React + Mantine 9</strong><span>@ai-markdown/react-mantine</span></a>
</nav>

<span id="features"></span>
<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="make-it-fit-your-application"></span>
<span id="add-one-thing-to-an-existing-page"></span>
<span id="定制你的渲染器"></span>
<span id="接入应用的样式与交互"></span>
<span id="给已有页面添加一项功能"></span>

## 功能

- **[Markdown 语法与公式](guides/markdown-features.md)**：GFM、脚注、KaTeX、化学式、Emoji 和定义列表。
- **[中日韩排版](guides/cjk-typography.md)**：自动添加中英文间距、配对引号，并识别中文标点旁的粗体。
- **[可选组件](guides/optional-components.md)**：[代码块](guides/code-blocks.md)、[Mermaid 图表](guides/diagrams.md)、可下载 CSV 的[表格](guides/tables.md)和可预览的[图片](guides/images.md)。只打包你导入的部分。
- **[自定义组件](guides/custom-components.md)**：替换任意元素，Vue 还支持插槽。
- **[HTML 安全](guides/url-sanitization.md)**：移除脚本、事件处理属性和允许列表之外的 URL 协议。
- **服务端渲染**：支持 [React](guides/react-ssr.md) 和 [Vue](guides/vue-ssr.md)。
- **同一个引擎**：React 和 Vue 支持相同的语法、流式功能和选项。

<span id="when-to-use-it"></span>
<span id="decide-whether-it-fits"></span>
<span id="判断是否适合你的项目"></span>

## 适用场景

适合 AI 聊天、搜索和文档助手，尤其是消息较长，或包含公式、中文和引用来源的场景。博客文章等不再变化的页面，用普通的静态渲染器就够了。

| 要求    | 版本                                                          |
| ------- | ------------------------------------------------------------- |
| 框架    | React 19，或 Vue 3.5.13 及以上的 3.x                          |
| KaTeX   | 0.16 至 0.19（0.18 需要 0.18.2 及以上），没有公式时也需要安装 |
| Node.js | 22.12 及以上，用于构建和服务端渲染                            |

<span id="limits"></span>

## 限制

- **插件**：不能添加其他 remark 或 rehype 插件，[自定义组件](guides/custom-components.md)和[内容预处理](guides/content-preprocessors.md)可以满足许多需求，但不能增加需要解析器支持的新语法。
- **文字调整**：默认在中英文之间添加空格，并把直引号和 `--` 换成排版字符。两者都[可以关闭](guides/markdown-features.md#optional-plugins)。
- **中途停止的公式**：独占一行的 `$$` 公式还没闭合就停止时，不会显示。见[公式](guides/incomplete-markdown.md#formulas)。
- **图片**：默认加载任意 `https:` 地址的图片。内容不可信时，请[限制图片域名](guides/url-sanitization.md)。
- **过长的块**：长表格、长段落、长列表和未闭合的代码块，在结束之前每次更新都要重新解析。补全粗体或链接的那次更新，也会解析整条消息。见[避免过长的块](guides/rendering-and-performance.md#avoid-very-long-blocks)。

<span id="compared-with-react-markdown"></span>

## 与 react-markdown 的区别

`react-markdown` 每次更新都解析全部文本，可以使用任意 remark 和 rehype 插件。AI Markdown 保留已完成的块，能显示没写完的公式，并让一条消息的各个分段相互关联，但插件是固定的。

- **选择 AI Markdown**：内容是逐步到达的消息。
- **继续使用 react-markdown**：内容是写好的文档，或者依赖自己的插件。

<span id="packages"></span>
<span id="choose-your-framework"></span>
<span id="show-one-answer"></span>
<span id="build-an-adapter"></span>
<span id="选择你的框架"></span>
<span id="先显示一条回答"></span>

## 包

| 包                                                                                          | 说明                           |
| ------------------------------------------------------------------------------------------- | ------------------------------ |
| [`@ai-markdown/react`](reference/react.md)                                                  | React 组件和 Hook              |
| [`@ai-markdown/vue`](reference/vue.md)                                                      | Vue 组件和组合式函数           |
| [`@ai-markdown/react-mantine`](reference/react-mantine.md)                                  | Mantine 排版、代码块和图表     |
| [`@ai-markdown/styles`](../../../packages/styles/README.md)                                 | 默认样式表                     |
| [`@ai-markdown/core`](../../../packages/core/README.md)                                     | 用于开发框架适配器的基础模块   |
| [`@ai-markdown/engine`](../../../packages/engine/README.md)                                 | 不依赖框架的 Markdown 处理引擎 |
| [`@ai-markdown/rehype-katex`](../../../packages/rehype-katex/README.md)                     | rehype 公式插件                |
| [`@ai-markdown/remark-mark-highlight`](../../../packages/remark-mark-highlight/README.md)   | remark 的 文本高亮插件         |
| [`@ai-markdown/code-language-detector`](../../../packages/code-language-detector/README.md) | 代码语言检测                   |

最后三个包也可以单独使用，不需要 React、Vue 或本项目的其他包。版本和安装方法见[概览](guides/getting-started.md)。

<span id="next-steps"></span>
<span id="find-the-right-level-of-detail"></span>
<span id="go-deeper"></span>
<span id="find-a-specific-answer"></span>
<span id="深入底层"></span>
<span id="找到需要的说明"></span>
<span id="直接查找答案"></span>

## 后续步骤

- [快速开始](guides/quick-start.md)：安装并渲染第一条消息。
- [交互示例](examples:)：用自己的 Markdown 试用。
- [验证与实测](guides/verification.md)：测试内容和条件。
- [常见问题](guides/troubleshooting.md)：按现象查找解决办法。
- [开发框架适配器](guides/building-an-adapter.md)：支持其他框架。
