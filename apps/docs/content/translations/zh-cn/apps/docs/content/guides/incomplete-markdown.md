# 不完整的 Markdown

流式输出时，内容末尾往往是不完整的，例如公式缺少结尾的 `$`，或链接只有一半。公式会自动预览，其他语法需要启用 `createRemendPreprocessor` 补全。

- **公式**：边输出边排版，默认开启。
- **粗体、链接和代码**：使用预处理器在显示时补全，默认关闭。
- **图片**：地址完整之前显示占位，由同一个预处理器提供。
- **不修改源码**：传入的 `content` 始终不变。

<span id="usage"></span>

## 用法

在流式输出期间传入预处理器，结束时移除：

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

在模块顶层创建一次数组，不要在渲染时创建。与平滑输出一起使用时，见[完整示例](smooth-streaming.md#complete-example)。

<span id="turn-repair-off-at-the-end"></span>

### 输出结束时关闭补全

完整的文本可能有意只包含一个标记。补全会把 `Pass **kwargs to the function.` 的后半句变成粗体，并把 `Index a[0` 显示为 Index a0。

<span id="stopped-messages"></span>

### 停止的消息

在粗体或链接中间停止时，移除补全会重新显示源码，例如 `**the imp` 或 `[the guide](https://exam`。需要保持补全后的显示时，为这些消息保留补全：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} streaming={pending} contentPreprocessors={pending || stopped ? REPAIR : undefined} />
```

**Vue**

```vue
<AIMarkdown :content="content" :streaming="pending" :content-preprocessors="pending || stopped ? REPAIR : undefined" />
```

<!-- /framework-tabs -->

- 把 `stopped` 与消息一起保存，再次加载时显示才会一致。
- 不完整的图片显示替代文字，不再显示占位。
- 无论是否保留补全，不完整的公式都会恢复为源码文字，见[公式](#formulas)。

<span id="supported-syntax"></span>
<span id="what-the-reader-sees"></span>
<span id="读者会看到什么"></span>

## 支持的语法

| 源码                           | 未补全                                            | 补全后              |
| ------------------------------ | ------------------------------------------------- | ------------------- |
| `Read **the imp`               | Read \*\*the imp                                  | Read **the imp**    |
| `Read *the imp`                | Read \*the imp                                    | Read _the imp_      |
| ``Run `pnpm bu``               | Run \`pnpm bu                                     | Run `pnpm bu`       |
| `A ~~wrong`                    | A \~~wrong                                        | A ~~wrong~~         |
| `See [the gui`                 | See \[the gui                                     | See the gui         |
| `See [the guide](https://exam` | See \[the guide\]( 加上指向 `https://exam` 的链接 | See the guide       |
| `![A lake](https://exam`       | 源码文字                                          | [图片占位](#images) |
| `x <div`                       | x \<div                                           | x                   |

以下内容不需要补全：

| 内容                     | 流式输出时的显示                                   |
| ------------------------ | -------------------------------------------------- |
| 段落、标题和列表         | 目前已有的文字                                     |
| [代码块](code-blocks.md) | 逐行增长的代码块                                   |
| [表格](tables.md)        | 表头下一行完整之前显示文字，之后显示逐行增长的表格 |
| [图表](diagrams.md)      | 先显示源码，之后显示最近一次绘制成功的图           |

<span id="formulas"></span>

## 公式

`streaming` 为 `true` 时预览公式：

| 源码                    | `streaming` | 显示                      |
| ----------------------- | ----------- | ------------------------- |
| `Mean: $\frac{a`        | `true`      | 分子                      |
| `Mean: $\frac{a+b}{c`   | `true`      | 排版后的分式              |
| `Mean: $\frac{a+b}{c}$` | `true`      | 完整公式，带无障碍 MathML |
| `Mean: $\frac{a+b}{c`   | `false`     | 源码文字                  |

- `$5` 这样的价格和 `\fra` 这样不完整的命令，会等待后续文字。
- 预览在组件挂载后开始。
- 公式位于不完整的粗体或斜体中时，补全会使预览推迟到公式闭合之后。

在公式中间停止输出时：

| 开头写法        | 显示                              |
| --------------- | --------------------------------- |
| 行内 `$`        | 源码文字                          |
| 单独一行 `$$`   | 不显示公式，前面的文字保留        |
| `math` 代码围栏 | 按现有内容排版，或显示 KaTeX 错误 |

<span id="images"></span>

## 图片

启用补全后，地址不完整的图片显示为 **Generating…** 标签。地址完整后开始下载。

- 标签样式包含在 `@ai-markdown/styles/markdown.css` 和 Mantine 样式表中。
- 翻译标签文字，或添加加载和错误状态，使用[图片组件](images.md)。

自定义占位时，检查 `data-status`：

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

- 如果输出结束后仍保留补全，不完整的图片会一直带有 `data-status`，此时还要检查 `streaming`。
- 完全自行编写的 `sanitizeSchema` 需要在 `img` 上放行 `data-status`。`extendSanitizeSchema` 会保留它。

<span id="options"></span>

## 选项

`createRemendPreprocessor` 接受 [`remend`](https://www.npmjs.com/package/remend) 的选项。例如关闭图片占位：

```ts
const REPAIR = [createRemendPreprocessor({ images: false })];
```

- `linkMode` 默认为 `'text-only'`。设为 `'protocol'` 时，不完整的链接地址为 `streamdown:incomplete-link`，需要[放行该协议](url-sanitization.md#allowing-a-custom-scheme)并自行渲染。
- 不提供 `katex` 和 `inlineKatex`，公式由单独的预览处理。

<span id="performance"></span>

## 性能

带有补全标记的更新会解析整条消息，而不只是新增部分。真正的标记到达后，[增量解析](rendering-and-performance.md)恢复。
