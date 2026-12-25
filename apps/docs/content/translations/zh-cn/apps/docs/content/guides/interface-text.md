# 界面文字

翻译组件添加的按钮、提示和读屏名称。默认是英文，库不内置其他语言。

<span id="buttons-and-messages"></span>
<span id="text-and-translation"></span>
<span id="文案与翻译"></span>

## 按钮与提示

每个组件都有自己的文字选项，只传需要改的条目。

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/react/components';

const components = {
  pre: createMarkdownCodeBlock({
    labels: { copy: '复制代码', copied: '已复制', expand: '展开', collapse: '收起' },
    diagramLabels: { waiting: '等待图表…', retry: '重试' },
  }),
  img: createMarkdownImage({ labels: { loading: '图片加载中…', open: (alt) => `预览图片：${alt}` } }),
  table: createMarkdownTable({ labels: { copy: '复制表格', download: '下载 CSV' } }),
};
```

**Vue**

```ts
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/vue/components';

export const components = {
  pre: createMarkdownCodeBlock({
    labels: { copy: '复制代码', copied: '已复制', expand: '展开', collapse: '收起' },
    diagramLabels: { waiting: '等待图表…', retry: '重试' },
  }),
  img: createMarkdownImage({ labels: { loading: '图片加载中…', open: (alt) => `预览图片：${alt}` } }),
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

图片和表格使用 React 组件，各有自己的 `labels`。

<!-- /framework-tabs -->

下面的对象列出了全部条目和默认文字，可以从 `@ai-markdown/core/components` 导入，或在编辑器中查看：

| 文字                | 选项                      | 全部条目                                                           |
| ------------------- | ------------------------- | ------------------------------------------------------------------ |
| 代码块              | `labels`                  | `defaultCodeBlockLabels`                                           |
| React 与 Vue 的图表 | `diagramLabels`           | `defaultDiagramLabels`                                             |
| 图片                | `labels`                  | `defaultImageLabels`                                               |
| 表格                | `labels`                  | `defaultTableLabels`                                               |
| Mantine 的代码块    | `codeBlock.labels`        | `defaultMantineCodeBlockLabels`，来自 `@ai-markdown/react-mantine` |
| Mantine 的图表      | `codeBlock.mermaidLabels` | `defaultMantineMermaidLabels`，来自 `@ai-markdown/react-mantine`   |

有两种文字不是选项：图表的语法错误是 Mermaid 自己的信息，工具栏里的语言是围栏上写的名称。

在 Mantine 中，悬浮提示是单独的条目，例如 `copyTooltip`。图表源码视图里的复制按钮，文字取自 Mantine 主题中 `CodeHighlight` 的默认属性。

<span id="change-the-language-while-the-page-is-open"></span>

## 页面打开时切换语言

传入一个函数。它在每次渲染时执行，文字就会跟随你的翻译库：

<!-- framework-tabs -->

**React**

```tsx
function useCodeLabels() {
  const { t } = useTranslation();
  return { copy: t('markdown.copy'), copied: t('markdown.copied') };
}

const CodeBlock = createMarkdownCodeBlock({ labels: useCodeLabels });
```

这个函数可以调用 Hook。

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

这个函数可以调用 Hook。

<!-- /framework-tabs -->

<span id="accessible-names"></span>

## 无障碍名称

读屏软件会读出脚注、返回链接和没有文字的任务框。用 `accessibilityLabels` 翻译这些名称：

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

服务端和浏览器要使用相同的配置，[同一条回答的各个分段](documents-and-references.md)也要一致。

脚注编号和引用次数都从 1 开始。脚注被引用两次时，第二个返回链接会读作第 2 处引用。`task` 只在任务项没有文字和图片说明时使用。作者写明的名称优先。
