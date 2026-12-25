# 设计变量

React 和 Vue 的默认排版与可选组件，从同一套 CSS 变量中读取尺寸、间距、字体和颜色。本页列出全部变量。加载样式请先看[主题与样式](custom-typography.md)。Mantine 有自己的排版，见 [Mantine 的样式](../../../../packages/styles/README.md#mantine-css)。

<span id="override-a-variable"></span>
<span id="match-the-element-that-owns-a-token"></span>
<span id="找到声明变量的元素"></span>

## 覆盖变量

用变量所属的属性作选择器：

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

| 变量             | 属性                     | 默认值适用于                    |
| ---------------- | ------------------------ | ------------------------------- |
| 尺寸、间距和字体 | `data-aimd-variant`      | 所有变体                        |
| 颜色             | `data-aimd-color-scheme` | 所有配色，`dark` 会替换整套颜色 |

默认值的权重为零，所以不论哪个样式表先加载都能覆盖。以下三种写法不起作用或不完整：

- **写在 `:root` 或外层元素上。** 回答的包装元素和其中每个可选组件都声明了自己的值。
- **写在 `.aimd-typography-root` 上。** 正文会变，可选组件不会。
- **写在 `@layer` 里。** 包的规则不在任何层中，优先级更高。请写在层外，或者把包导入到更靠前的层。

<span id="scale-everything---aimd-font-size-root"></span>
<span id="token-anchor---aimd-font-size-root"></span>
<span id="overriding---aimd-font-size-root-directly"></span>
<span id="根字号--aimd-font-size-root"></span>
<span id="在-css-中直接覆盖---aimd-font-size-root"></span>

## 整体缩放：`--aimd-font-size-root`

`fontSize` prop 为一条回答设置这个变量。标题、间距和代码的尺寸都是它的倍数，会一起缩放。边框、圆角和行内代码的内边距不会。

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

Mantine 的尺寸也随 `fontSize` 缩放。本页的其他变量对它的正文不起作用。

<!-- /framework-tabs -->

默认值是 `0.9375rem`，数字表示像素。不要在 CSS 中设置这个变量，组件以行内样式写入它，优先级更高。只有想改变比例时，才需要单独覆盖其他变量。

<span id="complete-token-reference"></span>

## 变量参考

默认值来自 [`tokens.css`](../../../../packages/styles/tokens.css)。

<span id="间距阶梯spacing-scale"></span>
<span id="spacing-scale"></span>

### 间距

| 变量名称            | 默认计算公式                               | 使用此变量的元素                                              |
| :------------------ | :----------------------------------------- | :------------------------------------------------------------ |
| `--aimd-spacing-xs` | `calc(var(--aimd-font-size-root) * 0.625)` | 标题和图片的下边距、代码块内边距、表格单元格垂直内边距        |
| `--aimd-spacing-sm` | `calc(var(--aimd-font-size-root) * 0.75)`  | 表格单元格水平内边距                                          |
| `--aimd-spacing-md` | `calc(var(--aimd-font-size-root) * 1)`     | `<hr>`、`<pre>`、列表、表格、引用块的外边距，引用块垂直内边距 |
| `--aimd-spacing-lg` | `calc(var(--aimd-font-size-root) * 1.25)`  | 段落下边距、引用块水平内边距                                  |
| `--aimd-spacing-xl` | `calc(var(--aimd-font-size-root) * 1.5)`   | 标题上外边距、列表缩进                                        |

<span id="字号阶梯行内字号"></span>
<span id="font-sizes-inline-scale"></span>

### 字号

| 变量名称              | 默认计算公式                               | 使用此变量的元素                     |
| :-------------------- | :----------------------------------------- | :----------------------------------- |
| `--aimd-font-size-xs` | `calc(var(--aimd-font-size-root) * 0.75)`  | 行内代码与代码块、键盘按键标签       |
| `--aimd-font-size-sm` | `calc(var(--aimd-font-size-root) * 0.875)` | 表格标题、表头与单元格               |
| `--aimd-font-size-md` | `var(--aimd-font-size-root)`               | 供你自己的规则使用，默认样式没有用到 |
| `--aimd-font-size-lg` | `calc(var(--aimd-font-size-root) * 1.125)` | 引用块文本                           |
| `--aimd-font-size-xl` | `calc(var(--aimd-font-size-root) * 1.25)`  | 供你自己的规则使用，默认样式没有用到 |

正文没有单独的变量，字号由 `fontSize` 决定。

<span id="标题字号阶梯"></span>
<span id="heading-sizes"></span>

### 标题字号

| 变量名称              | 默认计算公式                               |
| :-------------------- | :----------------------------------------- |
| `--aimd-h1-font-size` | `calc(var(--aimd-font-size-root) * 2.125)` |
| `--aimd-h2-font-size` | `calc(var(--aimd-font-size-root) * 1.625)` |
| `--aimd-h3-font-size` | `calc(var(--aimd-font-size-root) * 1.375)` |
| `--aimd-h4-font-size` | `calc(var(--aimd-font-size-root) * 1.125)` |
| `--aimd-h5-font-size` | `var(--aimd-font-size-root)`               |
| `--aimd-h6-font-size` | `calc(var(--aimd-font-size-root) * 0.875)` |

系数（`2.125`、`1.625` 等）与 Mantine 的标题比例一致。如需不等比调整，可单独覆盖某一级标题。

<span id="标题排版元数据"></span>
<span id="heading-metadata"></span>

### 标题行高与字重

| 变量名称                     | 默认取值                         | 说明                             |
| :--------------------------- | :------------------------------- | :------------------------------- |
| `--aimd-h{1..6}-line-height` | `1.3, 1.35, 1.4, 1.45, 1.5, 1.5` | 无单位数值，按 h1 至 h6 顺序排列 |
| `--aimd-h{1..6}-font-weight` | `var(--aimd-font-weight-strong)` | 默认所有标题级别均共享此粗细     |

<span id="共享字重权重"></span>
<span id="shared-weight"></span>

### 共享字重

| 变量名称                    | 默认取值 | 使用此变量的元素                                        |
| :-------------------------- | :------- | :------------------------------------------------------ |
| `--aimd-font-weight-strong` | `700`    | 所有标题和 `<th>` 表头。`<strong>` 保留浏览器的默认粗体 |

调低到 `500` 或 `600`，标题会显得更轻。

<span id="katex-数学公式"></span>
<span id="katex"></span>

### KaTeX 公式

| 变量名称                 | 默认取值                     | 设计用途与行为                                                        |
| :----------------------- | :--------------------------- | :-------------------------------------------------------------------- |
| `--aimd-katex-font-size` | `var(--aimd-font-size-root)` | 公式字号。在引用块和标题中也保持正文大小，设为 `1em` 则跟随所在元素。 |

<span id="其它杂项样式"></span>
<span id="misc"></span>

### 其他

| 变量名称                       | 默认取值                    | 使用此变量的元素                           |
| :----------------------------- | :-------------------------- | :----------------------------------------- |
| `--aimd-line-height`           | `1.55`                      | 正文行高；`code` 和 `kbd` 继承父元素的行高 |
| `--aimd-radius-sm`             | `0.25rem`                   | 代码、键盘按键和引用块的圆角               |
| `--aimd-font-family-monospace` | 系统等宽字体栈              | `<code>`、`<pre>`、`<kbd>`                 |
| `--aimd-font-family-headings`  | `initial`（使用继承的字体） | 所有标题（覆盖此项可使标题字体区别于正文） |

<span id="默认颜色值"></span>
<span id="default-color-values"></span>
<span id="浅色模式色彩light"></span>
<span id="colors-light"></span>
<span id="color-values"></span>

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

浅色的 `--aimd-color-text` 是 `initial`，因此正文沿用外层页面的文字颜色。代码、标记、引用块和面板的文字颜色与各自的背景配对，不受外层影响。

<span id="深色模式色彩dark"></span>
<span id="colors-dark"></span>
<span id="dark-and-custom-schemes"></span>

### 深色与自定义配色

`dark` 会替换全部颜色。其他名称从浅色的值开始，只需设置不同的颜色：

```css
[data-aimd-color-scheme='sepia'] {
  --aimd-color-text: #433422;
  --aimd-color-anchor: #8a4b08;
}
```

配色自带背景时，还要设置 `--aimd-color-text`，否则正文会沿用外层页面的颜色。

代码高亮、图表和自定义代码渲染器只区分深色和浅色：配色名恰好是 `dark` 时收到 `dark`，其他名称都收到 `light`。如果你的设计是深色的，请保留 `colorScheme="dark"`，再用 `variant` 名称限定自己的颜色。

<span id="examples"></span>
<span id="common-recipes"></span>
<span id="常见定制实践方案"></span>
<span id="常用配方"></span>

## 示例

<span id="more-space-for-long-texts"></span>
<span id="roomier-reading-layout"></span>
<span id="宽松舒朗的长文阅读排版"></span>
<span id="宽松的长文排版"></span>

### 长文使用更宽松的间距

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

<span id="less-space-in-a-chat"></span>
<span id="compact-chat-layout-less-vertical-space"></span>
<span id="紧凑型聊天界面布局压缩垂直空间"></span>
<span id="紧凑的聊天布局减少纵向空间"></span>

### 聊天使用更紧凑的间距

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

<span id="heavier-main-heading"></span>
<span id="heavier-h1-lighter-other-headings"></span>
<span id="heavier-headings-lighter-body-strong"></span>
<span id="强化标题字重弱化正文粗体"></span>
<span id="加重标题减轻其他粗体"></span>
<span id="加重一级标题减轻其余标题"></span>

### 加重一级标题

```css
[data-aimd-variant='default'] {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* all other headings and table headers */
}
```

<span id="links-in-your-brand-color"></span>
<span id="brand-accent-link-color"></span>
<span id="品牌强调色链接样式"></span>

### 品牌色链接

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

<span id="another-font-for-headings"></span>
<span id="different-font-for-headings"></span>
<span id="为标题指定独立字体系列"></span>

### 标题使用另一种字体

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

<span id="change-only-one-answer"></span>
<span id="scope-to-a-single-component-instance"></span>
<span id="限定作用域于单一组件实例"></span>
<span id="只作用于一个实例"></span>

### 只改一条回答

给这条回答起一个自己的 `variant` 名称：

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

新名称从默认值开始，不会带上你对 `default` 的修改。如果想改页面某个区域里的所有回答，并保留那些修改，请改用外层类名：

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

<span id="when-a-change-has-no-effect"></span>
<span id="footguns"></span>
<span id="specificity-wars-with-downstream-resets"></span>
<span id="a-predictable-override-workflow"></span>
<span id="避坑指南"></span>
<span id="常见错误"></span>
<span id="避免与下游-css-reset-产生特异性冲突"></span>
<span id="与应用的-css-重置冲突"></span>
<span id="样式覆盖步骤"></span>

## 修改没有生效时

在浏览器开发者工具中查看实际生效的规则。层、`!important`、权重和先后顺序是不同的原因。

没有合适的变量时，可以直接为元素写规则。默认规则的权重相当于一个类名，例如 `.aimd-typography-root :where(h1)`。CSS 重置中单独的 `h1` 盖不过它，下面这样可以：

```css
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

改动较大时，请在两种配色下检查标题、表格、行内代码，以及引用块中的公式。

<span id="what-can-change-between-versions"></span>
<span id="stability-contract"></span>
<span id="接口稳定性契约"></span>
<span id="稳定性约定"></span>

## 版本之间会有什么变化

变量的名称和用途在同一个主版本内保持不变，默认值可能随次版本调整。如果布局依赖某个值，请自己设置它。

<span id="which-stylesheet-contains-them"></span>
<span id="where-these-tokens-live-in-the-build"></span>
<span id="构建产物文件分布"></span>

## 变量在哪个样式表中

`@ai-markdown/styles/markdown.css` 包含这些变量，每个组件样式表也包含它们。只想加载变量时，见[各入口包含什么](../../../../packages/styles/README.md#css-entries)。元素规则在 [`typography.css`](../../../../packages/styles/typography.css) 中。
