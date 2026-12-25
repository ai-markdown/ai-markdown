# 图表

代码块组件把 `mermaid` 代码块绘制成图表。Mantine 已经内置。

- **按需加载**：第一张图表出现时，才在浏览器中下载 Mermaid。
- **流式输出**：源码不完整时，保留最近一次有效的图表。
- **查看源码**：用户可以显示和复制源码。
- **其他引擎**：支持 Pele 和 Ondine。

<span id="render-a-mermaid-diagram"></span>
<span id="mermaid-pele-and-ondine"></span>
<span id="storybook-coverage"></span>
<span id="diagram-in-react"></span>
<span id="diagram-in-vue"></span>
<span id="mermaid-diagrams"></span>
<span id="installation-and-appearance"></span>
<span id="storybook-覆盖范围"></span>
<span id="storybook-演示"></span>
<span id="mermaidpele-与-ondine"></span>
<span id="react-图表"></span>
<span id="vue-图表"></span>
<span id="mermaid-图表"></span>
<span id="安装与外观"></span>

## 渲染 Mermaid 图表

<!-- framework-tabs -->

**React**

```bash
pnpm add mermaid@^12.4.1 @ai-markdown/styles
```

````tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock } from '@ai-markdown/react/components/code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: MarkdownCodeBlock };
const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';

export function DiagramAnswer() {
  return <AIMarkdown content={content} customComponents={components} />;
}
````

这个组件也用于普通代码。需要颜色时，使用 `@ai-markdown/react/components/code` 中的 `createMarkdownCodeBlock`。参见[完整示例](code-blocks.md#complete-example)。

**Vue**

```bash
pnpm add mermaid@^12.4.1 @ai-markdown/styles
```

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownCodeBlock } from '@ai-markdown/vue/components/code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: MarkdownCodeBlock };
const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
````

这个组件也用于普通代码。需要颜色时，使用 `@ai-markdown/vue/components/code` 中的 `createMarkdownCodeBlock`。参见[完整示例](code-blocks.md#complete-example)。

**React + Mantine**

[快速开始](quick-start.md?framework=mantine)已经包含图表。请保留其中的 Provider 和样式表，把下面的组件放在里面。

````tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';

export function DiagramAnswer() {
  return <MantineAIMarkdown content={content} />;
}
````

<!-- /framework-tabs -->

<span id="theme-and-look"></span>
<span id="mermaid-theme-and-look"></span>
<span id="mermaid-主题与画法"></span>

## 主题与外观

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code';

const components = { pre: createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' }) };
```

**Vue**

```ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code';

export const AppCodeBlock = createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' });
```

**React + Mantine**

```tsx
const codeBlock = { mermaidTheme: 'neo', mermaidLook: 'classic' } as const;

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

`mermaidTheme` 接受以下主题系列的名称，颜色随配色方案切换：

| 系列          | 浅色          | 深色               |
| ------------- | ------------- | ------------------ |
| `redux-color` | `redux-color` | `redux-dark-color` |
| `redux`       | `redux`       | `redux-dark`       |
| `neo`         | `neo`         | `neo-dark`         |
| `base`        | `base`        | `dark`             |

`mermaidLook` 可以是 `classic`、`handDrawn` 或 `neo`。

<span id="custom-colors"></span>

### 自定义颜色

为两种配色分别指定主题和变量：

```ts
const mermaidTheme = {
  light: { theme: 'base', themeVariables: { primaryColor: '#e8f0fe' } },
  dark: { theme: 'base', themeVariables: { darkMode: true, primaryColor: '#1e3a5f' } },
} as const;
```

深色配色使用 `base` 时，需要设置 `darkMode: true`，否则文字仍是深色。

<span id="precedence"></span>

### 优先级

1. 图表中的设置，即 frontmatter 或 `%%{init}%%`
2. `mermaidTheme` 和 `mermaidLook`
3. 图表类型的默认值

用 `mermaid.initialize` 设置的主题不会生效。其他设置见 [Mermaid 配置](component-toolkit.md#mermaid-configuration)。

<span id="behavior-while-streaming"></span>
<span id="how-a-diagram-updates"></span>
<span id="图表如何更新"></span>

## 流式输出时的行为

| 状态               | 显示                                     |
| ------------------ | ---------------------------------------- |
| 还无法绘制         | “Waiting for diagram…”，Mantine 显示源码 |
| 新增部分不完整     | 最近一次有效的图表                       |
| 输出结束，源码有效 | 最终的图表                               |
| 输出结束，源码无效 | 错误信息和重试按钮，Mantine 同时显示源码 |

- 内容结束时，把 `streaming` 设为 `false`。在此之前不会显示错误。
- 图表最多每 300 毫秒重绘一次，可用 `mermaidIntervalMs` 修改。

<span id="use-another-engine"></span>
<span id="choose-an-engine"></span>
<span id="no-mermaid-dependency"></span>
<span id="draw-with-another-engine"></span>
<span id="choose-an-entry"></span>
<span id="选择引擎"></span>
<span id="不依赖-mermaid"></span>
<span id="选择入口"></span>
<span id="换用其他图表引擎"></span>

## 使用其他引擎

[Pele](https://www.npmjs.com/package/pele) 和 [Ondine](https://www.npmjs.com/package/ondine) 可以绘制同样的代码块。安装引擎并从 `independent` 路径导入，不需要 `mermaid` 包。

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code/independent';

const components = {
  pre: createMarkdownCodeBlock({ mermaidEngine: createPeleLoader(() => import('pele')) }),
};
```

**Vue**

```ts
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/vue/components/code/independent';

export const AppCodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

**React + Mantine**

```tsx
import { createMantineAIMarkdown, createPeleLoader } from '@ai-markdown/react-mantine/independent';

const Markdown = createMantineAIMarkdown({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

在同样的 Provider 内，用 `Markdown` 代替 `MantineAIMarkdown`。

<!-- /framework-tabs -->

加载函数在渲染之外创建一次。各引擎的布局、颜色和支持的语法不同。

### Ondine

Ondine 以 WebAssembly 运行。传入创建它的加载函数：

```ts
const ondine = createOndineLoader(async () => {
  const [{ create }, { wasm }] = await Promise.all([
    import('ondine/compiler/wasm'),
    import('ondine/compiler/wasm/all'),
  ]);
  return create({ modules: { all: wasm } });
});
```

<span id="fall-back-to-mermaid"></span>

### 回退到 Mermaid

把加载函数传给默认路径，引擎不支持的图表类型就由 Mermaid 绘制：

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code';

const components = {
  pre: createMarkdownCodeBlock({ mermaidEngine: createPeleLoader(() => import('pele')) }),
};
```

**Vue**

```ts
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/vue/components/code';

export const AppCodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { createPeleLoader } from '@ai-markdown/react-mantine/independent';

const codeBlock = { mermaidEngine: createPeleLoader(() => import('pele')) };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

- 需要安装 `mermaid`。
- 语法错误和下载失败不会触发回退。
- 设置 `mermaidFallback: false` 可以关闭。

<span id="leave-mermaid-out"></span>
<span id="highlight-code-without-diagrams"></span>
<span id="只要代码高亮不要图表"></span>

## 不安装 Mermaid

使用不含 Mermaid 的导入路径，`mermaid` 代码块显示为源码，构建时也不需要这个包：

<!-- framework-tabs -->

**React**

```tsx
import { MarkdownCodeBlock } from '@ai-markdown/react/components/code/plain';

const components = { pre: MarkdownCodeBlock };
```

**Vue**

```ts
import { MarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

const components = { pre: MarkdownCodeBlock };
```

**React + Mantine**

````tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import { createMantineAIMarkdown } from '@ai-markdown/react-mantine/independent';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

hljs.registerLanguage('javascript', javascript);
const adapter = createHighlightJsAdapter(hljs);
const Markdown = createMantineAIMarkdown({ mermaidEngine: false });

export function Answer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <Markdown content={'```js\nconst answer = 42;\n```'} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

这样构建时，应用的任何地方都不要从 `@ai-markdown/react-mantine` 根入口或它的 `components` 路径导入，因为两者都引用了 Mermaid。

<!-- /framework-tabs -->

在默认路径上设置 `mermaidEngine: false` 可以关闭图表，但仍要安装这个包。参见[不安装 Mermaid 时的导入方式](optional-components.md#import-without-mermaid)。

<span id="preload-mermaid"></span>
<span id="preloading-the-on-demand-assets"></span>
<span id="预加载按需资源"></span>

## 预加载 Mermaid

在第一张图表出现之前开始下载：

<!-- framework-tabs -->

**React**

```ts
import { preloadCodeAssets } from '@ai-markdown/react/components/code';

preloadCodeAssets().catch(() => {});
```

**Vue**

```ts
import { preloadCodeAssets } from '@ai-markdown/vue/components/code';

preloadCodeAssets().catch(() => {});
```

**React + Mantine**

```ts
import { preloadMantineCodeAssets } from '@ai-markdown/react-mantine';

void preloadMantineCodeAssets();
```

<!-- /framework-tabs -->

使用其他引擎时，调用 `independent` 路径中的 `preloadDiagramEngine(loader)`。

<span id="security-and-limits"></span>
<span id="theme-and-support-boundaries"></span>
<span id="主题与支持范围"></span>

## 安全与限制

- 图表使用 Mermaid 的 `strict` 安全级别，也支持 `sandbox`。图表中的点击回调不会执行。
- 图表在浏览器中绘制，服务端输出源码。
- 界面文字见[本地化](interface-text.md)，自定义控件见[组件开发工具](component-toolkit.md#custom-ui-and-lifecycle)。

<span id="error-handling"></span>
<span id="when-a-diagram-fails"></span>
<span id="图表失败时"></span>

## 错误处理

<span id="mermaid-reports-an-error-in-a-line"></span>

### Mermaid 提示某一行有错误

源码无效。修改源码，或把错误信息交给模型修复。

### “Diagram engine could not load.”

- 确认已经安装 `mermaid`。没有安装时，Vite 仍能完成构建，在浏览器中显示这条信息。
- 如果已经安装，说明下载失败，每隔 1.5 秒重试一次，三次后仍未成功。在 Network 面板中检查请求，再点击重试按钮。

<span id="the-source-exceeds-maxtextsize"></span>

### 源码超过 `maxTextSize`

Mermaid 默认最多接受 50,000 个字符。用 `mermaid.initialize({ maxTextSize })` 提高上限。

<span id="the-build-cannot-find-mermaid"></span>

### 构建时找不到 `mermaid`

esbuild 等打包工具在缺少这个包时会停止构建。安装它，或[不安装 Mermaid](#leave-mermaid-out)。
