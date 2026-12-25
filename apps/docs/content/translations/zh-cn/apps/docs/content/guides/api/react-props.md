# React props

本页列出 `<AIMarkdown>` 的全部 props，包括类型、默认值和生效条件。`<AIMarkdownSmoothStream>` 也接受这些 props。属于其他组件的 props [列在页末](#props-of-other-components)。还没有搭好页面，请先看 [React 快速开始](../quick-start.md?framework=react)。

<span id="props-and-defaults"></span>

## props 与默认值

组件接受 `AIMarkdownProps<TMetadata>`，只有 `content` 是必填项。

| 目的                            | props                                                                                                                                                                                                                                   |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 显示文字并反映生成进度          | [`content`](#content) · [`streaming`](#streaming) · [`streamingCursor`](#streamingcursor)                                                                                                                                               |
| 决定解析哪些语法、保留哪些 HTML | [`math`](#math) · [`enginePlugins`](#engineplugins) · [`contentPreprocessors`](#contentpreprocessors) · [`sanitizeSchema`](#sanitizeschema) · [`urlTransform`](#urltransform) · [`preserveOrphanReferences`](#preserveorphanreferences) |
| 替换元素、改变外观              | [`customComponents`](#customcomponents) · [`metadata`](#metadata) · [`Typography`](#typography) · [`ExtraStyles`](#extrastyles) · [`fontSize`](#fontsize) · [`variant`](#variant) · [`colorScheme`](#colorscheme)                       |
| 标识文档、命名各部分            | [`documentId`](#documentid) · [`documentIndex`](#documentindex) · [`accessibilityLabels`](#accessibilitylabels)                                                                                                                         |
| 排查渲染问题                    | [`blockMemo`](#blockmemo) · [`incrementalParse`](#incrementalparse)                                                                                                                                                                     |

`undefined` 和 `null` 都表示使用默认值，因此经过 JSON 后变成 `null` 的选项不会出错。TypeScript 类型只允许 `urlTransform` 接收 `null`。

对象、数组、函数和组件应定义在渲染函数之外，或做记忆化。如果每次渲染都创建新的组件或函数，元素会重新挂载，或使已缓存的块失效。

**prop 名称注册表**：封装层与这些 props 共用一个命名空间，例如 Mantine 增加了 `codeBlock`。新增 prop 之前，请先检查本页以及你所扩展的封装层。类型冲突时 TypeScript 会报错，而纯 JavaScript 会静默覆盖原值。

<span id="input-and-progress"></span>
<span id="content-and-streaming-state"></span>
<span id="输入与进度"></span>

## 内容与流式状态

### `content`

类型：`string`。默认值：**（必填）**。

到目前为止收到的完整 Markdown。请把增量追加到字符串，再传入整个字符串。只传最新增量会替换屏幕上已有的文字。

### `streaming`

类型：`boolean`。默认值：`false`。

数据源是否仍在产生文字。为 `true` 时可以显示光标，自定义组件会读到 `streaming: true`，未写完的公式也会显示预览。请求成功、取消或失败后都要设为 `false`，否则光标不会消失，未写完的公式和图片也会停留在临时状态。这个 prop 不控制增量解析。

### `streamingCursor`

类型：`ComponentType`。默认值：`undefined`。

`streaming` 为 `true` 时渲染在文字末尾的组件。传入 `AIMarkdownStreamingCursor` 可使用内置光标。插槽不会传递 props。自己的组件应定义在模块作用域，因为内联组件在每次渲染时都是新的类型。

脚注定义流式到达时，内置光标会跟随文字进入页脚。没有可见文字可以指向时它会隐藏，例如正在接收链接定义。详见[流式光标](../streaming-cursor.md)。

<span id="parsing-and-output-policy"></span>
<span id="parsing-and-safety"></span>
<span id="解析与输出策略"></span>

## 解析与安全

### `math`

类型：`boolean`。默认值：`true`。

用 KaTeX 渲染公式，包括 mhchem，并[在流式输出时预览公式](../incomplete-markdown.md#formulas)。设为 `false` 会关闭全部公式处理，`math` 围栏也会变成普通代码块。它不会从安装或打包产物中移除 KaTeX。

### `enginePlugins`

类型：`readonly AIMarkdownEnginePlugin[]`。默认值：`defaultEnginePlugins`。

从 `@ai-markdown/react/plugins` 导出的五个插件中进行选择。传入的数组会替换整组，因此 `[highlight]` 会关闭另外四个，`[]` 会关闭全部五个。GFM、公式和安全清洗不是插件，会保持开启。其他 remark 或 rehype 插件会被忽略。详见[引擎插件](../../reference/react.md#engine-plugins)。

### `contentPreprocessors`

类型：`AIMDContentPreprocessor[]`。默认值：`undefined`。

在解析前修改源文本的函数，在内置 LaTeX 处理之后按数组顺序执行。要让未写完的 `**bold` 或 `` `code `` 在流式输出时就显示样式，请加入 [`createRemendPreprocessor()`](../incomplete-markdown.md#syntax-repair)，它默认不启用。除了其中的函数，数组本身的引用也要保持稳定。详见[解析前改写文本](../content-preprocessors.md)。

### `sanitizeSchema`

类型：`SanitizeSchema`。默认值：库内置默认 schema。

规定清洗后保留哪些标签、属性和协议。请用 [`extendSanitizeSchema`](../url-sanitization.md#sanitizeschema-gate-1-via-extendsanitizeschema) 构建。从头编写的 schema 会丢失高亮、公式和跨 chunk 引用所需的条目。

### `urlTransform`

类型：`UrlTransform | null`。默认值：`defaultUrlTransform`。

检查或改写通过 schema 的每个 URL。默认允许 `http`、`https`、`irc`、`ircs`、`mailto`、`xmpp` 和相对 URL。`null` 仍然使用这个默认函数，不会关闭检查。

放行其他协议时还要扩展 `sanitizeSchema`，因为它先执行。参见[完整示例](../url-sanitization.md#allowing-a-custom-scheme)。

### `preserveOrphanReferences`

类型：`boolean`。默认值：`true`。

保留暂时没有被引用的脚注定义，因为引用可能稍后才到。设为 `false` 会丢弃它们。在 `<AIMarkdownDocuments>` 中始终以容器的同名 prop 为准，即使容器上没有写它。

<span id="elements-and-appearance"></span>
<span id="components-and-styling"></span>
<span id="元素与外观"></span>

## 组件与样式

### `customComponents`

类型：`AIMarkdownCustomComponents`。默认值：`undefined`。

把 HTML 元素名映射到 React 组件，例如 `{ a: SafeLink }`。组件会收到元素的 props 和源节点 `node`，把 props 展开到 DOM 元素上时请去掉 `node`。值为 `undefined` 的条目会保留默认元素。在映射表中内联定义函数，会使对应元素在父组件渲染时重新挂载。详见 [自定义组件](../custom-components.md)。

### `metadata`

类型：`TMetadata`。默认值：`undefined`。

交给自定义组件的应用数据，用 `useAIMarkdownMetadata()` 读取。修改它不会重新解析内容，但引用变化时，所有读取它的组件都会重新渲染。库不会比较这个值，也不会稳定它的引用。详见 [消息数据](../metadata-context.md)。

### `Typography`

类型：`AIMarkdownTypographyComponent`。默认值：`DefaultTypography`。

包住内容的根元素。替换它时，需要原样渲染 `children` 并合并 `style`；在协调文档中，还要把 `ref` 绑定到包住内容的元素。只改颜色和间距时，请用 [CSS 变量](../design-tokens.md)。详见[自定义排版](../custom-typography.md)。

### `ExtraStyles`

类型：`AIMarkdownExtraStylesComponent`。默认值：`undefined`。

位于排版根元素与内容之间的包装组件，适合放置 CSS 作用域或主题 Provider。它必须原样渲染 `children`。

### `fontSize`

类型：`number | string`。默认值：`'0.9375rem'`。

基础字号。数字按像素处理，`14` 即 `14px`。字符串必须是完整的 CSS 长度，应写 `'14px'` 而不是 `'14'`。空字符串使用默认值。

### `variant`

类型：`AIMarkdownVariant`。默认值：`'default'`。

写入 `data-aimd-variant` 的名称。自定义名称沿用共享尺寸，要改变外观，请针对这个属性编写 CSS。

### `colorScheme`

类型：`AIMarkdownColorScheme`。默认值：`'light'`。

`'light'`、`'dark'` 或自定义名称，写入 `data-aimd-color-scheme`。它不会跟随操作系统或页面主题，请由应用传入当前值。自定义名称以浅色配色为起点。

<span id="document-identity-and-accessible-names"></span>
<span id="document-id-and-accessible-names"></span>
<span id="文档身份与可访问名称"></span>

## 文档 ID 与无障碍名称

### `documentId`

类型：`string`。默认值：通过 `useId()` 自动生成。

标识一个逻辑文档。它会成为脚注 id 及其链接的前缀，因此一条消息中的 `[^1]` 不会跳到另一条消息。

- **每条消息一个渲染器**：无需传入，除非需要可预测的 id，例如用于深度链接。
- **一条回答分成多个渲染器**：用 `<AIMarkdownDocuments>` 包住它们，并传入同一个 id。空字符串或 `null` 视为未传，该 chunk 会独立渲染。

可以使用任意字符串。超过 16 个字符的 id 在渲染出的 `id` 和 `href` 中会显示为短哈希，`useAIMarkdownDocument()` 和 `useDocumentRegistry()` 仍使用原值。需要前缀时请从 Hook 读取 `clobberPrefix`，不要自行拼接。详见 [多段回答与共享引用](../documents-and-references.md#the-documentid-rule)。

### `documentIndex`

类型：`number`。默认值：`undefined`。

chunk 在协调文档中的位置。默认按页面上的顺序排列，重新挂载后也是如此。布局顺序与 DOM 顺序不同时，请为**每个** chunk 设置。它在 `<AIMarkdownDocuments>` 之外不起作用，也不改变平滑输出的轮流顺序。详见[乱序挂载的 chunk](../../reference/react.md#chunks-that-mount-out-of-order-virtualized-lists)。

### `accessibilityLabels`

类型：`AIMarkdownAccessibilityLabels`。默认值：英文文案。

屏幕阅读器为脚注区、引用、返回链接和没有文字的任务框朗读的名称。未设置的字段保留英文。同一文档的所有 chunk 应使用相同文案。详见[可访问名称](../interface-text.md#accessible-names)。

<span id="rendering-strategy"></span>
<span id="performance-options"></span>
<span id="渲染策略"></span>

## 性能选项

除非正在查找问题的原因，否则请保持这两个 props 开启。对于独立文档，它们不影响渲染结果。

### `blockMemo`

类型：`boolean`。默认值：`true`。

源文本没有变化的块会复用已渲染的结果。设为 `false` 时，每次渲染都执行完整流水线，`incrementalParse` 也随之关闭。跨 chunk 协调依赖这个 prop，关闭后，指向其他 chunk 的引用会显示为原始文本。

### `incrementalParse`

类型：`boolean | 'conservative'`（`IncrementalParseMode`）。默认值：`true`。

追加文字时，只解析仍可能变化的部分。它仅在 `blockMemo` 为 `true` 时生效，文本被替换或在服务端渲染时会完整解析。

- `true` 还会提前冻结部分文字，再进行校验。例如，没有定义的 `[1]` 引注不会阻挡冻结。
- `'conservative'` 只冻结无需事后校验的内容，可用来判断问题是否出在提前冻结这一步。
- `false` 每次更新都解析整个文档。

能节省多少开销以及如何测量，见 [性能](../rendering-and-performance.md)。

<span id="props-of-other-components"></span>

## 其他组件的 props

以下内容不是 `<AIMarkdown>` 的 props：

| prop                                                                     | 所属组件                      | 参考                                                           |
| ------------------------------------------------------------------------ | ----------------------------- | -------------------------------------------------------------- |
| `smoothPacing`、`onSmoothDrained`、`smoothCoordination`、`smoothWaiting` | `<AIMarkdownSmoothStream>`    | [平滑输出](../../reference/react.md#aimarkdownsmoothstream)    |
| `smoothTurnTaking`，以及会覆盖每个 chunk 的 `preserveOrphanReferences`   | `<AIMarkdownDocuments>`       | [文档容器](../../reference/react.md#aimarkdowndocuments-props) |
| `indicator`                                                              | `<AIMarkdownStreamingCursor>` | [流式光标](../../reference/react.md#aimarkdownstreamingcursor) |
| `codeBlock`                                                              | `<MantineAIMarkdown>`         | [Mantine API](../../reference/react-mantine.md)                |

`onDrained` 是节奏控制 Hooks 的选项，不是 prop。参见[节奏控制 Hooks](react-hooks.md#pacing-hooks)。
