# 表格

`MarkdownTable` 为 Markdown 表格添加复制和下载 CSV 的按钮。不使用它时，表格是普通 HTML。

- **复制表格**：可以直接粘贴到电子表格中。
- **下载 CSV**：保存为 `table.csv`。
- **滚动**：较宽的表格可以横向滚动，也支持键盘操作。

<span id="copy-and-download"></span>
<span id="table-export"></span>
<span id="table-in-react"></span>
<span id="table-in-vue"></span>
<span id="表格导出"></span>
<span id="react-表格"></span>
<span id="vue-表格"></span>

## 复制与下载

把组件注册到 `table`。

已安装 `@ai-markdown/styles` 的项目可以跳过安装命令。补装时，请[选择与 React 或 Vue 适配器相同的版本](troubleshooting.md#the-build-cannot-find-ai-markdownstyles)。

<!-- framework-tabs -->

**React**

```bash
pnpm add @ai-markdown/styles
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function Routes() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

**Vue**

```bash
pnpm add @ai-markdown/styles
```

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

**React + Mantine**

```bash
pnpm add @ai-markdown/styles
```

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function Routes() {
  return <MantineAIMarkdown content={content} customComponents={components} />;
}
```

<!-- /framework-tabs -->

下载的文件内容为：

```text
Route,Minutes
A,15
B,24
```

<span id="export-format"></span>
<span id="what-is-exported"></span>
<span id="导出的内容"></span>

## 导出格式

- **只导出文字**：链接导出文字，图片导出 `alt`，公式导出 TeX 源码。
- **流式输出**：复制和下载使用点击时已解析的表格数据。后续更新不影响这次导出。
- **不含附加内容**：自定义 `th` 和 `td` 组件中的按钮等元素不会导出。
- **电子表格公式**：`=1+1` 这样的文字前会加上单引号，避免被电子表格执行。负数仍为数字。
- **编码**：CSV 为带 BOM 的 UTF-8。复制的表格以制表符分列。

<span id="disabled-buttons"></span>

### 按钮禁用条件

Markdown 表格的列数由表头决定。解析时，列数不足的行会补上空单元格，超出表头列数的部分会被丢弃。

解析后各行的单元格数量仍不一致，或表格中含有合并单元格时，两个导出按钮都会禁用。表格仍可查看和滚动，工具栏会显示提示。

表格嵌套时，外层表格的两个导出按钮都会禁用，默认提示为 `Table source is unavailable`。内层表格符合导出条件时仍可单独导出。

<span id="customize-the-table"></span>

## 自定义表格

<span id="button-labels"></span>

### 按钮文字

创建组件时传入 `labels`：

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownTable } from '@ai-markdown/react/components/table';

const components = { table: createMarkdownTable({ labels: { copy: 'Copier', download: 'Télécharger' } }) };
```

**Vue**

```ts
import { createMarkdownTable } from '@ai-markdown/vue/components/table';

export const AppTable = createMarkdownTable({ labels: { copy: 'Copier', download: 'Télécharger' } });
```

**React + Mantine**

使用 React 的示例，同样从 `@ai-markdown/react/components/table` 导入。

<!-- /framework-tabs -->

全部文字见[本地化](interface-text.md)。

<span id="cells-and-styles"></span>

### 单元格与样式

- 自定义的 [`th` 和 `td` 组件](custom-components.md)可以在 `MarkdownTable` 中使用。
- 颜色和间距由 [CSS 变量](optional-components.md#import-the-styles)控制。
- 需要排序或筛选时，注册自己的 `table` 组件。[组件开发工具](component-toolkit.md)中的 `projectTable` 和 `serializeTable` 提供导出功能。

<span id="faq"></span>
<span id="fix-common-problems"></span>

## 常见问题

<span id="no-buttons-appear"></span>

### 没有显示按钮

需要把组件注册到 `table`。只导入样式表不会添加按钮。

<span id="the-buttons-have-no-styling"></span>

### 按钮没有样式

导入 `@ai-markdown/styles/components/table.css`。

<span id="the-table-appears-as-text"></span>

### 表格显示为文字

表头下面的分隔行缺失，或者还没有到达。

<span id="copying-fails"></span>

### 复制失败

浏览器只允许 HTTPS 页面和 `localhost` 访问剪贴板。

<span id="the-copy-confirmation-disappears"></span>

### 复制成功的提示消失

表格只显示最近一次复制的结果。切换文档或可复制的文字发生变化时，已有提示会清除，之后返回的旧结果也会被忽略。
