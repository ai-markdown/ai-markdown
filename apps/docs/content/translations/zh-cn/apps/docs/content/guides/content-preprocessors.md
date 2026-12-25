# 解析前改写文本

有些来源会带上不属于 Markdown 的内容：开头的元信息、结尾的标记，或自己的链接写法。内容预处理器是一个函数，它接收完整文本，返回要解析的文本。

<span id="remove-a-header"></span>
<span id="strip-yaml-frontmatter"></span>
<span id="剥除-yaml-frontmatter"></span>

## 去掉文件头

下面的函数会去掉两行 `---` 之间的 YAML 文件头，例如 `title: Report`：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMDContentPreprocessor } from '@ai-markdown/react';

const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  if (!content.startsWith('---\n')) return content;
  const end = content.indexOf('\n---\n', 3);
  return end < 0 ? content : content.slice(end + 5);
};
const PREPROCESSORS = [stripFrontmatter];

export function Report({ text }: { text: string }) {
  return <AIMarkdown content={text} contentPreprocessors={PREPROCESSORS} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { type AIMDContentPreprocessor } from '@ai-markdown/vue';

defineProps<{ text: string }>();
const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  if (!content.startsWith('---\n')) return content;
  const end = content.indexOf('\n---\n', 3);
  return end < 0 ? content : content.slice(end + 5);
};
const PREPROCESSORS = [stripFrontmatter];
</script>

<template>
  <AIMarkdown :content="text" :content-preprocessors="PREPROCESSORS" />
</template>
```

**React + Mantine**

使用 React 的示例，把 `AIMarkdown` 换成 `MantineAIMarkdown`。

<!-- /framework-tabs -->

| 输入                             | 渲染结果                             |
| -------------------------------- | ------------------------------------ |
| `---⏎title: Report`              | 显示未完成的头部，即一条分隔线和文字 |
| `---⏎title: Report⏎---⏎`         | 头部完整并被移除，没有内容           |
| `---⏎title: Report⏎---⏎# Result` | 标题“Result”                         |

`⏎` 表示换行。没写完的文件头会短暂出现，因为函数还不知道结束行会不会到达。如果不能接受，请在传入 `content` 之前先留住文件头。换行符是 `\r\n` 时，两处判断都要加上它。

<span id="rules-for-your-function"></span>
<span id="keep-the-original-separate-from-the-parsed-text"></span>
<span id="reference-stability"></span>
<span id="footguns-1"></span>
<span id="避坑指南-1"></span>
<span id="mutating-shared-state-inside-a-preprocessor"></span>
<span id="preprocessor-that-depends-on-streaming-state"></span>
<span id="preprocessor-thats-expensive-on-long-inputs"></span>
<span id="verification-and-source-locations"></span>
<span id="区分原文与送去解析的文本"></span>
<span id="引用稳定性规范"></span>
<span id="避坑指南"></span>
<span id="在预处理器内部修改外部共享状态"></span>
<span id="预处理器逻辑依赖流式状态"></span>
<span id="在超长输入上运行高-cpu-开销的预处理器"></span>
<span id="验证策略与核心源码索引"></span>

## 编写函数的规则

- **相同的文本要返回相同的结果。** 每次更新都会重新调用，React 还可能为一次最终没有显示的渲染调用它。不要在里面计数或保存数据。
- **要能处理不完整的文本。** 测试时用真实回答的每一段开头，而不只是写完的全文。
- **列表只创建一次**，像上面那样放在渲染之外。如果每次渲染都新建，即使文本没变，函数也会[重新运行](rendering-and-performance.md#keep-options-stable)。
- **要足够快。** 它每次收到的是整条回答，而不只是新增的部分。
- **耗时或异步的工作要先完成**，再把结果作为 `content` 传入。

你的 `content` 不会被修改。保存和复制都使用它，不要使用改写后的文本，下一段文字也追加到它后面。

<span id="more-examples"></span>
<span id="recipes"></span>
<span id="normalize-curly-quotes-back-to-straight"></span>
<span id="convert-nnn-too-many-blank-lines-to-standard-paragraph-breaks"></span>
<span id="常见用法"></span>
<span id="将弯引号规整恢复为直引号"></span>
<span id="将-nnn过多的空行规整为标准段落换行"></span>

## 更多示例

<span id="links-in-double-brackets"></span>
<span id="replace-wikilink-syntax-with-standard-markdown-links"></span>
<span id="将-wikilink-语法替换为标准-markdown-链接"></span>

### 双方括号链接

```ts
const wikiLinks: AIMDContentPreprocessor = (content) =>
  content.replace(/\[\[([^\]]+)\]\]/g, (_, name) => `[${name}](/wiki/${encodeURIComponent(name)})`);
```

`See [[Release notes]].` 会变成指向 `/wiki/Release%20notes` 的链接，之后仍会经过[安全检查](url-sanitization.md)和你自己的链接组件。

<span id="markers-from-the-model"></span>
<span id="translate-llm-specific-markers-end-of-stream-citation-tags-etc"></span>
<span id="翻译大模型专属标记如-end-of-stream引文标签等"></span>

### 模型输出的标记

```ts
const stripStreamMarkers: AIMDContentPreprocessor = (content) =>
  content.replace(/\[end of stream\]\s*$/i, '').replace(/<\/citation>/g, '');
```

<span id="chinese-text-directly-after-a-url"></span>
<span id="auto-link-bare-urls-that-the-model-emitted-without-"></span>
<span id="自动链接大模型未包裹--输出的裸-url"></span>

### 网址后面紧跟中文

大多数网址不需要处理。`see https://example.com.` 末尾的句点和 `见 https://example.com，然后` 中的逗号都不会进入链接。只有直接连在地址后面的文字才会混进去，例如 `见https://example.com然后`。如果你的地址从不包含中文，可以把它们分开：

```ts
// Matches only when Han text, or one ASCII punctuation mark and Han text, directly follows the URL.
const GLUED_URL = /(?<![<([\w])https?:\/\/[!#-;=?-~]*[\w/](?=[.,;:!?]?\p{Script=Han})/gu;
const separateGluedUrls: AIMDContentPreprocessor = (content) => content.replace(GLUED_URL, '<$&>');
```

上例会变成 `见<https://example.com>然后`。代价是 `https://zh.wikipedia.org/wiki/数学` 会在 `数学` 之前被截断，代码块里的地址也会被改写。

<span id="several-steps"></span>
<span id="multi-step-pipeline"></span>
<span id="多阶段复合流水线"></span>

### 多个步骤

把函数放进同一个列表，后一个接收前一个的结果：`[stripFrontmatter, stripStreamMarkers, wikiLinks]`。

<span id="when-not-to-use-it"></span>
<span id="when-a-preprocessor-is-the-wrong-tool"></span>
<span id="何时不适合使用预处理器"></span>

## 什么时候不该用

预处理器只看得到文本，分不清代码块和段落。所以双方括号的例子会把下面两行都改掉：

````markdown
See [[Release notes]].

```text
[[Release notes]]
```
````

| 想改变什么                   | 使用                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| 你能控制其格式的文本         | 预处理器                                                                                                 |
| 链接、图片等元素的外观或行为 | [自定义组件](custom-components.md)                                                                       |
| 引号、间距、标记或定义列表   | [`enginePlugins`](markdown-features.md#selectable-engine-plugins)                                        |
| 还没写完的粗体或链接         | [还没写完的内容](unfinished-content.md)                                                                  |
| 需要避开代码块的新语法       | 基于 [engine](../../../../packages/engine/README.md) 编写自己的渲染器。React 和 Vue 组件只接受自带的插件 |

<span id="unfinished-answers"></span>
<span id="start-with-an-unfinished-answer"></span>
<span id="stream-only-repair-with-explicit-completion-behavior"></span>
<span id="built-in-optional-streaming-tail-repair-createremendpreprocessor"></span>
<span id="streaming-images"></span>
<span id="interactions-with-the-streaming-optimizations"></span>
<span id="footguns"></span>
<span id="从没写完的回答开始"></span>
<span id="仅在流式阶段开启修补并明确完成后的呈现行为"></span>
<span id="只在流式阶段修复"></span>
<span id="可选的流式尾部修复createremendpreprocessor"></span>
<span id="流式图片"></span>
<span id="与流式优化的关系"></span>

### 没写完的回答

库自带一个预处理器 `createRemendPreprocessor`。它在回答生成期间补全没写完的文字，并为没写完的图片显示占位。参见[显示时补全](unfinished-content.md#close-unfinished-text)和[图片](unfinished-content.md#images)。

<span id="what-runs-before-your-function"></span>
<span id="execution-order"></span>
<span id="leading-byte-order-marks"></span>
<span id="执行顺序"></span>
<span id="开头的字节顺序标记"></span>

## 在你的函数之前执行什么

React 和 Vue 先去掉文本开头的字节顺序标记，再在 `math` 开启时规范公式写法，然后才调用你的函数。因此原文是 `Mean: $x$ ok` 时，你的函数收到的是 `Mean: $$x$$ ok`。关闭 `math` 后，收到的是去掉字节顺序标记的原文。文本为空时什么都不执行。

<span id="callbacks-and-the-formula-preview"></span>

### 回调与公式预览

[流式公式预览](markdown-features.md#math-and-incomplete-input)独立计算。用户回调不会收到占位符或临时补全的 TeX。如果预处理器把正文包进代码围栏等结构，导致无法确认原公式位置，组件保留处理后的正式结果并跳过本次预览。

回调原样返回输入时，预览会保留。预览不会恢复回调在当前帧收到并删除的文字。以独占一行的 `$$` 开始的块级公式尚未闭合时，回调只收到公式之前的规范化文本（可能是空字符串）。预览仍可能显示这段未闭合的公式，回退到未闭合状态时也是如此。要生成摘要或限制显示范围，请先裁剪或过滤原始输入，再将结果作为 `content` 传入。

<span id="how-formulas-are-normalized"></span>
<span id="math-normalization-details"></span>
<span id="公式规范化细节"></span>

### 公式怎样规范

LaTeX 预处理器识别数学分隔符和货币符号，保护代码区域，规范括号形式的公式，并转义公式中的竖线，避免它被当成 GFM 表格分隔符。行内 `$x$` 和 `\(x\)` 会转换成 `$$x$$`，交给配置了 `singleDollarTextMath: false` 的 `remark-math` 处理；块级公式按行识别分隔符。因此，自定义预处理器收到的美元符号写法可能已被规范化。

已知 HTML 标签也会受到保护，例如 `<span>$</span>100` 会保留美元符号。标签必须符合 CommonMark 属性语法、内部不能包含 `>`，也不能跨越空行。因此，正文中的 `a<b` 不会使后面的公式跳过处理。

字面内容标签 `<code>`、`<pre>`、`<kbd>`、`<samp>`、`<math>` 和 `<svg>` 会保护整个配对区域；如果开始标签的闭合标签尚未到达，则从该标签起直到输入末尾的全部内容都受保护。这是流式渲染的约定：闭合标签可能还在路上，若在它到达前就转换区域内的 `$`，会改写之后才被确认为代码的字节。永远不闭合的标签同样适用这条规则，所以在 `Use the <code> tag. Then $x^2$` 中，公式在文档余下部分都会保持为普通文本。把这类标签写成行内代码（`` `<code>` ``）或转义（`&lt;code&gt;`），后面的公式就能正常渲染。

只有当文档中出现数学分隔符（任意位置的 `$`、`\[` 或 `\(`）时，这一阶段才会生效。其他 LaTeX 命令不是触发条件，因为在公式分隔符之外它们只是普通文本。一个可见的结果是：`\text{a_b}` 中的下划线只有在文档某处存在分隔符后才会被转义；在此之前输入原样返回，增量预处理器会在第一个分隔符到达时再转换前面的文本。对同一份完整输入，两个入口产生的字节完全一致。

行内公式只在当前行内匹配。如果一行结束时单个 `$` 仍未配对，例如 `quoted in US$ per unit`，它会作为普通文本：不会开启公式，后续行的竖线（比如三段之后的表格）也不受影响。只有输入最后一行（即流式尾部）中未配对的 `$` 会使其后的竖线暂时转义，直到这一行完成。

开启公式渲染后，正式输入是否截断未闭合的块级公式取决于源文本语法。`streaming` 控制独立的显示预览，所以不完整的静态文档也可能被截断。行首判定修复之后，正文行中间的 `$$` 不会仅因为未配对就被当作块级公式的起始。这类行中 `$$` 还以所在段落为界，与 remark-math 一致：如果段落在闭合 `$$` 到达前结束（遇到空行），它会作为普通文本，也不会与后面公式块的起始符配对。因此，`It costs $$100 per month.` 后面真正的 `$$ … $$` 公式块不会再被截断。只有行首 `$$` 可以跨空行继续匹配；也只有这类公式块在输入结束时仍未闭合，才会被截断。

如果块级公式以独占一行的 `$$` 开始，预处理器会将公式正文行尾的闭合符 `$$` 移到单独一行。找不到有效闭合符时，预处理器还会尝试修复缩进过深的独立 `$$` 或行尾的 `% $$`。紧接数字的百分号会按字面显示，例如 `r = 50% $$`。即使消息到此结束，或下一行紧接正文，也会尝试修复。后续输入若补上有效闭合符，优先使用该闭合符，除非这样会拆开后面一对完整的块级公式。

多行块级公式以 `$$` 或 `\]` 结束，后面仅有句末标点时，标点会保留在公式外。例如 `$$。` 后另起一段的正文仍是普通段落。对于 `$$\begin{aligned}` 到 `\end{aligned}$$` 这样的成对环境，起始行和结束行的命令都会保留在公式内。写在起始 `$$` 同一行的公式内容同样如此，例如 `$$\frac{a}{b}` 或 `$$ E = mc^2` 后面还有其他行：这一行的 TeX 或代数式会成为公式的第一行，在引用块和列表项中也是如此；普通文字仍作为 remark-math 元数据（如 `$$ label`）。流式预览显示的行与此一致。

流式输出时，建议让块级公式的起止分隔符各占一行。在引用块和列表项中，两行都应保留相应的引用前缀或缩进。引用块、与列表标记同行开始的公式、深层缩进的列表项，以及闭合符 `$$` 后同行还有正文的情况，都不在闭合符自动修复的范围内。

跨行公式以行首的 `\[` 开始、以行尾的 `\]` 结束时，预处理器会保留起始行的公式内容。成对且各自独占一行的 `\[` 和 `\]` 还可以包含空行和缩进的公式内容。表格公式中的 `\verb|x|` 会保留字面文本 `x`，即使公式被 `<b>` 等行内 HTML 标签包裹，也不会拆开单元格。

块级公式中 `\verb+$$+` 内的 `$$` 按字面显示。Markdown 缩进代码块中单独一行的 `$$` 也属于代码。重新打开流式消息时，公式、后续正文和代码块都会保留。

每个挂载的 React 或 Vue 渲染器都有独立的增量 LaTeX 预处理器。追加缩进行时会复用 Markdown 块解析状态，修改前文或更换 `enginePlugins` 时会重置。结果必须与对同一份完整输入调用 `preprocessLaTeX(text, { enginePlugins })` 一致。两种调用方式默认都启用定义列表，定义中的缩进正文仍可包含公式。自定义预处理器每次仍会收到完整的规范化文本，每次遍历全文也仍有相应的计算开销。

两个适配器在输入为空时都会跳过预处理。请在应用组件中渲染空消息占位。

源码：[`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts)、[`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) 和 [`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts)。
