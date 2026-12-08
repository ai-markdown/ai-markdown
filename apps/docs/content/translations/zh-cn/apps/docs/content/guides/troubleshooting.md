# 故障排查

先在下面找到对应的症状，再按链接阅读相应的框架或策略指南。缩减复现时，把完整源文本、包版本和配置一并保留。

<span id="markdown-or-math-has-no-styling"></span>

## Markdown 或数学没有样式

检查适配器对应的样式表。React 使用 `@ai-markdown/styles/markdown.css`；Vue 使用 `styles.css`；Mantine 需要在 Mantine 样式之后导入它自己的样式表。KaTeX CSS 要单独导入。[快速开始](getting-started.md)列出了确切的导入语句和对等依赖。导入 React 的排版 CSS 并不会配置 Vue 或 Mantine 的展示。

<span id="text-is-still-appearing-after-the-response-finished"></span>

## 响应结束后文字还在出现

传输可能已经结束，而平滑展开还有排队的文字。输入的 `streaming` 表示数据生产端；可见文字排空之前，平滑 Hook 或组合式函数返回的状态一直保持活跃。见[流式输入](streaming-input.md)、[React 平滑渲染](smooth-streaming.md)或 [Vue 流式渲染](vue-streaming.md)。

取消生成时，除了清除生产端状态，还要中止传输。只清除 `streaming` 不会取消网络请求，也不会丢弃已收到的内容。

<span id="a-reference-stays-literal-or-a-footnote-is-missing"></span>

## 引用仍是字面文本或脚注缺失

先试着用一个渲染器传入完整的逻辑文档。如果布局确实需要多个分段，请检查相应框架的 `AIMarkdownDocuments`、共享的显式文档 ID、稳定的组件 key 和预期的排序。React 还要求保持 `blockMemo` 开启。注册表无法把拆在不同组件里的围栏或其他语法结构拼接起来。

服务端输出使用本地引用；跨分段的定义要等贡献挂载之后才解析。未被引用的定义还受所配置的孤立定义策略影响。见[文档与引用](documents-and-references.md)。

<span id="a-link-or-image-url-disappears"></span>

## 链接或图片 URL 消失

清洗器可能在 `urlTransform` 运行之前就拒绝了协议，最终的转换也可能在之后拒绝它。放宽其中一个阶段并不会自动放宽另一个。请参考 [URL 策略](url-sanitization.md)，并对自定义组件输出的 URL 同样应用策略。

<span id="the-streaming-cursor-is-hidden"></span>

## 流式光标被隐藏

尾部是代码、数学、图片等不支持的内容时（未完成的图片与已完成的图片一样隐藏光标），或者是一个不可见、渲染文本在别处的定义时，测量光标会隐藏。标签不属于正文容器的自定义组件同样会隐藏光标，除非该组件[声明 `data-aimd-cursor="allow"`](streaming-cursor.md#cursor-entry-for-your-own-elements-370)。它不会为了显得有进展而附着到前面的段落上。React 和 Vue 都需要通过 `streamingCursor` prop 显式传入光标组件。请查看[流式光标](streaming-cursor.md)或 [Vue 光标行为](../reference/vue.md#cursor-behavior)。

<span id="server-html-and-hydration-differ"></span>

## 服务端 HTML 与水合结果不一致

比较两侧的初始源文本、身份和配置。只在浏览器中才能得到的测量结果不要放进渲染。不能假定跨分段引用在服务端 HTML 中已经解析。请按 [React SSR](react-ssr.md) 或 [Vue SSR](vue-ssr.md) 操作；具体的宿主框架可能还需要额外的集成工作。

<span id="long-streamed-documents-slow-down"></span>

## 长的流式文档变慢

测量正在增长的那个阶段：全字符串预处理器、未完成的解析尾部、框架转换、高亮、图表渲染或布局。增量解析并不会让每次更新都只与新增字符成正比。见[渲染与性能](rendering-and-performance.md)和 [Mantine 的代码生命周期](mantine-code-blocks.md#streaming-code-source-display-and-asynchronous-work)。

<span id="deep-html-appears-as-plain-text"></span>

## 深层 HTML 显示为纯文本

engine 的 `EngineRawHtmlDepthError` 会让这一帧触发专门的纯文本回退；下一帧再尝试正常解析。任意的插件或处理器错误不在这个例外的范围内，仍可能向外传播。见 [core 错误契约](api/core-engine-contracts.md#core-factories-and-lifecycles)。

<span id="a-vue-smooth-wrapper-stops-reacting"></span>

## Vue 平滑封装层不再响应

给组合式函数传入实时 getter，并在其中读取当前的 `.value`。不要捕获一个只在初始时创建、包含原始源文本的对象。返回的字段是 computed ref：在渲染函数中读取 `.value`，或者暴露顶层 ref 让模板自动解包。[Vue 封装层示例](vue-streaming.md#build-a-custom-wrapper-with-a-live-getter)展示了完整的写法。
