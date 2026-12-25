# Markdown 语法支持

React 和 Vue 共享解析引擎，但组件、样式和图表集成各不相同；配置展示效果之前，请先选一份[框架快速开始](getting-started.md)。

<span id="built-in-syntax-and-normalization"></span>

## 内置语法与规范化

| 功能                  | 行为                                                       | 试一试                                                      |
| --------------------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| Markdown 块与行内格式 | 标题、段落、列表、引用、链接、图片、强调与代码             | `**bold**` → **bold**                                       |
| GFM                   | 表格、任务列表、删除线、自动链接和脚注                     | `- [x] done` → done 前有一个已勾选、不可操作的复选框        |
| 数学                  | 先做 LaTeX 规范化，再由 KaTeX 渲染；应用需要导入 KaTeX CSS | `$E=mc^2$` → 排版后的公式                                   |
| Emoji                 | `:smile:` 这样的短代码由 emoji 转换处理                    | `:smile:` → 😄                                              |
| 段内换行              | 源文本的换行变成硬换行；这与把软换行连成一行的渲染器不同   | 同一段的两行原文 → 以 `<br>` 分开的两行                     |
| 中日韩（CJK）分隔符   | 强调和删除线的解析能识别 CJK 文字；排版仍由框架或应用负责  | `前面**「重点」**后面` → 「重点」加粗                       |
| CJK 自动链接          | 裸 URL 在全角标点处结束；见 [CJK 排版](cjk-typography.md)  | `见 https://example.com，然后` → 链接在 `，` 之前结束       |
| 原始 HTML             | 经过带保护的 HTML 路径解析，清洗之后才交给框架渲染         | `<ruby>漢<rt>kan</rt></ruby>` → <ruby>漢<rt>kan</rt></ruby> |

`enginePlugins` 为空数组时，这些阶段仍然生效。这个 prop 选择的是下面的可选插件目录，不会关闭基础流水线或清洗。

<span id="selectable-engine-plugins"></span>

## 可选引擎插件

随包提供的五个插件默认全部开启。传入数组会替换启用的集合。无论数组里的顺序如何，引擎都按自己固定的顺序执行。

| 导出             | 用途                                                   | 原文                                  | 启用后的结果             |
| ---------------- | ------------------------------------------------------ | ------------------------------------- | ------------------------ |
| `highlight`      | `==marked text==` 语法；这是文本标记，不是代码语法高亮 | `==key point==`                       | `<mark>key point</mark>` |
| `definitionList` | 定义列表语法                                           | `Token`，下一行写 `: A unit of text.` | 含术语和定义的 `<dl>`    |
| `removeComments` | 通过注释剥离转换去除 HTML 注释                         | `<!-- hidden -->`                     | 不输出内容               |
| `smartypants`    | 排版引号和标点，并带一遍识别 CJK 的引号处理            | `It's "fine" -- ok...`                | It’s “fine” — ok…        |
| `pangu`          | CJK 与半角字符之间的间距                               | `用React19重构`                       | 用 React19 重构          |

从 `@ai-markdown/react/plugins` 或 `@ai-markdown/vue/plugins` 导入插件清单。使用 Vue 适配器 `3.10.0` 时，请参阅[不同版本的导入示例](framework-transition.md#vue-adapter-migration)。例如，用 `defaultEnginePlugins.filter((plugin) => plugin !== pangu)` 可以保留其余默认插件。配置变化之前请保持这个数组稳定。

这里只接受随包提供的目录对象。`enginePlugins` 不是任意 remark/rehype 插件的扩展入口。应用层支持的配置方式见 [React 插件参考](../reference/react.md#engine-plugins)和[内容预处理器](content-preprocessors.md)。

<span id="marks-code-and-formulas-side-by-side"></span>

## 对照标记、代码和公式

这三项常被笼统地叫作“高亮”或“预览”，开关却各不相同。在默认配置下渲染这段原文：

````markdown
The ==median== is $\frac{a+b}{2}$.

```js
const median = (a + b) / 2;
```
````

| 部分         | 默认输出                                                     | 如何调整                                                                                               |
| ------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `==median==` | `<mark>median</mark>`                                        | `highlight` 引擎插件                                                                                   |
| `js` 围栏    | 带 `language-js` 类名的纯代码文本，没有词法着色              | 注册带高亮器的[代码块组件](optional-components.md)，或使用 [Mantine](code-blocks.md?framework=mantine) |
| 公式         | 由 KaTeX 排版；`streaming` 开启时，可在闭合的 `$` 到达前显示 | `math` 选项，见[数学与不完整的输入](#math-and-incomplete-input)                                        |

去掉 `highlight` 不影响代码着色，添加代码高亮器也不影响 `==`。`mermaid` 围栏同样显示为代码文本，注册能绘制图表的组件后才会成图。

<span id="code-blocks-and-diagrams"></span>

## 代码块与图表

React 和 Vue 适配器渲染的是代码文本。围栏不会执行 JavaScript、编译 Vue 模板或求值 MDX。自定义渲染器是应用代码，行为由它们自己决定。

Mantine 为 React 添加代码高亮、JSON 显示格式化、复制控件和 Mermaid 图表。请完成它的 Provider 和 CSS 配置，并阅读[代码块与图表](code-blocks.md?framework=mantine)。不使用 Mantine 时，React 与 Vue 的可选[富组件](optional-components.md)提供带复制控件的代码块、可选的语法高亮和 Mermaid 图表。Mantine 只用于 React。

<span id="math-and-incomplete-input"></span>

## 数学与不完整的输入

默认开启公式渲染。请在应用中安装必需的对等依赖 `katex`，并引入 `import 'katex/dist/katex.min.css'`。缺少这份样式时，同一个公式可能出现两次，一次是 MathML，一次是没有样式的文本。

<span id="write-inline-and-display-formulas"></span>

### 书写行内和块级公式

行内公式可以写成 `$x_i$` 或 `\(x_i\)`。块级公式的起止符 `$$` 或 `\[` 和 `\]` 各占一行，也可使用标记为 `math` 的代码围栏。紧跟起始 `$$` 写的公式内容（如 `$$\frac{a}{b}` 后面还有其他行）仍属于公式；写在该位置的普通文字是元数据。

内置的 mhchem 支持化学反应式 `$\ce{2H2 + O2 -> 2H2O}$` 和物理单位 `$\pu{285.8 kJ//mol}$`。文本或化学命令的参数里还可以再写公式，例如 `$\text{if $x > 0$}$` 和 `$\ce{Fe_{$x$}O}$`；这样的参数请写在同一行内。3.13.2 及更早版本会把这两个例子显示为 KaTeX 错误。

在 JavaScript 字符串中，请写 `\\frac` 或使用 `String.raw`。`'$\frac{a}{b}$'` 里的单个反斜杠会先被 JavaScript 处理掉，渲染器收不到它。

<span id="what-appears-before-a-formula-closes"></span>

### 公式闭合前会显示什么

开启 `streaming`，将累积的完整原文交给同一组件。组件挂载后开始预览。

| 目前的 `content`        | `streaming` | 读者看到的内容                         |
| ----------------------- | ----------- | -------------------------------------- |
| `Mean: $\frac{a`        | `true`      | Mean: 和分子 a                         |
| `Mean: $\frac{a+b}{c`   | `true`      | Mean: 和排版后的分式，此时仅为视觉预览 |
| `Mean: $\frac{a+b}{c}$` | `true`      | 完整公式，并提供无障碍 MathML          |
| `Mean: $\frac{a+b}{c`   | `false`     | 回答已停止，显示原文 `$\frac{a+b}{c`   |

提前停止会恢复静态处理，结果取决于公式的写法。未闭合的行内公式恢复为原文。以独占一行的 `$$` 开始的块级公式会消失，前面的正文保留。未闭合的 `math` 围栏会按现有内容排版，TeX 不完整时显示 KaTeX 的错误输出。如果读者可能在公式中途停止回答，请保留原文供复制或重试。

`$5` 这样的金额和 `\fra` 这样还未输入完整的命令可能需要等待更多字符。平滑流组件会持续预览，直到展示完剩余内容。公式位于尚未闭合的粗体或斜体中时，[尾部修复](content-preprocessors.md#built-in-optional-streaming-tail-repair-createremendpreprocessor)可能使预览不显示。

<span id="turn-math-off"></span>

### 关闭公式处理

在 React 或 Vue 中用 `const plain = defineBehaviors({ math: false })` 配置开关。在 React 中展开 `{...plain}`，在 Vue 中使用 `v-bind="plain"`。Mantine 支持 `defineMantineBehaviors({ math: false })`。关闭后同时跳过公式规范化、解析、预览和排版，转义和强调仍遵循普通 Markdown 规则，`math` 围栏成为普通代码块。把 `enginePlugins` 设为 `[]` 不会影响公式开关。

**升级说明。** 如果应用曾为补偿旧版行为而在公式起始美元符之后把 `\ce` 或 `\pu` 的反斜杠写两次，请移除这层补偿，保留 JavaScript 字符串的正常转义。引擎在共享的每个 KaTeX 模块实例中注册一次 mhchem。若已有同名宏，请核对 `\ce`、`\pu` 和 `\tripledash` 的行为。关闭单个组件的公式处理不会注销宏或减小打包体积。独立的 `@ai-markdown/rehype-katex` 插件保留原有注册方式。

<span id="keep-one-renderer-for-incomplete-input"></span>

### 用同一个渲染器处理未完成的输入

不要随着网络数据到达，把公式、围栏或表格行拆给不同的渲染器。请累积源文本，交给同一个渲染器处理。可选的内容修复会改变显示的内容；请通过[内容预处理器](content-preprocessors.md)有意识地配置它。

<span id="output-policy-and-references"></span>

## 输出策略与引用

清洗和最终的 URL 转换是两个独立的阶段。自定义组件对自己的输出负责。放宽其中任何一项策略之前，请先阅读 [URL 与原始 HTML](url-sanitization.md)。

一篇逻辑上的文档分布在多个独立挂载的分段中时，请使用[文档协调](documents-and-references.md)。它共享定义和脚注编号，但不会跨渲染器边界拼接语法。
