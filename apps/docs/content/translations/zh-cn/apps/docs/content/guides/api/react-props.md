# React props 参考

在 `<AIMarkdown>` 组件中使用以下 props 配置。安装与基础用法见 [React 快速开始](../react-quick-start.md)；平滑流式输出、文档 Provider 及导出类型见 [React 组件参考](../../reference/react.md)。

<span id="props-and-defaults"></span>

## props 与默认值

组件接受泛型 props 对象 `AIMarkdownProps<TMetadata>`。

组件配置采用**平铺 props**。传入非 null 的有效值将覆盖默认值；传入 `undefined` 或 `null` 则使用默认值。序列化时若将省略项转为 `null`，仍能正常使用内置默认值。

封装层作者在新增 prop 前，应检查此 **prop 名称注册表**及所继承扩展的封装层。所有封装层共享同一个扁平命名空间；例如 Mantine 增加了 `codeBlock` prop。存在命名冲突的类型在 TypeScript 接口扩展时会直接报错，而在纯 JavaScript 环境下可能会静默覆盖现有值。

### `content`

类型：`string`。默认值：**（必填）**。

需要渲染的原始 Markdown 字符串内容。

### `streaming`

类型：`boolean`。默认值：`false`。

内容当前是否处于流式生成中（例如来自大语言模型的实时流式输出）。

### `streamingCursor`

类型：`ComponentType`。默认值：`undefined`。

流式光标插槽组件。当 `streaming === true` 时，该组件会渲染在 Markdown 内容末尾；当流式结束时自动卸载。传入导出的 `AIMarkdownStreamingCursor` 可使用内置的行内光标。组件内部使用引用身份比对，请在模块作用域定义。该插槽具备定义感知能力。当脚注定义正在流式生成时，光标会跟随文本进入页面底部的脚注项；对于无法真实指向可见文本的尾部（正在流式生成的链接引用定义，它本身不渲染任何内容；或在跨 chunk 协调下，页脚条目位于其他 chunk 中的定义），光标会自动隐藏。

### `fontSize`

类型：`number | string`。默认值：`'0.9375rem'`。

基础排版字号。传入数值时按像素（px）处理。

### `variant`

类型：`AIMarkdownVariant`。默认值：`'default'`。

排版样式变体名称。

### `colorScheme`

类型：`AIMarkdownColorScheme`。默认值：`'light'`。

配色方案名称（`'light'`、`'dark'` 或自定义名称）。

### `metadata`

类型：`TMetadata`。默认值：`undefined`。

通过专用 Context 传递给自定义组件的任意应用数据。本库不对其进行引用稳定化处理，稳定该引用的职责属于应用代码。

### `contentPreprocessors`

类型：`AIMDContentPreprocessor[]`。默认值：`undefined`。

在内置 LaTeX 预处理器之后运行的附加预处理器数组。软件包附带了可选的 `createRemendPreprocessor()` 工厂函数（用于流式末尾语法修复——使流式生成中未闭合的 `**bold` 或 `` `code `` 行内代码提前渲染出对应样式）；该功能为显式按需引入；实际能否从打包产物中剔除，取决于发布的包产物和使用方的打包工具。

### `customComponents`

类型：`AIMarkdownCustomComponents`。默认值：`undefined`。

React 组件映射表，用于替换特定 HTML 元素的渲染实现。组件接收转换后的元素 props 与源 HAST `node`；将 props 传给原生 DOM 元素前，请先移除 `node`。

### `Typography`

类型：`AIMarkdownTypographyComponent`。默认值：`DefaultTypography`。

最外层的排版组件。在协调文档中，把收到的 `ref` 绑定到包住内容的元素上即可自动排序。详见[自定义排版](../custom-typography.md)。

### `ExtraStyles`

类型：`AIMarkdownExtraStylesComponent`。默认值：`undefined`。

渲染在排版包装器与 Markdown 内容之间的可选额外样式包装器。

### `documentId`

类型：`string`。默认值：通过 `useId()` 自动生成。

当前 `<AIMarkdown>` 渲染的逻辑文档标识符。用于给元素 `id` 和锚点 `href` 划分命名空间，避免同一页面内的不同文档发生锚点串扰（例如消息 A 中的脚注 `[^1]` 不会跳转到消息 B 中的 `[^1]`）。当单个逻辑文档拆分为多个 chunk 并由多个 `<AIMarkdown>` 实例渲染时，必须为所有 chunk 传入完全相同的 `documentId`，以保证生成的属性前缀对齐。该值在注入 HTML 属性前会经过 `encodeURIComponent` 处理，支持传入任意字符串（包括 React `useId()` 的输出、自定义 ID 或 UUID；若传入在 Emoji 中间截断的畸形 UTF-16 字符串，开发构建会给出警告并在前缀中进行散列）。对于超过 16 个字符的长 ID（如 UUID），仅在渲染生成的 `id="…"` 与 `href="#…"` 前缀内部会通过 MurmurHash3 散列为紧凑的 Base62 形式；通过 `useAIMarkdownDocument()` 获取的 `documentId` 以及 `useDocumentRegistry` 的注册表键名仍保留原始字符串，因此深度链接以及任何读取 `documentId` 的使用方代码都不受影响。

### `documentIndex`

可选的 `number`，用于显式指定分块在协调文档中的位置。默认按注册时已连接的 DOM 节点顺序排列，重新挂载的行也是如此。如果布局需要显式排序，请为每个分块设置索引。详见[跨分块协调](../../reference/react.md#chunks-that-mount-out-of-order-virtualized-lists)。

### `accessibilityLabels`

可选的 `AIMarkdownAccessibilityLabels`。为脚注区、编号、返回链接和没有文字的任务框指定无障碍名称。未设置的字段沿用英文默认值。参见[文档与引用](../documents-and-references.md#accessible-names)。

### `urlTransform`

类型：`UrlTransform | null`。默认值：`defaultUrlTransform`。

覆盖应用于 `href`、`src` 及类似属性的 URL 协议安全白名单。默认白名单与 GitHub 对齐：`http`、`https`、`irc`、`ircs`、`mailto`、`xmpp`。如需放行额外的自定义协议，请传入在模块作用域定义（或经过记忆化）的转换函数——详见[自定义 URL 协议与清洗](../../reference/react.md#custom-url-schemes-and-sanitization)。

### `sanitizeSchema`

类型：`SanitizeSchema`。默认值：库内置默认 schema。

覆盖底层 `rehype-sanitize` 使用的 HTML 清洗 schema。构建新规则时请使用 [`extendSanitizeSchema`](../../reference/react.md#custom-url-schemes-and-sanitization)，以确保库内置的跨 chunk 协调标签和 KaTeX className 白名单规则得到完整保留——自行完全从头构建或简单覆盖会静默丢失这些关键规则。

### `enginePlugins`

类型：`readonly AIMarkdownEnginePlugin[]`。默认值：`defaultEnginePlugins`。

封闭的引擎功能插件选择项——仅接受从 `@ai-markdown/react/plugins` 导出的 React 插件对象。省略该 prop 将默认启用内置的全部 5 个插件；传入自定义插件数组将整体替换该集合。详见[引擎插件](../../reference/react.md#engine-plugins)。

### `math`

布尔值，默认为 `true`。使用 `defineBehaviors({ math: false })` 关闭当前组件的[公式渲染和流式预览](../markdown-features.md#math-and-incomplete-input)。

### `blockMemo`

类型：`boolean`。默认值：`true`。

块级缓存。在单组件独立渲染时，该 prop 具有输出不变性——开启或关闭不影响最终渲染结果；而在 `<AIMarkdownDocuments>` 容器下，它是跨 chunk 协调赖以运行的核心路径（若设为 `false`，跨 chunk 引用将保留为字面原始状态而无法协调）。详见[行为控制 props](../../reference/react.md#behavior-props)。

### `incrementalParse`

类型：`boolean | 'conservative'`（`IncrementalParseMode`）。默认值：`true`。

面向流式生成的前缀冻结增量解析。该 prop 同样具有输出不变性；仅在 `blockMemo` 为 `true` 时生效。`true` 包含先冻结、后校验的乐观策略（没有定义的 `[1]` 引注不会阻挡冻结前缀）；`'conservative'` 只使用无需事后校验的冻结规则；`false` 则每帧全量解析。详见[行为控制 props](../../reference/react.md#behavior-props)。

### `preserveOrphanReferences`

类型：`boolean`。默认值：`true`。

在尚未生成完毕的流式文档中保护孤立的脚注与链接定义。该 prop 会影响最终渲染结果。详见[行为控制 props](../../reference/react.md#behavior-props)。
