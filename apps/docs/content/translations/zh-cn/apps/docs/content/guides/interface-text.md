# 本地化与无障碍

可以翻译按钮文字、提示和屏幕阅读器读出的名称。库中只提供英文默认值。

<span id="button-and-message-text"></span>
<span id="text-and-translation"></span>
<span id="文案与翻译"></span>

## 按钮与提示文字

只传入需要修改的[条目](#all-entries)，其余保持默认。在 React 和 Vue 中，把 `components` 传给 `customComponents`。

React 和 Vue 示例使用的 `components` 入口需要安装 `mermaid`。不需要图表时，见[不安装 Mermaid 时的导入方式](optional-components.md#import-without-mermaid)。

<!-- framework-tabs -->

**React**

```bash
pnpm add mermaid@^12.4.1
```

```tsx
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/react/components';

const components = {
  pre: createMarkdownCodeBlock({
    labels: { copy: '复制代码', copied: '已复制', expand: '展开', collapse: '收起' },
    diagramLabels: { waiting: '等待图表…', retry: '重试' },
  }),
  img: createMarkdownImage({
    labels: { loading: '图片加载中…', open: (alt) => (alt ? `预览图片：${alt}` : '预览图片') },
  }),
  table: createMarkdownTable({ labels: { copy: '复制表格', download: '下载 CSV' } }),
};
```

**Vue**

```bash
pnpm add mermaid@^12.4.1
```

```ts
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/vue/components';

export const components = {
  pre: createMarkdownCodeBlock({
    labels: { copy: '复制代码', copied: '已复制', expand: '展开', collapse: '收起' },
    diagramLabels: { waiting: '等待图表…', retry: '重试' },
  }),
  img: createMarkdownImage({
    labels: { loading: '图片加载中…', open: (alt) => (alt ? `预览图片：${alt}` : '预览图片') },
  }),
  table: createMarkdownTable({ labels: { copy: '复制表格', download: '下载 CSV' } }),
};
```

**React + Mantine**

```tsx
const codeBlock = {
  labels: { copy: '复制代码', copied: '已复制', copyTooltip: '复制', copiedTooltip: '已复制' },
  mermaidLabels: {
    errorTitle: '图表渲染出错',
    showCode: '显示图表源码',
    showCodeTooltip: '显示源码',
    copy: '复制图表源码',
    copyTooltip: '复制',
  },
};

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

图片和表格使用 React 组件及其自己的 `labels`。

<!-- /framework-tabs -->

- 图表的错误详情来自 Mermaid，不会翻译。
- 工具栏优先显示转为小写的代码围栏语言，其次显示检测结果。两者都没有时，React 和 Vue 显示 `plainText`，Mantine 隐藏语言标签。

<span id="complete-chinese-configuration"></span>

## 完整的中文配置

这个模块把可配置的文字和[无障碍名称](#accessible-names)设为中文。要用其他语言，替换其中的文字即可。

<!-- framework-tabs -->

**React**

```ts
// markdown-zh.ts
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/react/components';

export const codeLabels = {
  actions: '代码块操作',
  plainText: '文本',
  copy: '复制代码',
  copied: '已复制',
  copyFailed: '复制失败',
  showSource: '显示源码',
  showPreview: '显示预览',
  expand: '展开',
  collapse: '收起',
  previewFailed: '预览失败，源码显示在下方。',
};

export const diagramLabels = {
  waiting: '等待图表…',
  rendering: '正在绘制图表…',
  loadFailed: '图表引擎加载失败。',
  retry: '重试',
  renderFailed: 'Mermaid 无法绘制这张图表。',
  tooLarge: (length: number, limit: number) => `图表源码有 ${length} 个字符，超过 Mermaid 的上限 ${limit}。`,
};

export const components = {
  pre: createMarkdownCodeBlock({ labels: codeLabels, diagramLabels }),
  img: createMarkdownImage({
    labels: {
      close: '关闭预览',
      prev: '上一张',
      next: '下一张',
      rotateLeft: '向左旋转',
      rotateRight: '向右旋转',
      zoomIn: '放大',
      zoomOut: '缩小',
      flipX: '水平翻转',
      flipY: '垂直翻转',
      generating: '生成中…',
      loading: '图片加载中…',
      loadFailed: '图片加载失败。',
      open: (alt) => (alt ? `预览图片：${alt}` : '预览图片'),
      preview: '图片预览',
      actions: '图片预览操作',
    },
  }),
  table: createMarkdownTable({
    labels: {
      actions: '表格操作',
      copy: '复制表格',
      download: '下载 CSV',
      copied: '表格已复制',
      copyFailed: '复制失败',
      scrollRegion: '可滚动的表格',
      mergedCells: '含有合并单元格的表格无法导出',
      notRectangular: '各行列数不同的表格无法导出',
      unsupportedStructure: '不支持的表格结构',
      unsupportedContent: '不支持的表格内容',
      unavailable: '没有可用的表格源码',
    },
  }),
};

export const accessibilityLabels = {
  footnotes: '脚注',
  footnote: (n: number) => `脚注 ${n}`,
  footnoteBackref: (n: number, occurrence: number) =>
    occurrence === 1 ? `返回脚注 ${n} 的引用处` : `返回脚注 ${n} 的第 ${occurrence} 处引用`,
  task: '任务',
};
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import { accessibilityLabels, components } from './markdown-zh';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} customComponents={components} accessibilityLabels={accessibilityLabels} />;
}
```

**Vue**

```ts
// markdown-zh.ts
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/vue/components';

export const codeLabels = {
  actions: '代码块操作',
  plainText: '文本',
  copy: '复制代码',
  copied: '已复制',
  copyFailed: '复制失败',
  showSource: '显示源码',
  showPreview: '显示预览',
  expand: '展开',
  collapse: '收起',
  previewFailed: '预览失败，源码显示在下方。',
};

export const diagramLabels = {
  waiting: '等待图表…',
  rendering: '正在绘制图表…',
  loadFailed: '图表引擎加载失败。',
  retry: '重试',
  renderFailed: 'Mermaid 无法绘制这张图表。',
  tooLarge: (length: number, limit: number) => `图表源码有 ${length} 个字符，超过 Mermaid 的上限 ${limit}。`,
};

export const components = {
  pre: createMarkdownCodeBlock({ labels: codeLabels, diagramLabels }),
  img: createMarkdownImage({
    labels: {
      close: '关闭预览',
      prev: '上一张',
      next: '下一张',
      rotateLeft: '向左旋转',
      rotateRight: '向右旋转',
      zoomIn: '放大',
      zoomOut: '缩小',
      flipX: '水平翻转',
      flipY: '垂直翻转',
      generating: '生成中…',
      loading: '图片加载中…',
      loadFailed: '图片加载失败。',
      open: (alt) => (alt ? `预览图片：${alt}` : '预览图片'),
      preview: '图片预览',
      actions: '图片预览操作',
    },
  }),
  table: createMarkdownTable({
    labels: {
      actions: '表格操作',
      copy: '复制表格',
      download: '下载 CSV',
      copied: '表格已复制',
      copyFailed: '复制失败',
      scrollRegion: '可滚动的表格',
      mergedCells: '含有合并单元格的表格无法导出',
      notRectangular: '各行列数不同的表格无法导出',
      unsupportedStructure: '不支持的表格结构',
      unsupportedContent: '不支持的表格内容',
      unavailable: '没有可用的表格源码',
    },
  }),
};

export const accessibilityLabels = {
  footnotes: '脚注',
  footnote: (n: number) => `脚注 ${n}`,
  footnoteBackref: (n: number, occurrence: number) =>
    occurrence === 1 ? `返回脚注 ${n} 的引用处` : `返回脚注 ${n} 的第 ${occurrence} 处引用`,
  task: '任务',
};
```

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { accessibilityLabels, components } from './markdown-zh';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

defineProps<{ content: string }>();
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" :accessibility-labels="accessibilityLabels" />
</template>
```

**React + Mantine**

请为图片和表格[补装与 `@ai-markdown/react` 同版本的样式包](troubleshooting.md#the-build-cannot-find-ai-markdownstyles)。

```bash
pnpm add @ai-markdown/styles
```

```ts
// markdown-zh.ts
import { createTheme } from '@mantine/core';
import { CodeHighlight } from '@mantine/code-highlight';
import { createMarkdownImage } from '@ai-markdown/react/components/image';
import { createMarkdownTable } from '@ai-markdown/react/components/table';

export const codeBlock = {
  labels: {
    actions: '代码块操作',
    plainText: '文本',
    copy: '复制代码',
    copied: '已复制',
    copyFailed: '复制失败',
    showSource: '显示源码',
    showPreview: '显示预览',
    expand: '展开',
    collapse: '收起',
    previewFailed: '预览失败，源码显示在下方。',
    copyTooltip: '复制',
    copiedTooltip: '已复制',
  },
  mermaidLabels: {
    loadFailed: '图表引擎加载失败。',
    retry: '重试',
    renderFailed: 'Mermaid 无法绘制这张图表。',
    tooLarge: (length: number, limit: number) => `图表源码有 ${length} 个字符，超过 Mermaid 的上限 ${limit}。`,
    errorTitle: '图表渲染出错',
    render: '显示图表',
    renderTooltip: '显示图表',
    openInNewWindow: '在新窗口中打开图表',
    openInNewWindowTooltip: '在新窗口中打开',
    showCode: '显示图表源码',
    showCodeTooltip: '显示源码',
    copy: '复制图表源码',
    copied: '图表源码已复制',
    copyTooltip: '复制',
    copiedTooltip: '已复制',
    expand: '展开',
    collapse: '收起',
  },
};

export const components = {
  img: createMarkdownImage({
    labels: {
      close: '关闭预览',
      prev: '上一张',
      next: '下一张',
      rotateLeft: '向左旋转',
      rotateRight: '向右旋转',
      zoomIn: '放大',
      zoomOut: '缩小',
      flipX: '水平翻转',
      flipY: '垂直翻转',
      generating: '生成中…',
      loading: '图片加载中…',
      loadFailed: '图片加载失败。',
      open: (alt) => (alt ? `预览图片：${alt}` : '预览图片'),
      preview: '图片预览',
      actions: '图片预览操作',
    },
  }),
  table: createMarkdownTable({
    labels: {
      actions: '表格操作',
      copy: '复制表格',
      download: '下载 CSV',
      copied: '表格已复制',
      copyFailed: '复制失败',
      scrollRegion: '可滚动的表格',
      mergedCells: '含有合并单元格的表格无法导出',
      notRectangular: '各行列数不同的表格无法导出',
      unsupportedStructure: '不支持的表格结构',
      unsupportedContent: '不支持的表格内容',
      unavailable: '没有可用的表格源码',
    },
  }),
};

// The copy button in the source view of a diagram.
export const theme = createTheme({
  components: {
    CodeHighlight: CodeHighlight.extend({ defaultProps: { copyLabel: '复制', copiedLabel: '已复制' } }),
  },
});

export const accessibilityLabels = {
  footnotes: '脚注',
  footnote: (n: number) => `脚注 ${n}`,
  footnoteBackref: (n: number, occurrence: number) =>
    occurrence === 1 ? `返回脚注 ${n} 的引用处` : `返回脚注 ${n} 的第 ${occurrence} 处引用`,
  task: '任务',
};
```

把 `theme` 传给[快速开始](quick-start.md?framework=mantine)中的 `MantineProvider`。在图表源码视图中，复制前屏幕阅读器仍会把[复制按钮](#mantine)读作“复制 code”。

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { accessibilityLabels, codeBlock, components } from './markdown-zh';
import '@ai-markdown/styles/components/image.css';
import '@ai-markdown/styles/components/table.css';

export function Answer({ content }: { content: string }) {
  return (
    <MantineAIMarkdown
      content={content}
      codeBlock={codeBlock}
      customComponents={components}
      accessibilityLabels={accessibilityLabels}
    />
  );
}
```

<!-- /framework-tabs -->

<span id="combine-with-a-highlighter"></span>

### 与代码高亮合用

为代码块添加[高亮器](code-blocks.md#highlighting-and-copying)，沿用上面的译文、图片和表格组件。

<!-- framework-tabs -->

**React**

```bash
pnpm add highlight.js
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/react/components/code';
import hljs from 'highlight.js/lib/common';
import { accessibilityLabels, codeLabels, components, diagramLabels } from './markdown-zh';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
const appComponents = {
  ...components, // Images and tables. Add your own elements here, for example `a`.
  pre: createMarkdownCodeBlock({ highlighter, labels: codeLabels, diagramLabels }),
};

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} customComponents={appComponents} accessibilityLabels={accessibilityLabels} />;
}
```

**Vue**

```bash
pnpm add highlight.js
```

```ts
// markdown-components.ts
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/vue/components/code';
import hljs from 'highlight.js/lib/common';
import { codeLabels, components, diagramLabels } from './markdown-zh';
import 'highlight.js/styles/github.css';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
export const appComponents = {
  ...components, // Images and tables. Add your own elements here, for example `a`.
  pre: createMarkdownCodeBlock({ highlighter, labels: codeLabels, diagramLabels }),
};
```

把 `appComponents` 传给 `customComponents`。

**React + Mantine**

高亮器来自 `CodeHighlightAdapterProvider`，上面的配置不需要修改。

<!-- /framework-tabs -->

<span id="all-entries"></span>

## 全部条目

<span id="code-block"></span>

### 代码块

通过 `createMarkdownCodeBlock` 的 `labels` 传入：

| 条目            | 默认文字                                   | 出现的位置                   |
| --------------- | ------------------------------------------ | ---------------------------- |
| `actions`       | Code block actions                         | 工具栏的名称                 |
| `plainText`     | text                                       | 没有语言的代码块             |
| `copy`          | Copy code                                  | 复制按钮                     |
| `copied`        | Copied                                     | 复制成功后                   |
| `copyFailed`    | Copy failed                                | 复制失败时                   |
| `showSource`    | Show source                                | 从图表或自定义渲染切换到源码 |
| `showPreview`   | Show preview                               | 从源码切换回来               |
| `expand`        | Expand                                     | 展开按钮                     |
| `collapse`      | Collapse                                   | 收起按钮                     |
| `previewFailed` | Preview failed. Source is available below. | 自定义渲染出错时             |

<span id="diagram"></span>

### 图表

通过 `createMarkdownCodeBlock` 的 `diagramLabels` 传入：

| 条目                      | 默认文字                                                          | 出现的位置                        |
| ------------------------- | ----------------------------------------------------------------- | --------------------------------- |
| `waiting`                 | Waiting for diagram…                                              | 流式输出中，尚未绘制              |
| `rendering`               | Rendering diagram…                                                | 正在绘制首张图表                  |
| `loadFailed`              | Diagram engine could not load.                                    | 引擎没有安装或下载失败            |
| `retry`                   | Retry diagram                                                     | 重试按钮                          |
| `renderFailed`            | Mermaid could not render this diagram.                            | 绘制失败，且 Mermaid 没有给出原因 |
| `tooLarge(length, limit)` | Diagram source is … characters, above mermaid's maxTextSize of …. | 源码过长                          |

<span id="image"></span>

### 图片

通过 `createMarkdownImage` 的 `labels` 传入：

| 条目          | 默认文字                   | 出现的位置              |
| ------------- | -------------------------- | ----------------------- |
| `close`       | Close preview              | 预览工具栏              |
| `prev`        | Previous image             | 预览工具栏              |
| `next`        | Next image                 | 预览工具栏              |
| `rotateLeft`  | Rotate left                | 预览工具栏              |
| `rotateRight` | Rotate right               | 预览工具栏              |
| `zoomIn`      | Zoom in                    | 预览工具栏              |
| `zoomOut`     | Zoom out                   | 预览工具栏              |
| `flipX`       | Flip horizontally          | 预览工具栏              |
| `flipY`       | Flip vertically            | 预览工具栏              |
| `generating`  | Generating…                | 地址仍在流式输出        |
| `loading`     | Loading image…             | 加载中                  |
| `loadFailed`  | Image could not be loaded. | 加载失败                |
| `open(alt)`   | Preview image: …           | 打开预览的图片的名称    |
| `preview`     | Image preview              | 预览中没有 `alt` 的图片 |
| `actions`     | Image preview actions      | 预览工具栏的名称        |

<span id="table"></span>

### 表格

通过 `createMarkdownTable` 的 `labels` 传入：

| 条目                   | 默认文字                                         | 出现的位置       |
| ---------------------- | ------------------------------------------------ | ---------------- |
| `actions`              | Table actions                                    | 工具栏的名称     |
| `copy`                 | Copy table                                       | 复制按钮         |
| `download`             | Download CSV                                     | 下载按钮         |
| `copied`               | Table copied                                     | 复制成功后       |
| `copyFailed`           | Copy failed                                      | 复制失败时       |
| `scrollRegion`         | Scrollable table                                 | 可滚动表格的名称 |
| `mergedCells`          | Only tables without merged cells can be exported | 按钮禁用时       |
| `notRectangular`       | Only rectangular tables can be exported          | 按钮禁用时       |
| `unsupportedStructure` | Unsupported table structure                      | 按钮禁用时       |
| `unsupportedContent`   | Unsupported table content                        | 按钮禁用时       |
| `unavailable`          | Table source is unavailable                      | 按钮禁用时       |

### Mantine

普通 Mantine 代码块只用 `codeBlock.labels` 中的以下六项。[自定义某种语言的渲染](code-blocks.md?framework=mantine#custom-rendering-for-a-language)时，组件使用 React 工具栏和对应的[代码块文字](#code-block)。

| 条目                 | 默认文字                   | 出现的位置           |
| -------------------- | -------------------------- | -------------------- |
| `copy`、`copied`     | Copy code、Copied          | 复制按钮的无障碍名称 |
| `expand`、`collapse` | Expand code、Collapse code | 展开和收起按钮       |
| `copyTooltip`        | Copy                       | 复制按钮的工具提示   |
| `copiedTooltip`      | Copied                     | 复制后的工具提示     |

`codeBlock.mermaidLabels` 设置图表工具栏和提示文字。例如，`showCode` 设置按钮的无障碍名称，`showCodeTooltip` 设置工具提示。

| 条目                                              | 默认文字                             | 出现的位置             |
| ------------------------------------------------- | ------------------------------------ | ---------------------- |
| `errorTitle`                                      | Mermaid Render Error                 | 出错时源码的标题       |
| `render`                                          | Render Mermaid diagram               | 返回图表的按钮         |
| `renderTooltip`                                   | Render Mermaid                       | 工具提示               |
| `openInNewWindow`                                 | Open Mermaid diagram in a new window | 新窗口按钮             |
| `openInNewWindowTooltip`                          | Open in new window                   | 工具提示               |
| `showCode`                                        | Show Mermaid code                    | 源码按钮               |
| `showCodeTooltip`                                 | Show Mermaid Code                    | 工具提示               |
| `copy`                                            | Copy Mermaid code                    | 图表的复制按钮         |
| `copyTooltip`                                     | Copy                                 | 工具提示               |
| `copied`                                          | Mermaid code copied                  | 复制后的按钮           |
| `copiedTooltip`                                   | Copied                               | 工具提示               |
| `expand`、`collapse`                              | Expand code、Collapse code           | 图表的源码视图         |
| `loadFailed`、`retry`、`renderFailed`、`tooLarge` | 与[图表](#diagram)相同               | 与[图表](#diagram)相同 |

图表源码视图中的复制按钮使用主题里的 `copyLabel` 和 `copiedLabel` 默认值，`CodeHighlightTabs` 的设置优先于 `CodeHighlight`。复制前，按钮的无障碍名称会在 `copyLabel` 后追加英文单词 `code`，这个后缀无法翻译。

<span id="default-objects"></span>

### 默认文字对象

可以从 `@ai-markdown/core` 导入默认文字，检查译文是否完整。请安装与 React 或 Vue 适配器相同的版本。

```bash
pnpm add @ai-markdown/core
```

```ts
import {
  defaultCodeBlockLabels,
  defaultDiagramLabels,
  defaultImageLabels,
  defaultTableLabels,
} from '@ai-markdown/core/components';
```

- `@ai-markdown/core` 的版本要与框架包相同。框架包不导出这些对象。
- Mantine 从 `@ai-markdown/react-mantine` 导出 `defaultMantineCodeBlockLabels` 和 `defaultMantineMermaidLabels`。

<span id="switch-languages-at-runtime"></span>

## 运行时切换语言

向 `labels` 传入函数，每次渲染都会调用。

把示例中的 `useTranslation()` 和 `t` 换成应用所用翻译库的对应函数，并为每种语言配置 `markdown.copy` 和 `markdown.copied`。

<!-- framework-tabs -->

**React**

```tsx
function useCodeLabels() {
  const { t } = useTranslation();
  return { copy: t('markdown.copy'), copied: t('markdown.copied') };
}

const CodeBlock = createMarkdownCodeBlock({ labels: useCodeLabels });
```

函数中可以调用 Hook。

**Vue**

```ts
export const CodeBlock = createMarkdownCodeBlock({
  labels: () => ({ copy: t('markdown.copy'), copied: t('markdown.copied') }),
});
```

函数读取的响应式数据变化时，文字随之更新。

**React + Mantine**

```tsx
function useCodeLabels() {
  const { t } = useTranslation();
  return { copy: t('markdown.copy'), copied: t('markdown.copied') };
}

const codeBlock = { labels: useCodeLabels };
```

函数中可以调用 Hook。

<!-- /framework-tabs -->

<span id="accessible-names"></span>

## 无障碍名称

`accessibilityLabels` 翻译脚注、脚注返回链接和无文字任务框的名称：

```ts
const labels = {
  footnotes: '脚注',
  footnote: (n: number) => '脚注 ' + n,
  footnoteBackref: (n: number, occurrence: number) => '返回脚注 ' + n + ' 的第 ' + occurrence + ' 处引用',
  task: '任务',
};
```

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} accessibilityLabels={labels} />
```

**Vue**

```vue
<AIMarkdown :content="content" :accessibility-labels="labels" />
```

**React + Mantine**

```tsx
<MantineAIMarkdown content={content} accessibilityLabels={labels} />
```

<!-- /framework-tabs -->

| 条目                             | 默认值                | 用于                                             |
| -------------------------------- | --------------------- | ------------------------------------------------ |
| `footnotes`                      | `Footnotes`           | 脚注列表                                         |
| `footnote(n)`                    | `Footnote 1`          | 脚注标记                                         |
| `footnoteBackref(n, occurrence)` | `Back to reference 1` | 返回链接。`occurrence` 从 1 开始，表示第几次引用 |
| `task`                           | `Task`                | 没有文字或图片描述的任务                         |

- 服务端和浏览器、同一文档的[各个分段](documents-and-references.md)都要使用相同的名称。
- 作者写明的名称优先。
