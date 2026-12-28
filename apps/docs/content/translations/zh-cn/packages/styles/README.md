# @ai-markdown/styles

[文档](https://ai-markdown.github.io/docs/styles/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/styles stable](https://img.shields.io/npm/v/@ai-markdown/styles?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles?activeTab=versions)
[![@ai-markdown/styles monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/styles?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

React 和 Vue 共用一套 Markdown 排版和可选组件样式。这个包只提供 CSS，没有 JavaScript 或根入口，请按路径导入需要的文件。

<span id="install"></span>
<span id="who-installs-it"></span>
<span id="谁需要安装"></span>

## 安装

`@ai-markdown/react` 和 `@ai-markdown/vue` 都将样式包列为可选的对等依赖。如果样式全部自己写，可以跳过这个包。

```bash
pnpm add @ai-markdown/styles
```

已有项目补装样式时，请[选择与 React 或 Vue 适配器完全相同的版本](https://ai-markdown.github.io/zh-cn/docs/guides/troubleshooting/#the-build-cannot-find-ai-markdownstyles)。

<span id="usage"></span>
<span id="table-example"></span>
<span id="add-copy-and-csv-download-to-a-table"></span>
<span id="给表格加上复制和-csv-下载"></span>

## 用法

在应用中导入一次默认排版。需要显示公式时，先加载 KaTeX 样式表，确保 `--aimd-katex-font-size` 生效。

```ts
import 'katex/dist/katex.min.css'; // only when you show math
import '@ai-markdown/styles/markdown.css';
```

| 渲染内容            | 导入方式                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| 普通 Markdown       | `markdown.css` 已包含排版、CSS 变量、图片占位和光标动画                                               |
| 单个可选组件        | 注册组件，再导入对应的 CSS。例如，[支持 CSV 导出的表格](#component-styles)需要 `components/table.css` |
| 全部可选组件        | 一次导入 `components.css`，不用再逐个导入组件样式                                                     |
| [Mantine](#mantine) | 先用 `@ai-markdown/react-mantine/styles.css`，表格、图片或自定义语言预览再单独加组件样式              |

需要调整字体、间距或颜色时，在导入样式后[覆盖 CSS 变量](#override-variables)。

<span id="import-paths"></span>
<span id="css-entries"></span>
<span id="what-each-entry-contains"></span>
<span id="choose-styles"></span>
<span id="choose-your-imports"></span>
<span id="选择要导入的样式"></span>
<span id="各入口包含什么"></span>

## 导入路径

<span id="typography"></span>

### 排版

| 导入路径                                   | 内容                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------- |
| `@ai-markdown/styles/markdown.css`         | 默认排版，包含下面四个文件                                                    |
| `@ai-markdown/styles/tokens.css`           | CSS 变量                                                                      |
| `@ai-markdown/styles/typography.css`       | 元素规则，只读取变量，不声明变量                                              |
| `@ai-markdown/styles/image-generating.css` | 图片尚未写完时的占位样式                                                      |
| `@ai-markdown/styles/cursor.css`           | [流式光标](https://ai-markdown.github.io/docs/guides/streaming-cursor/)的动画 |

<span id="components"></span>

### 组件

| 导入路径                                     | 内容                           | React 和 Vue 的组件入口                                                   |
| -------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| `@ai-markdown/styles/components.css`         | 包含下面四个文件               | `components`                                                              |
| `@ai-markdown/styles/components/code.css`    | 代码块、工具栏和代码块中的图表 | `components/code`、`components/code/plain`、`components/code/independent` |
| `@ai-markdown/styles/components/table.css`   | 表格和工具栏                   | `components/table`                                                        |
| `@ai-markdown/styles/components/image.css`   | 图片、加载和错误状态、全屏预览 | `components/image`                                                        |
| `@ai-markdown/styles/components/diagram.css` | 图表视口和控件                 | `components/diagram`                                                      |

- 每个组件样式表都可以脱离 `markdown.css` 使用。
- `markdown.css` 和 `components.css` 已包含各自的文件，不需要重复导入。
- 导入样式表不会注册组件，导入组件也不会加载样式表。

<span id="typography-and-all-components"></span>
<span id="using-both-collections"></span>
<span id="同时使用两个合集"></span>

### 排版和全部组件

```ts
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';
```

<span id="selected-files"></span>
<span id="load-only-the-rules-you-use"></span>
<span id="只加载用到的样式"></span>

### 选择部分文件

不含光标动画的默认排版：

```ts
import '@ai-markdown/styles/image-generating.css';
import '@ai-markdown/styles/tokens.css';
import '@ai-markdown/styles/typography.css';
```

<span id="component-styles"></span>
<span id="react"></span>
<span id="vue"></span>
<span id="check-the-result"></span>
<span id="检查结果"></span>

## 组件样式

先注册组件，再导入对应的样式表。下面的示例为表格添加复制和 CSV 下载按钮：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function RouteTable() {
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

<!-- /framework-tabs -->

其他组件参见[可选组件](https://ai-markdown.github.io/docs/guides/optional-components/)。

<span id="customization"></span>
<span id="custom-typography"></span>
<span id="keep-your-own-typography-and-colors"></span>
<span id="保留自己的排版和配色"></span>

## 自定义

<span id="override-variables"></span>
<span id="change-a-few-values"></span>
<span id="只改几个值"></span>

### 覆盖变量

保留 `markdown.css`，在自己的样式表中设置变量：

```css
[data-aimd-variant='default'] {
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.6);
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #c2255c;
}
```

变量要设置在带有 `data-aimd-*` 属性的元素上，不要写在 `:root` 上。全部变量及默认值参见[设计变量](https://ai-markdown.github.io/docs/guides/design-tokens/)。

<span id="replace-all-variables"></span>
<span id="supply-all-the-values"></span>
<span id="全部数值自己提供"></span>

### 替换全部变量

只导入 `typography.css`，不导入 `tokens.css`，并自行定义变量。缺少间距变量时，外边距可能变为 `0`。每个可选组件的样式表也会导入 `tokens.css`，使用时需在带有对应属性的元素上覆盖默认值。

<span id="required-markup"></span>
<span id="the-markup-the-rules-need"></span>
<span id="规则所需的标记"></span>

### 所需标记

默认组件会渲染下面的元素。复用这些规则的[自定义排版组件](https://ai-markdown.github.io/docs/guides/custom-typography/)需要相同的属性：

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="width: 100%; font-size: 16px; --aimd-font-size-root: 16px"
>
  …
</div>
```

| 属性                     | 作用                                                            |
| ------------------------ | --------------------------------------------------------------- |
| `aimd-typography-root`   | 启用元素规则                                                    |
| `data-aimd-variant`      | 选择尺寸、间距和字体                                            |
| `data-aimd-color-scheme` | 选择颜色                                                        |
| `font-size`              | 正文字号。React 和 Vue 根据 `fontSize` 设置，默认为 `0.9375rem` |
| `--aimd-font-size-root`  | 标题、间距和代码的尺寸基准。与 `font-size` 保持一致             |

可选组件会在自己的根元素上设置两个 `data-aimd-*` 属性和 `--aimd-font-size-root`。

<span id="cursor-animation-only"></span>
<span id="add-only-the-cursor-animation"></span>
<span id="只添加光标动画"></span>

### 仅光标动画

自定义排版搭配内置光标时使用：

```ts
import '@ai-markdown/styles/cursor.css';
```

<span id="mantine-css"></span>
<span id="react-and-mantine"></span>
<span id="react-与-mantine"></span>

## Mantine

在 Mantine 样式表之后加载 `@ai-markdown/react-mantine/styles.css`，应用 Markdown 间距、图表样式和光标动画。

```ts
import 'highlight.js/styles/github.css'; // only with the highlight.js adapter
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css'; // only when you show math
```

- 颜色和字体来自 Mantine 主题，尺寸和间距随 `fontSize` 变化。
- highlight.js 主题要在 Mantine 样式表之前导入。
- 使用 `MarkdownTable` 或 `MarkdownImage` 时，需要安装 `@ai-markdown/styles`，并导入 `components/table.css` 或 `components/image.css`。
- [自定义语言预览](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#extend-a-code-language)使用 React 工具栏，需要导入 `@ai-markdown/styles/components/code.css`。
- 自定义的 `pre` 组件会替换 Mantine 代码块，需要自己的样式表。

标题字号和段落间距在本包之后加载的样式表中覆盖：

```css
.aimd-mantine-extra-styles {
  --mantine-h1-font-size: 1.5rem;
}
.aimd-mantine-extra-styles p {
  margin-bottom: 0.5rem;
}
```

<span id="faq"></span>
<span id="missing-styles"></span>
<span id="when-styles-are-missing"></span>
<span id="样式没有生效时"></span>

## 常见问题

| 现象                       | 解决办法                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------- |
| 文字样式与页面其他部分相同 | 导入 `markdown.css`，并确认根元素带有 `aimd-typography-root` 类                     |
| 表格没有按钮               | 把 `table` 映射到 `MarkdownTable`。在 Vue 中，`table` 插槽优先                      |
| 按钮没有工具栏布局         | 导入该组件的样式表                                                                  |
| 覆盖变量不生效             | 设置在带有 `data-aimd-*` 属性的元素上，并且不要放在 `@layer` 中                     |
| 覆盖字号不生效             | 设置 `fontSize`，它会以内联方式写入 `--aimd-font-size-root`                         |
| 光标没有动画               | 导入 `cursor.css`、`markdown.css` 或 Mantine 样式表，并检查系统的“减少动态效果”设置 |
| 公式错位                   | 导入 `katex/dist/katex.min.css`，并确认字体已加载                                   |
| 部署后缺少样式             | 文件之间使用相对路径的 `@import`。请交给打包工具处理，或保持目录结构                |
| CSS 导入报 TS2882          | 引入打包工具的 CSS 类型，例如 `vite/client`，或添加 `declare module '*.css';`       |

<span id="other-frameworks"></span>
<span id="for-adapter-authors"></span>
<span id="面向适配器作者"></span>

## 其他框架

渲染[所需标记](#required-markup)并导入这些样式表。所有类名都以 `aimd-` 开头。参见[开发框架适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/)。

<span id="versioning"></span>

## 版本

与 engine、core、react、vue 和 react-mantine 统一发布，版本号相同。自 3.8.0 起提供。

<span id="license"></span>

## 许可证

MIT
