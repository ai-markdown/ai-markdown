# CSS 设计 Token

React 和 Vue 的默认排版及富组件共用 `@ai-markdown/styles/tokens.css`。各富组件样式表自行导入这些变量。Mantine 提供自己的排版。

用共享变量调整间距、文字字号、标题层级、配色和数学公式字号。默认排版的元素规则作用于 `.aimd-typography-root` 的所有后代元素，富组件内部的元素也不例外；各富组件样式表在自己的根元素上覆盖所需的规则。

大多数尺寸由实例的 `fontSize` 推导而来，因此紧凑的消息和字号更大的文章可以使用相同的比例，无需维护多份样式表。但这并不意味着所有 CSS 长度都会缩放：默认圆角使用 `rem`，若干边框和行内内边距使用像素。本指南列出各变量的实际默认值、使用它们的元素，以及决定覆盖是否生效的层叠规则。

<span id="token-anchor---aimd-font-size-root"></span>

## 根字号：`--aimd-font-size-root`

所有间距、字号以及标题变量均严格锚定于 `--aimd-font-size-root`，该变量由渲染器根据组件的 `fontSize` prop 自动注入。共享尺寸阶梯使用 `calc(var(--aimd-font-size-root) * k)` 公式——这意味着**更改 `fontSize` 会按比例联动缩放所有基于根变量计算的尺寸**。

```tsx
<AIMarkdown content={c} fontSize="0.875rem" /> // 约 14px——基于根变量的尺寸随之缩小
<AIMarkdown content={c} fontSize="1.125rem" /> // 约 18px——基于根变量的尺寸随之放大
```

```vue
<AIMarkdown :content="c" font-size="0.875rem" />
<AIMarkdown :content="c" :font-size="18" color-scheme="dark" />
```

你仅在需要进行非等比调整时才需要显式覆盖具体单个变量（例如：希望间距更紧凑但字号保持不变、或者加大 H1 字号但正文保持原样等）。

---

<span id="complete-token-reference"></span>

## 变量参考

尺寸和字体使用 `:where([data-aimd-variant])`，颜色使用 `:where([data-aimd-color-scheme])`（任何配色名都得到浅色这一套）和 `:where([data-aimd-color-scheme="dark"])`（整套替换）。这些选择器权重为零。用属性选择器直接匹配排版或富组件根元素即可覆盖。共享尺寸规则将 `--aimd-font-size-root` 设为 `0.9375rem`，两个适配器都在每个根元素上以行内样式设置解析后的 `fontSize`。每个变体都使用共享的尺寸、间距和排版变量。在 `[data-aimd-variant='compact']` 或其他变体对应的选择器中，只需覆盖要调整的值。

```css
[data-aimd-variant='compact'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.2);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 2.5);
  --aimd-font-weight-strong: 600;
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #ff6b6b;
}
```

<span id="spacing-scale"></span>

### 间距阶梯（Spacing scale）

| 变量名称            | 默认计算公式                               | 使用此变量的元素                                    |
| :------------------ | :----------------------------------------- | :-------------------------------------------------- |
| `--aimd-spacing-xs` | `calc(var(--aimd-font-size-root) * 0.625)` | 标题/图片外边距、代码块内边距、表格单元格垂直内边距 |
| `--aimd-spacing-sm` | `calc(var(--aimd-font-size-root) * 0.75)`  | 表格单元格水平内边距                                |
| `--aimd-spacing-md` | `calc(var(--aimd-font-size-root) * 1)`     | `<hr>`、`<pre>`、列表、表格、引用块等块级元素外边距 |
| `--aimd-spacing-lg` | `calc(var(--aimd-font-size-root) * 1.25)`  | 段落下边距、引用块水平内边距                        |
| `--aimd-spacing-xl` | `calc(var(--aimd-font-size-root) * 1.5)`   | 标题上外边距、列表缩进                              |

<span id="font-sizes-inline-scale"></span>

### 字号阶梯（行内字号）

| 变量名称              | 默认计算公式                               | 使用此变量的元素                     |
| :-------------------- | :----------------------------------------- | :----------------------------------- |
| `--aimd-font-size-xs` | `calc(var(--aimd-font-size-root) * 0.75)`  | 行内代码与代码块、键盘按键标签       |
| `--aimd-font-size-sm` | `calc(var(--aimd-font-size-root) * 0.875)` | 表格标题、表头与单元格               |
| `--aimd-font-size-md` | `var(--aimd-font-size-root)`               | 备选字号变量；默认无内置元素直接使用 |
| `--aimd-font-size-lg` | `calc(var(--aimd-font-size-root) * 1.125)` | 引用块文本                           |
| `--aimd-font-size-xl` | `calc(var(--aimd-font-size-root) * 1.25)`  | 备选字号变量；默认无内置元素直接使用 |

正文字号来自 `fontSize` prop：默认排版外壳把它设为根元素的 `font-size`。要调整正文字号，请修改 `fontSize`，所有锚定在根字号上的变量会随之缩放。

<span id="heading-sizes"></span>

### 标题字号阶梯

| 变量名称              | 默认计算公式                               |
| :-------------------- | :----------------------------------------- |
| `--aimd-h1-font-size` | `calc(var(--aimd-font-size-root) * 2.125)` |
| `--aimd-h2-font-size` | `calc(var(--aimd-font-size-root) * 1.625)` |
| `--aimd-h3-font-size` | `calc(var(--aimd-font-size-root) * 1.375)` |
| `--aimd-h4-font-size` | `calc(var(--aimd-font-size-root) * 1.125)` |
| `--aimd-h5-font-size` | `var(--aimd-font-size-root)`               |
| `--aimd-h6-font-size` | `calc(var(--aimd-font-size-root) * 0.875)` |

乘数系数（`2.125`、`1.625` 等）对齐了 Mantine 的标题尺寸比例。如需进行非均匀微调，可针对特定标题级别单独覆盖。

<span id="heading-metadata"></span>

### 标题排版元数据

| 变量名称                     | 默认取值                         | 说明                             |
| :--------------------------- | :------------------------------- | :------------------------------- |
| `--aimd-h{1..6}-line-height` | `1.3, 1.35, 1.4, 1.45, 1.5, 1.5` | 无单位数值，按 h1 至 h6 顺序排列 |
| `--aimd-h{1..6}-font-weight` | `var(--aimd-font-weight-strong)` | 默认所有标题级别均共享此粗细     |

<span id="shared-weight"></span>

### 共享字重权重

| 变量名称                    | 默认取值 | 使用此变量的元素                                                                                  |
| :-------------------------- | :------- | :------------------------------------------------------------------------------------------------ |
| `--aimd-font-weight-strong` | `700`    | 所有标题（通过 `--aimd-h*-font-weight` 间接引用）、`<th>` 表头——`<strong>` 则保留浏览器的默认粗体 |

调低到 `500` 或 `600` 可以让视觉层级更轻。这一个变量通常是影响最大的覆盖项。

<span id="katex"></span>

### KaTeX 数学公式

| 变量名称                 | 默认取值                     | 设计用途与行为                                                                                                             |
| :----------------------- | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| `--aimd-katex-font-size` | `var(--aimd-font-size-root)` | 数学公式字号——无论父元素是引用块还是各级标题，均始终锁定为组件根基准字号。若希望随父容器字号相对缩放，可显式设置为 `1em`。 |

<span id="misc"></span>

### 其它杂项样式

| 变量名称                       | 默认取值                    | 使用此变量的元素                           |
| :----------------------------- | :-------------------------- | :----------------------------------------- |
| `--aimd-line-height`           | `1.55`                      | 正文行高；`code` 和 `kbd` 继承父元素的行高 |
| `--aimd-radius-sm`             | `0.25rem`                   | 代码块、键盘按键与引用块的圆角弧度         |
| `--aimd-font-family-monospace` | 系统等宽字体栈              | `<code>`、`<pre>`                          |
| `--aimd-font-family-headings`  | `initial`（使用继承的字体） | 所有标题（覆盖此项可使标题字体区别于正文） |

<span id="colors-light"></span>

### 浅色模式色彩（Light）

声明在每个带 `[data-aimd-color-scheme]` 的根元素上，与配色名无关：

| 变量名称                       | 视觉角色                |
| :----------------------------- | :---------------------- |
| `--aimd-color-text`            | 正文主文本颜色          |
| `--aimd-color-dimmed`          | 辅助说明、次级文本颜色  |
| `--aimd-color-anchor`          | 链接锚点颜色            |
| `--aimd-color-border`          | 表格、键盘和面板边框    |
| `--aimd-color-code-bg`         | 行内代码背景色          |
| `--aimd-color-code-text`       | 行内代码前景色          |
| `--aimd-color-blockquote-bg`   | 引用块背景色            |
| `--aimd-color-mark-bg`         | `<mark>` 高亮文本背景色 |
| `--aimd-color-mark-text`       | 标记文本前景色          |
| `--aimd-color-surface`         | 组件面板背景            |
| `--aimd-color-surface-text`    | 组件面板前景            |
| `--aimd-color-blockquote-text` | 引用块前景              |

<span id="colors-dark"></span>

### 深色模式色彩（Dark）

深色方案替换共享这一套里的每个颜色。自定义配色方案以浅色的值为底：在 `[data-aimd-color-scheme='sepia']` 或你的配色对应的选择器上，只覆盖不同的颜色即可。浅色这一套里正文颜色跟随宿主，所以自带底色的配色方案还要设置 `--aimd-color-text`。每个带配色属性的根元素都会声明完整的一套，嵌套在另一个渲染器里的渲染器不会拿到外层的颜色变量；除非设置了 `--aimd-color-text`，它的正文仍然继承周围的文字颜色。语法高亮器、图表引擎和自定义代码渲染器只在配色名恰好是 `dark` 时收到 `dark`，其他任何名字都收到 `light`；使用它们的深色设计应保持 `colorScheme="dark"`，并用变体或外层选择器限定自己的覆盖。

```css
[data-aimd-color-scheme='dark'] {
  --aimd-color-text: #c9d1d9;
  --aimd-color-anchor: #58a6ff;
  /* … */
}
```

---

<span id="common-recipes"></span>

## 常见定制实践方案

<span id="roomier-reading-layout"></span>

### 宽松舒朗的长文阅读排版

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

<span id="compact-chat-layout-less-vertical-space"></span>

### 紧凑型聊天界面布局（压缩垂直空间）

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

<span id="heavier-headings-lighter-body-strong"></span>

### 强化标题字重、弱化正文粗体

```css
[data-aimd-variant='default'] {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* 不会覆盖上面按级别设置的标题字重 */
}
```

各个级别的标题字重变量默认回退至 `--aimd-font-weight-strong`，因此单独覆盖 `--aimd-font-weight-strong` 会同时影响所有标题级别。如需精细控制某一级别的标题，请直接覆盖对应的 `--aimd-h{N}-font-weight`。

<span id="brand-accent-link-color"></span>

### 品牌强调色链接样式

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

<span id="different-font-for-headings"></span>

### 为标题指定独立字体系列

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

<span id="scope-to-a-single-component-instance"></span>

### 限定作用域于单一组件实例

上述选择器属于全局样式规则。如需将样式限定在特定局部范围，可通过增加父级容器类名来提升选择器特异性（specificity）：

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

父级包装器 `<div className="chat-message">` 既可以来自你自己的业务布局组件，也可以通过 [自定义 Typography 排版组件](custom-typography.md) 注入。

---

<span id="stability-contract"></span>

## 接口稳定性契约

| 规范层面                                | 次版本（Minor 版本）升级下的稳定性保证           |
| :-------------------------------------- | :----------------------------------------------- |
| 变量**名称**（如 `--aimd-spacing-md`）  | 稳定。移除或更名需要主版本（Major）升级          |
| 变量**职责**（变量注入的具体 CSS 属性） | 保证严格稳定                                     |
| 默认**取值**（乘数系数、基准色彩）      | 随着视觉设计规范的演进，在次版本更新中可能会调整 |

如果你的应用严格依赖某一特定的像素或绝对尺寸，**请显式覆盖该变量**，而不要隐式依赖默认值。显式覆盖能将该数值永久锁定为你的业务规范，不受未来官方默认值迭代的影响。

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

<span id="where-these-tokens-live-in-the-build"></span>

## 构建产物文件分布

CSS 自定义属性变量由 [`@ai-markdown/styles`](../../../../packages/styles/README.md) 提供，需要在框架包（`@ai-markdown/react` 或 `@ai-markdown/vue`）之外另行安装：

```text
@ai-markdown/styles/markdown.css           # 默认排版：tokens.css + typography.css + image-generating.css + cursor.css
@ai-markdown/styles/tokens.css             # 仅变量声明
@ai-markdown/styles/typography.css         # 读取这些变量的元素规则
@ai-markdown/styles/image-generating.css   # 图片生成中胶囊
@ai-markdown/styles/cursor.css             # 默认流式光标
```

可以整体导入默认排版，也可以用各部分自行组合：

```ts
import '@ai-markdown/styles/markdown.css';
// 或
import '@ai-markdown/styles/tokens.css';
import '@ai-markdown/styles/typography.css';
import '@ai-markdown/styles/image-generating.css';
import '@ai-markdown/styles/cursor.css';
```

自定义排版可以独立定义正文规则。内置富组件各自在根元素上选择变量，使用自定义排版时也能独立工作。

---

<span id="footguns"></span>

## 避坑指南

<span id="overriding---aimd-font-size-root-directly"></span>

### 在 CSS 中直接覆盖 `--aimd-font-size-root`

`--aimd-font-size-root` 是**渲染器根据 `fontSize` prop 以行内样式设置的**，排版外壳和每个富组件根元素上都有。样式表中的声明除非使用 `!important`，否则敌不过这条行内样式。请通过 `fontSize` prop 进行配置：

```tsx
// ✅ 正确：使用 prop，根变量会自动设置。
<AIMarkdown content={c} fontSize="1rem" />

// ⚠️ 会被渲染器设置的行内样式覆盖。
// [data-aimd-variant="default"] { --aimd-font-size-root: 1rem; }
```

<span id="specificity-wars-with-downstream-resets"></span>

### 避免与下游 CSS Reset 产生特异性冲突

在盲目提升选择器权重之前，请先在浏览器开发者工具中检查实际胜出的 CSS 声明。Cascade Layers（层叠层）、`!important`、选择器特异性权重以及源码书写顺序属于不同的层叠维度；在同一层级内，后出现的规则并不会自动击败权重更高的前置规则。

官方提供的元素样式规则采用了类似 `.aimd-typography-root :where(h1)` 的选择器结构。`:where(...)` 伪类本身具有零特异性（zero specificity）；根类名仍然贡献一个 class 的权重。一个纯粹的 `h1` 标签选择器权重低于它，而带有应用级作用域限定的选择器则能实现样式覆盖：

```css
.chat-message .aimd-typography-root {
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.8);
}

/* 只有 Token 无法表达所需改动时，才覆盖元素样式。 */
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

变量声明使用零权重的 `:where()`。在相同层叠层中，直接匹配根元素的属性选择器即可覆盖默认值。

<span id="default-color-values"></span>

## 默认颜色值

浅色（light）与深色（dark）模式声明了完全相同的属性变量集合。下表完整记录了当前版本的基准预设值，方便设计师在规划主题时直接对照比对，而无需逆向解析编译后的打包 CSS：

| 变量后缀（`--aimd-color-…`） | 浅色模式（Light） | 深色模式（Dark） |
| :--------------------------- | :---------------- | :--------------- |
| `text`                       | `initial`         | `#c9d1d9`        |
| `dimmed`                     | `#626b73`         | `#8b949e`        |
| `anchor`                     | `#1971c2`         | `#58a6ff`        |
| `border`                     | `#dee2e6`         | `#30363d`        |
| `code-bg`                    | `#f1f3f5`         | `#161b22`        |
| `code-text`                  | `#1f2328`         | `#c9d1d9`        |
| `blockquote-bg`              | `#f8f9fa`         | `#161b22`        |
| `mark-bg`                    | `#fff3bf`         | `#bb800926`      |
| `mark-text`                  | `#1f2328`         | `#f0f6fc`        |
| `surface`                    | `#f6f8fa`         | `#161b22`        |
| `surface-text`               | `#1f2328`         | `#c9d1d9`        |
| `blockquote-text`            | `#1f2328`         | `#c9d1d9`        |

浅色根元素用 `initial` 重置正文颜色变量。排版规则 `color: var(--aimd-color-text, inherit)` 继承宿主的实际文字颜色，因此深色渲染器中白底黑字卡片里的浅色正文仍为黑色。代码、标记、引用块和面板各自使用与背景配对的前景色。在深色页面上，浅色行内代码仍使用 `#1f2328`。

<span id="a-predictable-override-workflow"></span>

## 样式覆盖步骤

1. 先行引入 `@ai-markdown/styles/markdown.css`，随后再引入你自己的应用样式表。
2. 通过组件 prop 传入有效的绝对字号值（`15`、`'15px'` 或 `'0.9375rem'`）。数值零保持为零；空字符串使用内置默认值。
3. 在具有应用级作用域的选择器下覆盖语义化变量，避免重复编写针对基础 HTML 元素的繁复规则。
4. 重点抽检各级标题、表格单元格、行内代码以及嵌套在引用块内的 KaTeX 数学公式的实际计算样式。
5. 检查两套配色，并在相反配色的宿主中验证嵌套渲染器。

根字号通过行内样式设置。React 自定义排版组件应将 `style` 传给根元素。Vue 单根组件自动透传行内样式，多根组件可将 `$attrs` 绑定到选定的根元素。参阅[自定义排版](custom-typography.md)。

维护中的源文件是定义变量的 [`tokens.css`](../../../../packages/styles/tokens.css)，以及使用这些变量的元素规则 [`typography.css`](../../../../packages/styles/typography.css)。各变量表描述的是 `tokens.css` 当前的默认值；并不保证每个生成的组件或调用方提供的组件都会使用每一个变量。
