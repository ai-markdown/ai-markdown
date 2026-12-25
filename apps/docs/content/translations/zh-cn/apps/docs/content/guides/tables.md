# 表格

让读者复制表格，或下载成 CSV 文件。不做任何设置时，表格是普通 HTML。

<span id="table-export"></span>
<span id="table-in-react"></span>
<span id="table-in-vue"></span>
<span id="表格导出"></span>
<span id="react-表格"></span>
<span id="vue-表格"></span>
<span id="copy-and-download"></span>

## 复制与下载

<!-- framework-tabs -->

**React**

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

`@ai-markdown/styles` 要安装与框架包相同的版本。表格上方会出现 **Copy table**（复制表格）和 **Download CSV**（下载 CSV）两个按钮。下载得到的 `table.csv` 内容是：

```text
Route,Minutes
A,15
B,24
```

复制的表格可以直接粘贴到电子表格中。较宽的表格可以横向滚动，也能用键盘操作。

<span id="what-is-exported"></span>
<span id="export-format"></span>
<span id="导出的内容"></span>

## 导出格式

- **导出文字，不含标记。** 链接取文字，图片取 `alt`，行内代码取原文，公式取 TeX 源码。
- **导出当前的表格。** 回答还在生成时，导出的是点击按钮那一刻已有的行。
- **不含你添加的内容。** 自己的 `td` 或 `th` 组件里的按钮等内容不会导出。
- **可以安全地放进电子表格。** 看起来像公式的文字前面会加一个单引号，避免被电子表格执行。负数仍是数字。
- **CSV 使用带 BOM 的 UTF-8，** 电子表格软件能正确显示中文。复制时，各列用制表符分隔。

<span id="disabled-buttons"></span>

### 按钮禁用条件

只有没有合并单元格的矩形表格才能导出。其他表格仍可正常阅读，按钮会停用并说明原因。这多半出现在用原始 HTML 写的表格上。

<span id="customize-the-table"></span>

## 自定义表格

- **按钮文字：**把 [`labels`](interface-text.md) 传给 `createMarkdownTable`。
- **单元格：**注册自己的 [`th` 或 `td`](custom-components.md)，它们可以在这个组件里使用。
- **外观：**修改[颜色和间距](optional-components.md#import-the-styles)。

这个组件不提供排序、筛选、编辑和分页。需要这些功能时，请注册自己的 `table` 组件。如果只想复用导出功能，可以使用[组件开发工具](component-toolkit.md)中的 `projectTable` 和 `serializeTable`。

<span id="fix-common-problems"></span>
<span id="common-problems"></span>

## 常见问题

| 看到的现象         | 检查什么                                                              |
| ------------------ | --------------------------------------------------------------------- |
| 没有按钮           | 组件是否注册在 `table` 下。只导入样式表不会出现按钮                   |
| 按钮没有样式       | 是否导入了 `@ai-markdown/styles/components/table.css`                 |
| 表格本身显示成文字 | 是否缺少带短横线的分隔行，或者回答还没生成到那里                      |
| 显示“Copy failed”  | 页面是否使用 HTTPS 或 `localhost`。其他地址下，浏览器会禁止访问剪贴板 |
