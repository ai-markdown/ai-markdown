# React props

`<AIMarkdown>` 的全部 props。`<AIMarkdownSmoothStream>` 同样接受它们。只有 `content` 是必填项。

```tsx
import AIMarkdown from '@ai-markdown/react';

export function ChatMessage({ content, done }: { content: string; done: boolean }) {
  return <AIMarkdown content={content} streaming={!done} colorScheme="dark" />;
}
```

<span id="props-and-defaults"></span>

## props 与默认值

| 分组             | props                                                                                                                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 内容与流式状态   | [`content`](#content) · [`streaming`](#streaming) · [`streamingCursor`](#streamingcursor)                                                                                                                                               |
| 解析与安全       | [`math`](#math) · [`enginePlugins`](#engineplugins) · [`contentPreprocessors`](#contentpreprocessors) · [`sanitizeSchema`](#sanitizeschema) · [`urlTransform`](#urltransform) · [`preserveOrphanReferences`](#preserveorphanreferences) |
| 组件与样式       | [`customComponents`](#customcomponents) · [`metadata`](#metadata) · [`Typography`](#typography) · [`ExtraStyles`](#extrastyles) · [`fontSize`](#fontsize) · [`variant`](#variant) · [`colorScheme`](#colorscheme)                       |
| 文档 ID 与无障碍 | [`documentId`](#documentid) · [`documentIndex`](#documentindex) · [`accessibilityLabels`](#accessibilitylabels)                                                                                                                         |
| 性能             | [`blockMemo`](#blockmemo) · [`incrementalParse`](#incrementalparse)                                                                                                                                                                     |

- `undefined` 和 `null` 都表示使用默认值。类型上只有 `urlTransform` 接受 `null`。
- 对象、数组、函数和组件要在渲染之外创建。参见[性能](../rendering-and-performance.md#keep-options-stable)。
- 封装组件共用这些名称。例如 Mantine 增加了 `codeBlock`。给自己的封装组件添加 prop 前，请先核对是否重名。
- 要在组件之外定义选项，参见[各函数接受的 props](../typescript-generics.md#check-configuration-with-satisfies)。

<span id="content-and-streaming-state"></span>
<span id="input-and-progress"></span>
<span id="输入与进度"></span>

## 内容与流式状态

### `content`

类型：`string`。必填。

目前收到的全文，不是最新的片段。只传新增文字会替换已显示的内容。

### `streaming`

类型：`boolean`。默认值：`false`。

内容是否仍在到达。它控制光标、不完整公式和图片的预览，以及自定义组件读到的 `streaming` 状态。完成、出错和停止时都要设为 `false`。它不控制增量解析。

### `streamingCursor`

类型：`ComponentType`。默认值：无。

`streaming` 为 `true` 时，渲染在内容末尾的组件。传入 `AIMarkdownStreamingCursor` 可启用内置[流式光标](../streaming-cursor.md)。

```tsx
<AIMarkdown content={content} streaming streamingCursor={AIMarkdownStreamingCursor} />
```

<span id="parsing-and-safety"></span>
<span id="parsing-and-output-policy"></span>
<span id="解析与输出策略"></span>

## 解析与安全

### `math`

类型：`boolean`。默认值：`true`。

用 KaTeX 渲染公式，包括 mhchem。设为 `false` 时，`math` 代码围栏显示为普通代码块。打包体积不变。

```tsx
<AIMarkdown content={content} math={false} />
```

### `enginePlugins`

类型：`readonly AIMarkdownEnginePlugin[]`。默认值：`defaultEnginePlugins`，即全部五个插件。

启用的[可选插件](../markdown-features.md)。传入的数组会替换默认集合。GFM 和清洗始终开启，公式由 [`math`](#math) 控制，都不受这个列表影响。其他 remark 或 rehype 插件会被忽略。

```tsx
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const plugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

<AIMarkdown content={content} enginePlugins={plugins} />;
```

### `contentPreprocessors`

类型：`AIMDContentPreprocessor[]`。默认值：无。

在解析前改写文本的函数，在内置 LaTeX 处理之后按数组顺序执行。即使 `streaming` 为 `false`，传入的函数也会执行。参见[内容预处理](../content-preprocessors.md)。

```tsx
const preprocessors = [createRemendPreprocessor()];

<AIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? preprocessors : undefined} />;
```

### `sanitizeSchema`

类型：`SanitizeSchema`。默认值：库内置规则。

允许的标签、属性和协议。用 [`extendSanitizeSchema`](../url-sanitization.md#extend-the-html-allowlist) 创建。新增协议时还要设置 [`urlTransform`](#urltransform)。

### `urlTransform`

类型：`UrlTransform | null`。默认值：`defaultUrlTransform`。

检查或改写通过清洗规则的每个地址。`null` 表示使用默认函数，不会关闭检查。参见[链接与 HTML 安全](../url-sanitization.md)。

```tsx
const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const urlTransform: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

<AIMarkdown content={content} sanitizeSchema={schema} urlTransform={urlTransform} />;
```

### `preserveOrphanReferences`

类型：`boolean`。默认值：`true`。

保留没有被引用的脚注定义，因为引用可能稍后才到达。`false` 会移除它们。在 `<AIMarkdownDocuments>` 内部，以文档容器的同名 prop 为准。

<span id="components-and-styling"></span>
<span id="elements-and-appearance"></span>
<span id="元素与外观"></span>

## 组件与样式

### `customComponents`

类型：`AIMarkdownCustomComponents`。默认值：无。

把 HTML 元素映射为 React 组件。组件会收到元素的 props 和源节点 `node`。值为 `undefined` 的条目保留默认元素。参见[自定义组件](../custom-components.md)。

```tsx
const components: AIMarkdownCustomComponents = {
  a: ({ node, ...props }) => <a className="link" {...props} />,
};

<AIMarkdown content={content} customComponents={components} />;
```

### `metadata`

类型：`TMetadata`。默认值：无。

交给自定义组件的应用数据，用 `useAIMarkdownMetadata()` 读取。传入新对象时，只更新读取它的组件，不会重新解析。参见[元数据](../metadata-context.md)和 [React 类型](../typescript-generics.md)。

```tsx
<AIMarkdown content={message.text} metadata={message} />
```

### `Typography`

类型：`AIMarkdownTypographyComponent`。默认值：`DefaultTypography`。

内容外层的根元素。替换它的组件需要渲染 `children`、合并 `style` 并绑定 `ref`。参见[样式](../custom-typography.md)。

### `ExtraStyles`

类型：`AIMarkdownExtraStylesComponent`。默认值：无。

位于排版根元素和内容之间的组件，用于 CSS 作用域或主题 Provider。它必须原样渲染 `children`。

### `fontSize`

类型：`number | string`。默认值：`'0.9375rem'`。

基准字号。数字以像素为单位。字符串需要带单位，例如 `'14px'`，不能写 `'14'`。

```tsx
<AIMarkdown content={content} fontSize={14} />;
<AIMarkdown content={content} fontSize="1rem" />;
```

### `variant`

类型：`AIMarkdownVariant`。默认值：`'default'`。

根元素上 `data-aimd-variant` 的值。可以使用自己的名称，并编写对应的 CSS。

### `colorScheme`

类型：`AIMarkdownColorScheme`。默认值：`'light'`。

`'light'`、`'dark'` 或自己的名称，写入 `data-aimd-color-scheme`。它不会跟随系统或页面主题。自定义名称以浅色为基础。

<span id="document-id-and-accessible-names"></span>
<span id="document-identity-and-accessible-names"></span>
<span id="文档身份与可访问名称"></span>

## 文档 ID 与无障碍名称

### `documentId`

类型：`string`。默认值：由 `useId()` 生成。

脚注 ID 和链接的前缀。需要固定锚点，或在多个分段之间共享引用时设置。参见[分段渲染](../documents-and-references.md#the-documentid-rule)。

```tsx
<AIMarkdownDocuments>
  <AIMarkdown content={first} documentId={message.id} />
  <AIMarkdown content={second} documentId={message.id} />
</AIMarkdownDocuments>
```

- 空字符串视为未设置。
- 超过 16 个字符的 ID 在 HTML 中显示为哈希值。前缀请从 [`useAIMarkdownDocument()`](react-hooks.md#useaimarkdowndocument) 的 `clobberPrefix` 读取。

### `documentIndex`

类型：`number`。默认值：页面顺序。

分段在共享文档中的位置。布局顺序与 DOM 顺序不同时，给每个分段都设置。它不影响平滑输出的次序。参见[乱序挂载的分段](../../reference/react.md#chunks-that-mount-out-of-order-virtualized-lists)。

### `accessibilityLabels`

类型：`AIMarkdownAccessibilityLabels`。默认值：英文名称。

脚注区、引用、返回链接和任务项的名称。缺少的字段保留英文。同一文档的各个分段应使用相同的名称。参见[无障碍名称](../interface-text.md#accessible-names)。

```tsx
<AIMarkdown content={content} accessibilityLabels={{ footnotes: 'Sources' }} />
```

<span id="performance-options"></span>
<span id="rendering-strategy"></span>
<span id="渲染策略"></span>

## 性能选项

流式输出时建议两项都开启。单条消息独立渲染时，关闭它们不会改变最终的静态内容。

### `blockMemo`

类型：`boolean`。默认值：`true`。

复用没有变化的块。设为 `false` 会同时关闭 `incrementalParse` 和[分段之间的共享引用](../documents-and-references.md)。关闭后，即使正在输出脚注定义或链接定义，[光标](../streaming-cursor.md#footnotes)也会按脚注列表之前的内容定位。

### `incrementalParse`

类型：`boolean | 'conservative'`。默认值：`true`。

追加内容时，尽可能复用开头已稳定的部分，重新解析其余内容。需要开启 `blockMemo`。替换内容和服务端渲染时始终完整解析。

| 值               | 行为                                               |
| ---------------- | -------------------------------------------------- |
| `true`           | 提前复用文字，再进行检查，例如遇到没有定义的 `[1]` |
| `'conservative'` | 只复用不需要后续检查的文字                         |
| `false`          | 每次更新都解析全部内容                             |

<span id="props-of-other-components"></span>

## 其他组件的 props

| prop                                                                     | 组件                          | 参考                                                           |
| ------------------------------------------------------------------------ | ----------------------------- | -------------------------------------------------------------- |
| `smoothPacing`、`onSmoothDrained`、`smoothCoordination`、`smoothWaiting` | `<AIMarkdownSmoothStream>`    | [平滑输出](../../reference/react.md#aimarkdownsmoothstream)    |
| `smoothTurnTaking`、`preserveOrphanReferences`                           | `<AIMarkdownDocuments>`       | [文档容器](../../reference/react.md#aimarkdowndocuments-props) |
| `indicator`                                                              | `<AIMarkdownStreamingCursor>` | [流式光标](../../reference/react.md#aimarkdownstreamingcursor) |
| `codeBlock`                                                              | `<MantineAIMarkdown>`         | [Mantine](../../reference/react-mantine.md)                    |

`onDrained` 是[平滑输出 Hook](react-hooks.md#smooth-output-hooks) 的选项。
