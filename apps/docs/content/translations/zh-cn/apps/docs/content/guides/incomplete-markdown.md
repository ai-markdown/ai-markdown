# 不完整的 Markdown

流式输出时，消息末尾可能只有半个公式或链接。公式会自动预览。要补全其他语法，可以使用 `createRemendPreprocessor`。

- **公式**：边输出边排版，默认开启。
- **粗体、链接和行内代码**：显示时补全，默认关闭。
- **图片**：预处理器识别出不完整的行内图片时，会显示占位。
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

React 在模块顶层创建数组，Vue 在 `<script setup>` 中创建。与平滑输出一起使用时，见[完整示例](smooth-streaming.md#complete-example)。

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
- 保留补全时，默认组件会为不完整的图片输出带 `alt`、没有 `src` 的 `img`。[MarkdownImage](images.md) 会显示加载失败。
- 无论是否保留补全，公式预览都会结束。停止后的显示取决于[公式的开头写法](#formulas)。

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
| `![A lake](https://exam`       | !\[A lake\]( 加上指向 `https://exam` 的链接       | [图片占位](#images) |
| `x <div`                       | x \<div                                           | x                   |

以下内容不需要补全：

| 内容                     | 流式输出时的显示                                                 |
| ------------------------ | ---------------------------------------------------------------- |
| 段落、标题和列表         | 目前已有的文字                                                   |
| [代码块](code-blocks.md) | 逐行增长的代码块                                                 |
| [表格](tables.md)        | 表头下一行完整之前显示文字，之后显示逐行增长的表格               |
| [图表](diagrams.md)      | 注册图表组件后，先显示等待提示或源码，再显示最近一次绘制成功的图 |

<span id="formulas"></span>

## 公式

启用 `math`（默认开启）后，将 `streaming` 设为 `true` 即可预览公式。块级公式的起止标记 `$$` 建议各占一行。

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

| 开头写法            | 显示                              |
| ------------------- | --------------------------------- |
| 行内 `$`            | 源码文字                          |
| 顶层独占一行的 `$$` | 不显示公式，前面的文字保留        |
| `> $$` 或 `- $$`    | 按现有内容排版，或显示 KaTeX 错误 |
| `math` 代码围栏     | 按现有内容排版，或显示 KaTeX 错误 |

<span id="images"></span>

## 图片

流式输出时，启用补全会为 `![A lake](https://exam` 这样的不完整行内图片显示 **Generating…** 标签。收到结尾的 `)` 且 URL 通过检查后，浏览器才会开始下载。

- 单独的 `![A lake]` 如果没有对应的定义，就显示为源码文字。
- 引用式图片的定义一旦有效，浏览器就可能开始下载，即使 URL 还没写完。
- 标签样式包含在 `@ai-markdown/styles/markdown.css` 和 Mantine 样式表中。
- 翻译标签文字，或添加加载和错误状态，使用[图片组件](images.md)。

显示占位时，[自定义 `img` 组件](custom-components.md#replace-an-element)会收到 `data-status="generating"`，没有 `src`。停止输出后如果保留补全，这个标记仍在。检查 `streaming`，在停止后改为显示替代文字。

<!-- framework-tabs -->

**React**

```tsx
import { type AIMarkdownCustomComponents, useAIMarkdownState } from '@ai-markdown/react';

const AnswerImage: NonNullable<AIMarkdownCustomComponents['img']> = ({ node: _node, ...props }) => {
  const { streaming } = useAIMarkdownState();
  if (!('data-status' in props) || props['data-status'] !== 'generating') return <img {...props} />;
  if (!streaming) return <span>{props.alt}</span>;
  return (
    <span role="status" data-aimd-cursor="deny">
      Generating image…
    </span>
  );
};

export const components = { img: AnswerImage } satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<!-- AnswerImage.vue, registered as { img: AnswerImage } -->
<script setup lang="ts">
import { useAIMarkdownState } from '@ai-markdown/vue';

defineOptions({ inheritAttrs: false });
const state = useAIMarkdownState();
</script>

<template>
  <img v-if="$attrs['data-status'] !== 'generating'" v-bind="$attrs" />
  <span v-else-if="state.streaming" role="status" data-aimd-cursor="deny">Generating image…</span>
  <span v-else>{{ $attrs.alt }}</span>
</template>
```

<!-- /framework-tabs -->

自行编写 `sanitizeSchema`，或在 `extendSanitizeSchema` 中替换 `attributes.img` 时，需在列表中保留 `['dataStatus', 'generating']`。清洗规则用 `dataStatus`，组件收到的是 `data-status`。

<span id="options"></span>

## 选项

`createRemendPreprocessor` 使用 [`remend`](https://www.npmjs.com/package/remend)。在 `remend` 1.5.2 中，链接和图片共用一个补全步骤。将两个选项都设为 `false` 即可关闭这个步骤。

```ts
const REPAIR = [createRemendPreprocessor({ images: false, links: false })];
```

- `linkMode` 默认为 `'text-only'`。设为 `'protocol'` 时，不完整的链接地址为 `streamdown:incomplete-link`，需要[放行该协议](url-sanitization.md#allowing-a-custom-scheme)并自行渲染。
- 不提供 `katex` 和 `inlineKatex`，公式由单独的预览处理。

<span id="performance"></span>

## 性能

补全改写上次更新中已有的文字时，通常要重新解析整条消息。后续更新如果只在处理后的文本末尾追加内容，就有机会恢复[增量解析](rendering-and-performance.md)。
