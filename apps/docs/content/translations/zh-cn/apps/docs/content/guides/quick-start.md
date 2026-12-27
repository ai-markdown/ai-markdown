# 快速开始

安装依赖，渲染一条消息，再模拟流式更新。选定框架后，其他页面也会切换到该框架。

在 Node.js 中解析 Markdown 或生成 HTML，参见[独立使用 Engine 和 Core](engine-and-core.md)。

<span id="installation"></span>
<span id="set-up-without-diagrams"></span>
<span id="不带图表的配置"></span>

## 安装

- 即使没有公式，也需要安装 KaTeX。
- 服务端和构建工具需要 Node `>=22.12.0`。
- 使用 npm 时，把同样的包名传给 `npm install`。

<!-- framework-tabs -->

**React**

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

需要 React 和 React DOM 19。

**Vue**

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

需要 Vue 3.5.13 或更高的 Vue 3 版本。`@ai-markdown/vue@3.13.2` 也接受更早的 3.5 补丁版本，但卸载平滑输出组件时可能报错。

从 `3.10.0` 或更早版本升级，见 [Vue 迁移](framework-transition.md#vue-adapter-migration)。

**React + Mantine**

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19.2.0 react-dom@^19.2.0 \
  @mantine/core@^9 @mantine/hooks@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

- 如果应用已使用 Mantine 9，请核对当前版本的对等依赖。例如，Mantine 9.9.1 要求 React 和 React DOM 为 `^19.2.0`。
- `@mantine/core`、`@mantine/hooks` 和 `@mantine/code-highlight` 必须使用相同版本。
- `@ai-markdown/react-mantine` 与 `@ai-markdown/react` 必须使用相同版本。
- 默认入口请安装 `mermaid`。缺少它时，部分打包工具会报错，Vite 能构建但无法显示图表。参见[不安装 Mermaid](diagrams.md?framework=mantine#leave-mermaid-out)。

<!-- /framework-tabs -->

<span id="render-markdown"></span>
<span id="what-each-stylesheet-does"></span>
<span id="每份样式的作用"></span>

## 渲染 Markdown

<!-- framework-tabs -->

**React**

`Answer.tsx`

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export function Answer() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

这个组件只传字符串，因此也可以在 Next.js 等应用的服务端组件中直接使用。用到状态、回调或自定义组件时，文件要以 `'use client'` 开头。参见 [React 服务端渲染](react-ssr.md#use-a-client-boundary-in-rsc-applications)。

**Vue**

`Answer.vue`

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
</script>

<template>
  <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />
</template>
```

**React + Mantine**

`Answer.tsx`

```tsx
'use client';

import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css';

const adapter = createHighlightJsAdapter(hljs);
const content = 'Hello **world**! Math: $E = mc^2$\n\n~~~js\nconst minutes = 15;\n~~~';

export function Answer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

应用中已有 `MantineProvider` 时，只需在其中加入 `CodeHighlightAdapterProvider`。高亮适配器包含函数，在 React Server Components 应用中请保留 `'use client'`。

样式表保持以下顺序：

| 样式表                                  | 内容                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| `highlight.js/styles/github.css`        | 浅色页面的代码颜色。深色模式见[浅色与深色主题](code-blocks.md#light-and-dark-themes) |
| `@mantine/core/styles.css`              | Mantine 基础样式                                                                     |
| `@mantine/code-highlight/styles.css`    | 代码块的布局和控件                                                                   |
| `@ai-markdown/react-mantine/styles.css` | Markdown 间距、图表和光标，代替 `markdown.css`                                       |

<!-- /framework-tabs -->

页面显示加粗的 **world** 和排版后的公式。KaTeX 样式表只在显示公式时需要。

<span id="streaming-updates"></span>
<span id="update-the-answer"></span>
<span id="更新回答"></span>

## 流式更新

把目前收到的全文保存在状态中，每收到一个片段就追加。这个示例分两次接收一条消息。

<!-- framework-tabs -->

**React**

替换 `Answer.tsx`。

```tsx
'use client';

import { useState } from 'react';
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

const first = 'Mean: $\\frac{a+b';
const rest = '}{2}$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <>
      <AIMarkdown content={content} streaming={content === first} />
      <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
        Receive the rest
      </button>
    </>
  );
}
```

**Vue**

替换 `Answer.vue`。

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

const first = 'Mean: $\\frac{a+b';
const rest = '}{2}$';
const content = ref(first);
</script>

<template>
  <AIMarkdown :content="content" :streaming="content === first" />
  <button type="button" :disabled="content !== first" @click="content += rest">Receive the rest</button>
</template>
```

**React + Mantine**

在 `Answer.tsx` 的 `'use client'` 后加入 `import { useState } from 'react';`，再替换从 `const content` 到文件末尾的代码。

```tsx
const first = 'Mean: $\\frac{a+b';
const rest = '}{2}$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} streaming={content === first} />
        <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
          Receive the rest
        </button>
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

收到第一个片段时，[公式预览](incomplete-markdown.md#formulas)只显示分子 `a+b`。点击按钮后，分母 `2` 出现，`streaming` 变为 `false`。

- 无论收到多少个片段，每条消息只使用一个组件。
- 如果 SDK 每次返回全文，直接赋值，不要追加。
- 实际应用中，用[请求状态](streaming-input.md#finish-cancel-and-start-again)控制 `streaming`。接收时设为 `true`，完成、停止或失败时设为 `false`。
- `streaming` 影响公式预览、图表和按需启用的[光标](streaming-cursor.md)。[增量解析](rendering-and-performance.md)默认开启。

<span id="next-steps"></span>
<span id="choose-your-next-task"></span>
<span id="next-steps-in-react"></span>
<span id="next-steps-in-vue"></span>
<span id="next-steps-with-mantine"></span>
<span id="下一步"></span>
<span id="接下来在-react-中做什么"></span>
<span id="接下来在-vue-中做什么"></span>
<span id="接下来在-mantine-中做什么"></span>
<span id="接下来做什么"></span>

## 后续步骤

- [流式聊天](chat.md)：接入自己的接口或 Vercel AI SDK，包含停止、重试和错误处理。
- [平滑输出](smooth-streaming.md)和[流式光标](streaming-cursor.md)
- [代码块](code-blocks.md)、[图表](diagrams.md)、[表格](tables.md)和[图片](images.md)：代码高亮、复制按钮、CSV 下载和预览。
- [样式](custom-typography.md)和[自定义组件](custom-components.md)
- [Mantine 配色方案](../reference/react-mantine.md#color-scheme-integration)
- 服务端渲染：[React](react-ssr.md) 或 [Vue](vue-ssr.md)
- API：[React](../reference/react.md)、[Vue](../reference/vue.md) 或 [Mantine](../reference/react-mantine.md)
