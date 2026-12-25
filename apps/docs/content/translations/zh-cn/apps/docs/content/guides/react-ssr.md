# React 服务端渲染（SSR）与水合

React 适配器支持服务端渲染（SSR）与客户端水合（Hydration）。安装与样式导入请参阅 [React 快速开始](quick-start.md?framework=react)。服务端与构建工具依赖 Node `>=22.12.0`。

如果页面已经接好，可以直接做[上线检查](#check-the-first-frames-before-release)，依次对比服务端 HTML、水合后的页面和第一次更新。

<span id="render-a-stable-initial-document"></span>
<span id="initial-render"></span>
<span id="渲染稳定的初始文档"></span>

## 初始渲染

在服务端渲染与客户端首帧水合渲染中，请传入相同的初始 `content`、文档标识以及渲染配置。待应用程序在浏览器中确立其客户端生命周期之后，再开始应用来自传输层的流式更新。如果服务端已经渲染了特定字符串，切勿在首轮客户端渲染中通过仅限浏览器的变量派生不同的 Markdown 内容。

例如，服务端渲染了 `It is **raining**.`，客户端首次渲染也必须收到同一个字符串。如果收到的是 `It is **sunny**.`，React 会报告水合错误，丢弃服务端生成的元素并重新渲染。

服务端渲染会运行完整的解析流水线。增量解析属于客户端优化技术，且仅在开启 `blockMemo` 时生效。平滑流式组件会瞬间完整呈现初始内容（包括服务端输出的内容）；后续到达的追加文本则正常播放动画。挂载已经完整生成完毕的回答不会重放打字机动画。

<span id="use-a-client-boundary-in-rsc-applications"></span>
<span id="在-rsc-应用中划分客户端边界"></span>

## React Server Components

本包的 React 入口保留了 `use client` 指令。在 React Server Components（RSC）应用中，请将应用程序自身的 Hooks 以及包含函数属性的渲染器配置放置在客户端组件内部。仅跨服务端与客户端边界传递可序列化的文本源数据。

```tsx
'use client';

import AIMarkdown from '@ai-markdown/react';

export function MarkdownAnswer({ content }: { content: string }) {
  return <AIMarkdown content={content} />;
}
```

客户端组件依然能够参与服务端生成初始 HTML；该指令仅标识组件边界，绝非关闭服务端渲染的指令。

请将回调函数、自定义组件映射表以及预处理器函数保留在该边界的客户端一侧。[流式聊天示例](chat.md?framework=react)展示了应用传输层与渲染器的分离，并提供了服务端路由示例。

<span id="load-styles-and-choose-the-first-theme"></span>
<span id="styles-and-initial-theme"></span>
<span id="加载样式并确定首屏主题"></span>

## 样式与首屏主题

请在宿主框架允许的位置导入全局排版样式和 KaTeX 样式，让它们随服务端 HTML 一起加载。在 Next.js App Router 中，通常放在[根布局](chat.md?framework=react#nextjs)。

服务端和客户端首次渲染时，`colorScheme`、`variant` 和 `fontSize` 要相同。如果不同，开发环境会出现属性不一致的警告，React 会保留元素上由服务端写入的值。这时客户端虽然传了 `dark`，页面仍可能是浅色。

如果主题保存在 cookie 中，请在服务端读取，再通过 prop 传下来。如果只有浏览器知道，请先渲染默认主题，再在 effect 中修改 prop。这样首屏会短暂显示默认主题。

<span id="start-requests-after-mounting"></span>
<span id="start-requests"></span>
<span id="挂载后再开始请求"></span>

## 发起请求

先渲染已保存的文字，再从 effect 中继续接收回答。effect 不在服务端运行，因此请求只会从浏览器发出。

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

`resumeAnswer` 由应用实现。在这个例子中，它按 `id` 继续接收回答，每次把当前全文传给第三个参数，并在回答完成后结束。它还要把 `signal` 传给请求。如果数据源只发送新增文字，请[改为追加](streaming-input.md#tell-deltas-from-snapshots)，并确保正好从 `initialContent` 的末尾继续。

渲染时传入 key，让另一条回答使用自己的初始状态：

```tsx
<Answer key={answer.id} id={answer.id} initialContent={answer.text} complete={answer.complete} />
```

在开发环境中，严格模式会启动两次 effect，并取消第一次。服务端应能接受重复的续传请求。

<span id="account-for-shared-references"></span>
<span id="shared-references"></span>
<span id="处理跨-chunk-共享引用"></span>

## 共享引用

对于参与协调的各个部分，服务端与首轮水合渲染均遵循局部引用语义。仅由其他已挂载 chunk 提供的定义，将在贡献 Effect 提交执行后方可生效。延迟水合的边界在首次渲染时必须与服务端的静态快照保持一致，即便其兄弟边界此前已经提交了贡献信息。

假设两段正文使用同一个 `documentId`。第一段是 `See [route][r].`，第二段定义了 `[r]: /route-a`：

| 时机        | 第一段的显示结果                  |
| ----------- | --------------------------------- |
| 服务端 HTML | 原样显示文字 `See [route][r].`    |
| 客户端首帧  | 与服务端相同                      |
| 挂载之后    | “route”变成指向 `/route-a` 的链接 |

如果业务要求服务端输出的 HTML 必须解析所有引用，请将完整文档文本传给单一渲染器。仅在页面排版确实需要独立挂载的各个部分时才使用[文档协调](documents-and-references.md)，并为此渲染路径保持开启 React 的 `blockMemo` prop。

<span id="own-mutable-state-per-consumer"></span>
<span id="state-isolation"></span>
<span id="状态隔离与生命周期管理"></span>

## 状态隔离

请确保应用自身的会话信息与文档状态的作用域严格限定在拥有它们的请求或组件内部。自定义组件必须在服务端与客户端生成兼容一致的初始标记。浏览器测量应优先放在 Effect 中执行，避免在渲染阶段直接读取 DOM 布局。

适配器的注册表登记与贡献发布严格在已提交的 React Effect 中运行。其服务端快照在客户端水合期间有意隐藏跨 chunk 的活跃注册表数据。自定义封装层应遵循该生命周期，切勿在渲染阶段直接发布注册表变更。

集成验证清单请参阅 [React 参考](../reference/react.md#integration-checks-and-implementation-boundaries)，底层所有权规则请参阅[core 契约](api/core-engine-contracts.md)。单独的 SSR 示例本身并不涵盖所有宿主框架的具体路由、打包与部署配置。

<span id="check-the-first-frames-before-release"></span>
<span id="verification"></span>
<span id="上线前检查首屏和第一次更新"></span>

## 验证

准备一条仍在生成的回答。除水合这一步外，都使用生产构建。假设已保存的文字是 `It is **raining**.`，第一次更新会增加第二段 `Bring a coat.`。

| 步骤            | 检查方法                                                                | 预期结果                                      |
| --------------- | ----------------------------------------------------------------------- | --------------------------------------------- |
| 1. 服务端 HTML  | 查看网页源代码，或用 `curl` 请求页面                                    | 包含 `<p>It is <strong>raining</strong>.</p>` |
| 2. 水合         | 用开发构建打开页面，并查看控制台                                        | 没有水合警告，文字和主题都不变                |
| 3. 第一次更新   | 更新前在 Elements 面板中选中第一段，更新后在控制台执行 `$0.isConnected` | 第二段只出现一次，命令返回 `true`             |
| 4. 已完成的回答 | 回答完成后刷新页面                                                      | 服务端 HTML 包含完整回答，也不会重放动画      |
| 5. 离开页面     | 在生成过程中跳转到别的页面                                              | 请求被取消，其他回答不变                      |

再同时请求两条不同的回答，检查其中有没有另一条的文字：

```sh
curl -s http://localhost:3000/answers/a > a.html &
curl -s http://localhost:3000/answers/b > b.html &
wait
grep -c 'text that only answer B contains' a.html
```

请把网址和文字换成自己的。最后一条命令应输出 `0`。如果不是，请检查服务端是否把回答状态放在了模块变量中。

如果某一步不符合预期，先看[水合问题](troubleshooting.md#server-html-and-hydration-differ)。
