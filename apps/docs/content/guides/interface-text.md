# Localization and accessibility

Translate the buttons, messages and screen reader names that the components add. The defaults are in English, and no translations are included.

<span id="text-and-translation"></span>

## Button and message text

Each component has its own text option. Pass only the entries you want to change.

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

Images and tables use the React components, with their own `labels`.

<!-- /framework-tabs -->

These objects list every entry with its default text. Import them from `@ai-markdown/core/components`, or look them up in your editor:

| Text                     | Option                    | Entries                                                            |
| ------------------------ | ------------------------- | ------------------------------------------------------------------ |
| Code block               | `labels`                  | `defaultCodeBlockLabels`                                           |
| Diagram in React and Vue | `diagramLabels`           | `defaultDiagramLabels`                                             |
| Image                    | `labels`                  | `defaultImageLabels`                                               |
| Table                    | `labels`                  | `defaultTableLabels`                                               |
| Code block in Mantine    | `codeBlock.labels`        | `defaultMantineCodeBlockLabels`, from `@ai-markdown/react-mantine` |
| Diagram in Mantine       | `codeBlock.mermaidLabels` | `defaultMantineMermaidLabels`, from `@ai-markdown/react-mantine`   |

Two kinds of text are not options. An error in a diagram is Mermaid's own message, and the language in the toolbar is the name written on the fence.

In Mantine, tooltips are separate entries, such as `copyTooltip`. The copy button inside the source view of a diagram takes its text from the `CodeHighlight` default props of your Mantine theme.

## Switch languages at runtime

Pass a function. It runs on every render, so the text follows your translation library:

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

The text updates when a reactive value that the function reads changes.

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

Screen readers announce footnotes, their return links and task checkboxes without text. Translate these names with `accessibilityLabels`:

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

Use the same labels on the server and in the browser, and for every [section of one answer](documents-and-references.md).

Footnote numbers and occurrences start at 1. If a footnote is cited twice, the second return link is announced as occurrence 2. `task` is used only when a task has no text or image description. Names written by the author take precedence.
