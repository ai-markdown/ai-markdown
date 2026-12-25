# React 快速开始

在 React 中显示一条 Markdown 回答，再随着新文本到达更新它。

需要 React 和 React DOM 19。加载这个包的服务端和构建工具需要 Node `>=22.12.0`。

<span id="installation"></span>

## 安装

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

使用 npm 时，把同一组包名交给 `npm install`。`@ai-markdown/react` 会自动安装 Core 和 Engine。KaTeX 是必需的对等依赖。图表是可选功能，这里不用安装 Mermaid。

<span id="render-markdown"></span>

## 渲染 Markdown

把下面的代码保存为 `Answer.tsx`，在页面中渲染 `<Answer />`：

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

export function Answer() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

页面上应当出现加粗的 **world** 和排好版的公式。`markdown.css` 提供正文样式。KaTeX 样式表负责公式排版，从不显示公式的应用可以不引入。

在 Next.js 等使用 React Server Components 的应用里，把组件放在以 `'use client'` 开头的文件中，并在框架允许的位置导入全局 CSS。参见 [React SSR](react-ssr.md#use-a-client-boundary-in-rsc-applications)。

<span id="update-the-answer"></span>

## 更新回答

把完整文本保存在状态里，每收到一段就接在后面。用下面的版本替换 `Answer.tsx`，它会分两次收到一条回答：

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

一开始显示 `Rain **to`，因为粗体还没写完。点击 **Receive the rest** 后，同一个段落变成“Rain **today**.”，后面跟着一条公式。两部分属于同一条回答，所以始终只用一个 `<AIMarkdown>`。

在真实的聊天中，还要在回答生成期间传入 `streaming={true}`，结束时改为 `streaming={false}`。光标、公式预览和图表等功能据此判断后面是否还有文字。无论是否传入它，`content` 变化时页面都会更新。

<span id="choose-your-next-task"></span>
<span id="下一步"></span>
<span id="next-steps-in-react"></span>

## 接下来在 React 中做什么

- **接入聊天接口**：[制作流式聊天消息](streaming-chat-example.md)，包含停止和错误处理。
- **添加表格下载、代码高亮或图表**：[只注册需要的组件](rich-components.md)。不注册时，表格没有按钮，代码围栏显示为普通文本。
- **改变某个元素**：[使用自己的 React 组件](custom-components.md)。
- **在服务端渲染**：[让服务端与客户端的首次渲染一致](react-ssr.md)。
- **查询属性或导入路径**：[React 参考](../reference/react.md)。
