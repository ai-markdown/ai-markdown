# 介绍

AI Markdown 在 React 和 Vue 中渲染 AI 模型正在输出的 Markdown。每次更新时，把目前收到的全部文本传给同一个组件。

<nav class="framework-paths not-content" aria-label="快速开始">
  <a href="guides/quick-start.md?framework=react"><strong>React 19</strong><span>@ai-markdown/react</span></a>
  <a href="guides/quick-start.md?framework=vue"><strong>Vue 3.5</strong><span>@ai-markdown/vue</span></a>
  <a href="guides/quick-start.md?framework=mantine"><strong>React + Mantine 9</strong><span>@ai-markdown/react-mantine</span></a>
</nav>

<span id="streaming-markdown"></span>

## 流式 Markdown

模型的文本分片到达，每一片都可能在任意位置断开。只为完整文档设计的渲染器会遇到这些问题：

- **语法不完整**：`**This is bol` 还没有结束标记，`$\frac{a+b}{c` 只有半条公式。
- **重复计算**：每收到一片，都要重新解析和渲染整条消息。
- **到达不均匀**：一次出现几个词，然后停顿。
- **内容被分隔**：消息中间的工具卡片把链接与它的定义隔开。

<span id="features"></span>
<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="make-it-fit-your-application"></span>
<span id="add-one-thing-to-an-existing-page"></span>
<span id="定制你的渲染器"></span>
<span id="接入应用的样式与交互"></span>
<span id="给已有页面添加一项功能"></span>

## 功能

- **[增量渲染](guides/rendering-and-performance.md)**：复用已完成的块，只重新解析消息末尾。默认开启。
- **[公式预览](guides/incomplete-markdown.md)**：流式输出期间，不完整的公式也会排版。不完整的粗体、链接和图片也可以补全。
- **[平滑输出](guides/smooth-streaming.md)**：让成批到达的文本匀速显示。可选。
- **[流式光标](guides/streaming-cursor.md)**：在最后一个字后面显示指示符。可选。
- **[分段渲染](guides/documents-and-references.md)**：同一条消息的多个分段共享链接和脚注。
- **[Markdown 语法与公式](guides/markdown-features.md)**：GFM、KaTeX、化学式、Emoji 和定义列表。
- **[中日韩排版](guides/cjk-typography.md)**：处理中日韩文字的间距、引号和强调。
- **内容组件**：[代码块](guides/code-blocks.md)、[图表](guides/diagrams.md)、[表格](guides/tables.md)和[图片](guides/images.md)，提供复制按钮、代码高亮、CSV 下载和全屏预览。
- **[自定义组件](guides/custom-components.md)**：替换任意元素，Vue 还支持插槽。
- **[HTML 安全](guides/url-sanitization.md)**：默认移除脚本、事件处理属性和未知的 URL 协议。
- **服务端渲染**：支持 [React](guides/react-ssr.md) 和 [Vue](guides/vue-ssr.md)。

<span id="streaming-updates"></span>
<span id="build-a-streaming-experience"></span>
<span id="keep-it-updated-while-the-answer-arrives"></span>
<span id="构建流式体验"></span>
<span id="回答还在生成时持续更新"></span>

## 流式更新

把每一片新文本追加到同一个字符串，并更新同一个组件：

| 新文本   | `content`      | 显示效果     |
| -------- | -------------- | ------------ |
| `**今天` | `**今天`       | \*\*今天     |
| `下雨**` | `**今天下雨**` | **今天下雨** |

历史消息等已经完整的文本，传入一次即可。带有停止、重试和错误处理的完整组件，见[流式聊天](guides/chat.md)。

<span id="packages"></span>
<span id="choose-your-framework"></span>
<span id="show-one-answer"></span>
<span id="decide-whether-it-fits"></span>
<span id="build-an-adapter"></span>
<span id="选择你的框架"></span>
<span id="先显示一条回答"></span>
<span id="判断是否适合你的项目"></span>

## 包

| 包                                                                                          | 说明                       |
| ------------------------------------------------------------------------------------------- | -------------------------- |
| [`@ai-markdown/react`](reference/react.md)                                                  | React 组件和 Hook          |
| [`@ai-markdown/vue`](reference/vue.md)                                                      | Vue 组件和组合式函数       |
| [`@ai-markdown/react-mantine`](reference/react-mantine.md)                                  | Mantine 排版、代码块和图表 |
| [`@ai-markdown/styles`](../../../packages/styles/README.md)                                 | 默认样式表                 |
| [`@ai-markdown/core`](../../../packages/core/README.md)                                     | 开发框架适配器的基础模块   |
| [`@ai-markdown/engine`](../../../packages/engine/README.md)                                 | 不依赖框架的 Markdown 处理 |
| [`@ai-markdown/rehype-katex`](../../../packages/rehype-katex/README.md)                     | rehype 公式插件            |
| [`@ai-markdown/remark-mark-highlight`](../../../packages/remark-mark-highlight/README.md)   | remark 的 `==标记==` 插件  |
| [`@ai-markdown/code-language-detector`](../../../packages/code-language-detector/README.md) | 代码语言检测               |

最后三个包可以单独使用，不需要 React、Vue 或其他包。版本和安装方法见[概览](guides/getting-started.md)。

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
- [验证与实测](guides/verification.md)：测试范围、条件和限制。
- [常见问题](guides/troubleshooting.md)：常见问题与解决办法。
- [开发框架适配器](guides/building-an-adapter.md)：支持其他框架。
