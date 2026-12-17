# 介绍

从渲染一条逐步返回的回答开始。选择框架，再按需要添加平滑输出、数学公式、图表或共享脚注。

<span id="choose-your-framework"></span>

## 选择你的框架

<nav class="framework-paths not-content" aria-label="按框架快速开始">
  <a href="guides/react-quick-start.md"><strong>React 19</strong><span>用 JSX 渲染第一条消息</span></a>
  <a href="guides/vue-quick-start.md"><strong>Vue 3.5</strong><span>创建单文件组件</span></a>
  <a href="guides/react-mantine-quick-start.md"><strong>Mantine 9</strong><span>配置 React Provider 和代码高亮</span></a>
</nav>

不确定该安装哪个包？先看[安装与选择框架](guides/getting-started.md)。想直接体验？[打开交互示例](examples:)。

<span id="build-a-streaming-experience"></span>

## 构建流式体验

对于一条聊天回答，把收到的文本追加到同一个字符串中，再把当前完整字符串交给一个渲染器。应用负责网络连接，AI Markdown 负责内容呈现。

1. **接收文本：**了解[输入、完成状态与取消](guides/streaming-input.md)。
2. **呈现回答：**参考 [React 聊天示例](guides/streaming-chat-example.md)或 [Vue 聊天示例](guides/vue-streaming.md#stream-a-chat-response-over-sse)。
3. **调整节奏：**添加 [React 平滑流式输出](guides/smooth-streaming.md)或 [Vue 平滑组件](guides/vue-streaming.md#smooth-the-visible-output)。

只有将同一逻辑文档拆成多个展示区块时，才需要[文档协调](guides/documents-and-references.md)。普通聊天消息不需要这一步，也不要把网络数据包当作独立的 Markdown 组件。

<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="定制你的渲染器"></span>
<span id="make-it-fit-your-application"></span>

## 接入应用的样式与交互

| 你想做什么          | 接着看                                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 替换渲染元素        | [React 自定义组件](guides/custom-components.md)或 [Vue 组件与样式](guides/vue-customization.md)                                               |
| 调整排版            | [自定义排版](guides/custom-typography.md)、[Vue 样式](guides/vue-customization.md)或 [Mantine 配置](reference/react-mantine.md#configuration) |
| 处理多语言混排内容  | [中日韩排版](guides/cjk-typography.md)                                                                                                        |
| 控制链接与原始 HTML | [URL 与 HTML 策略](guides/url-sanitization.md)                                                                                                |
| 使用服务端渲染      | [React SSR](guides/react-ssr.md)或 [Vue SSR](guides/vue-ssr.md)                                                                               |

基础适配器把代码围栏渲染为代码文本。如需代码语法高亮与 Mermaid 图表，可使用 [React 或 Vue 富代码组件](guides/rich-components.md)、Mantine 集成或自定义组件。

<span id="build-an-adapter"></span>
<span id="go-deeper"></span>
<span id="深入底层"></span>
<span id="find-the-right-level-of-detail"></span>

## 找到需要的说明

先看[配置总览](guides/configuration.md)选择需要调整的部分，再按场景查阅[任务指南](guides/index.md)，或在 [React](reference/react.md)、[Vue](reference/vue.md)、[Mantine](reference/react-mantine.md) 参考中查询具体 API。遇到问题时，先看[常见问题排查](guides/troubleshooting.md)。

适配器开发者可以继续阅读 [core 与 engine 契约](guides/api/core-engine-contracts.md)。开发命令、内部架构和发布档案集中在“参与贡献”中，使用组件前无需先读这些内容。
