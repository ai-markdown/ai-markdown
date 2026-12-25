# React 服务端渲染

`AIMarkdown` 可以在服务端渲染，并在浏览器中水合，不需要额外选项。

- **完整输出**：服务端解析全部内容，返回完成的 HTML。
- **不重播**：已有内容直接显示，[平滑输出](smooth-streaming.md)也一样，只有之后追加的部分才有动画。
- **客户端组件**：包入口自带 `'use client'`。
- **Node**：服务端和构建环境需要 `>=22.12.0`。

<span id="use-a-client-boundary-in-rsc-applications"></span>
<span id="在-rsc-应用中划分客户端边界"></span>

## React Server Components

把渲染器放进客户端组件。它的内容仍会出现在服务端 HTML 中：

```tsx
'use client';

import AIMarkdown from '@ai-markdown/react';

export function MarkdownAnswer({ content }: { content: string }) {
  return <AIMarkdown content={content} />;
}
```

- 从服务端组件传入可序列化的数据，例如 `content`。
- 回调、组件映射表和预处理器放在客户端组件内部。

<span id="initial-render"></span>
<span id="render-a-stable-initial-document"></span>
<span id="渲染稳定的初始文档"></span>

## 初始渲染

服务端和客户端首次渲染要使用相同的 `content`、`documentId` 和选项。字符串不同会引发水合错误，React 会重新渲染内容。

- 不要用只有浏览器才有的值计算初始内容。
- 在 effect 中读取布局和浏览器存储，自定义组件也一样。

<span id="styles-and-initial-theme"></span>
<span id="load-styles-and-choose-the-first-theme"></span>
<span id="加载样式并确定首屏主题"></span>

## 样式与首屏主题

在框架允许导入全局 CSS 的位置导入样式表，让它们随服务端 HTML 一起加载。Next.js App Router 中通常是[根布局](chat.md?framework=react#nextjs)。

两端传入相同的 `colorScheme`、`variant` 和 `fontSize`：

```tsx
<AIMarkdown content={content} colorScheme={schemeFromCookie} />
```

- **主题存在 cookie 中**：在服务端读取，再作为 prop 传入。
- **只有浏览器知道主题**：先渲染默认主题，再在 effect 中修改 prop。
- **两端的值不同**：React 保留服务端的值，客户端要求 `dark` 时页面可能仍是浅色。

<span id="start-requests"></span>
<span id="start-requests-after-mounting"></span>
<span id="挂载后再开始请求"></span>

## 发起请求

先渲染已保存的文字，再在 effect 中继续输出。effect 不会在服务端运行：

```tsx
// Answer.tsx
'use client';

import { useEffect, useState } from 'react';
import AIMarkdown from '@ai-markdown/react';
import { resumeAnswer } from './resume-answer';

interface AnswerProps {
  id: string;
  initialContent: string;
  complete: boolean;
}

export function Answer({ id, initialContent, complete }: AnswerProps) {
  const [content, setContent] = useState(initialContent);
  const [streaming, setStreaming] = useState(!complete);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (complete) return;
    const controller = new AbortController();
    const { signal } = controller;
    resumeAnswer(id, signal, (fullText) => {
      if (!signal.aborted) setContent(fullText);
    })
      .catch(() => {
        if (!signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!signal.aborted) setStreaming(false);
      });
    return () => controller.abort();
  }, [id, complete]);

  return (
    <>
      <AIMarkdown content={content} documentId={id} streaming={streaming} />
      {failed && <p role="alert">The answer could not be completed.</p>}
    </>
  );
}
```

`resumeAnswer` 由你的应用提供。它把到目前为止的全文传给第三个参数，在结束时完成 Promise，并把 `signal` 传给请求。

设置 `key`，让另一条消息使用自己的状态：

```tsx
<Answer key={answer.id} id={answer.id} initialContent={answer.text} complete={answer.complete} />
```

- 如果数据源只发送新增文字，请把它[追加](streaming-input.md#tell-deltas-from-snapshots)到 `initialContent` 后面。
- 开发环境的 Strict Mode 会启动两次 effect，服务端需要能接受重复请求。

<span id="shared-references"></span>
<span id="account-for-shared-references"></span>
<span id="处理跨-chunk-共享引用"></span>

## 共享引用

使用[分段渲染](documents-and-references.md)时，指向其他分段的引用在挂载之后才会解析。分段 1 包含 `See [route][r].`，分段 2 定义 `[r]: /route-a`：

| 时刻           | 分段 1 显示                       |
| -------------- | --------------------------------- |
| 服务端 HTML    | 文字 `See [route][r].`            |
| 客户端首次渲染 | 相同的文字                        |
| 挂载之后       | “route”成为指向 `/route-a` 的链接 |

如果服务端 HTML 中就要解析全部引用，请把完整内容交给一个组件。

<span id="state-isolation"></span>
<span id="own-mutable-state-per-consumer"></span>
<span id="状态隔离与生命周期管理"></span>

## 状态隔离

- 消息状态要放在所属的请求或组件中。服务端的模块变量会被所有访问者共用。
- 自己编写封装组件时，不要在渲染过程中发布注册表变更。参见 [Core 契约](api/core-engine-contracts.md)。

<span id="verification"></span>
<span id="check-the-first-frames-before-release"></span>
<span id="上线前检查首屏和第一次更新"></span>

## 验证

用一条仍在生成的消息测试。除第 2 步外都使用生产构建：

| 步骤            | 检查方法                                                | 预期结果                      |
| --------------- | ------------------------------------------------------- | ----------------------------- |
| 1. 服务端 HTML  | 查看页面源代码                                          | 包含渲染后的文字              |
| 2. 水合         | 在开发构建中打开控制台                                  | 没有警告，文字和主题不变      |
| 3. 首次更新     | 在 Elements 面板选中第一段，更新后运行 `$0.isConnected` | 返回 `true`，新文字只出现一次 |
| 4. 已完成的消息 | 重新加载页面                                            | HTML 中有完整内容，不重播动画 |
| 5. 离开页面     | 输出期间离开页面                                        | 请求被取消                    |

检查隔离时，同时请求两条消息，再在其中一条的响应里搜索另一条的文字：

```sh
curl -s http://localhost:3000/answers/a > a.html &
curl -s http://localhost:3000/answers/b > b.html &
wait
grep -c 'text that only answer B contains' a.html
```

最后一条命令应输出 `0`。出现问题时，参见[水合问题](troubleshooting.md#server-html-and-hydration-differ)。
