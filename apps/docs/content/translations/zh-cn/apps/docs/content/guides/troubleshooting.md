# 常见问题

按现象查找原因，也可以用一条固定消息检查基本格式和链接。

<span id="basic-check"></span>
<span id="find-a-symptom"></span>
<span id="start-with-a-fixed-message"></span>
<span id="先用一条固定消息试试"></span>

## 基本检查

先查看已安装的包，对照[版本要求](getting-started.md#versions)检查。

```sh
pnpm list "@ai-markdown/*" "@mantine/*"
```

然后在出现问题的位置渲染一条固定消息：

```md
It is **raining**. See the [forecast](https://example.com/forecast).
```

- 显示正常时，检查应用如何生成 `content`。
- 显示不正常时，检查样式表、自定义组件和安装。

升级后出现错误，见[迁移](framework-transition.md#look-up-an-error)。

<span id="package-version-conflicts"></span>

## 包版本冲突

遇到 npm 的 `ERESOLVE` 或 pnpm 的对等依赖警告时，先[检查已安装的版本](#basic-check)。省略版本号时，包管理器可能选中比项目当前版本更新或更旧的版本。例如，[pnpm 11](https://pnpm.io/blog/releases/11.0) 默认会跳过发布未满 24 小时的版本（`minimumReleaseAge`）。

- **AI Markdown**　补装 `styles` 或 `core` 时，版本要与 React 或 Vue 适配器一致。补装 `react-mantine` 时，版本要与 `@ai-markdown/react` 一致。参见[样式包示例](#the-build-cannot-find-ai-markdownstyles)或[一起升级](getting-started.md#upgrading)。
- **Mantine**　如果 `@mantine/core` 和 `@mantine/hooks` 都是 `9.9.1`，可以用下面的命令补装代码高亮包。请将版本号替换为项目中 `@mantine/core` 的实际版本。

```sh
pnpm add --save-exact @mantine/code-highlight@9.9.1
```

如果冲突的包已经写入 `package.json`，请把它改为不带 `^` 或 `~` 的精确版本，再运行 `pnpm install`。用 `pnpm list` 重新核对已安装的版本。使用 pnpm 11 时，还可以用 `pnpm peers check` 检查对等依赖是否缺失或版本不兼容。

<span id="repeated-or-mixed-text"></span>
<span id="文字重复或串到别的回答"></span>

## 文字重复或混入其他消息

按接口或 SDK 的字段约定区分[增量与快照](streaming-input.md#tell-deltas-from-snapshots)。增量用 `content += update` 追加，快照用 `content = update` 替换。仅凭两次连续更新可能无法区分这两种格式。

- **发起了两次请求**：React 严格模式在开发环境中会执行两次 effect。在清理函数中取消第一次请求，并忽略迟到的更新。
- **混入旧消息的文字**：按消息 ID 分开更新。替换或重试同一条消息时，取消它的旧请求，并忽略该请求迟到的更新。参见[流式聊天](chat.md#chat-message-component)。

<span id="output-ends-early"></span>
<span id="the-answer-ends-early"></span>
<span id="回答提前结束"></span>

## 输出提前结束

对比已保存文本与页面的末尾：

- **已保存的文本不完整**：连接提前关闭，或者客户端把一次网络读取当成了结束。使用 [SSE 测试](reading-sse.md#client-checks)。
- **已保存的文本完整**：检查是否有未闭合的代码围栏、公式或 HTML 标签。

[公式](incomplete-markdown.md#formulas)预览结束时，未闭合的行内公式恢复为源码。以单独一行 `$$` 开始的顶层块级公式如果没有闭合，就会消失。引用块（`> $$`）、列表（`- $$`）或未闭合的 `math` 代码围栏中，仍会显示已有公式或 KaTeX 错误。

<span id="text-is-still-appearing-after-the-response-finished"></span>
<span id="响应结束后文字还在出现"></span>

## 响应结束后仍有文字出现

- **已保存的文本仍在增长**：停止时取消请求，忽略迟到的更新，并把传入的 `streaming` 设为 `false`。只改这个 prop 不会取消请求。
- **已保存的文本不再增长**：[平滑输出](smooth-streaming.md#stop-show-now-or-replace)还在显示已收到的文字。要立即显示剩余文字，等 `useSmoothStream` 处理完 `streaming: false` 再调用 `flush()`。要在停止时丢弃剩余文字，只保留已显示的 `content`。

<span id="a-later-section-stays-empty"></span>

## 后续分段一直为空

[分段渲染](documents-and-references.md)时，排队的分段要等前面的分段显示完毕才会出现。排队期间，`useDocumentSmoothStream` 返回的 `content` 为空，`streaming` 为 `false`。调用 `flush()` 也不能跳过排队。

检查前面的分段。收到首个文字片段时，将 `smoothWaiting`（在 `useDocumentSmoothStream` 中为 `waiting`）设为 `false`。请求完成、停止或出错时，即使是[空分段](smooth-streaming.md#empty-chunks-awaiting-their-first-input)，也要把 `smoothWaiting` 和 `streaming` 都设为 `false`。

<span id="the-streaming-cursor-is-hidden"></span>
<span id="流式光标被隐藏"></span>

## 流式光标未显示

- 把 `AIMarkdownStreamingCursor` 传给 `streamingCursor`，并把 `streaming` 设为 `true`。React 和 Vue 都需要这两项。
- 内容以代码、公式、图片或某些自定义组件结尾时，光标隐藏。参见[光标位置](streaming-cursor.md#cursor-position)。
- 圆点不闪烁时，检查[默认动画](streaming-cursor.md#default-animation)的样式表和系统的“减少动态效果”设置。Mantine 的 `@ai-markdown/react-mantine/styles.css` 已包含动画。

<span id="missing-styles"></span>
<span id="markdown-or-math-has-no-styling"></span>
<span id="markdown-或数学没有样式"></span>
<span id="markdown-或公式没有样式"></span>

## 样式缺失

导入对应的样式表：

- **公式**：`katex/dist/katex.min.css`。没有它时，公式可能显示两次。
- **React 和 Vue**：`@ai-markdown/styles/markdown.css`，放在 KaTeX 样式之后
- **Mantine**：`@ai-markdown/react-mantine/styles.css`，放在 Mantine 样式之后

样式覆盖、字体和部署问题见 [`@ai-markdown/styles`](../../../../packages/styles/README.md#missing-styles)。

<span id="the-build-cannot-find-ai-markdownstyles"></span>

## 构建时找不到 `@ai-markdown/styles`

从 3.8.0 起，需要单独安装 `@ai-markdown/styles`。请先做[基本检查](#basic-check)，再把下面命令中的版本号换成项目里 `@ai-markdown/react` 或 `@ai-markdown/vue` 的实际版本号。更早的版本见[迁移](framework-transition.md#look-up-an-error)。

```sh
pnpm add --save-exact @ai-markdown/styles@3.13.4
```

Mantine 在使用表格、图片等[可选组件](optional-components.md)时需要这个包。

<span id="the-build-cannot-find-mermaid"></span>

## 构建时找不到 `mermaid`

代码块组件通过 `mermaid` 显示图表，需要安装这个包。缺少它时，有些打包工具会中止构建。Vite 7 可以完成构建，但页面会显示“Diagram engine could not load.”。

- **需要图表**：AI Markdown 3.9.0 及以上版本运行 `pnpm add mermaid@^12.4.1`。更早的版本按框架包的 `peerDependencies` 安装 `mermaid`，或参见 [Mermaid 12 升级说明](release-highlights.md#mermaid-12-upgrade-notes)。
- **不需要图表**：使用[不含 Mermaid 的导入路径](optional-components.md#import-without-mermaid)。

<span id="pale-text-on-a-light-page"></span>

## 浅色页面上的文字过淡

`colorScheme="dark"` 改变文字和组件的颜色，页面背景保持不变。请给容器设置深色背景，或传入 `light`：

```css
.message {
  background: #0d1117;
}
```

要跟随系统或页面的主题切换，参见[深色模式](custom-typography.md#dark-mode)。

<span id="missing-table-or-code-buttons"></span>
<span id="a-table-or-code-block-has-no-buttons"></span>
<span id="表格或代码块没有按钮"></span>

## 表格或代码块缺少按钮

表格默认没有按钮，React 和 Vue 的代码块也没有。请注册[表格](tables.md)、[代码块](code-blocks.md)或[图片](images.md)组件。

- 按钮可用但没有样式时，导入该组件的样式表。
- 按钮没有出现时，检查是否有其他 `table` 或 `pre` 条目，或 Vue 插槽替换了组件。
- Mantine 的代码块自带按钮，表格仍需注册 `MarkdownTable`。

<span id="missing-references-or-footnotes"></span>
<span id="a-reference-stays-literal-or-a-footnote-is-missing"></span>
<span id="引用仍是字面文本或脚注缺失"></span>

## 引用或脚注缺失

把完整消息放进一个组件渲染，以确定原因：

- **只有未被引用的脚注消失**：检查 `preserveOrphanReferences`，默认值为 `true`。`AIMarkdownDocuments` 的设置优先于各分段的设置。
- **引用只在单个组件中正常**：把所有分段放进同一个 `AIMarkdownDocuments`，使用相同的非空 `documentId` 和稳定的 key，并保持 `blockMemo` 开启。参见[分段渲染](documents-and-references.md)。
- **仍然不正常**：`[r]: /route-a` 这样的定义要单独成段，前面留一个空行，且不能在代码块中。紧跟在 `[^1]: …` 等脚注的下一行时，它会成为脚注的一部分。还要检查两处标签是否一致。

代码围栏等语法不能拆到多个组件中。在服务端 HTML 中，指向其他分段的引用在页面加载完成前可能显示为文本。

<span id="missing-link-or-image-urls"></span>
<span id="a-link-or-image-url-disappears"></span>
<span id="链接或图片-url-消失"></span>

## 链接或图片地址丢失

先检查 Markdown 中的地址，再检查元素的 `href` 或 `src`。

- **属性缺失**：`sanitizeSchema` 移除了属性，或 `urlTransform` 返回了 `null` 或 `undefined`。React 还会省略空的 `src`。
- **属性值为空**：源码里的地址为空，或 `urlTransform` 返回了空字符串。

自定义协议需要在两处都放行。参见[排查地址丢失](url-sanitization.md#find-where-a-url-was-lost)。

<span id="server-html-and-hydration-differ"></span>

## 服务端 HTML 与水合结果不一致

`content`、`documentId`、`colorScheme` 等 props 在服务端和客户端首次渲染时必须相同。已保存的文本、窗口大小和系统主题等浏览器数据，在挂载后再读取。

参见 [React 服务端渲染](react-ssr.md#check-the-first-frames-before-release)或 [Vue 服务端渲染](vue-ssr.md)。

<span id="slow-long-content"></span>
<span id="long-streamed-documents-slow-down"></span>
<span id="长的流式文档变慢"></span>

## 长内容性能下降

在渲染之外定义选项，只在末尾追加文本，并避免很长的表格。[性能](rendering-and-performance.md#diagnose-performance-problems)列出了各种现象和原因。

<span id="deep-html-appears-as-plain-text"></span>

## 深层 HTML 显示为纯文本

HTML 嵌套超过 256 层时显示为文本，通常是重复的开始标签造成的。减少嵌套后，下一次更新恢复正常渲染。

<span id="vue-smooth-output-does-not-update"></span>
<span id="a-vue-smooth-wrapper-stops-reacting"></span>
<span id="vue-平滑封装层不再响应"></span>

## Vue 平滑输出不更新

向 `useSmoothStream` 传入 getter，让它读取当前的值：

```ts
const { content, streaming } = useSmoothStream(() => ({
  content: source.value,
  streaming: producing.value,
}));
```

用 `source.value` 创建一次的对象会一直保留最初的文本。返回的字段是计算属性 ref，在脚本中用 `.value` 读取。

<span id="report-a-problem"></span>
<span id="prepare-a-reproduction"></span>
<span id="准备复现材料"></span>

## 提交问题

保留能复现问题的最小示例。分段渲染时，保留文档容器、分段顺序和 ID。移除私密内容后，提交[问题报告](https://github.com/ai-markdown/ai-markdown/issues/new/choose)，并附上以下信息：

```text
Framework and package versions:
Browser, and whether it is a production build:
Complete Markdown source:
Updates in order, including completion, Stop or failure:
Component props, custom components and stylesheets:
Expected result:
Actual result:
```

绕过链接或 HTML 清洗的方法，请[私下报告](https://github.com/ai-markdown/ai-markdown/security/advisories/new)。
