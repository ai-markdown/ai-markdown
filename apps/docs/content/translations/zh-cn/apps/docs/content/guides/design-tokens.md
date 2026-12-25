# CSS 设计变量

React 和 Vue 的默认排版与富组件从同一套 CSS 变量中读取尺寸、间距、字体和颜色。覆盖变量就能调整外观，不必重写元素规则，也不必替换外壳。

本指南假定默认样式已经加载。应导入哪个样式表，见 [`@ai-markdown/styles`](../../../../packages/styles/README.md)。要改动外壳本身，见[自定义排版](custom-typography.md)。Mantine 有自己的排版，各项在哪里调整见 [React + Mantine 的样式](../../../../packages/styles/README.md#mantine-css)。

大多数尺寸由实例的 `fontSize` 推导而来，因此紧凑的消息和字号更大的文章可以使用相同的比例，无需维护多份样式表。但这并不意味着所有 CSS 长度都会缩放：默认圆角使用 `rem`，若干边框和行内内边距使用像素。本指南列出各变量的实际默认值、使用它们的元素，以及决定覆盖是否生效的层叠规则。

<span id="token-anchor---aimd-font-size-root"></span>

## 根字号：`--aimd-font-size-root`

间距、字号和标题变量都以 `--aimd-font-size-root` 为基准，渲染器根据 `fontSize` prop 以行内样式写入它，默认为 `0.9375rem`。共享比例使用 `calc(var(--aimd-font-size-root) * k)` 这样的公式，因此**修改 `fontSize` 会按比例缩放所有基于它的尺寸**。

```tsx
<AIMarkdown content={c} fontSize="0.875rem" /> // 约 14px——基于根变量的尺寸随之缩小
<AIMarkdown content={c} fontSize="1.125rem" /> // 约 18px——基于根变量的尺寸随之放大
```

```vue
<AIMarkdown :content="c" font-size="0.875rem" />
<AIMarkdown :content="c" :font-size="18" color-scheme="dark" />
```

这个 prop 只影响当前实例，页面上其他回答的字号不变。只有需要非等比调整时，才要单独覆盖变量，例如收紧间距但保持字号，或只放大 H1。

---

<span id="match-the-element-that-owns-a-token"></span>

## 找到声明变量的元素

变量声明在每个主题根元素上，包括排版外壳，以及其中每个富组件的根元素。用变量所属的属性作选择器，这些根元素就都会使用你的值：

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

| 变量             | 属性                     | 默认值的适用范围                          |
| ---------------- | ------------------------ | ----------------------------------------- |
| 尺寸、间距和字体 | `data-aimd-variant`      | 所有变体                                  |
| 颜色             | `data-aimd-color-scheme` | 所有配色都以浅色为底，`dark` 替换整套颜色 |

另外两种选择器看似可行，其实覆盖不全：

- 写在 `:root` 或外层容器上的值只能靠继承传递，而每个主题根元素都声明了自己的值，会将其取代。
- 写在 `.aimd-typography-root` 上的值能作用于正文，但到不了其中的 `MarkdownTable` 或 `MarkdownCodeBlock`，因为它们的根元素会重新声明这些变量。

默认值使用权重为零的 `:where()`，因此无论导入顺序如何，属性选择器都能覆盖它。层叠层是例外：包内规则不在任何层中，优先于写在 `@layer` 里的覆盖规则。请把覆盖规则写在层外，或者把包的样式表导入到更靠前的层。

---

<span id="complete-token-reference"></span>

## 变量参考

下列默认值声明在 [`tokens.css`](../../../../packages/styles/tokens.css) 中。用什么选择器覆盖，见[找到声明变量的元素](#match-the-element-that-owns-a-token)。

<span id="间距阶梯spacing-scale"></span>
<span id="spacing-scale"></span>

### 间距

| 变量名称            | 默认计算公式                               | 使用此变量的元素                                    |
| :------------------ | :----------------------------------------- | :-------------------------------------------------- |
| `--aimd-spacing-xs` | `calc(var(--aimd-font-size-root) * 0.625)` | 标题/图片外边距、代码块内边距、表格单元格垂直内边距 |
| `--aimd-spacing-sm` | `calc(var(--aimd-font-size-root) * 0.75)`  | 表格单元格水平内边距                                |
| `--aimd-spacing-md` | `calc(var(--aimd-font-size-root) * 1)`     | `<hr>`、`<pre>`、列表、表格、引用块等块级元素外边距 |
| `--aimd-spacing-lg` | `calc(var(--aimd-font-size-root) * 1.25)`  | 段落下边距、引用块水平内边距                        |
| `--aimd-spacing-xl` | `calc(var(--aimd-font-size-root) * 1.5)`   | 标题上外边距、列表缩进                              |

<span id="字号阶梯行内字号"></span>
<span id="font-sizes-inline-scale"></span>

### 字号

| 变量名称              | 默认计算公式                               | 使用此变量的元素                     |
| :-------------------- | :----------------------------------------- | :----------------------------------- |
| `--aimd-font-size-xs` | `calc(var(--aimd-font-size-root) * 0.75)`  | 行内代码与代码块、键盘按键标签       |
| `--aimd-font-size-sm` | `calc(var(--aimd-font-size-root) * 0.875)` | 表格标题、表头与单元格               |
| `--aimd-font-size-md` | `var(--aimd-font-size-root)`               | 备选字号变量；默认无内置元素直接使用 |
| `--aimd-font-size-lg` | `calc(var(--aimd-font-size-root) * 1.125)` | 引用块文本                           |
| `--aimd-font-size-xl` | `calc(var(--aimd-font-size-root) * 1.25)`  | 备选字号变量；默认无内置元素直接使用 |

正文字号来自 `fontSize` prop：默认排版外壳把它设为根元素的 `font-size`。要调整正文字号，请修改 `fontSize`，所有锚定在根字号上的变量会随之缩放。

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

| 变量名称                    | 默认取值 | 使用此变量的元素                                                                                  |
| :-------------------------- | :------- | :------------------------------------------------------------------------------------------------ |
| `--aimd-font-weight-strong` | `700`    | 所有标题（通过 `--aimd-h*-font-weight` 间接引用）、`<th>` 表头——`<strong>` 则保留浏览器的默认粗体 |

调低到 `500` 或 `600` 可以让视觉层级更轻。这一个变量通常是影响最大的覆盖项。

<span id="katex-数学公式"></span>
<span id="katex"></span>

### KaTeX 公式

| 变量名称                 | 默认取值                     | 设计用途与行为                                                                                                             |
| :----------------------- | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| `--aimd-katex-font-size` | `var(--aimd-font-size-root)` | 数学公式字号——无论父元素是引用块还是各级标题，均始终锁定为组件根基准字号。若希望随父容器字号相对缩放，可显式设置为 `1em`。 |

<span id="其它杂项样式"></span>
<span id="misc"></span>

### 其他

| 变量名称                       | 默认取值                    | 使用此变量的元素                           |
| :----------------------------- | :-------------------------- | :----------------------------------------- |
| `--aimd-line-height`           | `1.55`                      | 正文行高；`code` 和 `kbd` 继承父元素的行高 |
| `--aimd-radius-sm`             | `0.25rem`                   | 代码块、键盘按键与引用块的圆角弧度         |
| `--aimd-font-family-monospace` | 系统等宽字体栈              | `<code>`、`<pre>`                          |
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

浅色的 `--aimd-color-text` 是 `initial`，因此排版规则 `color: var(--aimd-color-text, inherit)` 会沿用宿主的文字颜色。深色渲染器中如果有一张白底黑字的卡片，卡片里的浅色渲染器正文就是黑色。代码、高亮、引用块和面板的文字颜色都与各自的背景配对，所以在深色页面上，浅色行内代码的文字仍是 `#1f2328`。

<span id="深色模式色彩dark"></span>
<span id="colors-dark"></span>
<span id="dark-and-custom-schemes"></span>

### 深色与自定义配色

深色方案会替换全部颜色。自定义配色以浅色的值为底：在 `[data-aimd-color-scheme='sepia']` 或你的配色对应的选择器上，只覆盖不同的颜色即可。浅色的正文颜色跟随宿主，所以自带背景的配色还要设置 `--aimd-color-text`。每个带配色属性的根元素都会声明完整的一套，嵌套在另一个渲染器里的渲染器不会拿到外层的颜色变量；除非设置了 `--aimd-color-text`，它的正文仍然继承周围的文字颜色。语法高亮器、图表引擎和自定义代码渲染器只在配色名恰好是 `dark` 时收到 `dark`，其他任何名字都收到 `light`；使用它们的深色设计应保持 `colorScheme="dark"`，并用变体或外层选择器限定自己的覆盖。

```css
[data-aimd-color-scheme='dark'] {
  --aimd-color-text: #c9d1d9;
  --aimd-color-anchor: #58a6ff;
  /* … */
}
```

---

<span id="常见定制实践方案"></span>
<span id="common-recipes"></span>

## 常用配方

<span id="宽松舒朗的长文阅读排版"></span>
<span id="roomier-reading-layout"></span>

### 宽松的长文排版

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

<span id="紧凑型聊天界面布局压缩垂直空间"></span>
<span id="compact-chat-layout-less-vertical-space"></span>

### 紧凑的聊天布局（减少纵向空间）

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

<span id="强化标题字重弱化正文粗体"></span>
<span id="heavier-headings-lighter-body-strong"></span>

<span id="heavier-h1-lighter-other-headings"></span>
<span id="加重标题减轻其他粗体"></span>

### 加重一级标题，减轻其余标题

```css
[data-aimd-variant='default'] {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* 不会覆盖上面按级别设置的标题字重 */
}
```

各级标题的字重默认取自 `--aimd-font-weight-strong`，因此只覆盖它会同时影响所有标题。要控制某一级标题，请覆盖对应的 `--aimd-h{N}-font-weight`。

<span id="品牌强调色链接样式"></span>
<span id="brand-accent-link-color"></span>

### 品牌色链接

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

<span id="为标题指定独立字体系列"></span>
<span id="different-font-for-headings"></span>

### 标题使用另一种字体

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

<span id="限定作用域于单一组件实例"></span>
<span id="scope-to-a-single-component-instance"></span>

### 只作用于一个实例

上面的选择器会影响页面上的所有实例。要只改一个回答而不影响相邻的回答，给它起一个自己的变体名：

```tsx
<AIMarkdown content={summary} variant="summary" />
<AIMarkdown content={details} />
```

```vue
<AIMarkdown :content="summary" variant="summary" />
<AIMarkdown :content="details" />
```

```css
[data-aimd-variant='summary'] {
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 0.75);
}
```

新的变体名从共享默认值开始，不会带上你对 `default` 的覆盖。如果想改页面某个区域里的所有实例，可以加上父级类名，这样变体和它的其他覆盖都会保留：

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

---

<span id="接口稳定性契约"></span>
<span id="stability-contract"></span>

## 稳定性约定

| 项目                                    | 次版本升级时的稳定性           |
| :-------------------------------------- | :----------------------------- |
| 变量**名称**（如 `--aimd-spacing-md`）  | 稳定。移除或更名需要升级主版本 |
| 变量**职责**（变量作用于哪个 CSS 属性） | 稳定                           |
| 默认**取值**（系数、颜色）              | 可能随视觉设计调整而变化       |

如果应用依赖某个具体的计算值，**请显式覆盖该变量**，不要依赖默认值。覆盖之后，默认值再变化也不会影响它。

```css
/* ⚠️ 依赖默认值——次版本升级时可能变化。 */
.my-app h1 {
  /* 假定默认的 --aimd-h1-font-size 为 2.125rem */
}

/* ✅ 显式锁定——不受默认值变化影响。 */
[data-aimd-variant='default'] {
  --aimd-h1-font-size: 2rem;
}
```

---

<span id="构建产物文件分布"></span>
<span id="where-these-tokens-live-in-the-build"></span>

## 变量在哪个样式表中

`@ai-markdown/styles/markdown.css` 包含这些变量和默认排版，各富组件样式表也会导入自己需要的变量。如果只想加载变量，或者搭配自己的元素规则，见[各入口包含什么](../../../../packages/styles/README.md#css-entries)。

---

<span id="避坑指南"></span>
<span id="footguns"></span>

## 常见错误

<span id="overriding---aimd-font-size-root-directly"></span>

### 在 CSS 中直接覆盖 `--aimd-font-size-root`

`--aimd-font-size-root` 是**渲染器根据 `fontSize` prop 以行内样式设置的**，排版外壳和每个富组件根元素上都有。样式表中的声明除非使用 `!important`，否则敌不过这条行内样式。请通过 `fontSize` prop 进行配置：

```tsx
// ✅ 正确：使用 prop，根变量会自动设置。
<AIMarkdown content={c} fontSize="1rem" />

// ⚠️ 会被渲染器设置的行内样式覆盖。
// [data-aimd-variant="default"] { --aimd-font-size-root: 1rem; }
```

<span id="避免与下游-css-reset-产生特异性冲突"></span>
<span id="specificity-wars-with-downstream-resets"></span>

### 与应用的 CSS 重置冲突

提高选择器权重之前，先在浏览器开发者工具中查看实际生效的声明。层叠层、`!important`、选择器权重和源码顺序是不同的因素；在同一层中，后出现的规则不一定能胜过权重更高的规则。

默认的元素规则使用 `.aimd-typography-root :where(h1)` 这样的选择器。`:where(...)` 部分权重为零，根类名仍计一个类的权重。单独的 `h1` 选择器权重更低，带应用作用域的选择器则可以覆盖它：

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.8);
}

/* 只有变量无法表达所需改动时，才覆盖元素样式。 */
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

<span id="a-predictable-override-workflow"></span>

## 样式覆盖步骤

1. 先导入 `@ai-markdown/styles/markdown.css`，再导入应用自己的样式表。
2. 通过组件 prop 传入有效的绝对字号值（`15`、`'15px'` 或 `'0.9375rem'`）。数值零保持为零；空字符串使用内置默认值。
3. 在应用自己的作用域下覆盖变量，不要重复编写元素规则。
4. 检查标题、表格单元格、行内代码和引用块中 KaTeX 公式的计算样式。
5. 检查两套配色，并在相反配色的宿主中验证嵌套渲染器。

根字号通过行内样式设置。React 自定义排版组件应将 `style` 传给根元素。Vue 单根组件自动透传行内样式，多根组件可将 `$attrs` 绑定到选定的根元素。参阅[自定义排版](custom-typography.md)。

维护中的源文件是定义变量的 [`tokens.css`](../../../../packages/styles/tokens.css)，以及使用这些变量的元素规则 [`typography.css`](../../../../packages/styles/typography.css)。各变量表描述的是 `tokens.css` 当前的默认值；并不保证每个生成的组件或调用方提供的组件都会使用每一个变量。
