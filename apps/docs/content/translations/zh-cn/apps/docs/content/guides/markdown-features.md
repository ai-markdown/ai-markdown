# Markdown 语法支持

React 和 Vue 共享解析引擎，但组件、样式和图表集成各不相同；配置展示效果之前，请先选一份[框架快速开始](getting-started.md)。

<span id="built-in-syntax-and-normalization"></span>

## 内置语法与规范化

| 功能                  | 行为                                                       |
| --------------------- | ---------------------------------------------------------- |
| Markdown 块与行内格式 | 标题、段落、列表、引用、链接、图片、强调与代码             |
| GFM                   | 表格、任务列表、删除线、自动链接和脚注                     |
| 数学                  | 先做 LaTeX 规范化，再由 KaTeX 渲染；应用需要导入 KaTeX CSS |
| Emoji                 | `:smile:` 这样的短代码由 emoji 转换处理                    |
| 段内换行              | 源文本的换行变成硬换行；这与把软换行连成一行的渲染器不同   |
| 中日韩（CJK）分隔符   | 强调和删除线的解析能识别 CJK 文字；排版仍由框架或应用负责  |
| CJK 自动链接          | 裸 URL 在全角标点处结束；见 [CJK 排版](cjk-typography.md)  |
| 原始 HTML             | 经过带保护的 HTML 路径解析，清洗之后才交给框架渲染         |

`enginePlugins` 为空数组时，这些阶段仍然生效。这个 prop 选择的是下面的可选插件目录，不会关闭基础流水线或清洗。

<span id="selectable-engine-plugins"></span>

## 可选引擎插件

随包提供的五个插件默认全部开启。传入数组会替换启用的集合。无论数组里的顺序如何，引擎都按自己固定的顺序执行。

| 导出             | 用途                                                   |
| ---------------- | ------------------------------------------------------ |
| `highlight`      | `==marked text==` 语法；这是文本标记，不是代码语法高亮 |
| `definitionList` | 定义列表语法                                           |
| `removeComments` | 通过注释剥离转换去除 HTML 注释                         |
| `smartypants`    | 排版引号和标点，并带一遍识别 CJK 的引号处理            |
| `pangu`          | CJK 与半角字符之间的间距                               |

从 `@ai-markdown/react/plugins` 或 `@ai-markdown/vue/plugins` 导入插件清单。使用 Vue 适配器 `3.10.0` 时，请参阅[不同版本的导入示例](framework-transition.md#vue-adapter-migration)。例如，用 `defaultEnginePlugins.filter((plugin) => plugin !== pangu)` 可以保留其余默认插件。配置变化之前请保持这个数组稳定。

这里只接受随包提供的目录对象。`enginePlugins` 不是任意 remark/rehype 插件的扩展入口。应用层支持的配置方式见 [React 插件参考](../reference/react.md#engine-plugins)和[内容预处理器](content-preprocessors.md)。

<span id="code-blocks-and-diagrams"></span>

## 代码块与图表

React 和 Vue 适配器渲染的是代码文本。围栏不会执行 JavaScript、编译 Vue 模板或求值 MDX。自定义渲染器是应用代码，行为由它们自己决定。

Mantine 为 React 添加代码高亮、JSON 显示格式化、复制控件和 Mermaid 图表。请完成它的 Provider 和 CSS 配置，并阅读[代码块与图表](mantine-code-blocks.md)。不使用 Mantine 时，React 与 Vue 的可选[富组件](rich-components.md)提供带复制控件的代码块、可选的语法高亮和 Mermaid 图表。Mantine 只用于 React。

<span id="math-and-incomplete-input"></span>

## 数学与不完整的输入

行内数学用 `$x^2$`，块级数学用 display 定界符。内置预处理器在解析之前规范化各种 LaTeX 写法，并区分常见的货币用法。这是一条语法策略，对含有歧义美元符号的文字不构成无限的保证。

不要随着网络数据到达，把公式、围栏或表格行拆给不同的渲染器。请累积源文本，交给同一个渲染器处理。可选的内容修复会改变显示的内容；请通过[内容预处理器](content-preprocessors.md)有意识地配置它。

<span id="output-policy-and-references"></span>

## 输出策略与引用

清洗和最终的 URL 转换是两个独立的阶段。自定义组件对自己的输出负责。放宽其中任何一项策略之前，请先阅读 [URL 与原始 HTML](url-sanitization.md)。

一篇逻辑上的文档分布在多个独立挂载的分段中时，请使用[文档协调](documents-and-references.md)。它共享定义和脚注编号，但不会跨渲染器边界拼接语法。
