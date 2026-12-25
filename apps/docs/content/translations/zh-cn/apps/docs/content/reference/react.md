# React 组件与导入入口

在这里查 `@ai-markdown/react` 导出了什么、从哪个路径导入，以及某个 prop 属于哪个组件。还没有显示过内容，请先看 [React 快速开始](../guides/quick-start.md?framework=react)。Vue 3.5 有单独的[参考](vue.md)。

> **正在升级？** 3.0.0 之前的代码见[包名迁移](../guides/framework-transition.md)，使用 1.x `config` 对象的代码见 [v2 迁移指南](../guides/migrating-to-v2.md)。

<span id="find-an-import"></span>

## 查找导入路径

<span id="the-nine-import-paths"></span>

### 九个导入路径

下表是这个包全部的公开 JavaScript 入口。不在表中的更深路径属于内部文件。

| 导入路径                                         | 主要导出                                                                             | 用途                                                                                | Mermaid                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ---------------------- |
| `@ai-markdown/react`                             | `AIMarkdown`、`AIMarkdownSmoothStream`、`AIMarkdownDocuments`、Hooks、Provider、类型 | [显示一条回答](#quick-start)                                                        | 不导入                 |
| `@ai-markdown/react/plugins`                     | `highlight`、`definitionList`、`smartypants`、`pangu`、`removeComments`              | [选择可选语法](#engine-plugins)                                                     | 不导入                 |
| `@ai-markdown/react/components`                  | `MarkdownCodeBlock`、`MarkdownImage`、`MarkdownTable` 及其工厂函数                   | 一次注册三种组件                                                                    | 打包工具可能会解析它   |
| `@ai-markdown/react/components/code`             | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`loadMermaid`                        | [显示代码和 Mermaid 图表](../guides/optional-components.md#register-all-components) | 默认引擎，按需加载     |
| `@ai-markdown/react/components/code/plain`       | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`useCodeBlock`、`useCodeHighlight`   | [显示代码，不带图表引擎](../guides/optional-components.md#import-without-mermaid)   | 不导入                 |
| `@ai-markdown/react/components/code/independent` | `createMarkdownCodeBlock`、`createPeleLoader`、`createOndineLoader`                  | [自行选择图表引擎](../guides/diagrams.md#use-another-engine)                        | 仅当你的加载器导入它时 |
| `@ai-markdown/react/components/image`            | `MarkdownImage`、`createMarkdownImage`                                               | [预览图片](../guides/images.md)                                                     | 不导入                 |
| `@ai-markdown/react/components/table`            | `MarkdownTable`、`createMarkdownTable`                                               | [复制表格或下载 CSV](../guides/tables.md)                                           | 不导入                 |
| `@ai-markdown/react/components/diagram`          | `useDiagram`、`DiagramViewport`                                                      | [编写自己的图表视图](../guides/component-toolkit.md#custom-ui-and-lifecycle)        | 不导入，由你传入加载器 |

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
| `MarkdownTable`                                             | `/components/table`            | [富组件](#rich-components)                                                                                                                  |
| `MarkdownImage`                                             | `/components/image`            | [图片预览](../guides/images.md)                                                                                                             |
| `MarkdownCodeBlock`                                         | `/components/code` 或 `/plain` | [代码块与图表](../guides/optional-components.md#register-all-components)                                                                    |

包括类型在内的完整名单见[导出的 API](#exported-api)。

<span id="installation"></span>

## 安装与引入

```bash
# npm
npm install @ai-markdown/react @ai-markdown/styles katex

# pnpm
pnpm add @ai-markdown/react @ai-markdown/styles katex

# yarn
yarn add @ai-markdown/react @ai-markdown/styles katex
```

只需安装适配器，不必安装 `core` 或 `engine`，它已依赖版本匹配的这两个包。`@ai-markdown/styles` 是可选对等依赖，导入其中的 CSS 时请安装相同版本。直接使用 `core` 或 `engine` 的适配器作者应让这些版本保持一致。

<span id="peer-dependencies"></span>

### 对等依赖

```json
{
  "react": "^19.0.0",
  "react-dom": "^19.0.0",
  "katex": "^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0",
  "mermaid": "^12.4.1"
}
```

KaTeX 是必需的对等依赖。请在应用中直接安装 `katex`，仅在展示数学公式时引入它的样式表。`mermaid` 是可选依赖，只有使用默认代码块入口（`/components/code` 或 `/components`）时才需要安装。

<span id="css-dependencies"></span>

### CSS 样式依赖

若需渲染 LaTeX 数学公式，请引入 KaTeX 样式表：

```tsx
import 'katex/dist/katex.min.css';
```

服务端、浏览器和 CSS 应使用同一版本的 KaTeX。

若使用内置的默认排版样式，请引入 `@ai-markdown/styles` 中的排版 CSS：

```tsx
import '@ai-markdown/styles/markdown.css';
```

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

<span id="streaming-example"></span>

### 流式使用示例

`content` 始终是到目前为止的完整回答，而不是最新的增量。文字增加时，保持同一个组件处于挂载状态。

```tsx
function StreamingChat({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return <AIMarkdown content={content} streaming={isStreaming} colorScheme="dark" />;
}
```

<span id="features"></span>
<span id="特性"></span>
<span id="what-the-base-component-renders"></span>

### 基础组件能显示什么

- GFM 表格、删除线、任务列表和自动链接；Emoji 短码；源码中的换行显示为 `<br>`。
- 通过 KaTeX 显示行内公式和独立公式，包括 mhchem 化学式。
- 紧邻中日韩文字的强调标记和裸 URL。
- 五种可选转换，默认全部开启，见[引擎插件](#engine-plugins)。

代码围栏显示为纯文本。代码高亮、Mermaid、表格导出和图片预览由需要另行注册的[富组件](#rich-components)提供。各种语法的示例见 [Markdown 语法](../guides/markdown-features.md)。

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

## 流式支持

`streaming` 应跟随数据源的状态。请求成功、取消或失败后，都要把它设回 `false`。自定义组件可以通过 `useAIMarkdownState()` 读到这个标记；它还控制光标的挂载，并开启未写完公式的预览。增量解析的开关与它无关。

一条回答使用一个渲染器。完整的客户端见 [React 流式聊天](../guides/chat.md?framework=react)，传输部分见[读取 SSE 事件](../guides/reading-sse.md)。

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

`onSmoothDrained` 表示显示已经追上。挂载时就有的文字、空回答，以及可见文字被整体替换时，都不会触发它。保存回答应以请求完成为准，不要等这个回调。

不要把它与 `useSmoothStream` 叠加使用，否则文字会被控制两次节奏。需要由其他组件渲染文字时再用 Hook。节奏、轮流显示和回调的细节见 [React 平滑输出](../guides/smooth-streaming.md)。

### `<AIMarkdownStreamingCursor>`

像上例那样，把组件本身传给 `streamingCursor` prop。只有渲染器的 `streaming` 为 `true` 时它才会挂载。内容连续五秒没有变化时，内置的圆点会变成旋转的圆环。动画来自 `@ai-markdown/styles/cursor.css`，`markdown.css` 和 `@ai-markdown/react-mantine/styles.css` 都已包含它。

它唯一的 prop 是 `indicator`，用来传入绘制其他光标样式的组件。插槽不会传递任何 props，因此请在模块作用域用一个小组件绑定 `indicator`，见[自定义指示器](../guides/streaming-cursor.md#custom-indicators)。

不要在 `content` 末尾追加光标字符。它会改动 Markdown 源文本，还可能落进代码或公式里。内容以代码、公式或图片结尾时，内置光标会隐藏。你自己的元素可以用 [`data-aimd-cursor`](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370) 声明是否允许光标进入。

<span id="cross-chunk-coordination"></span>

## 跨 chunk 文档协调

当一个逻辑 Markdown 文档被拆分在多个 `<AIMarkdown>` 实例中展示时（例如聊天界面中的按 chunk 流式输出等场景），请使用 `<AIMarkdownDocuments>` 包裹它们，并向每个 chunk 传入**相同的** `documentId`，以协调脚注、链接引用和图片引用：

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

富组件通过 `customComponents` 替换某一种 HTML 元素的渲染方式，只需导入要用的那个。下例为表格加上复制和下载按钮：

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function RouteTable() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

表格上会出现 “Download CSV” 按钮，下载文件的第一行是 `Route,Minutes`。没有按钮时，检查 `table` 键；按钮没有样式时，检查 CSS。

`img` 对应 `MarkdownImage`，`pre` 对应 `MarkdownCodeBlock`，注册方式相同。如果确定不需要图表引擎，请使用独立工厂并明确关闭：

```tsx
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code/independent';

const CodeBlock = createMarkdownCodeBlock({ mermaidEngine: false });
const components = { pre: CodeBlock };
```

这里的 `mermaidEngine` 是必填项。`false` 表示把 Mermaid 围栏显示为代码；传入 `createPeleLoader(() => import('pele'))` 这样的加载器则会绘制图表。要编写自己的视图，可从图表入口取得状态和容器：

```tsx
import { DiagramViewport, useDiagram } from '@ai-markdown/react/components/diagram';
```

高亮、选项、文案和引擎见[代码块、图表、图片与表格](../guides/optional-components.md)。

<span id="engine-plugins"></span>

## 引擎插件

`enginePlugins` prop 用来选择可选的语法和排版处理，只接受从 `@ai-markdown/react/plugins` 导出的插件对象。五个插件默认全部开启。

| 插件             | 说明                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| `highlight`      | 支持 `==Highlight==` 语法                                                                          |
| `definitionList` | 支持定义列表语法（[PHP Markdown Extra](https://michelf.ca/projects/php-markdown/extra/#def-list)） |
| `removeComments` | 移除 HTML 注释                                                                                     |
| `smartypants`    | 标点替换：弯引号、破折号（`--`）、省略号（`...`）                                                  |
| `pangu`          | 在中日韩文字与半角字符之间自动加空格                                                               |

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

有四个 props 控制渲染器的工作方式，默认值都是 `true`，多数应用无需改动。

| prop                                                                                | 什么时候修改                                                           |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [`math`](../guides/api/react-props.md#math)                                         | 内容中的美元符号和反斜杠定界符从不表示公式                             |
| [`blockMemo`](../guides/api/react-props.md#blockmemo)                               | 正在排查独立文档的问题。设为 `false` 会同时关闭增量解析和跨 chunk 协调 |
| [`incrementalParse`](../guides/api/react-props.md#incrementalparse)                 | 想确认问题是否由增量解析引起                                           |
| [`preserveOrphanReferences`](../guides/api/react-props.md#preserveorphanreferences) | 没有被引用的定义不应显示                                               |

可以直接传入，也可以用 `defineBehaviors` 放在一起：

```tsx
import AIMarkdown, { defineBehaviors } from '@ai-markdown/react';

const fullParse = defineBehaviors({ blockMemo: false, incrementalParse: false });

<AIMarkdown content={markdown} {...fullParse} />;
```

<span id="custom-url-schemes-and-sanitization"></span>

## 自定义 URL 协议与安全清洗

链接和图片会保留 `http`、`https`、`irc`、`ircs`、`mailto` 和 `xmpp` URL，具体属性还受 schema 限制。相对 URL 也可以使用。`javascript:`、`data:` 以及 `myapp:` 这样的私有协议会被移除。

<span id="the-two-gate-model"></span>

### 两道关卡模型

URL 要经过两次检查，私有协议必须同时获得两边放行：

1. `sanitizeSchema` 先执行，移除未列出的标签、属性和协议。
2. `urlTransform` 在渲染时执行，处理剩下的每个 URL 属性。它会收到属性名，因此可以区别对待 `href` 和 `src`。schema 已经移除的内容，它无法恢复。

<span id="allowing-a-custom-scheme"></span>

### 放行自定义协议

```tsx
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/react';

// Gate 2：与默认转换组合，确保 https/mailto 等仍然可用。
const ALLOWED = /^myapp:/i;
const URL_TRANSFORM: UrlTransform = (url, key, node) =>
  key === 'href' && ALLOWED.test(url) ? url : defaultUrlTransform(url, key, node);

// Gate 1：为链接放行应用协议。图片保持默认策略。
const SCHEMA = extendSanitizeSchema((s) => {
  s.protocols!.href!.push('myapp');
});

function App() {
  return <AIMarkdown content={markdown} urlTransform={URL_TRANSFORM} sanitizeSchema={SCHEMA} />;
}
```

<span id="reference-stability-and-the-cache"></span>
<span id="引用稳定性与缓存"></span>

两个值都应定义在模块作用域；如果依赖状态，请做记忆化。每次渲染都传入新的 `urlTransform` 函数会使块级缓存失效。

### `extendSanitizeSchema((draft) => Schema | void)`

回调会收到库默认 schema 的深拷贝。可以直接修改它，也可以返回一份完整的替代品。请使用这个函数，不要从头编写 schema，因为默认配置还放行了高亮、公式和跨 chunk 引用。

```tsx
const SCHEMA = extendSanitizeSchema((s) => {
  (s.tagNames ??= []).push('my-widget'); // 添加标签
  s.protocols!.href!.push('myapp'); // 允许一个协议
  (s.attributes ??= {})['my-widget'] = ['dataId', 'dataMode']; // 允许属性
  // 无需 `return`——只做修改即可。
});
```

<span id="regex-escaping-for-------in-scheme-names"></span>
<span id="inspecting-the-default-schema"></span>
<span id="api-stability-of-urltransform-and-sanitizeschema"></span>
<span id="协议名称中-------的正则转义"></span>
<span id="查看默认-schema"></span>
<span id="urltransform-与-sanitizeschema-的-api-稳定性"></span>

[链接与 HTML 安全](../guides/url-sanitization.md)介绍了[引用稳定性](../guides/url-sanitization.md#reference-stability--asymmetric-handling)、[含 `+` 或 `.` 的协议名](../guides/url-sanitization.md#regex-escaping-for-scheme-names)、[查看默认 schema](../guides/url-sanitization.md#inspecting-the-default-schema)，以及跨 chunk 解析的引用。`UrlTransform` 与 `SanitizeSchema` 类型[跟随各自的上游包](../guides/typescript-generics.md#api-stability-of-urltransform-and-sanitizeschema)。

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

## 排版与样式定制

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

<span id="customization-tokens"></span>

#### 定制 Token 变量

在自己的样式表中用 CSS 变量调整间距、标题、字体和颜色：

```css
[data-aimd-variant='default'] {
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.5); /* 更宽松的段落 */
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 2.5); /* 更大的 H1 */
  --aimd-font-weight-strong: 600; /* 更轻的标题和 th */
  --aimd-color-anchor: #ff6b6b; /* 红色链接 */
}
```

全部变量、默认值和[稳定性约定](../guides/design-tokens.md#stability-contract)见 [CSS 变量](../guides/design-tokens.md)。

<span id="custom-typography-component"></span>

### 自定义排版组件

需要不同的根元素时，传入 `Typography`：

```tsx
import type { AIMarkdownTypographyProps } from '@ai-markdown/react';

function MyTypography({ children, ref, fontSize, variant, colorScheme, style }: AIMarkdownTypographyProps) {
  return (
    <div ref={ref} className={`my-markdown ${colorScheme}`} style={{ fontSize, ...style }}>
      {children}
    </div>
  );
}

<AIMarkdown content={markdown} Typography={MyTypography} />;
```

<span id="injected-css-custom-properties"></span>
<span id="注入的-css-自定义属性"></span>

请把 `style` 合并到根元素上，其中的 `--aimd-font-size-root` 是共享尺寸的基准。把 `ref` 绑定到包住内容的元素，协调文档才能据此给 chunk 排序。详见[排版组件约定](../guides/custom-typography.md#the-typography-contract)。

<span id="extra-styles-wrapper"></span>

### 额外样式包装器

`ExtraStyles` 渲染在排版根元素与内容之间，适合放置 CSS 作用域或主题 Provider：

```tsx
import type { AIMarkdownExtraStylesProps } from '@ai-markdown/react';

function MyExtraStyles({ children }: AIMarkdownExtraStylesProps) {
  return <div className="my-extra-scope">{children}</div>;
}

<AIMarkdown content={markdown} ExtraStyles={MyExtraStyles} />;
```

<span id="custom-components"></span>

## 自定义组件

`customComponents` 把 HTML 元素名映射到你的组件：

```tsx
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

const components: AIMarkdownCustomComponents = {
  // 保留其余属性：脚注链接依赖其中的 id 和标签。
  a: ({ node, href, children, ...props }) => {
    const external = /^https?:\/\//i.test(href ?? '');
    return (
      <a {...props} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => <img src={src} alt={alt} loading="lazy" />,
};

<AIMarkdown content={markdown} customComponents={components} />;
```

映射表应定义在模块作用域。更多用法见 [React 自定义组件](../guides/custom-components.md)。

<span id="metadata"></span>

## 元数据上下文

`metadata` 把消息 ID、回调等应用数据交给自定义组件，组件用 `useAIMarkdownMetadata()` 读取：

```tsx
interface ChatMetadata {
  messageId: string;
  onCopyCode: (code: string) => void;
  onRegenerate: () => void;
}

<AIMarkdown<ChatMetadata>
  content={markdown}
  metadata={{
    messageId: msg.id,
    onCopyCode: handleCopy,
    onRegenerate: handleRegenerate,
  }}
/>;
```

如何读取、数据的作用域和实时更新见 [React 元数据](../guides/metadata-context.md)。

<span id="content-preprocessors"></span>

## 内容预处理器

`contentPreprocessors` 在解析之前修改源文本。内置的 LaTeX 处理先执行，然后按数组顺序执行你的预处理器：

```tsx
import type { AIMDContentPreprocessor } from '@ai-markdown/react';

const stripFrontmatter: AIMDContentPreprocessor = (content) => content.replace(/^---[\s\S]*?---\n/, '');
const PREPROCESSORS = [stripFrontmatter]; // 模块作用域——引用稳定

<AIMarkdown content={markdown} contentPreprocessors={PREPROCESSORS} />;
```

流式修复以及对增量解析的影响见[内容预处理](../guides/content-preprocessors.md)。

<span id="typescript-generics"></span>

## TypeScript 泛型

组件只有一个类型参数 `TMetadata`：

```tsx
import AIMarkdown from '@ai-markdown/react';

interface MyMetadata {
  messageId: string;
}

<AIMarkdown<MyMetadata> content={markdown} metadata={{ messageId: '123' }} />;
```

对应的 Hook、封装层和可选值见 [React TypeScript 类型](../guides/typescript-generics.md)。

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

| 项目     | 规格要求                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React    | ^19.0.0（`react` 与 `react-dom` 对等依赖）                                                                                                                                                                    |
| KaTeX    | `^0.16`、`^0.17`、`^0.18.2` 或 `^0.19`（必需）                                                                                                                                                                |
| Node     | `>=22.12.0`（`engines.node`）                                                                                                                                                                                 |
| 模块格式 | 包含类型声明的 ESM 与 CJS 产物，显式声明了 `sideEffects`                                                                                                                                                      |
| 运行时   | 浏览器、Node、Edge / Workers；支持通过 `renderToString` 执行服务端渲染，打包产物保留了适用于 React Server Components 应用的 `"use client"` 指令——详见[流式与性能指南](../guides/rendering-and-performance.md) |
| 打包行为 | ESM/CJS 产物且声明了副作用；减少插件配置可关闭其流水线行为，但不保证其底层依赖从最终打包产物中彻底移除                                                                                                        |

<span id="architecture-overview"></span>

## 架构概览

```text
<AIMarkdown>
  <AIMarkdownMetadataProvider>          // 元数据专用的独立 Context
    <AIMarkdownProvider>                // 按系统划分的 Context：document、state、theme、behaviors
      <Typography>                      // 可配置的排版包装器
        <ExtraStyles?>                  // 可选的额外样式包装器
          <AIMarkdownContent />         // 带 remark/rehype 插件链的 react-markdown
        </ExtraStyles?>
      </Typography>
    </AIMarkdownProvider>
  </AIMarkdownMetadataProvider>
</AIMarkdown>
```

图中的两个 Provider 属于内部实现。五个 Context 各自只通知自己的订阅者，因此 `streaming` 变化时，只读取主题的组件不会因此重新渲染。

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

## 集成检查与实现边界

先确认基础渲染器和它的 CSS 正常，再逐项添加 CSS 变量、`customComponents`、元数据，最后才是 schema 或 URL 策略。这样很容易分清问题出在样式、解析还是清洗。

- **流式输出**：保持组件 key 稳定，请求成功、取消或失败后都要结束 `streaming`。已完成的块仍可能因自身的状态、Context 或 Store 订阅而重新渲染。
- **跨 chunk 协调**：测试定义晚到和 chunk 重新挂载的情况。服务端和水合后的第一帧只解析本地定义，effect 执行后才会用上共享定义。自动生成的 ID 不会加入共享文档。
- **URL 策略**：跨 chunk 解析的引用遵循显示它的那个 chunk 的策略。注册表返回的是未经处理的 URL，在自己的侧边栏中渲染之前，请先应用你的策略。

测量数据见[验证与实测](../guides/verification.md)和 [React 增量渲染](../guides/rendering-and-performance.md)。基于适配器开发请看[开发 React 集成](../guides/extending-via-subpackage.md)和[内部架构](../guides/architecture.md)。公开输入在 [`src/index.tsx`](../../../../packages/react/src/index.tsx) 中解析，渲染逻辑在 [`MarkdownContent`](../../../../packages/react/src/components/MarkdownContent.tsx) 中。

<span id="license"></span>

## 许可证

MIT
