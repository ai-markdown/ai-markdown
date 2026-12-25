# 快速开始

安装依赖，显示一条 Markdown 回答，再随着新文本到达更新它。选一次框架，其他页面的标签也会跟着切换。

<span id="installation"></span>

## 安装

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

请使用 Vue 3.5.13 或更高的 Vue 3 版本。`@ai-markdown/vue@3.13.2` 仍接受 `^3.5.0`，所以 Vue 补丁版本较旧时，包管理器可能不会提示。在这些旧版本中，卸载平滑流式组件时可能报错。

正在从 `3.10.0` 或更早版本升级？`3.11.0` 改变了插件导入路径和主题属性，请按 [Vue 迁移指南](framework-transition.md#vue-adapter-migration)操作。

**React + Mantine**

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  react@^19 react-dom@^19 @mantine/core@^9 @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 katex mermaid@^12.4.1
```

需要 React 和 React DOM 19，以及 Mantine 9。`@ai-markdown/react-mantine` 与 `@ai-markdown/react` 要使用相同版本。已有 Mantine 应用只需补上缺少的包。

<span id="set-up-without-diagrams"></span>
<span id="不带图表的配置"></span>

默认组件能显示图表，所以即使回答中没有图表，构建工具也要求安装 `mermaid`。不想安装它时，使用[不带图表的配置](mantine-code-blocks.md#highlight-code-without-diagrams)。

<!-- /framework-tabs -->

使用 npm 时，把同一组包名交给 `npm install`。KaTeX 是必需的对等依赖。加载这些包的服务端和构建工具需要 Node `>=22.12.0`。

<span id="render-markdown"></span>

## 渲染 Markdown

保存下面的文件，在页面中渲染 `<Answer />`：

<!-- framework-tabs -->

**React**

`Answer.tsx`

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

export function Answer() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

在 Next.js 等使用 React Server Components 的应用里，文件要以 `'use client'` 开头，并在框架允许的位置导入全局 CSS。参见 [React SSR](react-ssr.md#use-a-client-boundary-in-rsc-applications)。

**Vue**

`Answer.vue`

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';
</script>

<template>
  <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />
</template>
```

**React + Mantine**

`Answer.tsx`

```tsx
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

页面上还会出现标着 `js`、带颜色的代码块。如果应用里已有 `MantineProvider`，沿用它，再把 `CodeHighlightAdapterProvider` 放在里面。适配器要在组件外创建。

<span id="what-each-stylesheet-does"></span>
<span id="每份样式的作用"></span>

样式表请保持这个顺序：

| 样式表                                  | 提供什么                                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `highlight.js/styles/github.css`        | 浅色页面的代码颜色。最先导入，让 Mantine 控制背景和间距。应用有深色模式时，还要加载一个深色主题 |
| `@mantine/core/styles.css`              | Mantine 基础样式                                                                                |
| `@mantine/code-highlight/styles.css`    | 代码块的布局和控件                                                                              |
| `@ai-markdown/react-mantine/styles.css` | Markdown 间距、图表和流式光标，代替 `@ai-markdown/styles`                                       |

<!-- /framework-tabs -->

页面上应当出现加粗的 **world** 和排好版的公式。KaTeX 样式表负责公式排版，从不显示公式的应用可以不引入。

<span id="update-the-answer"></span>

## 更新回答

把完整文本保存在状态里，每收到一段就接在后面。下面的版本会分两次收到一条回答：

<!-- framework-tabs -->

**React**

替换 `Answer.tsx`：

```tsx
import { useState } from 'react';
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const first = 'Rain **to';
const rest = 'day**. Distance: $d = vt$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <>
      <AIMarkdown content={content} />
      <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
        Receive the rest
      </button>
    </>
  );
}
```

**Vue**

替换 `Answer.vue`：

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const first = 'Rain **to';
const rest = 'day**. Distance: $d = vt$';
const content = ref(first);
</script>

<template>
  <AIMarkdown :content="content" />
  <button type="button" :disabled="content !== first" @click="content += rest">Receive the rest</button>
</template>
```

**React + Mantine**

在 `Answer.tsx` 中加入 `import { useState } from 'react';`，再把 `const content` 及之后的内容换成：

```tsx
const first = 'Rain **to';
const rest = 'day**. Distance: $d = vt$';

export function Answer() {
  const [content, setContent] = useState(first);

  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} />
        <button type="button" disabled={content !== first} onClick={() => setContent((text) => text + rest)}>
          Receive the rest
        </button>
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

一开始显示 `Rain **to`，因为粗体还没写完。点击 **Receive the rest** 后，同一个段落变成“Rain **today**.”，后面跟着一条公式。两部分属于同一条回答，所以始终只用一个组件。

如果 SDK 每次给出的是全文，就直接赋值，不要追加。

在真实的聊天中，还要在回答生成期间把 `streaming` 设为 `true`，结束时设为 `false`。光标、公式预览和图表据此判断后面是否还有文字。无论是否传入它，`content` 变化时页面都会更新。

<span id="next-steps"></span>
<span id="choose-your-next-task"></span>
<span id="next-steps-in-react"></span>
<span id="next-steps-in-vue"></span>
<span id="next-steps-with-mantine"></span>
<span id="下一步"></span>
<span id="接下来在-react-中做什么"></span>
<span id="接下来在-vue-中做什么"></span>
<span id="接下来在-mantine-中做什么"></span>

## 接下来做什么

| 想做什么                     | 看哪里                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 接入聊天接口，处理停止和错误 | [React 聊天](streaming-chat-example.md) · [Vue 聊天](vue-streaming.md) · [在聊天中使用 Mantine](streaming-chat-example.md#render-with-mantine) |
| 平滑显示文字或显示光标       | [平滑输出](smooth-streaming.md) · [流式光标](streaming-cursor.md)                                                                              |
| 高亮代码，让读者复制         | [代码块](code-blocks.md)                                                                                                                       |
| 添加表格下载、图表或图片预览 | [图表、图片与表格](rich-components.md) · [Mantine 图表](mantine-code-blocks.md)                                                                |
| 改变某个元素的外观或行为     | [React 组件](custom-components.md) · [Vue 组件与插槽](vue-customization.md) · [Mantine 组件](../reference/react-mantine.md#custom-components)  |
| 跟随 Mantine 应用的配色      | [配色方案集成](../reference/react-mantine.md#color-scheme-integration)                                                                         |
| 在服务端渲染                 | [React](react-ssr.md) · [Vue，含 `<KeepAlive>` 和 `<Suspense>`](vue-ssr.md)                                                                    |
| 查询属性或导入路径           | [React](../reference/react.md) · [Vue](../reference/vue.md) · [Mantine](../reference/react-mantine.md)                                         |

在 React 和 Vue 中，不添加相应组件时，表格没有按钮，代码围栏显示为普通文本。
