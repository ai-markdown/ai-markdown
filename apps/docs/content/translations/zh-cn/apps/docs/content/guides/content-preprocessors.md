# 内容预处理

`contentPreprocessors` 在解析前改写文本。每个预处理器都是一个函数，接收完整文本并返回新文本。

- **按顺序执行**：后一个函数接收前一个的结果。
- **每次更新都执行**：需要能处理不完整的文本。
- **不修改 `content`**：保存和复制仍使用你自己的文本。

<span id="usage"></span>
<span id="strip-yaml-frontmatter"></span>
<span id="剥除-yaml-frontmatter"></span>

## 用法

<span id="remove-frontmatter"></span>

### 移除 Frontmatter

下面的函数移除两行 `---` 之间的 YAML 文件头：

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

`⏎` 表示换行。换行符为 `\r\n` 时，两处判断都要加上它。

<span id="guidelines"></span>
<span id="keep-the-original-separate-from-the-parsed-text"></span>
<span id="reference-stability"></span>
<span id="footguns-1"></span>
<span id="mutating-shared-state-inside-a-preprocessor"></span>
<span id="preprocessor-that-depends-on-streaming-state"></span>
<span id="preprocessor-thats-expensive-on-long-inputs"></span>
<span id="verification-and-source-locations"></span>
<span id="避坑指南-1"></span>
<span id="区分原文与送去解析的文本"></span>
<span id="引用稳定性规范"></span>
<span id="避坑指南"></span>
<span id="在预处理器内部修改外部共享状态"></span>
<span id="预处理器逻辑依赖流式状态"></span>
<span id="在超长输入上运行高-cpu-开销的预处理器"></span>
<span id="验证策略与核心源码索引"></span>

## 编写规则

- **纯函数**：相同的文本返回相同的结果，不保存任何数据。React 可能为一次没有显示的渲染调用它。
- **同步**：异步工作要提前完成，再把结果作为 `content` 传入。
- **不完整的文本**：用真实消息的每一段开头测试，而不只是完整文本。
- **稳定的列表**：在渲染之外[只定义一次](rendering-and-performance.md#keep-options-stable)。
- **速度**：每次更新收到的都是全文，而不只是新增部分。

<span id="more-examples"></span>
<span id="recipes"></span>
<span id="normalize-curly-quotes-back-to-straight"></span>
<span id="convert-nnn-too-many-blank-lines-to-standard-paragraph-breaks"></span>
<span id="常见用法"></span>
<span id="将弯引号规整恢复为直引号"></span>
<span id="将-nnn过多的空行规整为标准段落换行"></span>

## 更多示例

<span id="wiki-links"></span>
<span id="replace-wikilink-syntax-with-standard-markdown-links"></span>
<span id="将-wikilink-语法替换为标准-markdown-链接"></span>

### Wiki 链接

`[[Release notes]]` 变为指向 `/wiki/Release%20notes` 的链接：

```ts
const wikiLinks: AIMDContentPreprocessor = (content) =>
  content.replace(/\[\[([^\]]+)\]\]/g, (_, name) => `[${name}](/wiki/${encodeURIComponent(name)})`);
```

<span id="remove-model-markers"></span>
<span id="translate-llm-specific-markers-end-of-stream-citation-tags-etc"></span>
<span id="翻译大模型专属标记如-end-of-stream引文标签等"></span>

### 移除模型标记

```ts
const stripStreamMarkers: AIMDContentPreprocessor = (content) =>
  content.replace(/\[end of stream\]\s*$/i, '').replace(/<\/citation>/g, '');
```

<span id="separate-urls-from-chinese-text"></span>
<span id="auto-link-bare-urls-that-the-model-emitted-without-"></span>
<span id="自动链接大模型未包裹--输出的裸-url"></span>

### 分隔 URL 与中文

在 `见https://example.com然后` 中，网址后面的文字会混入链接。下面的函数把它们分开：

```ts
// Matches only when Han text, or one ASCII punctuation mark and Han text, directly follows the URL.
const GLUED_URL = /(?<![<([\w])https?:\/\/[!#-;=?-~]*[\w/](?=[.,;:!?]?\p{Script=Han})/gu;
const separateGluedUrls: AIMDContentPreprocessor = (content) => content.replace(GLUED_URL, '<$&>');
```

- 末尾的句点和全角标点本来就不会进入链接，不需要处理。
- 只适用于网址中没有未编码中文的情况。`https://zh.wikipedia.org/wiki/数学` 会在 `数学` 之前截断。
- 代码块中的网址也会被改写。

<span id="combine-preprocessors"></span>
<span id="multi-step-pipeline"></span>
<span id="多阶段复合流水线"></span>

### 组合多个预处理器

```ts
const PREPROCESSORS = [stripFrontmatter, stripStreamMarkers, wikiLinks];
```

<span id="when-to-use-it"></span>
<span id="when-a-preprocessor-is-the-wrong-tool"></span>
<span id="何时不适合使用预处理器"></span>

## 适用范围

预处理器只能看到纯文本，无法区分代码和段落。`wikiLinks` 会改写下面的两行：

````markdown
See [[Release notes]].

```text
[[Release notes]]
```
````

| 目标                       | 使用                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| 格式由你控制的文本         | 预处理器                                                              |
| 元素的外观或行为           | [自定义组件](custom-components.md)                                    |
| 引号、间距、标记、定义列表 | [`enginePlugins`](markdown-features.md#selectable-engine-plugins)     |
| 需要避开代码块的语法       | 基于 [engine](../../../../packages/engine/README.md) 编写自己的渲染器 |

<span id="incomplete-content"></span>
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

### 不完整的内容

自带的预处理器 `createRemendPreprocessor` 补全未完成的文字，并为未完成的图片显示占位。参见[不完整的 Markdown](incomplete-markdown.md)。

<span id="execution-order"></span>
<span id="leading-byte-order-marks"></span>
<span id="开头的字节顺序标记"></span>

## 执行顺序

1. 移除开头的字节顺序标记。
2. `math` 开启时规范公式，`$x$` 变为 `$$x$$`。
3. 按列表顺序执行你的函数。

文本为空时不执行任何处理。

<span id="callbacks-and-the-formula-preview"></span>

### 回调与公式预览

- [公式预览](incomplete-markdown.md#formulas)独立执行，函数不会收到临时标记。
- 以单独一行 `$$` 开头的公式尚未完成时，函数只收到它前面的文本。
- 预览可能显示函数没有收到的公式。要限制显示范围，请直接截短 `content`。
- 如果函数把公式移到代码块等其他结构中，则不显示预览。

<span id="formula-normalization"></span>
<span id="math-normalization-details"></span>
<span id="公式规范化细节"></span>

### 公式规范化

- **分隔符**：`$x$` 和 `\(x\)` 是行内公式。单独成行的 `$$` 和 `\[ … \]` 是块级公式。
- **保护区域**：代码、HTML 标签，以及 `<code>`、`<pre>`、`<kbd>`、`<samp>`、`<math>` 和 `<svg>` 中的内容。这类标签没有闭合时，后面的内容全部受保护。在文字中提到它们时，请写成行内代码。
- **货币符号**：同一行内没有配对的单个 `$` 保留为文字，例如 `US$ per unit`。
- **表格**：公式中的 `|` 不会拆分单元格。
- **未闭合的块级公式**：结尾的 `$$` 到达之前，不进入正式输出。段落中间的 `$$` 以该段落为界。
- **位置不当的结束符**：公式最后一行末尾的 `$$`，或缩进过多的 `$$` 会得到修正。引用块、深层缩进的列表、与列表标记同行开始的公式，以及后面还有文字的 `$$` 不在修正范围内。
- **标点**：结尾 `$$` 或 `\]` 之后的句点留在公式之外。
- **首行内容**：开头 `$$` 之后的 TeX 属于公式，例如 `$$\frac{a}{b}`。普通单词则是元数据。

为保证流式输出稳定，块级公式的起止分隔符请各占一行。在引用块和列表中，两行都要保留前缀。

源码：[`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts)、 [`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) 和 [`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts)。
