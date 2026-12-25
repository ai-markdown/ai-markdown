# @ai-markdown/react-mantine

为 [React 包](react.md)提供 Mantine 排版、代码块和图表。

- **排版**：字体、行高和颜色跟随 Mantine 主题。
- **代码块**：高亮、复制、展开与折叠，以及 JSON 格式化。
- **图表**：支持浅色和深色的 Mermaid 图表。
- **相同的 props**：支持 React 组件的全部 props，另有 `codeBlock`。

<span id="installation"></span>
<span id="安装与引入"></span>

## 安装

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 mermaid@^12.4.1 katex
```

<span id="peer-dependencies"></span>

### 对等依赖

```json
{
  "react": "^19.0.0",
  "react-dom": "^19.0.0",
  "@ai-markdown/react": "3.13.2",
  "@mantine/core": "^9.0.0",
  "@mantine/code-highlight": "^9.0.0",
  "katex": "^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0",
  "highlight.js": "^11.11.2",
  "mermaid": "^12.4.1"
}
```

- **`highlight.js`**：可选，仅用于 Mantine 的 highlight.js 适配器。
- **`mermaid`**：仅使用两个独立入口时可以不安装。
- **`katex`**：即使内容中没有公式也需要安装。

<span id="css-dependencies"></span>
<span id="css-样式依赖"></span>

### CSS 样式

在应用入口按以下顺序导入一次：

```tsx
import 'highlight.js/styles/github.css'; // Code colors, not needed with Shiki
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css'; // Only for math
```

highlight.js 主题放在最前面，由 Mantine 控制背景和间距。`github.css` 是浅色主题，深色模式需要另外添加深色主题。

<span id="usage"></span>
<span id="quick-start"></span>
<span id="streaming-example"></span>
<span id="快速开始"></span>
<span id="流式使用示例"></span>

## 用法

```tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const highlightJsAdapter = createHighlightJsAdapter(hljs);

export function Answer({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={highlightJsAdapter}>
        <MantineAIMarkdown content={content} streaming={isStreaming} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

两个 Provider 在应用根部放置一次即可。没有高亮适配器时，代码不显示颜色。

<span id="import-paths"></span>

## 导入路径

| 导入路径                                                 | 主要导出                                                           | Mermaid            |
| -------------------------------------------------------- | ------------------------------------------------------------------ | ------------------ |
| `@ai-markdown/react-mantine`                             | `MantineAIMarkdown`（默认导出）、排版组件、Hooks、选项类型和默认值 | 需要安装           |
| `@ai-markdown/react-mantine/styles.css`                  | 排版、图表、光标和加载中图片的样式                                 | 不导入             |
| `@ai-markdown/react-mantine/components`                  | `MarkdownCodeBlock`、`MarkdownImage`、`MarkdownTable` 及其工厂函数 | 需要安装           |
| `@ai-markdown/react-mantine/independent`                 | `createMantineAIMarkdown`、`createMarkdownCodeBlock`、引擎加载器   | 仅通过自定义加载器 |
| `@ai-markdown/react-mantine/components/code/independent` | `createMarkdownCodeBlock`、引擎加载器                              | 仅通过自定义加载器 |

独立入口需要传入 `mermaidEngine`，参见[不使用 Mermaid](../guides/diagrams.md?framework=mantine#leave-mermaid-out)。

<span id="props-api-reference"></span>
<span id="mantineaimarkdownpropstmetadata"></span>
<span id="configuration"></span>
<span id="props-api-参考"></span>
<span id="配置项说明"></span>

## Props

`MantineAIMarkdown` 支持全部 [React props](../guides/api/react-props.md)。以下 props 为新增或默认值不同：

| Prop               | 类型                                     | 默认值                         | 说明                            |
| ------------------ | ---------------------------------------- | ------------------------------ | ------------------------------- |
| `codeBlock`        | `OptionalInput<MantineCodeBlockOptions>` | 见[选项](#codeblock-options)   | 代码块和图表的选项              |
| `colorScheme`      | `AIMarkdownColorScheme`                  | 跟随 `MantineProvider`         | 配色方案                        |
| `Typography`       | `AIMarkdownTypographyComponent`          | `MantineAIMarkdownTypography`  | 内容的外层组件                  |
| `ExtraStyles`      | `AIMarkdownExtraStylesComponent`         | `MantineAIMDefaultExtraStyles` | `Typography` 内部的附加外层组件 |
| `customComponents` | `AIMarkdownCustomComponents`             | `{ pre: MarkdownCodeBlock }`   | 与默认值合并，传入的映射优先    |

<span id="codeblock-options"></span>
<span id="codeblock-optionalinputmantinecodeblockoptions"></span>

### `codeBlock` 选项

| 字段                        | 类型                                   | 默认值                              | 说明                                                                                                                   |
| --------------------------- | -------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `defaultExpanded`           | `boolean`                              | `true`                              | 完整显示长代码块。`false` 表示折叠并显示展开按钮                                                                       |
| `autoDetectUnknownLanguage` | `boolean`                              | `true`                              | [检测](../guides/code-blocks.md#language-auto-detection)未标注代码块的语言                                             |
| `languageFormat`            | `CodeLanguageResolver`                 | `MantineLanguageFormat.HighlightJs` | Mantine 适配器使用的[语言名称](../guides/code-blocks.md#highlighter-language-names)：`HighlightJs`、`Shiki` 或函数     |
| `formatJson`                | `boolean`                              | `true`                              | 缩进有效的 JSON，保留数字写法、重复键和顺序                                                                            |
| `expandNestedJson`          | `boolean`                              | `true`                              | 同时展开包含 JSON 对象或数组的字符串                                                                                   |
| `highlightIntervalMs`       | `number`                               | `50`                                | 流式代码两次更新的最短间隔，`0` 表示每次都更新                                                                         |
| `mermaidIntervalMs`         | `number`                               | `300`                               | 流式图表两次渲染的最短间隔，`0` 表示每次都尝试。最终内容不会延迟                                                       |
| `highlighter`               | `CodeHighlightAdapter`                 | `undefined`                         | 代替 Mantine 适配器的[共享高亮器](../guides/code-blocks.md#highlighters)，此时 `languageFormat` 无效                   |
| `mermaidEngine`             | `DiagramEngineLoader \| false`         | Mermaid                             | [图表引擎](../guides/diagrams.md?framework=mantine#choose-an-engine)。`false` 表示显示源码。独立入口的工厂函数必须传入 |
| `mermaidFallback`           | `boolean`                              | `true`                              | 所选引擎不支持的图表类型改由 Mermaid 绘制，对独立入口无效                                                              |
| `mermaidTheme`              | `MermaidTheme`                         | `undefined`                         | [主题](../guides/diagrams.md#theme-and-look)：`redux-color`、`redux`、`neo`、`base` 或 `{ light, dark }`               |
| `mermaidLook`               | `MermaidLook`                          | `undefined`                         | `classic`、`handDrawn` 或 `neo`                                                                                        |
| `labels`                    | `LabelsOption<MantineCodeBlockLabels>` | 英文                                | 代码块的[界面文字](../guides/interface-text.md?framework=mantine)，对象或函数                                          |
| `mermaidLabels`             | `LabelsOption<MantineMermaidLabels>`   | 英文                                | 图表的界面文字，形式相同                                                                                               |

- 省略或为 `undefined` 的字段使用默认值，任何字段都不接受 `null`。
- 无效的间隔使用默认值。
- `codeBlock` prop 会整体替换外层 `AIMarkdownBehaviorsProvider` 的分组。省略或传入 `null` 时使用外层分组。
- 传给 `createMantineAIMarkdown` 的选项优先于以上两者。

<span id="shared-options"></span>
<span id="example-collapsed-code-blocks"></span>
<span id="示例折叠长代码块"></span>

### 共享选项

```tsx
import MantineAIMarkdown, { defineMantineBehaviors } from '@ai-markdown/react-mantine';

const BEHAVIORS = defineMantineBehaviors({
  codeBlock: { defaultExpanded: false, expandNestedJson: false },
});

<MantineAIMarkdown content={markdown} {...BEHAVIORS} />;
```

复制按钮始终复制原始代码，格式化后的 JSON 也是如此。

<span id="hooks-and-exports"></span>
<span id="hooks"></span>
<span id="usemantinecodeblockoptions"></span>
<span id="usemantineaimarkdownmetadatatmetadata"></span>
<span id="exported-api"></span>
<span id="default-export"></span>
<span id="constants"></span>
<span id="enums"></span>
<span id="asset-helpers"></span>
<span id="hooks-1"></span>
<span id="导出的-api"></span>
<span id="默认导出"></span>
<span id="常量"></span>
<span id="枚举"></span>
<span id="资源辅助工具"></span>

## Hooks 与导出

以下内容从包的根路径导出，其余功能使用 [React Hooks](../guides/api/react-hooks.md)。

| 导出                                                                                             | 说明                                                       |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| `useMantineCodeBlockOptions()`                                                                   | 已应用默认值的 `codeBlock` 选项，用于自定义代码组件        |
| `useMantineAIMarkdownMetadata<T>()`                                                              | `metadata` prop，附带 Mantine 封装使用的类型               |
| `defineMantineBehaviors(values)`                                                                 | 包含 `codeBlock` 的行为 props 分组，带类型且已冻结         |
| `preloadMantineCodeAssets(load?)`                                                                | 提前加载 Mermaid 或指定的引擎                              |
| `MantineAIMarkdownTypography`                                                                    | 使用当前字号的 Mantine `<Typography>`，默认的 `Typography` |
| `MantineAIMDefaultExtraStyles`                                                                   | 限定本包间距和标题样式的作用范围，默认的 `ExtraStyles`     |
| `MantineLanguageFormat`                                                                          | `HighlightJs`（`'highlight-js'`）和 `Shiki`（`'shiki'`）   |
| `defaultMantineCodeBlockOptions`、`defaultMantineCodeBlockLabels`、`defaultMantineMermaidLabels` | 冻结的默认选项和界面文字                                   |

```tsx
import { useAIMarkdownState } from '@ai-markdown/react';
import { useMantineCodeBlockOptions } from '@ai-markdown/react-mantine';

function CodeStatus() {
  const { streaming } = useAIMarkdownState();
  const { defaultExpanded } = useMantineCodeBlockOptions();
  return <span>{streaming ? 'Writing' : defaultExpanded ? 'Expanded' : 'Collapsed'}</span>;
}
```

<span id="factories"></span>

### 工厂函数

| 导出                                                             | 导入路径                    | 说明                                                                     |
| ---------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------ |
| `createMantineAIMarkdown(options)`                               | `independent`               | 创建渲染组件，`mermaidEngine` 必填：加载器或 `false`                     |
| `createMarkdownCodeBlock(options)`                               | `components` 和两个独立入口 | 创建 `pre` 组件，在独立入口中 `mermaidEngine` 必填                       |
| `createPeleLoader`、`createOndineLoader`、`preloadDiagramEngine` | 两个独立入口                | 加载[其他引擎](../guides/diagrams.md?framework=mantine#choose-an-engine) |

<span id="types"></span>
<span id="类型定义"></span>

### 类型

| 用途                                               | 类型                                                                                                           |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Props                                              | `MantineAIMarkdownProps`、`MantineAIMarkdownMetadata`、`MantineBehaviorProps`                                  |
| 代码块                                             | `MantineCodeBlockOptions`、`ResolvedMantineCodeBlockOptions`、`MantineCodeBlockLabels`、`MantineMermaidLabels` |
| 图表                                               | `MermaidTheme`、`MermaidThemeName`、`MermaidThemeSide`、`MermaidLook`                                          |
| 来自 `components` 和独立入口                       | `MantineMarkdownCodeBlockOptions`                                                                              |
| 来自 `components` 和 `components/code/independent` | `MarkdownCodeBlockProps`、`CodeRendererInput`                                                                  |
| 来自 `components/code/independent`                 | `DiagramEngineLoader`                                                                                          |

<span id="typography-and-styling"></span>
<span id="mantineaimarkdowntypography"></span>
<span id="mantineaimdefaultextrastyles"></span>
<span id="components"></span>
<span id="排版与样式定制"></span>
<span id="组件"></span>

## 排版与样式

传入 `Typography` 或 `ExtraStyles` 可替换默认组件。自定义 `Typography` 组件需要绑定收到的 `ref` 并应用 `style`。参见[样式](../guides/custom-typography.md)。

<span id="color-scheme-integration"></span>
<span id="配色方案集成"></span>

### 配色方案

未传入 `colorScheme` 时跟随 `MantineProvider`。设置为 `auto` 时，浏览器中使用系统设置，服务端使用 `light`。图表使用相同的配色。

<span id="custom-components"></span>

## 自定义组件

表格和图片组件也可以[注册](../guides/optional-components.md)使用。样式来自相同版本的 `@ai-markdown/styles`：

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownTable } from '@ai-markdown/react-mantine/components';
import '@ai-markdown/styles/components.css';

const components = { table: MarkdownTable };

<MantineAIMarkdown content={markdown} customComponents={components} />;
```

映射 `pre` 会替换整个 Mantine 代码块。只调整一种语言时，参见[自定义某种语言的渲染](../guides/code-blocks.md?framework=mantine#custom-rendering-for-a-language)。

<span id="smooth-streaming"></span>
<span id="平滑流式输出"></span>

## 平滑输出

将 React 包的 `useSmoothStream` 与 Mantine 组件配合使用：

```tsx
import { useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

function ChatMessage({ markdown, pending }: { markdown: string; pending: boolean }) {
  const smooth = useSmoothStream({ content: markdown, streaming: pending });
  return <MantineAIMarkdown {...smooth} />;
}
```

在 `AIMarkdownDocuments` 内，使用 `useDocumentSmoothStream`，并向 Hook 和组件传入相同的 `documentId`。参见[平滑输出](../guides/smooth-streaming.md)。

<span id="split-rendering"></span>
<span id="cross-chunk-coordination"></span>
<span id="跨-chunk-文档协调"></span>

## 分段渲染

用 React 包的 `AIMarkdownDocuments` 包裹各分段：

```tsx
import { AIMarkdownDocuments } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<AIMarkdownDocuments>
  {message.chunks.map((chunk) => (
    <MantineAIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

参见[分段渲染](../guides/documents-and-references.md)。

<span id="code-blocks-and-diagrams"></span>
<span id="code-block-rendering"></span>
<span id="code-highlight-adapter"></span>
<span id="language-auto-detection"></span>
<span id="preloading-the-on-demand-assets"></span>
<span id="mermaid-diagrams"></span>
<span id="streaming-code-source-display-and-asynchronous-work"></span>
<span id="代码块渲染"></span>
<span id="mermaid-图表"></span>
<span id="流式代码源码展示与异步任务"></span>

## 代码块与图表

- [代码块](../guides/code-blocks.md?framework=mantine)：选项、高亮器和[流式输出时的行为](../guides/code-blocks.md?framework=mantine#behavior-while-streaming)
- [图表](../guides/diagrams.md?framework=mantine)：主题、引擎和错误处理

<span id="compatibility"></span>
<span id="documentation"></span>
<span id="verify-an-application-setup"></span>
<span id="license"></span>
<span id="兼容性与运行环境"></span>
<span id="相关指南文档"></span>
<span id="应用集成校验清单"></span>
<span id="验证"></span>
<span id="许可证"></span>

## 兼容性

| 项目                 | 要求                                                       |
| -------------------- | ---------------------------------------------------------- |
| React                | `^19.0.0`                                                  |
| Mantine              | `@mantine/core` 和 `@mantine/code-highlight` 均为 `^9.0.0` |
| `@ai-markdown/react` | 相同版本，需要一起升级                                     |
| KaTeX                | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0`，必需     |
| Mermaid              | `^12.4.1`，仅使用独立入口时可以不安装                      |
| highlight.js         | `^11.11.2`，仅用于 Mantine 的 highlight.js 适配器          |
| Node                 | `>=22.12.0`                                                |
| 产物格式             | ESM 和 CommonJS，附带 TypeScript 类型                      |
| 许可证               | MIT                                                        |

1.x 的代码参见[从 1.x 升级](../guides/migrating-to-v2.md)。

<span id="related-packages"></span>
<span id="what-it-adds-to-the-react-adapter"></span>
<span id="package-family"></span>
<span id="architecture-overview"></span>
<span id="react-adapter"></span>
<span id="为-react-适配器增加的能力"></span>
<span id="架构概览"></span>
<span id="react-基础适配器"></span>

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
