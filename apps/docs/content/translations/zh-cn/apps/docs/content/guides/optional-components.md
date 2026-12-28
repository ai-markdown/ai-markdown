# 可选组件

表格、图片和代码块默认渲染为普通 HTML。注册可选组件后，可以增加按钮、预览、高亮和图表。

- **包含在框架包中**：不需要额外的 Provider。
- **每个组件有单独的导入路径**：只有用到的组件会进入产物。
- **Mantine**：代码高亮和图表已经内置。

<span id="component-list"></span>
<span id="choose-by-effect"></span>
<span id="按效果选择"></span>

## 组件列表

| 功能                                               | 元素     | 导入路径                      | 另需安装             |
| -------------------------------------------------- | -------- | ----------------------------- | -------------------- |
| [复制表格、下载 CSV](tables.md)                    | `table`  | `components/table`            | -                    |
| [图片预览](images.md)                              | `img`    | `components/image`            | -                    |
| [代码复制、折叠和高亮](code-blocks.md)             | `pre`    | `components/code/plain`       | 高亮器（需要颜色时） |
| [Mermaid 图表](diagrams.md)                        | `pre`    | `components/code`             | `mermaid`            |
| [使用其他图表引擎](diagrams.md#use-another-engine) | `pre`    | `components/code/independent` | 对应的引擎           |
| [全部组件](#register-all-components)               | 以上三个 | `components`                  | `mermaid`            |

路径前加上包名，例如 `@ai-markdown/react/components/table` 或 `@ai-markdown/vue/components/table`。Mantine 项目从 `@ai-markdown/react` 导入表格和图片组件，并安装 `@ai-markdown/styles` 以使用它们的样式表。

<span id="register-all-components"></span>

## 一次注册全部组件

如果已经安装了 `@ai-markdown/styles`，可从命令中省略它。使用旧版适配器时，请单独[补装同版本的样式包](troubleshooting.md#the-build-cannot-find-ai-markdownstyles)。

<!-- framework-tabs -->

**React**

<span id="react"></span>

```bash
pnpm add @ai-markdown/styles mermaid@^12.4.1
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/react/components';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

**Vue**

<span id="vue"></span>

```bash
pnpm add @ai-markdown/styles mermaid@^12.4.1
```

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/vue/components';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

defineProps<{ content: string; streaming: boolean }>();
const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :custom-components="components" />
</template>
```

**React + Mantine**

保留[渲染 Markdown](quick-start.md?framework=mantine#render-markdown)中的样式表，把 `Answer` 放在 `MantineProvider` 和 `CodeHighlightAdapterProvider` 内。

```bash
pnpm add @ai-markdown/styles
```

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/image.css';
import '@ai-markdown/styles/components/table.css';

const components = { img: MarkdownImage, table: MarkdownTable };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <MantineAIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

Mantine 保留自己的 `pre`，代码和图表不需要在这里注册。

<!-- /framework-tabs -->

组件映射表在渲染之外创建一次。在 Vue 中，带选项的组件要放在单独的模块里创建，因为 `<script setup>` 会为每个实例运行一次。

<span id="import-the-styles"></span>
<span id="mantine-and-styling"></span>
<span id="mantine-与默认样式"></span>

## 导入样式

组件不会自动导入 CSS。`@ai-markdown/styles/components.css` 包含全部组件的样式，每个组件也有自己的样式表：

| 样式表                                       | 内容                       |
| -------------------------------------------- | -------------------------- |
| `@ai-markdown/styles/components/table.css`   | 表格及其按钮               |
| `@ai-markdown/styles/components/image.css`   | 图片状态和全屏预览         |
| `@ai-markdown/styles/components/code.css`    | 代码块、工具栏和图表       |
| `@ai-markdown/styles/components/diagram.css` | 仅图表，用于自定义图表界面 |

要修改浅色模式下的面板颜色，覆盖以下变量：

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-border: #d0d7de;
  --aimd-color-surface: #f6f8fa;
  --aimd-color-surface-text: #1f2328;
}
```

尺寸和间距由[设计变量](design-tokens.md)控制。

<span id="import-without-mermaid"></span>
<span id="imports-without-mermaid"></span>
<span id="不安装-mermaid"></span>

## 不安装 Mermaid 时的导入方式

构建是否需要 `mermaid` 包，由导入路径决定。`mermaidEngine: false` 只停止绘制，不会去掉依赖。

| 导入路径                                            | 是否需要 `mermaid`                 |
| --------------------------------------------------- | ---------------------------------- |
| `components`、`components/code`                     | 需要                               |
| `components/code/plain`                             | 不需要，`mermaid` 代码块显示为源码 |
| `components/code/independent`、`components/diagram` | 仅当传入的加载函数导入它时需要     |
| `components/image`、`components/table`              | 不需要                             |

Mantine 的做法见[不安装 Mermaid](diagrams.md?framework=mantine#leave-mermaid-out)。

<span id="faq"></span>
<span id="check-the-result"></span>
<span id="fix-common-problems"></span>
<span id="检查结果"></span>

## 常见问题

<span id="no-buttons-or-toolbar-appear"></span>

### 没有显示按钮或工具栏

需要把组件注册到 `table`、`img` 或 `pre`。只导入样式表不会添加控件。

<span id="buttons-have-no-styling-or-the-preview-is-not-fullscreen"></span>

### 按钮没有样式，或预览没有铺满屏幕

导入对应组件的样式表。

<span id="the-build-cannot-find-mermaid"></span>

### 构建时找不到 `mermaid`

安装它，或使用[不含 Mermaid 的导入路径](#import-without-mermaid)。

<span id="components-lose-their-state-on-every-update"></span>

### 每次更新后组件状态丢失

每次更新都调用 `createMarkdownTable()` 会创建新组件，导致状态重置。请在模块顶层调用一次。只更换映射表、沿用同一个组件时，状态会保留。
