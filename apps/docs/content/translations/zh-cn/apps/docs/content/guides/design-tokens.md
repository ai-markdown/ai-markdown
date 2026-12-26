# 设计变量

React 和 Vue 的默认排版与可选组件使用同一套 CSS 变量。加载样式的方法见[样式](custom-typography.md)。

- **字号、间距和字体**属于 `data-aimd-variant`。
- **颜色**属于 `data-aimd-color-scheme`。
- **相对值**：大多数尺寸是 `--aimd-font-size-root` 的倍数。
- **Mantine** 改用自己的主题，参见 [Mantine 的样式](../../../../packages/styles/README.md#mantine-css)。

<span id="override-a-variable"></span>
<span id="match-the-element-that-owns-a-token"></span>
<span id="找到声明变量的元素"></span>

## 覆盖变量

在全局样式表中，用属性选择器匹配声明变量的元素。

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.2);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 2.5);
  --aimd-font-weight-strong: 600;
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #ff6b6b;
}
```

- 默认变量使用 `:where()`，选择器优先级为 0。在同一个级联层中，无论样式表先后，上面的设置都会生效。
- 写在 `:root` 或父元素上不起作用，每个组件都会声明自己的变量。
- 写在 `.aimd-typography-root` 上只影响正文，不影响可选组件。
- 库的样式默认不在任何级联层中，优先于 `@layer` 中的普通规则。请把修改写在层外，或者把用到的库样式表全部导入更早的层。

<span id="scale-everything---aimd-font-size-root"></span>
<span id="token-anchor---aimd-font-size-root"></span>
<span id="overriding---aimd-font-size-root-directly"></span>
<span id="根字号--aimd-font-size-root"></span>
<span id="在-css-中直接覆盖---aimd-font-size-root"></span>

## 整体缩放：`--aimd-font-size-root`

`fontSize` 为单个组件设置这个变量。默认值是 `0.9375rem`，数字表示像素：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={text} fontSize={14} />
```

**Vue**

```vue
<AIMarkdown :content="text" :font-size="14" />
```

**React + Mantine**

```tsx
<MantineAIMarkdown content={text} fontSize={14} />
```

<!-- /framework-tabs -->

- 默认排版中的标题、间距和代码随 `fontSize` 缩放，边框、圆角和行内代码的内边距不变。
- 可选的代码块、表格和图片组件使用根字号的一半作为圆角半径。
- 不要在 CSS 中设置这个变量。组件会把它写成行内样式，优先级更高。

<span id="complete-token-reference"></span>

## 变量参考

默认值来自 [`tokens.css`](../../../../packages/styles/tokens.css)。

<span id="spacing-scale"></span>
<span id="间距阶梯spacing-scale"></span>

### 间距

| 变量名称            | 默认计算公式                               | 默认排版中的用途                                              |
| :------------------ | :----------------------------------------- | :------------------------------------------------------------ |
| `--aimd-spacing-xs` | `calc(var(--aimd-font-size-root) * 0.625)` | 标题和图片的下边距、代码块内边距、表格单元格垂直内边距        |
| `--aimd-spacing-sm` | `calc(var(--aimd-font-size-root) * 0.75)`  | 表格单元格水平内边距                                          |
| `--aimd-spacing-md` | `calc(var(--aimd-font-size-root) * 1)`     | `<hr>`、`<pre>`、列表、表格、引用块的外边距，引用块垂直内边距 |
| `--aimd-spacing-lg` | `calc(var(--aimd-font-size-root) * 1.25)`  | 段落下边距、引用块水平内边距                                  |
| `--aimd-spacing-xl` | `calc(var(--aimd-font-size-root) * 1.5)`   | 标题上外边距、列表缩进                                        |

两个[可选组件](optional-components.md)会覆盖这些规则。`MarkdownCodeBlock` 的代码内边距取 `--aimd-spacing-md`，`MarkdownTable` 的单元格上下内边距取根字号的一半。

<span id="font-sizes-inline-scale"></span>
<span id="字号阶梯行内字号"></span>

### 字号

| 变量名称              | 默认计算公式                               | 使用此变量的元素                     |
| :-------------------- | :----------------------------------------- | :----------------------------------- |
| `--aimd-font-size-xs` | `calc(var(--aimd-font-size-root) * 0.75)`  | 行内代码与代码块、键盘按键标签       |
| `--aimd-font-size-sm` | `calc(var(--aimd-font-size-root) * 0.875)` | 表格标题、表头与单元格               |
| `--aimd-font-size-md` | `var(--aimd-font-size-root)`               | 供你自己的规则使用，默认样式没有用到 |
| `--aimd-font-size-lg` | `calc(var(--aimd-font-size-root) * 1.125)` | 引用块文本                           |
| `--aimd-font-size-xl` | `calc(var(--aimd-font-size-root) * 1.25)`  | 供你自己的规则使用，默认样式没有用到 |

正文直接使用 `fontSize`，没有单独的变量。

<span id="heading-sizes"></span>
<span id="标题字号阶梯"></span>

### 标题字号

| 变量名称              | 默认计算公式                               |
| :-------------------- | :----------------------------------------- |
| `--aimd-h1-font-size` | `calc(var(--aimd-font-size-root) * 2.125)` |
| `--aimd-h2-font-size` | `calc(var(--aimd-font-size-root) * 1.625)` |
| `--aimd-h3-font-size` | `calc(var(--aimd-font-size-root) * 1.375)` |
| `--aimd-h4-font-size` | `calc(var(--aimd-font-size-root) * 1.125)` |
| `--aimd-h5-font-size` | `var(--aimd-font-size-root)`               |
| `--aimd-h6-font-size` | `calc(var(--aimd-font-size-root) * 0.875)` |

<span id="heading-line-height-and-weight"></span>
<span id="heading-metadata"></span>
<span id="标题排版元数据"></span>

### 标题行高与字重

| 变量名称                     | 默认取值                         | 说明                             |
| :--------------------------- | :------------------------------- | :------------------------------- |
| `--aimd-h{1..6}-line-height` | `1.3, 1.35, 1.4, 1.45, 1.5, 1.5` | 无单位数值，按 h1 至 h6 顺序排列 |
| `--aimd-h{1..6}-font-weight` | `var(--aimd-font-weight-strong)` | 默认所有标题级别均共享此粗细     |

<span id="shared-weight"></span>
<span id="共享字重权重"></span>

### 共享字重

| 变量名称                    | 默认取值 | 使用此变量的元素                                        |
| :-------------------------- | :------- | :------------------------------------------------------ |
| `--aimd-font-weight-strong` | `700`    | 所有标题和 `<th>` 表头。`<strong>` 保留浏览器的默认粗体 |

<span id="katex"></span>
<span id="katex-数学公式"></span>

### KaTeX 公式

先导入 `katex/dist/katex.min.css`，再导入 `@ai-markdown/styles/markdown.css`。如果最后加载 KaTeX，它的 `1.21em` 字号会覆盖下面的规则。

| 变量名称                 | 默认取值                     | 设计用途与行为                                                        |
| :----------------------- | :--------------------------- | :-------------------------------------------------------------------- |
| `--aimd-katex-font-size` | `var(--aimd-font-size-root)` | 公式字号。在引用块和标题中也保持正文大小，设为 `1em` 则跟随所在元素。 |

<span id="misc"></span>
<span id="其它杂项样式"></span>

### 其他

| 变量名称                       | 默认取值                    | 使用此变量的元素                           |
| :----------------------------- | :-------------------------- | :----------------------------------------- |
| `--aimd-line-height`           | `1.55`                      | 正文行高；`code` 和 `kbd` 继承父元素的行高 |
| `--aimd-radius-sm`             | `0.25rem`                   | 代码、键盘按键和引用块的圆角               |
| `--aimd-font-family-monospace` | 系统等宽字体栈              | `<code>`、`<pre>`、`<kbd>`                 |
| `--aimd-font-family-headings`  | `initial`（使用继承的字体） | 所有标题（覆盖此项可使标题字体区别于正文） |

<span id="color-values"></span>
<span id="default-color-values"></span>
<span id="colors-light"></span>
<span id="默认颜色值"></span>
<span id="浅色模式色彩light"></span>

### 颜色默认值

| 变量名称                       | 用途                     | 浅色      | 深色        |
| ------------------------------ | ------------------------ | --------- | ----------- |
| `--aimd-color-text`            | 正文颜色                 | `initial` | `#c9d1d9`   |
| `--aimd-color-dimmed`          | 说明文字、次要文字       | `#626b73` | `#8b949e`   |
| `--aimd-color-anchor`          | 链接颜色                 | `#1971c2` | `#58a6ff`   |
| `--aimd-color-border`          | 表格、键盘按键和面板边框 | `#dee2e6` | `#30363d`   |
| `--aimd-color-code-bg`         | 代码背景                 | `#f1f3f5` | `#161b22`   |
| `--aimd-color-code-text`       | 代码文字                 | `#1f2328` | `#c9d1d9`   |
| `--aimd-color-blockquote-bg`   | 引用块背景               | `#f8f9fa` | `#161b22`   |
| `--aimd-color-blockquote-text` | 引用块文字               | `#1f2328` | `#c9d1d9`   |
| `--aimd-color-mark-bg`         | `<mark>` 高亮背景        | `#fff3bf` | `#bb800926` |
| `--aimd-color-mark-text`       | 高亮文字                 | `#1f2328` | `#f0f6fc`   |
| `--aimd-color-surface`         | 组件面板背景             | `#f6f8fa` | `#161b22`   |
| `--aimd-color-surface-text`    | 组件面板文字             | `#1f2328` | `#c9d1d9`   |

`initial` 表示正文沿用外层页面的文字颜色。

<span id="dark-and-custom-schemes"></span>
<span id="colors-dark"></span>
<span id="深色模式色彩dark"></span>

### 深色与自定义配色

`dark` 替换全部颜色，其他名称从浅色的值开始：

```css
[data-aimd-color-scheme='sepia'] {
  --aimd-color-text: #433422;
  --aimd-color-anchor: #8a4b08;
}
```

- 配色自带背景时，还要设置 `--aimd-color-text`。
- 只有配色名恰好是 `dark` 时，代码高亮和图表才会收到 `dark`。自己设计深色配色时，请保留 `colorScheme="dark"`，并[为变体设置深色](custom-typography.md#dark-mode)。

<span id="examples"></span>
<span id="common-recipes"></span>
<span id="常见定制实践方案"></span>
<span id="常用配方"></span>

## 示例

<span id="larger-spacing-for-articles"></span>
<span id="roomier-reading-layout"></span>
<span id="宽松舒朗的长文阅读排版"></span>
<span id="宽松的长文排版"></span>

### 增大长文间距

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

<span id="compact-spacing-for-chat"></span>
<span id="compact-chat-layout-less-vertical-space"></span>
<span id="紧凑型聊天界面布局压缩垂直空间"></span>
<span id="紧凑的聊天布局减少纵向空间"></span>

### 减小聊天间距

使用单独的变体，文章的间距不受影响：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={text} variant="chat" />
```

**Vue**

```vue
<AIMarkdown :content="text" variant="chat" />
```

<!-- /framework-tabs -->

```css
[data-aimd-variant='chat'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

<span id="h1-weight"></span>
<span id="heavier-h1-lighter-other-headings"></span>
<span id="heavier-headings-lighter-body-strong"></span>
<span id="强化标题字重弱化正文粗体"></span>
<span id="加重标题减轻其他粗体"></span>
<span id="加重一级标题减轻其余标题"></span>

### 一级标题字重

```css
[data-aimd-variant='default'] {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* all other headings and table headers */
}
```

<span id="link-color"></span>
<span id="brand-accent-link-color"></span>
<span id="品牌强调色链接样式"></span>
<span id="品牌色链接"></span>

### 链接颜色

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

<span id="heading-font"></span>
<span id="different-font-for-headings"></span>
<span id="为标题指定独立字体系列"></span>
<span id="标题使用另一种字体"></span>

### 标题字体

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

<span id="styles-for-one-instance"></span>
<span id="scope-to-a-single-component-instance"></span>
<span id="限定作用域于单一组件实例"></span>
<span id="只作用于一个实例"></span>

### 单个实例的样式

设置 `variant` 名称。它使用库的初始值，不会继承你对 `default` 的修改：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={summary} variant="summary" />
```

**Vue**

```vue
<AIMarkdown :content="summary" variant="summary" />
```

<!-- /framework-tabs -->

```css
[data-aimd-variant='summary'] {
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 0.75);
}
```

要保留这些修改并只调整页面的某个区域，请加上父级类名：

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

在 Vue 的 `<style scoped>` 中，改用 `.chat-message :deep([data-aimd-variant='default'])`，就能同时匹配内部的可选组件。

<span id="changes-without-effect"></span>
<span id="footguns"></span>
<span id="specificity-wars-with-downstream-resets"></span>
<span id="a-predictable-override-workflow"></span>
<span id="避坑指南"></span>
<span id="常见错误"></span>
<span id="避免与下游-css-reset-产生特异性冲突"></span>
<span id="与应用的-css-重置冲突"></span>
<span id="样式覆盖步骤"></span>

## 修改未生效

在浏览器开发者工具中查看目标元素上最终生效的规则。例如，`.aimd-typography-root :where(h1)` 的优先级相当于一个类名，单独的 `h1` 选择器无法覆盖它。可以加上父级类名来调整标题。

```css
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

分别在浅色和深色模式下检查标题、表格单元格、行内代码和引用块中公式的计算样式。

<span id="version-compatibility"></span>
<span id="stability-contract"></span>
<span id="接口稳定性契约"></span>
<span id="稳定性约定"></span>

## 版本兼容性

变量名及其作用在同一主版本内保持不变，默认值可能在次版本中调整。布局依赖某个值时，请自行设置。

<span id="stylesheets"></span>
<span id="where-these-tokens-live-in-the-build"></span>
<span id="构建产物文件分布"></span>
<span id="变量在哪个样式表中"></span>

## 变量所在的样式表

`@ai-markdown/styles/markdown.css` 和每个组件样式表都包含这些变量。单独加载的方法见[各入口的内容](../../../../packages/styles/README.md#css-entries)。元素规则在 [`typography.css`](../../../../packages/styles/typography.css) 中。
