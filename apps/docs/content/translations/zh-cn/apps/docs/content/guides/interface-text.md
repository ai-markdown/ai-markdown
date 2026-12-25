# 本地化与无障碍

翻译组件添加的按钮、提示和屏幕阅读器名称。默认文字为英文，库中不附带译文。

<span id="button-and-message-text"></span>
<span id="text-and-translation"></span>
<span id="文案与翻译"></span>

## 按钮与提示文字

只传入需要修改的条目，其余保持默认：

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

图片和表格使用 React 组件及其自己的 `labels`。

<!-- /framework-tabs -->

下列对象包含全部条目及其默认文字：

| 文字                | 选项                      | 全部条目                        |
| ------------------- | ------------------------- | ------------------------------- |
| 代码块              | `labels`                  | `defaultCodeBlockLabels`        |
| React 和 Vue 的图表 | `diagramLabels`           | `defaultDiagramLabels`          |
| 图片                | `labels`                  | `defaultImageLabels`            |
| 表格                | `labels`                  | `defaultTableLabels`            |
| Mantine 的代码块    | `codeBlock.labels`        | `defaultMantineCodeBlockLabels` |
| Mantine 的图表      | `codeBlock.mermaidLabels` | `defaultMantineMermaidLabels`   |

最后两个从 `@ai-markdown/react-mantine` 导入，其余从 `@ai-markdown/core/components` 导入。

- 图表的错误详情来自 Mermaid，不会翻译。
- 代码块工具栏显示的语言是围栏上写的名称。
- 在 Mantine 中，工具提示是单独的条目，例如 `copyTooltip`。图表源码视图中的复制按钮，文字取自主题中 `CodeHighlight` 的默认 props。

<span id="switch-languages-at-runtime"></span>

## 运行时切换语言

向 `labels` 传入函数，每次渲染都会调用：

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
