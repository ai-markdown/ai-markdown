# 内容预处理

`contentPreprocessors` 在解析前改写文本。每个预处理器接收上一步输出的全部文本，返回一个字符串。

- **按顺序执行**：[内置预处理](#execution-order)完成后，按数组顺序调用你的函数。
- **内容变化时执行**：每个函数都要能处理不完整的文本。
- **不修改 `content`**：保存和复制仍使用你自己的文本。

<span id="usage"></span>
<span id="strip-yaml-frontmatter"></span>
<span id="剥除-yaml-frontmatter"></span>

## 用法

<span id="remove-frontmatter"></span>

### 移除 Frontmatter

下面的函数在流式输出时隐藏 YAML 文件头，遇到下一个独占一行的 `---` 就移除整个文件头。

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMDContentPreprocessor } from '@ai-markdown/react';

const HEADER = /^---\r?\n(?:[^\r\n]*\r?\n)*?---(?:\r?\n|$)/;
const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  // The first line can still be incomplete, such as `--`.
  if (!/^(?:-{1,3}\r?$|---\r?\n)/.test(content)) return content;
  return HEADER.test(content) ? content.replace(HEADER, '') : '';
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
const HEADER = /^---\r?\n(?:[^\r\n]*\r?\n)*?---(?:\r?\n|$)/;
const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  // The first line can still be incomplete, such as `--`.
  if (!/^(?:-{1,3}\r?$|---\r?\n)/.test(content)) return content;
  return HEADER.test(content) ? content.replace(HEADER, '') : '';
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

| 目前收到的全文                   | 渲染结果               |
| -------------------------------- | ---------------------- |
| `--`                             | 无                     |
| `---⏎title: Rep`                 | 无，文件头尚未完成     |
| `---⏎title: Report⏎---`          | 无，文件头之后没有内容 |
| `---⏎title: Report⏎---⏎# Result` | 标题“Result”           |
| `---⏎---⏎# Result⏎⏎---`          | 标题“Result”和分隔线   |
| `# Result`                       | 标题“Result”           |

- `⏎` 表示换行，可以是 `\n` 或 `\r\n`。
- 如果首行只有 `---`，即使本意是分隔线，函数也会按文件头处理。从首行到下一个独占一行的 `---` 之间的内容都不会显示。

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
- **不完整的文本**：逐字追加内容，每次都用目前收到的全文测试，再换一条消息测试。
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

- 只匹配以英文字母、数字、`_` 或 `/` 结尾的网址。`https://example.com/a(b)然后` 会保持原样。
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

自带的预处理器 `createRemendPreprocessor` 补全不完整的语法，识别出不完整的行内图片时会显示占位。参见[不完整的 Markdown](incomplete-markdown.md)。

<span id="execution-order"></span>
<span id="leading-byte-order-marks"></span>
<span id="开头的字节顺序标记"></span>

## 执行顺序

1. 移除开头的字节顺序标记。
2. `math` 开启时规范公式，`$x$` 变为 `$$x$$`。
3. 按列表顺序执行你的函数。

传入的 `content` 为空时跳过所有步骤。如果规范化后文本才变为空字符串，仍会调用预处理器。

<span id="callbacks-and-the-formula-preview"></span>

### 回调与公式预览

- [公式预览](incomplete-markdown.md#formulas)独立执行，函数不会收到临时标记。
- 顶层公式以独占一行的 `$$` 开头时，在公式闭合前，函数只收到它前面的文本。
- 预览可能显示函数没有收到的公式。要限制显示范围，请直接截短 `content`。
- 如果函数把公式移到代码块等其他结构中，则不显示预览。

<span id="formula-normalization"></span>
<span id="math-normalization-details"></span>
<span id="公式规范化细节"></span>
<span id="公式规范化"></span>

第 2 步的规则见[公式规范化](markdown-features.md#formula-normalization)。

源码：[`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts)、[`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) 和 [`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts)。
