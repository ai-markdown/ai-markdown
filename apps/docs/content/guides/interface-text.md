# Localization and accessibility

Translate the buttons, messages and screen reader names that the components add. The defaults are in English, and no translations are included.

<span id="text-and-translation"></span>

## Button and message text

Pass the entries you want to change. The others keep their default:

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

Images and tables use the React components with their own `labels`.

<!-- /framework-tabs -->

These objects contain every entry and its default text:

| Text                     | Option                    | Entries                         |
| ------------------------ | ------------------------- | ------------------------------- |
| Code block               | `labels`                  | `defaultCodeBlockLabels`        |
| Diagram in React and Vue | `diagramLabels`           | `defaultDiagramLabels`          |
| Image                    | `labels`                  | `defaultImageLabels`            |
| Table                    | `labels`                  | `defaultTableLabels`            |
| Code block in Mantine    | `codeBlock.labels`        | `defaultMantineCodeBlockLabels` |
| Diagram in Mantine       | `codeBlock.mermaidLabels` | `defaultMantineMermaidLabels`   |

The last two come from `@ai-markdown/react-mantine`, the others from `@ai-markdown/core/components`.

- Diagram error details come from Mermaid and are not translated.
- The language in the code block toolbar is the name written on the fence.
- In Mantine, tooltips are separate entries, such as `copyTooltip`. The copy button in the source view of a diagram takes its text from the `CodeHighlight` default props of your theme.

## Switch languages at runtime

Pass a function to `labels`. It runs on every render:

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
