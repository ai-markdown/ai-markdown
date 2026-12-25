# 从一条 Markdown 回答开始

AI Markdown 能在 React 和 Vue 中边接收边显示回答。应用每收到一段新文本，就把**目前为止的完整回答**交给同一个组件，由它渲染正文、代码、表格和公式。

<span id="choose-your-framework"></span>
<span id="选择你的框架"></span>
<span id="show-one-answer"></span>

## 先显示一条回答

<nav class="framework-paths not-content" aria-label="快速开始">
  <a href="guides/quick-start.md?framework=react"><strong>React 19</strong><span>用 JSX 显示一条回答</span></a>
  <a href="guides/quick-start.md?framework=vue"><strong>Vue 3.5</strong><span>在单文件组件中显示回答</span></a>
  <a href="guides/quick-start.md?framework=mantine"><strong>React + Mantine 9</strong><span>用 Mantine 排版和高亮代码</span></a>
</nav>

每篇都从安装开始，带你显示并更新一条回答。Mantine 集成用于 React 应用。

**也可以直接查看**：[按包查找](guides/index.md#find-a-package) · [交互示例](examples:) · [验证与实测](guides/verification.md) · [按症状查找](guides/index.md#find-a-symptom)

<span id="build-a-streaming-experience"></span>
<span id="构建流式体验"></span>
<span id="keep-it-updated-while-the-answer-arrives"></span>

## 回答还在生成时持续更新

| 新收到的文本 | 传给 `content` 的内容 | 读者看到的效果 |
| ------------ | --------------------- | -------------- |
| `**今天`     | `**今天`              | \*\*今天       |
| `下雨**`     | `**今天下雨**`        | **今天下雨**   |

一个网络包可能停在半个词、半段粗体或半条公式中间。把它接到同一个字符串后面，更新同一个组件即可。历史消息、报告这类已经完整的文本，传入一次就够了。

接入真实的响应：

1. **读取响应**。[读取 SSE 事件](guides/reading-sse.md)讲解怎样把网络字节变成文本。如果 SDK 已经给出文本，先确认它发来的是[增量还是快照](guides/streaming-input.md#tell-deltas-from-snapshots)。
2. **做出聊天消息**。按 [React](guides/chat.md?framework=react)、[Vue](guides/chat.md?framework=vue#build-the-chat-message) 或 [Mantine](guides/chat.md?framework=mantine#build-the-chat-message) 示例接入。
3. **处理结束**。决定回答[完成、取消或重新开始](guides/streaming-input.md#finish-cancel-and-start-again)时怎么做。
4. **按需平滑显示**。文字一阵一阵到达时，可以让它在 [React](guides/smooth-streaming.md) 或 [Vue](guides/smooth-streaming.md#in-vue) 中匀速出现。

如果工具卡片或其他界面把一条回答隔成几段，这些段落仍然可以[共享链接和脚注](guides/documents-and-references.md)。普通消息用一个组件就够了。

<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="定制你的渲染器"></span>
<span id="make-it-fit-your-application"></span>
<span id="接入应用的样式与交互"></span>
<span id="add-one-thing-to-an-existing-page"></span>

## 给已有页面添加一项功能

| 你想做什么                  | 查看                                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 让读者复制表格或下载 CSV    | [表格导出](guides/tables.md)                                                                                   |
| 高亮代码或显示 Mermaid 图表 | [React 与 Vue 组件](guides/optional-components.md)或 [Mantine 代码块](guides/code-blocks.md?framework=mantine) |
| 替换链接、标题或其他元素    | [自定义组件](guides/custom-components.md)                                                                      |
| 修改字体、间距或颜色        | [CSS 变量](guides/design-tokens.md)或[自定义排版](guides/custom-typography.md)                                 |
| 限制链接和原始 HTML         | [URL 与 HTML 策略](guides/url-sanitization.md)                                                                 |
| 在服务端渲染                | [React SSR](guides/react-ssr.md) 或 [Vue SSR](guides/vue-ssr.md)                                               |

React 和 Vue 默认把代码围栏显示为普通代码文本。代码高亮、图表和表格按钮都由另外添加的组件提供。

<span id="go-deeper"></span>
<span id="深入底层"></span>
<span id="find-the-right-level-of-detail"></span>
<span id="找到需要的说明"></span>
<span id="find-a-specific-answer"></span>

## 直接查找答案

- **知道要做什么**：[按任务查找](guides/index.md)。
- **显示不对**：[按症状查找](guides/index.md#find-a-symptom)。
- **知道包名**：[按包查找](guides/index.md#find-a-package)。
- **要查某个属性或导出**：打开 [React](reference/react.md)、[Vue](reference/vue.md) 或 [Mantine](reference/react-mantine.md) 参考。

<span id="decide-whether-it-fits"></span>

## 判断是否适合你的项目

- [打开交互示例](examples:)，换成自己的 Markdown 看看效果。
- 安装前先[比较各个包和版本要求](guides/getting-started.md)。
- [查看做过哪些验证和实测](guides/verification.md)，以及每项结果的条件和限制。

<span id="build-an-adapter"></span>

项目中的一些工具不需要 React 或 Vue。[公式插件](../../../packages/rehype-katex/README.md)、[`==标记==` 语法插件](../../../packages/remark-mark-highlight/README.md)和[代码语言检测器](../../../packages/code-language-detector/README.md)都可以单独使用。如果要支持其他框架，从[开发框架适配器](guides/building-an-adapter.md)开始。
