# @ai-markdown/react

用于渲染流式 Markdown 的 React 组件、Hooks 和类型。

- **流式输出**：复用已完成的块，只解析新增的末尾。
- **内置支持**：GFM、公式、Emoji、换行和清洗后的 HTML。
- **可选组件**：代码高亮、图表、表格和图片，从单独的路径导入。
- **可自定义**：元素、样式、安全规则和文本预处理。

<span id="installation"></span>
<span id="peer-dependencies"></span>
<span id="css-dependencies"></span>
<span id="对等依赖"></span>
<span id="css-样式依赖"></span>
<span id="安装与引入"></span>

## 安装

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

- `core` 和 `engine` 会自动安装为相同版本。
- `@ai-markdown/styles` 是可选的，版本需与本包一致。
- 使用绘制 Mermaid 图表的入口时，另需安装 `mermaid@^12.4.1`。

<span id="usage"></span>
<span id="quick-start"></span>
<span id="features"></span>
<span id="what-the-base-component-renders"></span>
<span id="streaming-example"></span>
<span id="streaming-support"></span>
<span id="快速开始"></span>
<span id="特性"></span>
<span id="基础组件能显示什么"></span>
<span id="流式使用示例"></span>
<span id="流式支持"></span>

## 用法

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export function Answer({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return <AIMarkdown content={content} streaming={isStreaming} />;
}
```

- `content` 传入到目前为止的全文，而不是最新的一段。
- 完成、出错和停止时，把 `streaming` 设为 `false`。
- JavaScript 入口不会加载样式。KaTeX 样式表仅在显示公式时需要。

完整示例参见[流式聊天](../guides/chat.md?framework=react)。

<span id="import-paths"></span>
<span id="find-an-import"></span>
<span id="the-nine-import-paths"></span>
<span id="look-up-a-symbol"></span>
<span id="exported-api"></span>
<span id="default-export"></span>
<span id="查找导入路径"></span>
<span id="九个导入路径"></span>
<span id="按名称查找"></span>
<span id="导出的-api"></span>
<span id="默认导出"></span>

## 导入路径

| 导入路径                                         | 主要导出                                                                                          | Mermaid            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------ |
| `@ai-markdown/react`                             | `AIMarkdown`、`AIMarkdownSmoothStream`、`AIMarkdownDocuments`、Hooks、Provider 和类型             | 不导入             |
| `@ai-markdown/react/plugins`                     | [引擎插件](#engine-plugins)                                                                       | 不导入             |
| `@ai-markdown/react/components`                  | `MarkdownCodeBlock`、`MarkdownImage`、`MarkdownTable` 及其工厂函数                                | 需要安装           |
| `@ai-markdown/react/components/code`             | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`loadMermaid`、`preloadCodeAssets`                | 需要安装，按需加载 |
| `@ai-markdown/react/components/code/plain`       | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`useCodeBlock`、`useCodeHighlight`                | 不导入             |
| `@ai-markdown/react/components/code/independent` | `createMarkdownCodeBlock`、`createPeleLoader`、`createOndineLoader`、`preloadDiagramEngine`       | 仅通过自定义加载器 |
| `@ai-markdown/react/components/image`            | `MarkdownImage`、`createMarkdownImage`                                                            | 不导入             |
| `@ai-markdown/react/components/table`            | `MarkdownTable`、`createMarkdownTable`                                                            | 不导入             |
| `@ai-markdown/react/components/diagram`          | `useDiagram`、`DiagramViewport`、`createPeleLoader`、`createOndineLoader`、`preloadDiagramEngine` | 仅通过自定义加载器 |

包内其他路径属于内部实现。各代码入口还导出 `CodeLanguageFormat`、`resolveCodeHighlightLanguage` 和 `createPierreHighlightAdapter`。

<span id="props-api-reference"></span>
<span id="aimarkdownpropstmetadata"></span>
<span id="props-api-参考"></span>

## 组件

### `<AIMarkdown>`

默认导出，也可按名称导入。全部 props 的类型和默认值见 [React props](../guides/api/react-props.md)。

### `<AIMarkdownSmoothStream>`

以均匀的节奏显示文字。支持 `<AIMarkdown>` 的全部 props，另有四个：

| 名称                 | 类型                                     | 默认值       | 说明                                 |
| -------------------- | ---------------------------------------- | ------------ | ------------------------------------ |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | 显示节奏，输出过程中可以更改         |
| `onSmoothDrained`    | `() => void`                             | —            | 内容输出结束且剩余文字全部显示后调用 |
| `smoothCoordination` | `boolean`                                | `true`       | 与同一文档的其他平滑分段依次显示     |
| `smoothWaiting`      | `boolean`                                | `false`      | 为空分段保留次序，直到开始输入       |

```tsx
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';

<AIMarkdownSmoothStream
  content={content}
  streaming={isStreaming}
  streamingCursor={AIMarkdownStreamingCursor}
  onSmoothDrained={showActions}
/>;
```

没有剩余文字需要显示时，不会调用 `onSmoothDrained`。参见[平滑输出](../guides/smooth-streaming.md)。

### `<AIMarkdownStreamingCursor>`

传给 `streamingCursor` 使用。唯一的 prop 是 `indicator`，用于替换默认圆点。参见[流式光标](../guides/streaming-cursor.md)。

<span id="cross-chunk-coordination"></span>
<span id="aimarkdowndocuments-props"></span>
<span id="components"></span>
<span id="跨-chunk-文档协调"></span>

### `<AIMarkdownDocuments>`

让 `documentId` 相同的分段共享脚注和链接定义：

```tsx
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';

<AIMarkdownDocuments>
  {message.chunks.map((chunk) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

| 名称                       | 类型        | 默认值 | 说明                                                |
| -------------------------- | ----------- | ------ | --------------------------------------------------- |
| `children`                 | `ReactNode` | —      | 需要共享引用的 `<AIMarkdown>` 实例                  |
| `preserveOrphanReferences` | `boolean`   | `true` | 保留没有引用的脚注定义，优先于各分段自己的同名 prop |
| `smoothTurnTaking`         | `boolean`   | `true` | 平滑分段依次显示。`false` 表示各自独立显示          |

不要嵌套使用。开发环境会抛出错误，生产环境会记录错误并使用外层组件。参见[分段渲染](../guides/documents-and-references.md)。

<span id="section-order"></span>
<span id="chunks-that-mount-out-of-order-virtualized-lists"></span>
<span id="乱序挂载的-chunk虚拟化列表"></span>

#### 分段顺序

分段按页面中的位置排序。以下情况需要为每个分段传入 `documentIndex`：

- 虚拟列表的行位置与 DOM 顺序不一致。
- 带 `key` 的行移动时没有重新挂载。
- 通过 Portal 显示在其他位置。
- 自定义 `Typography` 组件没有把 `ref` 绑定到元素。

被 `<Activity>` 隐藏的分段会退出文档，让出脚注编号和显示次序，重新显示后恢复。

<span id="built-in-default-typography"></span>
<span id="内置默认排版组件"></span>

### `DefaultTypography`

默认的根元素。属性随 `variant`、`colorScheme` 和 `fontSize` 变化：

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="width: 100%; font-size: 0.9375rem; --aimd-font-size-root: 0.9375rem"
>
  <!-- markdown content -->
</div>
```

<span id="the-five-narrow-hooks"></span>
<span id="useaimarkdown--the-aggregate"></span>
<span id="useaimarkdownmetadatatmetadata"></span>
<span id="usestablevaluetvalue-t"></span>
<span id="usestablerecordrecord-table"></span>
<span id="hooks-1"></span>

## Hooks

| Hook                               | 返回值                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| `useAIMarkdownState()`             | `streaming` 和扩展状态分组                                                        |
| `useAIMarkdownTheme()`             | `fontSize`、`variant`、`colorScheme`                                              |
| `useAIMarkdownDocument()`          | `documentId`、`documentIdExplicit`、`clobberPrefix`、`scope`                      |
| `useAIMarkdownBehaviors()`         | `math`、`blockMemo`、`incrementalParse`、`preserveOrphanReferences` 和扩展分组    |
| `useAIMarkdownMetadata<T>()`       | `metadata` prop，未传入时为 `undefined`                                           |
| `useAIMarkdown()`                  | 以上五项，任何一项变化都会更新                                                    |
| `useDocumentRegistry(id)`          | 文档的[共享引用](../guides/api/document-registry.md)，或 `null`                   |
| `useSmoothStream(options)`         | 用于[平滑输出](../guides/smooth-streaming.md)的 `content`、`streaming` 和 `flush` |
| `useDocumentSmoothStream(options)` | 同上，并在文档内依次显示                                                          |
| `useStableValue(value)`            | 内容相同时返回之前的值                                                            |
| `useStableRecord(record, table)`   | 按每个键的策略保持稳定的对象                                                      |

前六个只能在 `<AIMarkdown>` 内部渲染的组件中使用。选项和示例参见 [React Hooks](../guides/api/react-hooks.md)。

### `useDocumentRegistry(documentId)`

```ts
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

export function useSources(documentId: string): Registry | null {
  return useDocumentRegistry(documentId);
}
```

- **签名**：`useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean)`，第二个参数默认为 `true`。
- **返回 `null`**：不在 `<AIMarkdownDocuments>` 内、ID 为空，或 `documentIdExplicit` 为 `false`。
- **只读**：Hook 不会订阅变化，参见[订阅更新](../guides/api/document-registry.md#subscribe-to-changes)。

<span id="additive-providers"></span>
<span id="group-key-registry"></span>
<span id="providers"></span>
<span id="附加-provider"></span>

## Provider

`AIMarkdownBehaviorsProvider` 和 `AIMarkdownStateProvider` 把封装组件的选项传给内部组件，放在 `<AIMarkdown>` 外层。参见[附加 Provider](../guides/api/react-hooks.md#additive-providers)。

<span id="functions-and-constants"></span>
<span id="factories"></span>
<span id="constants-and-helpers"></span>
<span id="工厂函数"></span>
<span id="常量与辅助工具"></span>

## 函数与常量

| 导出                                               | 说明                                                                          |
| -------------------------------------------------- | ----------------------------------------------------------------------------- |
| `defineTheme`、`defineBehaviors`、`definePipeline` | 带类型的冻结 props 分组，便于多处复用，参见[配置](../guides/configuration.md) |
| `createRemendPreprocessor(options?)`               | 流式输出时补全[不完整的语法](../guides/incomplete-markdown.md)                |
| `extendSanitizeSchema(modifier)`                   | 修改默认[清洗规则](../guides/url-sanitization.md)的副本                       |
| `defaultUrlTransform(url, key, node)`              | 默认的 URL 规则，可在自定义 `urlTransform` 中调用                             |
| `createSmoothStreamController(options?)`           | Hook 使用的节奏控制器，不依赖 React                                           |
| `SMOOTH_STREAM_PACING_PRESETS`                     | 三个节奏预设的数值                                                            |
| `AIMarkdownStabilityPolicy`                        | `DEEP_EQUAL`、`WARN_ONLY` 和 `PASS_THROUGH`，用于 `useStableRecord`           |
| `CURSOR_ENTRY_ATTRIBUTE`                           | 属性名 [`data-aimd-cursor`](../guides/streaming-cursor.md)                    |

<span id="engine-plugins"></span>
<span id="example-selective-plugins"></span>
<span id="ai-markdownreactplugins-subpath"></span>
<span id="示例按需挑选插件"></span>
<span id="ai-markdownreactplugins子路径导出"></span>

## 引擎插件

`highlight`、`definitionList`、`removeComments`、`smartypants` 和 `pangu` 默认全部开启。传给 `enginePlugins` 的列表会替换整个选择：

```tsx
import AIMarkdown from '@ai-markdown/react';
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

// Define the list once, at module level.
const PLUGINS = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

<AIMarkdown content={markdown} enginePlugins={PLUGINS} />;
```

- 列表的顺序没有影响。
- 其他 remark 和 rehype 插件会被忽略，并在开发环境给出警告。
- 需要保存选择时，请存储 `plugin.name`，读取后再映射回导出的插件。

各插件的效果参见 [Markdown 语法与公式](../guides/markdown-features.md#selectable-engine-plugins)。

<span id="optional-components"></span>
<span id="rich-components"></span>
<span id="富组件"></span>

## 可选组件

在 `customComponents` 中注册，例如 `customComponents={{ table: MarkdownTable }}`：

| 元素    | 组件                | 功能                                                                          |
| ------- | ------------------- | ----------------------------------------------------------------------------- |
| `pre`   | `MarkdownCodeBlock` | [复制与高亮代码](../guides/code-blocks.md)、[渲染图表](../guides/diagrams.md) |
| `img`   | `MarkdownImage`     | [加载状态与全屏预览](../guides/images.md)                                     |
| `table` | `MarkdownTable`     | [复制与 CSV 下载](../guides/tables.md)                                        |

每个组件都有用于设置选项的工厂函数，例如 `createMarkdownTable`。参见[可选组件](../guides/optional-components.md)。

<span id="customization"></span>
<span id="behavior-props"></span>
<span id="reference-stability-and-the-cache"></span>
<span id="regex-escaping-for-------in-scheme-names"></span>
<span id="inspecting-the-default-schema"></span>
<span id="api-stability-of-urltransform-and-sanitizeschema"></span>
<span id="the-two-gate-model"></span>
<span id="allowing-a-custom-scheme"></span>
<span id="extendsanitizeschemadraft--schema--void"></span>
<span id="custom-url-schemes-and-sanitization"></span>
<span id="injected-css-custom-properties"></span>
<span id="customization-tokens"></span>
<span id="custom-typography-component"></span>
<span id="extra-styles-wrapper"></span>
<span id="typography-and-styling"></span>
<span id="typescript-generics"></span>
<span id="content-preprocessors"></span>
<span id="metadata"></span>
<span id="custom-components"></span>
<span id="行为控制-props"></span>
<span id="引用稳定性与缓存"></span>
<span id="协议名称中-------的正则转义"></span>
<span id="查看默认-schema"></span>
<span id="urltransform-与-sanitizeschema-的-api-稳定性"></span>
<span id="两道关卡模型"></span>
<span id="放行自定义协议"></span>
<span id="自定义-url-协议与安全清洗"></span>
<span id="注入的-css-自定义属性"></span>
<span id="定制-token-变量"></span>
<span id="自定义排版组件"></span>
<span id="额外样式包装器"></span>
<span id="排版与样式定制"></span>
<span id="typescript-泛型"></span>
<span id="内容预处理器"></span>
<span id="元数据上下文"></span>
<span id="自定义组件"></span>

## 自定义

| 调整内容               | 使用                                                                | 文档                                                           |
| ---------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------- |
| 链接、标题等元素       | `customComponents`                                                  | [自定义组件](../guides/custom-components.md)                   |
| 传给这些组件的数据     | `metadata`                                                          | [元数据](../guides/metadata-context.md)                        |
| 解析前的文本           | `contentPreprocessors`                                              | [内容预处理](../guides/content-preprocessors.md)               |
| 尺寸、间距、字体和颜色 | CSS 变量                                                            | [设计变量](../guides/design-tokens.md)                         |
| 根元素                 | `Typography`、`ExtraStyles`                                         | [样式](../guides/custom-typography.md)                         |
| 允许的 HTML 和 URL     | 先 `sanitizeSchema`，后 `urlTransform`                              | [链接与 HTML 安全](../guides/url-sanitization.md)              |
| 渲染行为               | `math`、`blockMemo`、`incrementalParse`、`preserveOrphanReferences` | [React props](../guides/api/react-props.md#rendering-strategy) |

<span id="types"></span>
<span id="类型定义"></span>

## 类型

| 用途           | 类型                                                                                                                                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Props          | `AIMarkdownProps`、`AIMarkdownSmoothStreamProps`、`AIMarkdownDocumentsProps`、`AIMarkdownMetadata`、`AIMarkdownCustomComponents`、`AIMarkdownAccessibilityLabels`、`IncrementalParseMode`                                              |
| 样式           | `AIMarkdownTypographyProps`、`AIMarkdownTypographyComponent`、`AIMarkdownExtraStylesProps`、`AIMarkdownExtraStylesComponent`、`AIMarkdownVariant`、`AIMarkdownColorScheme`                                                             |
| 解析与安全     | `AIMDContentPreprocessor`、`RemendPreprocessorOptions`、`AIMarkdownEnginePlugin`、`AIMarkdownEnginePluginName`、`SanitizeSchema`、`UrlTransform`                                                                                       |
| `define*` 函数 | `AIMarkdownThemeProps`、`AIMarkdownBehaviorProps`、`AIMarkdownPipelineProps`                                                                                                                                                           |
| Hooks          | `AIMarkdownAggregate`、`AIMarkdownDocumentInfo`、`AIMarkdownThemeInfo`、`AIMarkdownStateCore`、`AIMarkdownBehaviorsCore`、`AIMarkdownStateGroups`、`AIMarkdownBehaviorGroups`、`AIMarkdownExtensionGroups`、`AIMarkdownStabilityTable` |
| 流式光标       | `AIMarkdownStreamingCursorProps`、`AIMarkdownStreamingIndicatorProps`、`AIMarkdownStreamingIndicatorComponent`、`CursorEntry`                                                                                                          |
| 平滑输出       | `SmoothStreamPacing`、`SmoothStreamPacingParams`、`SmoothStreamOptions`、`SmoothStreamController`、`UseSmoothStreamOptions`、`UseSmoothStreamResult`、`UseDocumentSmoothStreamOptions`                                                 |
| 共享引用       | `Registry`、`ChunkData`、`FootnoteDef`、`LinkDef`、`RefRecord`、`RefKind`                                                                                                                                                              |

<span id="compatibility"></span>
<span id="architecture-overview"></span>
<span id="documentation"></span>
<span id="integration-checks-and-implementation-boundaries"></span>
<span id="license"></span>
<span id="架构概览"></span>
<span id="相关指南文档"></span>
<span id="集成检查与实现边界"></span>
<span id="验证"></span>
<span id="许可证"></span>

## 兼容性

| 项目     | 要求                                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| React    | `react` 和 `react-dom` 均为 `^19.0.0`                                                                          |
| KaTeX    | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0`，必需                                                         |
| Mermaid  | `^12.4.1`，可选                                                                                                |
| Node     | `>=22.12.0`                                                                                                    |
| 产物格式 | ESM 和 CommonJS，附带 TypeScript 类型                                                                          |
| 运行环境 | 浏览器、Node 和边缘运行环境。产物保留 `"use client"`，可用于 [React Server Components](../guides/react-ssr.md) |
| 许可证   | MIT                                                                                                            |

3.0.0 之前的代码参见[迁移](../guides/framework-transition.md)和[从 1.x 升级](../guides/migrating-to-v2.md)。

<span id="related-packages"></span>
<span id="package-family"></span>

## 相关包

| 包                                                                                             | 说明                                   |
| ---------------------------------------------------------------------------------------------- | -------------------------------------- |
| [`@ai-markdown/react`](react.md)                                                               | React 渲染组件                         |
| [`@ai-markdown/vue`](vue.md)                                                                   | Vue 渲染组件                           |
| [`@ai-markdown/react-mantine`](react-mantine.md)                                               | React 渲染组件的 Mantine 集成          |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | 默认排版和可选组件的样式表             |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | 适配器使用的框架无关逻辑               |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | Markdown 解析与语法树                  |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | unified 流水线中的公式渲染             |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | unified 流水线中的 `==mark==` 语法     |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | 代码语言检测，以及高亮器使用的语言名称 |
