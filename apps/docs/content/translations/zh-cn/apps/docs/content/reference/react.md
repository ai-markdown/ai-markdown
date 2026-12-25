# @ai-markdown/react

在这里查 `@ai-markdown/react` 导出了什么、从哪个路径导入，以及某个 prop 属于哪个组件。还没有显示过内容，请先看 [React 快速开始](../guides/quick-start.md?framework=react)。Vue 3.5 有单独的[参考](vue.md)。

> **正在升级？** 3.0.0 之前的代码见[包名迁移](../guides/framework-transition.md)，使用 1.x `config` 对象的代码见 [v2 迁移指南](../guides/migrating-to-v2.md)。

<span id="find-an-import"></span>

## 查找导入路径

<span id="the-nine-import-paths"></span>

### 九个导入路径

下表是这个包全部的公开 JavaScript 入口。不在表中的更深路径属于内部文件。

| 导入路径                                         | 主要导出                                                                             | 用途                                                                         | Mermaid                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ---------------------- |
| `@ai-markdown/react`                             | `AIMarkdown`、`AIMarkdownSmoothStream`、`AIMarkdownDocuments`、Hooks、Provider、类型 | [显示一条回答](#quick-start)                                                 | 不导入                 |
| `@ai-markdown/react/plugins`                     | `highlight`、`definitionList`、`smartypants`、`pangu`、`removeComments`              | [选择可选语法](#engine-plugins)                                              | 不导入                 |
| `@ai-markdown/react/components`                  | `MarkdownCodeBlock`、`MarkdownImage`、`MarkdownTable` 及其工厂函数                   | 一次注册三种组件                                                             | 打包工具可能会解析它   |
| `@ai-markdown/react/components/code`             | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`loadMermaid`                        | [显示代码和 Mermaid 图表](../guides/diagrams.md)                             | 默认引擎，按需加载     |
| `@ai-markdown/react/components/code/plain`       | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`useCodeBlock`、`useCodeHighlight`   | [显示代码，不带图表引擎](../guides/code-blocks.md)                           | 不导入                 |
| `@ai-markdown/react/components/code/independent` | `createMarkdownCodeBlock`、`createPeleLoader`、`createOndineLoader`                  | [自行选择图表引擎](../guides/diagrams.md#use-another-engine)                 | 仅当你的加载器导入它时 |
| `@ai-markdown/react/components/image`            | `MarkdownImage`、`createMarkdownImage`                                               | [预览图片](../guides/images.md)                                              | 不导入                 |
| `@ai-markdown/react/components/table`            | `MarkdownTable`、`createMarkdownTable`                                               | [复制表格或下载 CSV](../guides/tables.md)                                    | 不导入                 |
| `@ai-markdown/react/components/diagram`          | `useDiagram`、`DiagramViewport`                                                      | [编写自己的图表视图](../guides/component-toolkit.md#custom-ui-and-lifecycle) | 不导入，由你传入加载器 |

CSS 需要另外从 [`@ai-markdown/styles`](../../../../packages/styles/README.md) 导入，JavaScript 入口不会自动引入样式。

<span id="look-up-a-symbol"></span>

### 按名称查找

| 名称                                                        | 导入位置                       | 说明                                                                                                                                        |
| ----------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `AIMarkdown`（默认导出，也有同名导出）                      | 根入口                         | [快速开始](#quick-start) · [全部 props](../guides/api/react-props.md)                                                                       |
| `AIMarkdownSmoothStream`、`onSmoothDrained`                 | 根入口                         | [平滑输出](#aimarkdownsmoothstream)                                                                                                         |
| `useSmoothStream`、`useDocumentSmoothStream`、`onDrained`   | 根入口                         | [节奏控制 Hooks](../guides/api/react-hooks.md#pacing-hooks)                                                                                 |
| `AIMarkdownStreamingCursor`                                 | 根入口                         | [流式光标](#aimarkdownstreamingcursor)                                                                                                      |
| `AIMarkdownDocuments`、`useDocumentRegistry`                | 根入口                         | [跨 chunk 协调](#cross-chunk-coordination)                                                                                                  |
| `useAIMarkdownState`、`useAIMarkdownTheme` 等 Context Hooks | 根入口                         | [React Hooks](../guides/api/react-hooks.md#hooks)                                                                                           |
| `AIMarkdownBehaviorsProvider`、`AIMarkdownStateProvider`    | 根入口                         | [附加 Provider](../guides/api/react-hooks.md#additive-providers)                                                                            |
| `defineTheme`、`defineBehaviors`、`definePipeline`          | 根入口                         | [行为控制 props](#behavior-props) · [带类型的配置片段](../guides/typescript-generics.md#check-fragments-without-widening-away-useful-types) |
| `defaultUrlTransform`、`extendSanitizeSchema`               | 根入口                         | [URL 协议与清洗](#custom-url-schemes-and-sanitization)                                                                                      |
| `defaultEnginePlugins`、`pangu` 等插件                      | `/plugins`                     | [引擎插件](#engine-plugins)                                                                                                                 |
| `MarkdownTable`                                             | `/components/table`            | [表格](../guides/tables.md)                                                                                                                 |
| `MarkdownImage`                                             | `/components/image`            | [图片预览](../guides/images.md)                                                                                                             |
| `MarkdownCodeBlock`                                         | `/components/code` 或 `/plain` | [代码块](../guides/code-blocks.md) · [图表](../guides/diagrams.md)                                                                          |

包括类型在内的完整名单见[导出的 API](#exported-api)。

<span id="installation"></span>
<span id="peer-dependencies"></span>
<span id="css-dependencies"></span>
<span id="对等依赖"></span>
<span id="css-样式依赖"></span>

## 安装与引入

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

不需要另外安装 `core` 或 `engine`，适配器已依赖版本匹配的这两个包。`@ai-markdown/styles` 是可选的，导入其中的 CSS 时，请使用与适配器相同的版本。只有使用能绘制图表的代码块入口（`/components/code` 或 `/components`）时，才需要安装 `mermaid@^12.4.1`。

JavaScript 入口都不会导入 CSS。默认排版需要导入 `@ai-markdown/styles/markdown.css`，显示公式时还要导入 `katex/dist/katex.min.css`。服务端、浏览器和 CSS 应使用同一版本的 KaTeX。全部对等依赖的版本范围见[包与兼容性](../guides/getting-started.md#peer-dependencies)。

<span id="quick-start"></span>

## 快速开始

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

function App() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

页面上的 “world” 应为粗体，公式应已排版。内容中没有公式时，可以去掉 KaTeX 样式表。

<span id="features"></span>
<span id="特性"></span>
<span id="what-the-base-component-renders"></span>
<span id="基础组件能显示什么"></span>

### 基础组件的渲染范围

GFM、公式、Emoji、换行和清洗后的 HTML，五个[引擎插件](#engine-plugins)默认开启。每种语法的示例见 [Markdown 语法](../guides/markdown-features.md)。注册[富组件](#rich-components)之前，表格、图片和代码围栏都是普通元素。

<span id="props-api-reference"></span>

## props API 参考

### `AIMarkdownProps<TMetadata>`

[React props](../guides/api/react-props.md) 列出了 `<AIMarkdown>` 的每个 prop，包括类型、默认值和生效条件。封装层作者也应把该页当作 prop 名称注册表。

另有三个组件带有自己的 props，它们不属于 `<AIMarkdown>`：

| 组件                          | 专属 props                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `<AIMarkdownSmoothStream>`    | [`smoothPacing`、`onSmoothDrained`、`smoothCoordination`、`smoothWaiting`](#aimarkdownsmoothstream) |
| `<AIMarkdownStreamingCursor>` | [`indicator`](#aimarkdownstreamingcursor)                                                           |
| `<AIMarkdownDocuments>`       | [`preserveOrphanReferences`、`smoothTurnTaking`、`children`](#aimarkdowndocuments-props)            |

脚注和没有文字的任务框可以通过 [`accessibilityLabels`](../guides/interface-text.md#accessible-names) 本地化。

<span id="streaming-support"></span>
<span id="streaming-example"></span>
<span id="流式使用示例"></span>

## 流式支持

```tsx
function StreamingAnswer({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return <AIMarkdown content={content} streaming={isStreaming} />;
}
```

`content` 是到目前为止的完整回答，而不是最新的增量。一条回答使用一个渲染器，文字增加期间保持挂载。[`streaming`](../guides/api/react-props.md#streaming) 跟随数据源的状态。完整的客户端见[流式聊天](../guides/chat.md?framework=react)和[读取 SSE 事件](../guides/reading-sse.md)。

### `<AIMarkdownSmoothStream>`

网络数据成批到达、文字一跳一跳时，用它替换 `<AIMarkdown>`。它接受 `<AIMarkdown>` 的全部 props，另有四个专属 props：

| prop                 | 类型                                     | 默认值       | 作用                                                        |
| -------------------- | ---------------------------------------- | ------------ | ----------------------------------------------------------- |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | 在输出更平稳与更贴近数据源之间取舍                          |
| `onSmoothDrained`    | `() => void`                             | –            | 数据源已结束，且剩余文字全部显示后调用                      |
| `smoothCoordination` | `boolean`                                | `true`       | 设为 `false` 时，该 chunk 在共享文档中不排队，直接显示      |
| `smoothWaiting`      | `boolean`                                | `false`      | 为共享文档中的空 chunk 保留位置，直到开始输入或以空内容结束 |

```tsx
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

interface AnswerProps {
  text: string;
  receiving: boolean;
  onShown: () => void;
}

export function Answer({ text, receiving, onShown }: AnswerProps) {
  return (
    <AIMarkdownSmoothStream
      content={text}
      streaming={receiving}
      streamingCursor={AIMarkdownStreamingCursor}
      onSmoothDrained={onShown}
    />
  );
}
```

保存回答应以请求完成为准，不要等 `onSmoothDrained`，因为没有剩余文字需要显示时它不会触发。需要由其他组件渲染文字时，请改用 [Hook](../guides/api/react-hooks.md#pacing-hooks)，不要两者同时使用。节奏、轮流显示和回调的细节见[平滑输出](../guides/smooth-streaming.md)。

### `<AIMarkdownStreamingCursor>`

像上例那样，把组件本身传给 `streamingCursor` prop。只有渲染器的 `streaming` 为 `true` 时它才会挂载。内容连续五秒没有变化时，内置的圆点会变成旋转的圆环。动画来自 `@ai-markdown/styles/cursor.css`，`markdown.css` 和 `@ai-markdown/react-mantine/styles.css` 都已包含它。

它唯一的 prop 是 `indicator`，用来传入绘制其他光标样式的组件。插槽不会传递任何 props，因此请在模块作用域用一个小组件绑定 `indicator`，见[自定义指示器](../guides/streaming-cursor.md#custom-indicators)。

不要在 `content` 末尾追加光标字符。它会改动 Markdown 源文本，还可能落进代码或公式里。内容以代码、公式或图片结尾时，内置光标会隐藏。你自己的元素可以用 [`data-aimd-cursor`](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370) 声明是否允许光标进入。

<span id="cross-chunk-coordination"></span>

## 跨 chunk 文档协调

一条回答分给多个 `<AIMarkdown>` 显示时，用 `<AIMarkdownDocuments>` 包住它们，并给每个 chunk 传入**相同的** `documentId`，这样脚注、链接引用和图片引用就能跨 chunk 解析：

```tsx
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';

<AIMarkdownDocuments>
  {message.chunks.map((chunk) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

不使用该容器时，每个 `<AIMarkdown>` 只在自己的内容中解析引用。每个 chunk 本身必须是完整的 Markdown，容器不会把被切成两半的代码围栏、表格或段落重新拼起来。详见 [多段回答与共享引用](../guides/documents-and-references.md)。

<span id="chunks-that-mount-out-of-order-virtualized-lists"></span>

### 乱序挂载的 chunk（虚拟化列表）

默认按分块注册时已连接的 DOM 节点顺序排列。即使虚拟列表中的行先后乱序挂载，重新挂载的行也会回到页面上的对应位置。

如果各分块所在的 DOM 根节点无法比较先后、只移动带 key 的行而不重新挂载，或注册时排版节点尚不存在，请给**每个分块**设置 `documentIndex`。React 自定义排版没有把 ref 绑定到 DOM 元素（包括使用类组件的情况），或通过 portal 将内容显示在别处时，也应显式指定顺序。

例如，虚拟列表的显示顺序与 DOM 顺序不一致时，可以传入行在列表中的序号。

```tsx
<AIMarkdownDocuments>
  {message.chunks.map((chunk, i) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} documentIndex={i} />
  ))}
</AIMarkdownDocuments>
```

React 支持 `<Activity>`。被隐藏的分块暂时退出文档，不占用脚注编号、不渲染汇总脚注区，并让出平滑流式输出的轮次。再次显示时，分块回到页面上的对应位置。已经轮到的分块若输入未变，会从上次显示的位置继续，并保留剩余的排空时间。若已结束的流在隐藏期间收到静态编辑，再次显示时会立即呈现全文，且不会调用 `onSmoothDrained`。仍在排队的分块继续等待。

### `<AIMarkdownDocuments>` props

| prop                       | 类型        | 默认值 | 说明                                                                                                                                                                                                                                                                   |
| -------------------------- | ----------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preserveOrphanReferences` | `boolean`   | `true` | 控制容器下所有 chunk 的孤立引用保护策略。无条件覆盖每个子 chunk 自身的 `preserveOrphanReferences` prop。并不直接控制跨 chunk 协调本身（协调由容器 + `documentId` 共同决定）。                                                                                          |
| `smoothTurnTaking`         | `boolean`   | `true` | 容器级的平滑流式轮流呈现开关：设为 `true` 时，共享该 `documentId` 的 `<AIMarkdownSmoothStream>` chunk 会按挂载顺序依次逐个展开打字动画。设为 `false` 则各 chunk 独立展开。详见[平滑流式 → 轮流呈现](../guides/smooth-streaming.md#multi-chunk-documents-turn-taking)。 |
| `children`                 | `ReactNode` | -      | 需要协调的一组 `<AIMarkdown>` 实例。禁止嵌套文档容器：开发环境抛出错误；生产环境输出错误日志，子树退化为使用外层容器。                                                                                                                                                 |

### `useDocumentRegistry(documentId)`

完整签名函数为 `useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean): Registry | null`。第二个参数默认为 `true`；若当前 ID 是自动生成的而非显式提供的，请传入 `false`。

返回该 ID 对应的 Provider 级注册表；在 `<AIMarkdownDocuments>` 外部、ID 为空/未定义、或 `documentIdExplicit` 为 false 时返回 `null`。导出了只读的 `Registry` 类型；该 Hook 本身不会注册 chunk，也不会自动将组件订阅到注册表变更中。

若需响应式读取，请通过 React 的外部存储 API 订阅注册表并做好清理；详见[响应式注册表读取](../guides/api/document-registry.md#subscribe-to-changes)。请将返回的定义与快照视为借用数据。注册与释放由 Provider 和渲染器的生命周期负责；使用这个只读 Hook 的代码不得修改注册表内部结构。

```tsx
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

function MyHelper({ documentId }: { documentId: string }) {
  const registry: Registry | null = useDocumentRegistry(documentId);
  // 没有 <AIMarkdownDocuments> 祖先时为 null——按“独立运行”处理。
}
```

<span id="rich-components"></span>

## 富组件

富组件通过 `customComponents` 替换某一种 HTML 元素的渲染方式，例如 `customComponents={{ table: MarkdownTable }}`。只导入需要的组件和对应的样式表。

| 元素    | 组件                | 增加的功能                                                                    |
| ------- | ------------------- | ----------------------------------------------------------------------------- |
| `table` | `MarkdownTable`     | [复制表格或下载 CSV](../guides/tables.md)                                     |
| `img`   | `MarkdownImage`     | [加载与失败状态、全屏预览](../guides/images.md)                               |
| `pre`   | `MarkdownCodeBlock` | [复制和高亮代码](../guides/code-blocks.md)、[绘制图表](../guides/diagrams.md) |

每个组件都有接收选项的工厂函数，例如 `createMarkdownTable`。`/components/code/independent` 入口的工厂函数必须传入 `mermaidEngine`：可以是所选引擎的加载器，也可以是 `false`，把 Mermaid 围栏显示为代码。一次注册三种组件的写法见[可选组件](../guides/optional-components.md)。

<span id="engine-plugins"></span>

## 引擎插件

[`enginePlugins`](../guides/api/react-props.md#engineplugins) prop 只接受从 `@ai-markdown/react/plugins` 导出的对象：`highlight`、`definitionList`、`removeComments`、`smartypants` 和 `pangu`，默认全部开启。每个插件的作用和示例见 [Markdown 语法](../guides/markdown-features.md#selectable-engine-plugins)。

<span id="example-selective-plugins"></span>

### 示例：按需挑选插件

传入数组会**替换整组选择**。下例保留两个插件，关闭另外三个：

```tsx
import AIMarkdown from '@ai-markdown/react';
import { highlight, smartypants } from '@ai-markdown/react/plugins';

const PLUGINS = [highlight, smartypants]; // 模块作用域——引用稳定

<AIMarkdown content={markdown} enginePlugins={PLUGINS} />;
```

只想关闭一个插件时，从默认集合中过滤掉它：

```tsx
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const PLUGINS = defaultEnginePlugins.filter((p) => p !== pangu);
```

- 数组顺序没有影响。重复项会被去掉，开发环境会给出警告。
- 其他 remark 或 rehype 插件会被忽略，开发环境会给出警告，因为增量解析必须了解每一种可能被切开的语法。扩展内容请用 `contentPreprocessors` 或 `customComponents`。
- 插件对象不能序列化。请保存 `plugin.name`（类型为 `AIMarkdownEnginePluginName`），读取配置时再映射回导出的对象。

<span id="behavior-props"></span>

## 行为控制 props

[`math`](../guides/api/react-props.md#math)、[`blockMemo`](../guides/api/react-props.md#blockmemo)、[`incrementalParse`](../guides/api/react-props.md#incrementalparse) 和 [`preserveOrphanReferences`](../guides/api/react-props.md#preserveorphanreferences) 控制渲染器的工作方式。默认值都是 `true`，多数应用无需改动。可以直接传入，也可以用 `defineBehaviors` 放在一起：

```tsx
import AIMarkdown, { defineBehaviors } from '@ai-markdown/react';

const plain = defineBehaviors({ math: false });

<AIMarkdown content={markdown} {...plain} />;
```

`defineTheme` 和 `definePipeline` 以同样的方式处理[其他 props](../guides/configuration.md#configure-one-answer-or-share-a-setup)。

<span id="custom-url-schemes-and-sanitization"></span>
<span id="the-two-gate-model"></span>
<span id="allowing-a-custom-scheme"></span>
<span id="reference-stability-and-the-cache"></span>
<span id="引用稳定性与缓存"></span>
<span id="regex-escaping-for-------in-scheme-names"></span>
<span id="inspecting-the-default-schema"></span>
<span id="api-stability-of-urltransform-and-sanitizeschema"></span>
<span id="协议名称中-------的正则转义"></span>
<span id="查看默认-schema"></span>
<span id="urltransform-与-sanitizeschema-的-api-稳定性"></span>
<span id="两道关卡模型"></span>
<span id="放行自定义协议"></span>
<span id="extendsanitizeschemadraft--schema--void"></span>

## 自定义 URL 协议与安全清洗

URL 要经过两次检查，先是 `sanitizeSchema`，再是 `urlTransform`。默认保留 `http`、`https`、`irc`、`ircs`、`mailto`、`xmpp` 和相对 URL，具体属性还受 schema 限制。`myapp:` 这样的私有协议必须同时获得两边放行。[链接与 HTML 安全](../guides/url-sanitization.md)中有[完整示例](../guides/url-sanitization.md#allowing-a-custom-scheme)，也说明了怎样[查找 URL 在哪一步丢失](../guides/url-sanitization.md#find-where-a-url-was-lost)。

| 导出                   | 签名                                                                              | 用途                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `extendSanitizeSchema` | `(modifier: (draft: SanitizeSchema) => SanitizeSchema \| void) => SanitizeSchema` | 修改默认 schema 的深拷贝。默认配置还放行了标记、公式和跨 chunk 引用，因此不要从头编写 |
| `defaultUrlTransform`  | `UrlTransform`: `(url, key, node) => string \| null \| undefined`                 | 在自己的 `urlTransform` 中沿用默认规则                                                |

两个值都应定义在模块作用域，或做记忆化。每次渲染都传入新的 `urlTransform` 函数会使块级缓存失效。

## Hooks

<span id="the-five-narrow-hooks"></span>
<span id="useaimarkdown--the-aggregate"></span>
<span id="useaimarkdownmetadatatmetadata"></span>
<span id="usestablevaluetvalue-t"></span>
<span id="usestablerecordrecord-table"></span>

在 `<AIMarkdown>` 内部渲染的组件可以读取主题、流式状态、文档、行为和元数据。请[按需要的状态选择 Hook](../guides/api/react-hooks.md#choose-a-hook)。

<span id="additive-providers"></span>

## 附加 Provider

<span id="group-key-registry"></span>

`AIMarkdownBehaviorsProvider` 和 `AIMarkdownStateProvider` 用来把封装层自己的选项传给它的组件，应放在 `<AIMarkdown>` 外层，见[附加 Provider](../guides/api/react-hooks.md#additive-providers)。

<span id="typography-and-styling"></span>
<span id="customization-tokens"></span>
<span id="custom-typography-component"></span>
<span id="injected-css-custom-properties"></span>
<span id="注入的-css-自定义属性"></span>
<span id="extra-styles-wrapper"></span>
<span id="定制-token-变量"></span>
<span id="自定义排版组件"></span>
<span id="额外样式包装器"></span>

## 排版与样式定制

在能达到目的的最小范围内修改外观：

| 要改变什么                       | 使用                                                                                                                            | 指南                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 尺寸、间距、字体和颜色           | 在自己的样式表中设置 CSS 变量，例如 `--aimd-color-anchor`                                                                       | [CSS 设计变量](../guides/design-tokens.md)                                |
| 根元素                           | `Typography` prop。组件会收到 `children`、`ref`、`fontSize`、`variant`、`colorScheme` 和 `style`（`AIMarkdownTypographyProps`） | [自定义排版](../guides/custom-typography.md)                              |
| 内容外层的 CSS 作用域或 Provider | `ExtraStyles` prop。组件会收到 `children`（`AIMarkdownExtraStylesProps`）                                                       | [`ExtraStyles` 插槽](../guides/custom-typography.md#the-extrastyles-slot) |

<span id="built-in-default-typography"></span>

### 内置默认排版组件

`DefaultTypography` 在内容外渲染一个 `<div>`。两个属性来自 `variant` 和 `colorScheme` props，CSS 变量来自 `fontSize`：

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="width: 100%; font-size: 0.9375rem; --aimd-font-size-root: 0.9375rem"
>
  <!-- Markdown 内容 -->
</div>
```

对应的样式规则在 `@ai-markdown/styles/markdown.css` 中。

<span id="custom-components"></span>
<span id="typescript-generics"></span>
<span id="typescript-泛型"></span>
<span id="content-preprocessors"></span>
<span id="内容预处理器"></span>
<span id="metadata"></span>
<span id="元数据上下文"></span>

## 自定义组件

有三个 props 把内容与你的应用连接起来：

| prop                                                                        | 作用                                                                            | 指南                                                                                 |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [`customComponents`](../guides/api/react-props.md#customcomponents)         | 用你的组件替换 `a`、`img` 等 HTML 元素                                          | [自定义组件](../guides/custom-components.md)                                         |
| [`metadata`](../guides/api/react-props.md#metadata)                         | 把消息 ID、回调等数据交给这些组件。写成 `<AIMarkdown<ChatMetadata>>` 可检查类型 | [消息数据](../guides/metadata-context.md) · [类型](../guides/typescript-generics.md) |
| [`contentPreprocessors`](../guides/api/react-props.md#contentpreprocessors) | 在解析之前修改文本                                                              | [解析前改写文本](../guides/content-preprocessors.md)                                 |

<span id="package-family"></span>

## 相关包

| 包名                                                                                           | 职责                                                                                                      | 版本策略                                           |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | 框架无关的会话管理、块级规划、贡献管理与平滑协调                                                          | 统一版本发布；以精确版本依赖 engine                |
| [`@ai-markdown/react`](react.md)                                                               | React 渲染器——提供 `<AIMarkdown>`、`<AIMarkdownSmoothStream>`、`<AIMarkdownDocuments>`、Hooks 与 Provider | 统一版本发布                                       |
| [`@ai-markdown/vue`](vue.md)                                                                   | Vue 3.5 渲染器——提供组件、作用域插槽、SSR/水合与平滑组合式函数                                            | 统一版本发布；精确依赖 core 与 engine              |
| [`@ai-markdown/react-mantine`](react-mantine.md)                                               | Mantine UI 绑定——主题排版、代码高亮标签页、Mermaid、配色联动                                              | 统一版本发布；声明同版本 React 对等依赖            |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | 框架中立引擎——增量解析、LaTeX 预处理、插件流水线与跨 chunk 注册表                                         | 统一版本发布；被共享 core 与适配器严格锁定依赖版本 |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | 框架无关的样式表——设计变量、默认排版、富组件外观；由导入它们的应用自行安装                                | 统一版本发布                                       |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | 使用应用安装的 KaTeX 渲染公式的 rehype 插件                                                               | 独立语义化版本                                     |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | 支持 `==mark==` 高亮语法的 remark 插件                                                                    | 独立语义化版本                                     |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | core 用它检测未标注语言的代码块，并将围栏中的语言名映射为 Shiki 或 highlight.js 的写法                    | 独立语义化版本                                     |

<span id="compatibility"></span>

## 兼容性

| 项目     | 规格要求                                                                                                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React    | ^19.0.0（`react` 与 `react-dom` 对等依赖）                                                                                                                                                       |
| KaTeX    | `^0.16`、`^0.17`、`^0.18.2` 或 `^0.19`（必需）                                                                                                                                                   |
| Node     | `>=22.12.0`（`engines.node`）                                                                                                                                                                    |
| 模块格式 | 包含类型声明的 ESM 与 CJS 产物，显式声明了 `sideEffects`                                                                                                                                         |
| 运行时   | 浏览器、Node、Edge / Workers；支持通过 `renderToString` 执行服务端渲染，打包产物保留了适用于 React Server Components 应用的 `"use client"` 指令——详见 [React 服务端渲染](../guides/react-ssr.md) |
| 打包行为 | ESM/CJS 产物且声明了副作用；减少插件配置可关闭其流水线行为，但不保证其底层依赖从最终打包产物中彻底移除                                                                                           |

<span id="architecture-overview"></span>

## 架构概览

`<AIMarkdown>` 从外到内依次渲染：

1. 两个内部 Provider，提供五个 Context：元数据、文档、状态、主题和行为。
2. `Typography`，即根元素。
3. `ExtraStyles`（传入时才有）。
4. 解析后的内容。

每个 Context 只通知自己的订阅者，因此 `streaming` 变化时，只读取主题的组件不会因此重新渲染。

<span id="exported-api"></span>

## 导出的 API

除标题中写明其他路径的部分外，下列内容均从 `@ai-markdown/react` 导入。富组件入口见[九个导入路径](#the-nine-import-paths)。

<span id="default-export"></span>

### 默认导出

- `AIMarkdown`：主渲染组件（已做 memo 优化），也可按名称导入

<span id="components"></span>

### 组件

- `DefaultTypography` 根据 `fontSize`、`variant` 和 `colorScheme` 渲染默认排版容器，并把排版 `ref` 绑定到根元素，用于文档排序。
- `AIMarkdownDocuments`：启用跨 chunk 文档协调的可选外层容器
- `AIMarkdownStreamingCursor`：用于 `streamingCursor` 插槽的内置行内浮层光标
- `CURSOR_ENTRY_ATTRIBUTE`：属性名 `data-aimd-cursor`；其取值即 `CursorEntry` 类型
- `AIMarkdownSmoothStream`：`<AIMarkdown>` 加上打字机节奏控制（`smooth*` props）；在 `<AIMarkdownDocuments>` 下共享相同 `documentId` 的 chunk 支持按挂载顺序轮流呈现（单打字机、单光标）；详见 [平滑流式指南](../guides/smooth-streaming.md)

<span id="providers"></span>

### Provider

- `AIMarkdownBehaviorsProvider`：用于封装层或应用层传递自定义行为分组的附加 Provider（包裹在 `<AIMarkdown>` 外层）
- `AIMarkdownStateProvider`：用于传递扩展生命周期状态组的附加 Provider

### Hooks

- `useAIMarkdownState()`、`useAIMarkdownTheme()`、`useAIMarkdownDocument()`、`useAIMarkdownBehaviors()`、`useAIMarkdownMetadata<T>()`：五个窄订阅 Hook
- `useAIMarkdown()`：聚合 Hook（同时订阅全部五个 Context）
- `useDocumentRegistry()`：跨 chunk 文档注册表访问 Hook
- `useSmoothStream()`：打字机节奏控制 Hook；返回可直接展开解构为组件 props 的 `{ content, streaming, flush }` 对象
- `useDocumentSmoothStream()`：在 `useSmoothStream` 基础上叠加文档轮流呈现控制（`waiting` 可在输入到达前预留空位）；传入 `documentId` 后在 `<AIMarkdownDocuments>` 下按挂载顺序依次展开（单打字机、单光标）；未配置时平滑降级为普通 `useSmoothStream`
- `useStableValue()`：值引用稳定化 Hook
- `useStableRecord()`：用于封装层作者的稳定性防火墙 Hook

<span id="factories"></span>

### 工厂函数

- `defineTheme`、`defineBehaviors`、`definePipeline`：已冻结、带类型、引用稳定的平铺 props 片段工厂函数（仅负责身份声明 + 类型提示 + `Object.freeze`，不含业务逻辑）
- `createRemendPreprocessor()`：用于 `contentPreprocessors` 的可选流式尾部语法修复工厂函数（将其加入预处理器数组即可启用）
- `createSmoothStreamController()`：位于 `useSmoothStream` 底层、不依赖框架的纯节奏控制核心（无 React/DOM 依赖）；支持在预设基础上覆盖高级数值参数
- `SMOOTH_STREAM_PACING_PRESETS`：三个 `smoothPacing` 预设背后的冻结参数包

<span id="constants-and-helpers"></span>

### 常量与辅助工具

- `defaultUrlTransform`：库内置的 URL 白名单安全转换函数；在提供自定义 `urlTransform` 时可与之组合使用
- `extendSanitizeSchema((draft) => Schema | void)`：基于库默认配置深拷贝生成安全 schema 的修改工厂函数；自动保留跨 chunk 协调与 KaTeX 关键标记
- `AIMarkdownStabilityPolicy`：用于 `useStableRecord` 策略表的枚举值（`DEEP_EQUAL` / `WARN_ONLY` / `PASS_THROUGH`）

<span id="ai-markdownreactplugins-subpath"></span>

### `@ai-markdown/react/plugins`（子路径导出）

- `highlight`、`definitionList`、`smartypants`、`pangu`、`removeComments`：密封的引擎插件单例对象
- `defaultEnginePlugins`：全部五个插件的内置默认数组

<span id="types"></span>

### 类型定义

- `AIMarkdownProps`
- `AIMarkdownDocumentsProps`
- `AIMarkdownCustomComponents`
- `AIMarkdownMetadata`
- `AIMarkdownEnginePlugin`、`AIMarkdownEnginePluginName`：密封插件类型及其名称联合类型（用于支持远程配置序列化）
- `AIMarkdownTypographyProps`
- `AIMarkdownTypographyComponent`
- `AIMarkdownExtraStylesProps`
- `AIMarkdownExtraStylesComponent`
- `AIMarkdownVariant`
- `AIMarkdownColorScheme`
- `AIMDContentPreprocessor`、`RemendPreprocessorOptions`
- `AIMarkdownThemeProps`、`AIMarkdownBehaviorProps`、`AIMarkdownPipelineProps`：`define*` 工厂函数的入参类型
- `AIMarkdownStabilityTable`：`useStableRecord` 的策略表类型
- Context 载荷类型：`AIMarkdownDocumentInfo`、`AIMarkdownThemeInfo`、`AIMarkdownStateCore`、`AIMarkdownBehaviorsCore`、`AIMarkdownStateGroups`、`AIMarkdownBehaviorGroups`、`AIMarkdownExtensionGroups`、`AIMarkdownAggregate`
- 流式光标类型：`AIMarkdownStreamingCursorProps`、`AIMarkdownStreamingIndicatorProps`、`AIMarkdownStreamingIndicatorComponent`
- 平滑流式类型：`AIMarkdownSmoothStreamProps`、`SmoothStreamController`、`SmoothStreamOptions`、`SmoothStreamPacing`、`SmoothStreamPacingParams`、`UseSmoothStreamOptions`、`UseSmoothStreamResult`、`UseDocumentSmoothStreamOptions`
- `AIMarkdownAccessibilityLabels`、`CursorEntry`、`IncrementalParseMode`：分别对应 `accessibilityLabels`、`data-aimd-cursor` 和 `incrementalParse` 的取值类型
- `UrlTransform`、`SanitizeSchema`：URL 处理 props 的类型别名（对齐上游 `react-markdown` / `rehype-sanitize` 结构）
- 跨 chunk 注册表类型：`Registry`、`ChunkData`、`FootnoteDef`、`LinkDef`、`RefRecord`、`RefKind`

<span id="documentation"></span>
<span id="相关指南文档"></span>
<span id="integration-checks-and-implementation-boundaries"></span>
<span id="集成检查与实现边界"></span>

## 验证

先确认基础渲染器和它的 CSS 正常，再逐项添加 CSS 变量、`customComponents`、元数据，最后才是 schema 或 URL 策略。这样很容易分清问题出在样式、解析还是清洗。

- **流式输出**：保持组件 key 稳定，请求成功、取消或失败后都要结束 `streaming`。已完成的块仍可能因自身的状态、Context 或 Store 订阅而重新渲染。
- **跨 chunk 协调**：测试定义晚到和 chunk 重新挂载的情况。服务端和水合后的第一帧只解析本地定义，effect 执行后才会用上共享定义。自动生成的 ID 不会加入共享文档。
- **URL 策略**：跨 chunk 解析的引用遵循显示它的那个 chunk 的策略。注册表返回的是未经处理的 URL，在自己的侧边栏中渲染之前，请先应用你的策略。

测量数据见[验证与实测](../guides/verification.md)和 [性能](../guides/rendering-and-performance.md)。基于适配器开发请看[开发 React 集成](../guides/extending-via-subpackage.md)和[内部架构](../guides/architecture.md)。公开输入在 [`src/index.tsx`](../../../../packages/react/src/index.tsx) 中解析，渲染逻辑在 [`MarkdownContent`](../../../../packages/react/src/components/MarkdownContent.tsx) 中。

<span id="license"></span>

## 许可证

MIT
