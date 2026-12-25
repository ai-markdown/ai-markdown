# 故障排查

先在表中找到症状，做第一项检查。对应小节会说明应该看到什么，以及接下来去哪里。

| 症状                              | 第一步                             | 查看                                                                   |
| --------------------------------- | ---------------------------------- | ---------------------------------------------------------------------- |
| 文字重复，或旧回答混进新回答      | 打印连续两次更新                   | [文字重复或串到别的回答](#repeated-or-mixed-text)                      |
| 回答只显示了一半                  | 对比已保存的原文和页面             | [回答提前结束](#the-answer-ends-early)                                 |
| 完成或停止后还在出字              | 看已保存的原文是否还在变长         | [结束后还在出字](#text-is-still-appearing-after-the-response-finished) |
| 看不到光标，或光标不闪            | 用普通段落结尾试一次               | [流式光标](#the-streaming-cursor-is-hidden)                            |
| 正文或公式没有样式                | 在页面中查找样式表                 | [缺少样式](#markdown-or-math-has-no-styling)                           |
| 表格或代码块没有按钮              | 确认该元素由哪个组件渲染           | [缺少按钮](#a-table-or-code-block-has-no-buttons)                      |
| `[文字][标签]` 或 `[^1]` 原样显示 | 用一个组件渲染整条回答             | [引用与脚注](#a-reference-stays-literal-or-a-footnote-is-missing)      |
| 链接点不了，或图片为空            | 查看元素的 `href` 或 `src`         | [链接与图片](#a-link-or-image-url-disappears)                          |
| 出现水合警告，或首屏前后不同      | 比较两端的初始内容                 | [水合](#server-html-and-hydration-differ)                              |
| 回答越长越慢                      | 录制性能，找出耗时随回答增长的阶段 | [长回答变慢](#long-streamed-documents-slow-down)                       |
| HTML 标签显示成文字               | 查找嵌套很深的 HTML                | [深层 HTML](#deep-html-appears-as-plain-text)                          |
| Vue 平滑封装不再更新              | 检查传给组合式函数的参数           | [Vue 封装](#a-vue-smooth-wrapper-stops-reacting)                       |
| 升级后导入报错                    | 在迁移表中查找旧导入               | [导入报错](framework-transition.md#find-a-failed-import-or-prop)       |

<span id="start-with-a-fixed-message"></span>

## 先用一条固定消息试试

列出已安装的版本：

```sh
pnpm list @ai-markdown/react @ai-markdown/vue @ai-markdown/react-mantine @ai-markdown/styles
```

实际用到的几个包，版本应该相同。然后在出问题的位置，给组件传入一段固定文本：

```md
It is **raining**. See the [forecast](https://example.com/forecast).
```

如果这条消息显示正常，说明安装没有问题，请检查应用怎样拼出 `content`。如果它也不正常，先检查样式表、自定义组件和安装。

<span id="repeated-or-mixed-text"></span>

## 文字重复或串到别的回答

**先查**　保存之前，打印每次收到的更新。假设页面显示「今天今天下雨」，日志是：

```text
"今天"
"今天下雨"
```

第二次更新以第一次的内容开头，说明数据源每次都发送全文。继续追加，「今天」就会重复。

**修复**　用每次更新替换已保存的文本：

```ts
// Before: content += update;
content = update;
```

**预期**　页面只显示一次「今天下雨」，保存的文本也相同。如果两次更新是「今天」和「下雨」，则应继续追加。见[增量与快照](streaming-input.md#tell-deltas-from-snapshots)。

如果日志正确，页面仍然重复，请在 Network 面板中查看是否有两个聊天请求。React 严格模式会在开发环境中把 effect 执行两次，因此清理函数要取消第一个请求，并忽略它迟到的更新。

**旧回答混进新回答**　第一个问题还在回答时，发送第二个问题。此时应该只有第二条回答继续变长。如果两边都在写入，请让每条回答使用自己的请求，中止上一个请求，并在每次更新前检查它的 signal。[React](streaming-chat-example.md#approach-a-single-aimarkdown-with-growing-content) 和 [Vue](vue-streaming.md#stream-a-chat-response-over-sse) 的聊天示例都是这样处理的。

<span id="the-answer-ends-early"></span>

## 回答提前结束

**先查**　响应结束时打印已保存的原文，将最后几个字与页面对比。

- **原文也停在这里**　问题出在传输层。连接可能在完成事件之前就断开了，客户端也可能把一次网络读取的结束当成了整条回答的结束。请运行 [SSE 检查](reading-sse.md#client-checks)。
- **原文是完整的**　在截断处附近查找未闭合的代码围栏、公式或 HTML 标签。`streaming` 变为 `false` 后，未闭合的独立公式可能会消失。见[未完成的公式](markdown-features.md#math-and-incomplete-input)。

**预期**　完成后，保存的原文与服务端的完整回答一致，`streaming` 只变为 `false` 一次。

<span id="text-is-still-appearing-after-the-response-finished"></span>

## 响应结束后文字还在出现

**先查**　在完成或停止之后，打印已保存原文的长度。

- **长度不变**　平滑渲染器正在显示之前收到的文字，这是正常现象。可见文字追上之前，平滑 Hook 或组合式函数返回的状态会一直保持活跃。需要立即显示时，调用它返回的 `flush`。
- **长度还在增加**　传输层仍在写入。请中止请求，并忽略之后的更新。把 `streaming` 设为 `false` 不会取消请求，也不会丢弃文字。

见[流式输入](streaming-input.md)、[React 平滑渲染](smooth-streaming.md)或 [Vue 流式渲染](smooth-streaming.md#finish-replace-and-unmount)。

<span id="the-streaming-cursor-is-hidden"></span>

## 流式光标被隐藏

**先查**　将 `streaming` 设为 `true`，把 `AIMarkdownStreamingCursor` 传给 `streamingCursor` prop，再让内容以一个普通段落结尾。React 和 Vue 都需要传入这个组件。

**预期**　最后一个字后面出现圆点。如果圆点可见但不闪烁，请导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`。Mantine 的样式表已包含动画。系统开启「减少动态效果」时，动画也会停止。

如果只有显示自己的内容时光标才消失，请查看最后一个元素。末尾是代码、公式或图片（包括未完成的图片）时，光标会隐藏。末尾是脚注定义等内容、文字显示在别处时，光标也会隐藏。自定义组件的标签不属于正文容器时，光标同样会隐藏，直到该组件[声明 `data-aimd-cursor="allow"`](streaming-cursor.md#cursor-entry-for-your-own-elements-370)。光标不会退回到前面的段落。见[流式光标](streaming-cursor.md#when-the-cursor-hides)或 [Vue 光标行为](../reference/vue.md#cursor-behavior)。

<span id="markdown-or-math-has-no-styling"></span>
<span id="markdown-或数学没有样式"></span>

## Markdown 或公式没有样式

**先查**　查看 Markdown 最外层元素。使用默认排版时，它带有 `aimd-typography-root` 类，样式规则应来自 `markdown.css`。

- **React 或 Vue**　导入 `@ai-markdown/styles/markdown.css`。
- **Mantine**　在 Mantine 样式之后导入 `@ai-markdown/react-mantine/styles.css`。
- **公式**　另外导入 `katex/dist/katex.min.css`。缺少它时，公式可能显示两遍或排版错乱。

**预期**　标题、列表和表格有正常的间距与边框，`$x^2$` 只显示一个上标 2。样式覆盖、字体和部署问题见 [Styles 包](../../../../packages/styles/README.md#missing-styles)。完整的导入语句和对等依赖见[快速开始](getting-started.md)。

<span id="a-table-or-code-block-has-no-buttons"></span>

## 表格或代码块没有按钮

默认表格，以及 React 和 Vue 的默认代码块都没有按钮。复制和下载由可选组件提供。

**先查**　查看 `customComponents` 中有没有 `table` 或 `pre`。需要导出表格时，从 `@ai-markdown/react/components/table` 或 `@ai-markdown/vue/components/table` 注册 `MarkdownTable`，并导入 `@ai-markdown/styles/components/table.css`。

**预期**　表格旁出现「Copy table」和「Download CSV」。如果按钮可用但没有样式，说明缺少组件样式表。如果没有按钮，请检查后面的 `table` 配置或 Vue 的 `table` 插槽是否替换了该组件。

Mantine 的代码块自带控件，自定义 `pre` 会将其替换。Mantine 的表格仍需注册 `MarkdownTable`。见[完整的表格示例](../../../../packages/styles/README.md#table-example)和[代码块、图片与表格](rich-components.md)。

<span id="a-reference-stays-literal-or-a-footnote-is-missing"></span>

## 引用仍是字面文本或脚注缺失

**先查**　用一个组件渲染完整的回答。

- **这样就正常了**　说明定义在另一段里。把各段放进同一个 `AIMarkdownDocuments`，传入相同的非空 `documentId`，使用稳定的组件 key，并保持 `blockMemo` 开启。
- **仍然不正常**　检查标签和定义。`[r]: /route-a` 这样的定义要单独占一行，不能写在代码块里。

**预期**　挂载后，引用可以跳转到目标，脚注按页面顺序编号。如果定义在另一段，服务端 HTML 中仍可能显示 `[文字][标签]`。

文档容器无法拼接拆在不同组件里的代码围栏或其他语法。未被引用的定义还受所配置的孤立定义策略影响。见[多段回答与共享引用](documents-and-references.md)。

<span id="a-link-or-image-url-disappears"></span>

## 链接或图片 URL 消失

**先查**　查看元素。链接被拦截后，通常还会保留文字：

- `<a>` 没有 `href`：清洗规则删除了 URL，或者 `urlTransform` 返回了 `null` 或 `undefined`。
- `<a href="">`：`urlTransform` 返回了空字符串。有意写成空地址的链接也是这样。

**预期**　允许的 `https:` 链接保留完整的 `href`。自定义协议需要在两个阶段都放行。[查找 URL 在哪一步丢失](url-sanitization.md#find-where-a-url-was-lost)说明了图片的情况和修复方法。如果自定义组件会生成 URL，也要在组件中应用策略。

<span id="server-html-and-hydration-differ"></span>

## 服务端 HTML 与水合结果不一致

**先查**　分别打印服务端和客户端首次渲染时使用的 `content`、`documentId`、`colorScheme` 及其他渲染配置。两端必须相同。

**预期**　浏览器控制台没有水合警告，加载 JavaScript 前后的文字一致。

如果两端不同，请查找渲染时从浏览器读取的值，例如本地保存的文字、窗口尺寸或系统主题，并改为挂载后再读取。如果链接的定义在另一段，挂载后链接也会变化，这种变化不会产生警告。请按 [React SSR](react-ssr.md#check-the-first-frames-before-release) 或 [Vue SSR](vue-ssr.md) 检查。具体的宿主框架可能还需要额外的集成工作。

<span id="long-streamed-documents-slow-down"></span>

## 长的流式文档变慢

**先查**　在浏览器的 Performance 面板中录制一次较慢的更新。React 开发构建还会列出 [Markdown 各阶段的耗时](streaming-and-performance.md#built-in-stage-timing-dev-builds-only)。

**预期**　已完成的段落会被复用，大部分工作来自仍在变长的部分。请找出随消息变长的阶段，例如全文预处理、未完成的块、框架转换、代码高亮、图表或布局。增量解析并不会让每次更新都只与新增字符成正比。

React 应用请先[找出最耗时的阶段](streaming-and-performance.md#find-the-expensive-stage)。Vue 和整个页面的开销见[渲染与性能](rendering-and-performance.md)，Mantine 高亮见[代码生命周期](mantine-code-blocks.md#streaming-code-source-display-and-asynchronous-work)。

<span id="deep-html-appears-as-plain-text"></span>

## 深层 HTML 显示为纯文本

**先查**　在原文中查找嵌套超过 256 层的 HTML，常见原因是重复写入了开始标签。

engine 抛出 `EngineRawHtmlDepthError` 时，这一帧会改为显示纯文本，下一帧再尝试正常解析。

**预期**　减少嵌套后恢复正常渲染。插件和处理器抛出的错误不使用这个回退，仍可能向外传播。见 [core 错误契约](api/core-engine-contracts.md#core-factories-and-lifecycles)。

<span id="a-vue-smooth-wrapper-stops-reacting"></span>

## Vue 平滑封装层不再响应

**先查**　查看 `useSmoothStream` 的参数。它应该是一个 getter，每次都读取当前的 `.value`：

```ts
const { content, streaming } = useSmoothStream(() => ({
  content: source.value,
  streaming: producing.value,
}));
```

如果只用 `source.value` 创建一次对象，它会一直保留最初的文字。

**预期**　修改 `source.value` 后，返回的 `content` 随之更新。返回的字段是 computed ref，请在渲染函数中读取 `.value`，或把它们暴露为模板的顶层变量。完整组件见 [Vue 封装层示例](smooth-streaming.md#build-a-custom-wrapper-with-a-live-getter)。

<span id="prepare-a-reproduction"></span>

## 准备复现材料

如果问题仍然存在，请缩减到一个组件和一条消息。版本或更新顺序不同，问题就可能不再出现，因此要把下面的信息一起保留。

```text
框架与各包版本：
浏览器，是否为生产构建：
完整的 Markdown 原文：
按顺序列出每次更新，包括完成或停止：
组件 props、自定义组件和样式表：
预期结果：
实际结果：
```

删除私密内容后，提交[问题报告](https://github.com/ai-markdown/ai-markdown/issues/new/choose)。如果发现可以绕过链接或 HTML 清洗的方法，请[私下报告](https://github.com/ai-markdown/ai-markdown/security/advisories/new)，不要公开提交 issue。
