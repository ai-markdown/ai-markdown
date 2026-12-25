# @ai-markdown/styles

[文档](https://ai-markdown.github.io/docs/styles/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/styles stable](https://img.shields.io/npm/v/@ai-markdown/styles?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles?activeTab=versions)
[![@ai-markdown/styles monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/styles?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

ai-markdown 的共享样式表，不依赖任何框架，包含默认排版和内置富组件的外观。这个包只有 CSS，没有 JavaScript、类型声明和根入口，导入时请写下文列出的完整路径。

React 和 Vue 导入 `@ai-markdown/styles/markdown.css` 即可获得默认排版。带导出按钮的表格、高亮代码和图片预览属于组件，需要先注册组件，再导入对应的样式。React + Mantine 自带样式表，请直接看 [React 与 Mantine](#mantine-css)。

<span id="choose-styles"></span>
<span id="choose-your-imports"></span>

## 选择要导入的样式

| 想要的效果                     | 导入之前                                                                                    | 样式表                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 在 React 或 Vue 中使用默认排版 | 保留默认排版外壳                                                                            | `@ai-markdown/styles/markdown.css`                                 |
| 自己写排版，只要光标动画       | 给 `streamingCursor` 传入光标组件                                                           | `@ai-markdown/styles/cursor.css`                                   |
| 表格带复制和下载按钮           | 把 `table` 映射为 `MarkdownTable`                                                           | `@ai-markdown/styles/components/table.css`                         |
| 多种富组件的默认外观           | 注册要用的组件                                                                              | `@ai-markdown/styles/components.css`                               |
| 沿用默认元素规则，数值自己定   | 外壳带上[所需标记](#custom-typography)，并定义变量                                          | `@ai-markdown/styles/typography.css`                               |
| React + Mantine                | 配置好 [Provider](https://ai-markdown.github.io/docs/guides/quick-start/?framework=mantine) | `@ai-markdown/react-mantine/styles.css`，放在 Mantine 自身样式之后 |
| 公式排版正确                   | 安装 `katex`                                                                                | KaTeX 提供的 `katex/dist/katex.min.css`                            |

普通 Markdown 表格只需要 `markdown.css`。导入样式不会注册组件，导入组件也不会加载它的样式。

<span id="who-installs-it"></span>

### 谁需要安装

应用只要导入了这里的样式，就要在框架包之外另行安装本包。适配器不会替你安装：React 和 Vue 把它声明为可选的对等依赖，并要求版本与自身完全相同，所以两者要保持同一版本。如果样式全部自己写，或者只用 Mantine 的样式表，则无需安装。

```bash
npm install @ai-markdown/styles
```

已有项目先核对已安装的版本。版本不一致时，安装与适配器相同的版本，例如 `pnpm add @ai-markdown/styles@<version>`。

```bash
pnpm list @ai-markdown/react @ai-markdown/vue @ai-markdown/styles
```

新项目请从 [React](https://ai-markdown.github.io/docs/guides/quick-start/?framework=react) 或 [Vue](https://ai-markdown.github.io/docs/guides/quick-start/?framework=vue) 快速开始入手。

<span id="css-entries"></span>
<span id="what-each-entry-contains"></span>

## 各入口包含什么

公开入口共十个：两个合集，以及组成它们的各个样式表。导入合集后，无需再单独导入其中的文件。

<span id="typography"></span>

### 排版

```text
markdown.css
├── image-generating.css    图片生成中的占位提示
├── tokens.css              尺寸、间距、字体和颜色
├── typography.css          标题、列表、表格、代码等元素
└── cursor.css              光标动画
```

| 导入路径                                   | 内容                                                                          | 何时单独导入                   |
| ------------------------------------------ | ----------------------------------------------------------------------------- | ------------------------------ |
| `@ai-markdown/styles/markdown.css`         | 默认排版，即上面四个文件                                                      | 想要默认外观                   |
| `@ai-markdown/styles/tokens.css`           | CSS 变量，声明在带有 `data-aimd-variant` 和 `data-aimd-color-scheme` 的元素上 | 元素规则自己写，只复用这些数值 |
| `@ai-markdown/styles/typography.css`       | `.aimd-typography-root` 内的元素规则，只读取变量，不声明变量                  | 变量由自己提供                 |
| `@ai-markdown/styles/image-generating.css` | `.aimd-image-generating` 占位提示，在图片语法尚未写完时显示                   | 自定义排版想保留占位提示的样式 |
| `@ai-markdown/styles/cursor.css`           | React 和 Vue 光标的闪烁、旋转和过渡，以及减少动态效果时的规则                 | 自定义排版搭配内置光标         |

<span id="components"></span>

### 组件

```text
components.css
├── components/code.css     同时导入图表样式
├── components/table.css
├── components/diagram.css
└── components/image.css    同时导入图片生成中的占位提示
```

| 导入路径                                     | 内容                                     | 组件入口（位于 `@ai-markdown/react` 或 `@ai-markdown/vue` 下）            |
| -------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- |
| `@ai-markdown/styles/components.css`         | 全部富组件，即下面四个文件               | `components`                                                              |
| `@ai-markdown/styles/components/code.css`    | 代码块、工具栏，以及代码块内渲染的图表   | `components/code`、`components/code/plain`、`components/code/independent` |
| `@ai-markdown/styles/components/table.css`   | 表格和工具栏                             | `components/table`                                                        |
| `@ai-markdown/styles/components/image.css`   | 图片、加载和失败状态、全屏预览及占位提示 | `components/image`                                                        |
| `@ai-markdown/styles/components/diagram.css` | 图表视口和控件                           | `components/diagram`                                                      |

每个组件样式表都可以脱离 `markdown.css` 使用，它会通过相对路径导入 `tokens.css` 和所需的公共规则。`code.css` 只包含图表的外观，是否加载 Mermaid 取决于 [JavaScript 入口及其选项](https://ai-markdown.github.io/docs/guides/optional-components/#import-without-mermaid)。

<span id="using-both-collections"></span>

### 同时使用两个合集

既要默认排版，又要多种组件的默认外观时，可以同时导入两个合集。只用一种组件时，`markdown.css` 加上该组件的样式表就够了。

```ts
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';
```

<span id="load-only-the-rules-you-use"></span>

### 只加载用到的样式

例如，页面需要默认排版和图片生成时的占位提示，省去光标动画。可以用下面三行替代 `markdown.css`。

```ts
import '@ai-markdown/styles/image-generating.css';
import '@ai-markdown/styles/tokens.css';
import '@ai-markdown/styles/typography.css';
```

如果只需要独立的图表视口，单独导入它的样式即可。

```ts
import '@ai-markdown/styles/components/diagram.css';
```

如果图表显示在代码块内，改用 `import '@ai-markdown/styles/components/code.css';`。代码块样式已包含图表样式。

<span id="table-example"></span>
<span id="usage"></span>
<span id="add-copy-and-csv-download-to-a-table"></span>

## 给表格加上复制和 CSV 下载

下面的例子只使用表格入口，无需安装 Mermaid。组件映射只定义一次，放在渲染函数之外。

### React

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '**Rain today**\n\n| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function RouteTable() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

### Vue

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '**Rain today**\n\n| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

<span id="check-the-result"></span>

### 检查结果

两种框架都会在表格上方显示 **Copy table** 和 **Download CSV**。下载的 `table.csv` 内容如下：

```text
Route,Minutes
A,15
B,24
```

每一步都有看得见的效果。如果停在前面某一行，缺的就是下一行：

| 已完成的设置                        | 结果                               |
| ----------------------------------- | ---------------------------------- |
| `markdown.css`                      | 有样式的表格，没有按钮             |
| + 把 `table` 映射为 `MarkdownTable` | 按钮可用，外观是浏览器默认样式     |
| + `components/table.css`            | 带边框的面板，含工具栏，可横向滚动 |

其他组件、选项和按钮文字的翻译见[代码块、图表、图片与表格](https://ai-markdown.github.io/docs/guides/optional-components/)。

<span id="custom-typography"></span>
<span id="keep-your-own-typography-and-colors"></span>

## 保留自己的排版和配色

<span id="change-a-few-values"></span>

### 只改几个值

保留 `markdown.css`，在自己的样式表中覆盖变量：

```css
[data-aimd-variant='default'] {
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.6);
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #c2255c;
}
```

如果内容里有 `## Rain plan`、一个列表和一个链接，覆盖后标题会变小，列表下方的间距收紧，链接变成粉色。全部变量及默认值见 [CSS 设计变量](https://ai-markdown.github.io/docs/guides/design-tokens/)。

<span id="supply-all-the-values"></span>

### 全部数值自己提供

只导入 `typography.css`、不导入 `tokens.css`，就能用自己的一整套数值驱动默认元素规则。遗漏的变量没有后备值：用到它的外边距会变成 `0`，字号和字重则继承父元素。如果只想替换其中一部分，请同时导入 `tokens.css`，再覆盖那一部分。

<span id="the-markup-the-rules-need"></span>

### 规则所需的标记

React 和 Vue 的默认外壳会输出下面的标记。自定义外壳要复用这些规则，也需要输出同样的标记：

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="--aimd-font-size-root: 16px"
>
  …
</div>
```

- `aimd-typography-root` 启用元素规则。
- `data-aimd-variant` 选择尺寸、间距和字体。
- `data-aimd-color-scheme` 选择颜色。
- `--aimd-font-size-root` 是其他尺寸的计算基准。React 和 Vue 根据 `fontSize` 以行内样式写入，没有写入时为 `0.9375rem`。

每个富组件的根元素也带有同样的属性和行内字号，因此放在任何外壳里都能保持自己的主题。外壳如何传递 `ref`、`style` 和子节点，见[自定义排版](https://ai-markdown.github.io/docs/guides/custom-typography/)。

<span id="add-only-the-cursor-animation"></span>

### 只添加光标动画

```ts
import '@ai-markdown/styles/cursor.css';
```

React 和 Vue 默认不显示光标。[启用光标](https://ai-markdown.github.io/docs/guides/streaming-cursor/)后，即使没有这个文件也能看到光标，只是没有动画。`markdown.css` 和 Mantine 的样式表已经包含这套动画。

<span id="mantine-css"></span>
<span id="react-and-mantine"></span>

## React 与 Mantine

排版由 Mantine 提供，`@ai-markdown/react-mantine/styles.css` 补充集成自身的规则、光标动画和图片生成中的占位提示。基本用法不需要 `@ai-markdown/styles`：

```ts
import 'highlight.js/styles/github.css'; // only with the highlight.js adapter
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css'; // only when you show math
```

使用 highlight.js 时，先导入其配色主题，再导入 Mantine 样式。这样关键字会着色，代码块背景和间距仍由 Mantine 控制。

Mantine 排版不读取 `tokens.css`。颜色和字体请在 Mantine 主题中调整。正文内的字号和间距随 `fontSize` 缩放，在主题里修改它们不起作用。要单独调整标题字号，请在本包样式表之后，在 `.aimd-mantine-extra-styles` 上覆盖对应变量，例如 `--mantine-h1-font-size`。段落和列表的间距不使用 Mantine 变量，请直接设置元素的 `margin-bottom`，例如 `.aimd-mantine-extra-styles p`。

共享的富组件仍然使用本包的样式。要加入上例中的表格，把同样的 `customComponents` 传给 `MantineAIMarkdown`，安装 `@ai-markdown/styles`，再导入 `@ai-markdown/styles/components/table.css`。

把 `pre` 映射为自己的组件后，Mantine 的代码块连同高亮和图表都会被替换，新组件需要自己的样式。例如，`@ai-markdown/react` 的共享组件 `MarkdownCodeBlock` 使用 `components/code.css`。删除 `pre` 映射即可恢复 Mantine 的代码块。Provider、语言和图表选项见 [Mantine 代码块与图表](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine)。

<span id="missing-styles"></span>
<span id="when-styles-are-missing"></span>

## 样式没有生效时

| 现象                            | 先检查                                                                                                 | 再检查                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 标题和段落与页面其他部分一样    | 是否加载了 `markdown.css`，外壳是否带有 `aimd-typography-root` 类                                      | 在开发者工具中查找优先级更高的宿主规则                                              |
| 有表格，没有按钮                | `customComponents` 是否把 `table` 映射为 `MarkdownTable`                                               | 合并后的映射中是否有靠后的 `table` 项；Vue 中是否用了优先级更高的 `table` 插槽      |
| 按钮可用，没有工具栏布局        | 是否导入了该组件的样式表                                                                               | `components/toolbar.css` 等相对导入是否到达页面                                     |
| 覆盖变量无效                    | 选择器是否直接匹配带 `data-aimd-*` 属性的元素。写在 `:root` 或外层容器上的值，会在该元素上被默认值取代 | 是否用了 `@layer`：包内规则不在任何层中，优先于你写在层里的规则                     |
| 覆盖字号无效                    | 改用 `fontSize` prop（Vue 模板中为 `font-size`），它以行内样式写入 `--aimd-font-size-root`             | 自定义外壳是否把行内 `style` 传给了根元素                                           |
| 光标可见，但不动                | 是否加载了 `cursor.css`、`markdown.css` 或 Mantine 的样式表                                            | 系统是否开启了减少动态效果。如果完全没有光标，检查 `streaming` 和 `streamingCursor` |
| 只有公式错位                    | 是否加载了 `katex/dist/katex.min.css`                                                                  | KaTeX 字体文件能否加载                                                              |
| 开发时正常，部署后样式缺失      | 相对 `@import` 指向的文件是否返回 404                                                                  | 交给构建工具处理，或按原目录结构部署整个包                                          |
| TypeScript 对 CSS 导入报 TS2882 | 项目是否包含构建工具的 CSS 类型，如 `vite/client`                                                      | 没有的话，在 `.d.ts` 文件中加入 `declare module '*.css';`                           |

<span id="for-adapter-authors"></span>

## 面向适配器作者

要在其他框架中复用默认外观，请输出[上述标记](#the-markup-the-rules-need)并导入这些样式表。所有类名都以 `aimd-` 开头。参见[构建适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/)。

<span id="versioning"></span>

## 版本

本包与 `@ai-markdown/engine`、`@ai-markdown/core`、`@ai-markdown/react`、`@ai-markdown/vue` 和 `@ai-markdown/react-mantine` 一同发布，版本号始终相同，自 3.8.0 起提供。

<span id="license"></span>

## 许可证

MIT
