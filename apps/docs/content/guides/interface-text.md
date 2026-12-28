# Localization and accessibility

Translate button text, messages and the names that screen readers announce. The library ships only English defaults.

<span id="text-and-translation"></span>

## Button and message text

Pass the [entries](#all-entries) you want to change. The others keep their defaults. In React and Vue, pass `components` to `customComponents`.

The React and Vue examples use the `components` entry, which requires `mermaid`. To skip diagrams, see [Import without Mermaid](optional-components.md#import-without-mermaid).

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

Images and tables use the React components with their own `labels`.

<!-- /framework-tabs -->

- Diagram error details come from Mermaid and are not translated.
- The toolbar shows the fence language in lowercase or the detected language. If neither is available, React and Vue show `plainText` and Mantine omits the language tab.

## Complete Chinese configuration

This module sets the configurable text, including [accessible names](#accessible-names), to Chinese. Replace the strings for another language.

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

For images and tables, [match the styles](troubleshooting.md#the-build-cannot-find-ai-markdownstyles) to your installed version of `@ai-markdown/react`.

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

Pass `theme` to the `MantineProvider` from the [quick start](quick-start.md?framework=mantine). In the diagram source view, the [copy button](#mantine) still announces “复制 code” before copying.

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

### Combine with a highlighter

Reuse the translated labels with a [highlighter](code-blocks.md#highlighting-and-copying). Keep the image and table components.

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

Pass `appComponents` to `customComponents`.

**React + Mantine**

The highlighter comes from `CodeHighlightAdapterProvider`, so the configuration above needs no change.

<!-- /framework-tabs -->

## All entries

### Code block

Passed as `labels` to `createMarkdownCodeBlock`:

| Entry           | Default                                    | Shown                                     |
| --------------- | ------------------------------------------ | ----------------------------------------- |
| `actions`       | Code block actions                         | Name of the toolbar                       |
| `plainText`     | text                                       | Language of a block without one           |
| `copy`          | Copy code                                  | Copy button                               |
| `copied`        | Copied                                     | After copying                             |
| `copyFailed`    | Copy failed                                | Copying failed                            |
| `showSource`    | Show source                                | Switch from a diagram or custom rendering |
| `showPreview`   | Show preview                               | Switch back                               |
| `expand`        | Expand                                     | Expand button                             |
| `collapse`      | Collapse                                   | Collapse button                           |
| `previewFailed` | Preview failed. Source is available below. | A custom renderer failed                  |

### Diagram

Passed as `diagramLabels` to `createMarkdownCodeBlock`:

| Entry                     | Default                                                           | Shown                                            |
| ------------------------- | ----------------------------------------------------------------- | ------------------------------------------------ |
| `waiting`                 | Waiting for diagram…                                              | Streaming, nothing drawn yet                     |
| `rendering`               | Rendering diagram…                                                | Drawing the first diagram                        |
| `loadFailed`              | Diagram engine could not load.                                    | The engine is missing or could not be downloaded |
| `retry`                   | Retry diagram                                                     | Retry button                                     |
| `renderFailed`            | Mermaid could not render this diagram.                            | Drawing failed without a message from Mermaid    |
| `tooLarge(length, limit)` | Diagram source is … characters, above mermaid's maxTextSize of …. | The source is too long                           |

### Image

Passed as `labels` to `createMarkdownImage`:

| Entry         | Default                    | Shown                                    |
| ------------- | -------------------------- | ---------------------------------------- |
| `close`       | Close preview              | Preview toolbar                          |
| `prev`        | Previous image             | Preview toolbar                          |
| `next`        | Next image                 | Preview toolbar                          |
| `rotateLeft`  | Rotate left                | Preview toolbar                          |
| `rotateRight` | Rotate right               | Preview toolbar                          |
| `zoomIn`      | Zoom in                    | Preview toolbar                          |
| `zoomOut`     | Zoom out                   | Preview toolbar                          |
| `flipX`       | Flip horizontally          | Preview toolbar                          |
| `flipY`       | Flip vertically            | Preview toolbar                          |
| `generating`  | Generating…                | The address is still streaming           |
| `loading`     | Loading image…             | Loading                                  |
| `loadFailed`  | Image could not be loaded. | Loading failed                           |
| `open(alt)`   | Preview image: …           | Name of the image that opens the preview |
| `preview`     | Image preview              | Name of a previewed image without `alt`  |
| `actions`     | Image preview actions      | Name of the preview toolbar              |

### Table

Passed as `labels` to `createMarkdownTable`:

| Entry                  | Default                                          | Shown                        |
| ---------------------- | ------------------------------------------------ | ---------------------------- |
| `actions`              | Table actions                                    | Name of the toolbar          |
| `copy`                 | Copy table                                       | Copy button                  |
| `download`             | Download CSV                                     | Download button              |
| `copied`               | Table copied                                     | After copying                |
| `copyFailed`           | Copy failed                                      | Copying failed               |
| `scrollRegion`         | Scrollable table                                 | Name of a table that scrolls |
| `mergedCells`          | Only tables without merged cells can be exported | Buttons disabled             |
| `notRectangular`       | Only rectangular tables can be exported          | Buttons disabled             |
| `unsupportedStructure` | Unsupported table structure                      | Buttons disabled             |
| `unsupportedContent`   | Unsupported table content                        | Buttons disabled             |
| `unavailable`          | Table source is unavailable                      | Buttons disabled             |

### Mantine

Ordinary Mantine code blocks use only these six entries from `codeBlock.labels`. [Custom language renderers](code-blocks.md?framework=mantine#custom-rendering-for-a-language) use the React toolbar and its [code block labels](#code-block).

| Entry                | Default                    | Shown                              |
| -------------------- | -------------------------- | ---------------------------------- |
| `copy`, `copied`     | Copy code, Copied          | Accessible name of the copy button |
| `expand`, `collapse` | Expand code, Collapse code | Expand and collapse buttons        |
| `copyTooltip`        | Copy                       | Tooltip of the copy button         |
| `copiedTooltip`      | Copied                     | Tooltip after copying              |

`codeBlock.mermaidLabels` controls the diagram toolbar and messages. For example, `showCode` sets the button's accessible name and `showCodeTooltip` sets its tooltip.

| Entry                                             | Default                              | Shown                                   |
| ------------------------------------------------- | ------------------------------------ | --------------------------------------- |
| `errorTitle`                                      | Mermaid Render Error                 | Title of the source shown with an error |
| `render`                                          | Render Mermaid diagram               | Button that returns to the diagram      |
| `renderTooltip`                                   | Render Mermaid                       | Its tooltip                             |
| `openInNewWindow`                                 | Open Mermaid diagram in a new window | New window button                       |
| `openInNewWindowTooltip`                          | Open in new window                   | Its tooltip                             |
| `showCode`                                        | Show Mermaid code                    | Source button                           |
| `showCodeTooltip`                                 | Show Mermaid Code                    | Its tooltip                             |
| `copy`                                            | Copy Mermaid code                    | Copy button of the diagram              |
| `copyTooltip`                                     | Copy                                 | Its tooltip                             |
| `copied`                                          | Mermaid code copied                  | Copy button after copying               |
| `copiedTooltip`                                   | Copied                               | Its tooltip                             |
| `expand`, `collapse`                              | Expand code, Collapse code           | Source view of the diagram              |
| `loadFailed`, `retry`, `renderFailed`, `tooLarge` | As in [Diagram](#diagram)            | As in [Diagram](#diagram)               |

In the diagram source view, the copy button uses the theme's `copyLabel` and `copiedLabel` defaults. `CodeHighlightTabs` takes precedence over `CodeHighlight`. Before copying, the accessible name ends with the fixed English word `code` after `copyLabel`.

### Default objects

To check a translation for completeness, import the defaults from `@ai-markdown/core`. Use the same version as your React or Vue adapter.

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

- Install `@ai-markdown/core` at the same version as the framework package. The framework packages do not export these objects.
- Mantine exports `defaultMantineCodeBlockLabels` and `defaultMantineMermaidLabels` from `@ai-markdown/react-mantine`.

## Switch languages at runtime

Pass a function to `labels`. It runs on every render.

Adapt `useTranslation()` and `t` to your app's translation library and define `markdown.copy` and `markdown.copied` for each language.

<!-- framework-tabs -->

**React**

```tsx
function useCodeLabels() {
  const { t } = useTranslation();
  return { copy: t('markdown.copy'), copied: t('markdown.copied') };
}

const CodeBlock = createMarkdownCodeBlock({ labels: useCodeLabels });
```

The function may call hooks.

**Vue**

```ts
export const CodeBlock = createMarkdownCodeBlock({
  labels: () => ({ copy: t('markdown.copy'), copied: t('markdown.copied') }),
});
```

The text updates when a reactive value read by the function changes.

**React + Mantine**

```tsx
function useCodeLabels() {
  const { t } = useTranslation();
  return { copy: t('markdown.copy'), copied: t('markdown.copied') };
}

const codeBlock = { labels: useCodeLabels };
```

The function may call hooks.

<!-- /framework-tabs -->

## Accessible names

`accessibilityLabels` translates the names of footnotes, their return links and task checkboxes without text:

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

| Entry                            | Default               | Used for                                                      |
| -------------------------------- | --------------------- | ------------------------------------------------------------- |
| `footnotes`                      | `Footnotes`           | The footnote list                                             |
| `footnote(n)`                    | `Footnote 1`          | A footnote mark                                               |
| `footnoteBackref(n, occurrence)` | `Back to reference 1` | A return link. `occurrence` counts repeated references from 1 |
| `task`                           | `Task`                | A task without text or an image description                   |

- Use the same labels on the server and in the browser, and in every [section of a document](documents-and-references.md).
- Names written by the author take precedence.
