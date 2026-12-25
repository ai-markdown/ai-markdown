# 还没写完的内容

回答还在生成时，末尾往往是不完整的：公式缺少结尾的 `$`，表格还没有行，链接只有一半。本页说明这时读者会看到什么，以及你可以调整什么。

<span id="what-the-reader-sees"></span>

## 读者会看到什么

| 没写完的部分                 | 显示效果                                               | 可以怎么做                           |
| ---------------------------- | ------------------------------------------------------ | ------------------------------------ |
| 段落、标题、列表             | 目前已有的文字                                         | 不需要设置                           |
| 代码块                       | 逐行变长的代码块                                       | [代码块](code-blocks.md)             |
| 公式                         | `streaming` 为 true 时显示[排版预览](#formulas)        | 随 `math` 默认开启                   |
| 粗体、斜体、行内代码、删除线 | 标记原样显示，例如 `**the imp`                         | [显示时补全](#close-unfinished-text) |
| 链接                         | 原文，例如 `[the gui`                                  | [显示时补全](#close-unfinished-text) |
| 图片                         | 原文                                                   | [显示占位](#images)                  |
| 表格                         | 表头下面那一行写完之前是普通文字，之后是逐行变长的表格 | [表格](tables.md)                    |
| 图表                         | 先显示源码，之后显示最近一次成功绘制的图               | [图表](diagrams.md)                  |

文字还在到达时传入 `streaming`，在完成、出错和停止时都设为 false。这些预览都取决于它。

<span id="formulas"></span>

## 公式

预览不需要设置，在组件挂载之后开始。

| 目前的 `content`        | `streaming` | 读者看到                               |
| ----------------------- | ----------- | -------------------------------------- |
| `Mean: $\frac{a`        | `true`      | Mean: 和分子 a                         |
| `Mean: $\frac{a+b}{c`   | `true`      | Mean: 和排好版的分式，此时只是视觉预览 |
| `Mean: $\frac{a+b}{c}$` | `true`      | 完整的公式，带有无障碍 MathML          |
| `Mean: $\frac{a+b}{c`   | `false`     | 原文 `$\frac{a+b}{c`，因为回答已经停止 |

`$5` 这样的价格和 `\fra` 这样没写完的命令，会等后面的文字到达再处理。

如果回答停在公式中间，结果取决于公式的开头写法。行内公式恢复为原文。单独一行 `$$` 开头的公式会消失，前面的文字保留。`math` 代码围栏会按现有内容排版，可能显示 KaTeX 错误。请保留原文，供复制和重试使用。

<span id="close-unfinished-text"></span>

## 显示时补全

`createRemendPreprocessor` 会为显示补上缺少的标记。只在回答生成期间使用：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/react';

const REPAIR = [createRemendPreprocessor()];

export function RepairedMessage({ content, pending }: { content: string; pending: boolean }) {
  return <AIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? REPAIR : undefined} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/vue';

defineProps<{ content: string; pending: boolean }>();
const REPAIR = [createRemendPreprocessor()];
</script>

<template>
  <AIMarkdown :content="content" :streaming="pending" :content-preprocessors="pending ? REPAIR : undefined" />
</template>
```

**React + Mantine**

```tsx
import { createRemendPreprocessor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const REPAIR = [createRemendPreprocessor()];

export function RepairedMessage({ content, pending }: { content: string; pending: boolean }) {
  return (
    <MantineAIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? REPAIR : undefined} />
  );
}
```

<!-- /framework-tabs -->

| 目前的 `content`                                           | 不使用                                                      | 使用                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------- |
| `Read **the imp`                                           | Read \*\*the imp                                            | Read **the imp**                          |
| `Read **the important** part and [the gui`                 | Read **the important** part and \[the gui                   | Read **the important** part and the gui   |
| `Read **the important** part and [the guide](https://exam` | `[the guide](` 显示为文字，后面是指向 `https://exam` 的链接 | Read **the important** part and the guide |

你自己的 `content` 不会改变。保存和复制都使用它，下一段文字也追加到它后面。

<span id="turn-it-off-at-the-end"></span>

### 结束时关闭

这个函数靠猜测判断哪些标记没写完，而写完的文字也可能有意只含一个标记：`Pass **kwargs to the function.` 会从 `**` 之后变成粗体，`Index a[0` 会丢掉方括号。所以示例只在回答生成期间传入它。移除之后，末尾会按原样显示。

使用[平滑输出](smooth-streaming.md)时，请用 Hook 或组合式函数返回的 `streaming` 来判断，这样直到最后一个字出现之前，文字都是补全的。

<span id="options"></span>

### 选项

这个函数封装了 [`remend`](https://www.npmjs.com/package/remend)，接受它的选项，但有两点不同：

- **链接**只显示文字（`linkMode: 'text-only'`）。改用 `linkMode: 'protocol'` 时，没写完的链接地址是 `streamdown:incomplete-link`，你需要[放行这个协议](url-sanitization.md#allowing-a-custom-scheme)并自己渲染。
- **公式**交给上面的预览处理，不提供 `katex` 和 `inlineKatex` 选项。

末尾没写完的 HTML 标签会隐藏，例如 `x <div` 显示为 `x`。公式如果位于没写完的粗体或斜体中，在它闭合之前显示的是原文，因为补上的标记在公式后面。

<span id="images"></span>

## 图片

图片地址写完之前无法使用。用了上面的函数，读者会在图片的位置看到一个小的 **Generating…** 标签，地址完整后开始下载。如果回答先结束了，而你按上面的做法关闭了补全，就会重新显示原文。

标签样式包含在 `markdown.css` 和 Mantine 的样式表中。要翻译文字，或者在加载中和出错时显示图片框，请使用[图片组件](images.md)。要自己绘制，请检查 `data-status`：

<!-- framework-tabs -->

**React**

```tsx
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

const AnswerImage: NonNullable<AIMarkdownCustomComponents['img']> = ({ node, ...props }) => {
  const generating = 'data-status' in props && props['data-status'] === 'generating';
  return generating ? <span role="status">Loading image…</span> : <img {...props} />;
};

export const components = { img: AnswerImage } satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<!-- AnswerImage.vue, registered as { img: AnswerImage } -->
<script setup lang="ts">
defineOptions({ inheritAttrs: false });
</script>

<template>
  <span v-if="$attrs['data-status'] === 'generating'" role="status">Loading image…</span>
  <img v-else v-bind="$attrs" />
</template>
```

<!-- /framework-tabs -->

如果回答结束后仍保留补全，没等到地址的图片会一直带有 `data-status`。这时还要检查 `streaming`，把它显示为失败。

如果 `sanitizeSchema` 是你完整写出来的，请在 `img` 上放行 `data-status`，或者改用会保留它的 `extendSanitizeSchema`。

<span id="cost"></span>

## 开销

补上的标记不属于你的原文，所以下一次更新就不再只是在上一次的末尾追加，这些更新会重新解析整条消息。真正的标记到达后，增量解析就会恢复。通常只有一小部分更新受影响。

函数列表要像示例那样，在渲染之外创建一次。参见[性能](rendering-and-performance.md#keep-options-stable)。
