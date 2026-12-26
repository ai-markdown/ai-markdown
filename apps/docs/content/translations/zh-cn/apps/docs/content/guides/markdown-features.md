# Markdown 语法与公式

React、Vue 和 Mantine 组件使用同一个解析器，支持的语法完全相同。

- **GitHub Flavored Markdown**：表格、任务列表、删除线、自动链接和脚注。
- **公式**：KaTeX 数学公式和化学方程式。
- **可选插件**：文本高亮、定义列表、移除注释、标点美化和中英文间距。
- **HTML**：经过[清洗](url-sanitization.md)后渲染。

本页的语法默认全部开启。`enginePlugins` 只控制五个[可选插件](#optional-plugins)。

<span id="built-in-syntax-and-normalization"></span>
<span id="内置语法与规范化"></span>

## GitHub Flavored Markdown

<span id="tables"></span>

### 表格

```markdown
| Route | Minutes |
| :---- | ------: |
| A     |      15 |
| B     |      24 |
```

渲染结果：

| Route | Minutes |
| :---- | ------: |
| A     |      15 |
| B     |      24 |

第二行的冒号决定该列左对齐、居中或右对齐。复制和下载 CSV 的按钮见[表格](tables.md)。

<span id="task-lists"></span>

### 任务列表

```markdown
- [x] Install
- [ ] Deploy
```

渲染结果：

- [x] Install
- [ ] Deploy

复选框处于禁用状态。需要可以勾选时，见[可交互的任务列表](custom-components.md#interactive-task-lists)。

<span id="strikethrough"></span>

### 删除线

```markdown
~~old price~~
```

渲染结果：~~old price~~

<span id="autolinks"></span>

### 自动链接

```markdown
https://example.com, www.example.com and me@example.com
```

以 `http://`、`https://` 或 `www.` 开头的网址和邮箱地址会变为链接。网址在中日韩[标点](cjk-typography.md#url-boundaries)之前结束。

<span id="footnotes"></span>

### 脚注

```markdown
Rain today.[^1]

[^1]: Weather station.
```

引用处显示带编号的链接，注释列在内容末尾。在多个组件之间共享脚注，见[分段渲染](documents-and-references.md)。

<span id="line-breaks"></span>

## 换行

段落内的换行会保留：

```markdown
Line one
Line two
```

渲染结果：

Line one<br>Line two

许多 Markdown 渲染器会把这两行合并成一行。

## Emoji

```markdown
:tada: Released
```

渲染结果：🎉 Released

## HTML

```markdown
Press <kbd>Ctrl</kbd> + <kbd>C</kbd>. H<sub>2</sub>O, <ruby>漢<rt>kan</rt></ruby>字
```

渲染结果：Press <kbd>Ctrl</kbd> + <kbd>C</kbd>. H<sub>2</sub>O, <ruby>漢<rt>kan</rt></ruby>字

脚本、事件处理属性、内联样式和 `<iframe>` 会被移除。参见[链接与 HTML 安全](url-sanitization.md)。

<span id="code"></span>
<span id="code-blocks-and-diagrams"></span>
<span id="代码块与图表"></span>

## 代码

代码围栏只显示文字，不会执行。不做其他设置时没有颜色。

| 功能                            | 页面                     | Mantine 自带 |
| ------------------------------- | ------------------------ | ------------ |
| 代码高亮、复制按钮、格式化 JSON | [代码块](code-blocks.md) | 是           |
| Mermaid 图表                    | [图表](diagrams.md)      | 是           |

<span id="math"></span>
<span id="math-and-incomplete-input"></span>
<span id="数学与不完整的输入"></span>

## 数学公式

安装 `katex` 并导入它的样式表：

```ts
import 'katex/dist/katex.min.css';
```

<span id="inline-and-display-formulas"></span>
<span id="write-inline-and-display-formulas"></span>
<span id="书写行内和块级公式"></span>

### 行内公式与块级公式

```markdown
The mass is $m$ and the energy is \(E\):

$$
E = mc^2
$$
```

渲染结果：

The mass is <math><mi>m</mi></math> and the energy is <math><mi>E</mi></math>:

<math display="block"><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></math>

- **行内公式**：`$x$` 或 `\(x\)`。
- **块级公式**：两端都用 `$$`，或用 `\[` 开头、`\]` 结尾。起止符各占一行。也可以用标记为 `math` 的代码围栏。
- **金额**：`It costs $5 and $10` 保持为普通文字。
- **JavaScript 字符串**：写 `\\frac` 或使用 `String.raw`，因为单个反斜杠会被 JavaScript 处理掉。

<span id="chemistry"></span>

### 化学方程式

内置 mhchem 扩展：

```markdown
$\ce{2H2 + O2 -> 2H2O}$ releases $\pu{285.8 kJ//mol}$.
```

文字或化学式参数中可以嵌套公式，例如 `$\text{if $x > 0$}$` 和 `$\ce{Fe_{$x$}O}$`，参数需要写在同一行。3.13.2 及更早的版本会对这两种写法报错。

<span id="streaming-preview"></span>
<span id="keep-one-renderer-for-incomplete-input"></span>
<span id="what-appears-before-a-formula-closes"></span>
<span id="用同一个渲染器处理未完成的输入"></span>
<span id="公式闭合前会显示什么"></span>

### 流式预览

把 `streaming` 设为 `true`，将目前收到的全文传给同一个组件。组件挂载后，收到足够的内容就会预览未完成的公式。

`streaming` 变为 `false` 时，未闭合的行内 `$` 公式恢复为文字。顶层公式如果以独占一行的 `$$` 开头，未闭合时就不再显示。`math` 围栏、列表和引用块的处理见[不完整的 Markdown](incomplete-markdown.md#formulas)。

<span id="turn-math-off"></span>
<span id="关闭公式处理"></span>

### 关闭公式

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} math={false} />
```

**Vue**

```vue
<AIMarkdown :content="content" :math="false" />
```

**React + Mantine**

```tsx
<MantineAIMarkdown content={content} math={false} />
```

<!-- /framework-tabs -->

关闭后，美元符号原样显示，`math` 围栏成为普通代码块。Markdown 转义规则仍然生效，因此 `\(x\)` 显示为 `(x)`。

<span id="formula-normalization"></span>
<span id="公式规范化细节"></span>

### 公式规范化

解析之前，公式会改写为统一的形式，例如 `$x$` 改写为 `$$x$$`：

- **分隔符**：`$$x$$` 和 `\[x\]` 的起止符在同一行，即使整行只有公式，也会渲染为行内公式。
- **保护区域**：代码、HTML 标签，以及 `<code>`、`<pre>`、`<kbd>`、`<samp>`、`<math>` 和 `<svg>` 中的内容。这类标签没有闭合时，后面的内容全部受保护。在文字中提到它们时，请写成行内代码。
- **货币符号**：同一行内没有配对的单个 `$` 保留为文字，例如 `US$ per unit`。
- **表格**：公式中的 `|` 不会拆分单元格。
- **未闭合的 `$$`**：在顶层用独占一行的 `$$` 开始公式时，解析器会跳过该块，直到收到结尾的 `$$`。普通文本中，行中间的 `$$` 只能在同一段落内配对。
- **位置不当的结束符**：公式最后一行末尾的 `$$`，或缩进过多的 `$$` 会得到修正。引用块、深层缩进的列表、与列表标记同行开始的公式，以及后面还有文字的 `$$` 不在修正范围内。
- **标点**：结尾 `$$` 或 `\]` 之后的句点留在公式之外。
- **首行内容**：开头 `$$` 之后的 TeX 属于公式，例如 `$$\frac{a}{b}`。普通单词则是元数据。

为保证流式输出稳定，块级公式的起止分隔符请各占一行。在引用块和列表中，两行都要保留前缀。

规范化先于你的函数执行。参见[执行顺序](content-preprocessors.md#execution-order)。

<span id="optional-plugins"></span>
<span id="selectable-engine-plugins"></span>
<span id="可选引擎插件"></span>

## 可选插件

| 插件             | 源码                                | 渲染结果               |
| ---------------- | ----------------------------------- | ---------------------- |
| `highlight`      | `==key point==`                     | <mark>key point</mark> |
| `definitionList` | `Token`，下一行 `: A unit of text.` | 术语及其定义           |
| `removeComments` | `<!-- hidden -->`                   | 无                     |
| `smartypants`    | `It's "fine" -- ok...`              | It’s “fine” — ok…      |
| `pangu`          | `用React19重构`                     | 用 React19 重构        |

<span id="select-plugins"></span>

### 选择插件

`enginePlugins` 会替换默认列表。过滤列表可以关闭其中一个：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import { defaultEnginePlugins, smartypants } from '@ai-markdown/react/plugins';

const plugins = defaultEnginePlugins.filter((plugin) => plugin !== smartypants);

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} enginePlugins={plugins} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { defaultEnginePlugins, smartypants } from '@ai-markdown/vue/plugins';

defineProps<{ content: string }>();
const plugins = defaultEnginePlugins.filter((plugin) => plugin !== smartypants);
</script>

<template>
  <AIMarkdown :content="content" :engine-plugins="plugins" />
</template>
```

**React + Mantine**

```tsx
import { defaultEnginePlugins, smartypants } from '@ai-markdown/react/plugins';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const plugins = defaultEnginePlugins.filter((plugin) => plugin !== smartypants);

export function Answer({ content }: { content: string }) {
  return <MantineAIMarkdown content={content} enginePlugins={plugins} />;
}
```

<!-- /framework-tabs -->

- 空数组只关闭这五个插件，其他语法和清洗保持开启。
- 只接受这五个插件，不能传入其他 remark 或 rehype 插件。
- 数组的顺序没有影响。

<span id="definition-lists"></span>

### 定义列表

```markdown
Token
: A unit of text.
```

渲染结果：

<dl><dt>Token</dt><dd>A unit of text.</dd></dl>

<span id="highlighted-text-code-and-formulas"></span>
<span id="marks-code-and-formulas-side-by-side"></span>
<span id="标记代码高亮与公式的区别"></span>
<span id="对照标记代码和公式"></span>

## 文本高亮、代码高亮与公式的区别

“高亮”指两种功能，分别控制：

| 源码            | 由什么控制                            |
| --------------- | ------------------------------------- |
| `==key point==` | `highlight` 插件                      |
| 代码块中的颜色  | [高亮器](code-blocks.md#highlighters) |
| `$x^2$`         | `math` prop                           |

<span id="related-pages"></span>
<span id="safety-and-references"></span>
<span id="output-policy-and-references"></span>
<span id="输出策略与引用"></span>
<span id="安全与引用"></span>

## 相关文档

- [链接与 HTML 安全](url-sanitization.md)：允许的 HTML 和 URL。
- [分段渲染](documents-and-references.md)：在组件之间共享脚注和链接定义。
- [内容预处理](content-preprocessors.md)：在解析之前改写文本。
