# React 接入 SSE 聊天

本例用 React 客户端接收 Next.js 路由返回的流式回答。使用 Vue 时，请参阅 [Vue 流式聊天示例](vue-streaming.md#stream-a-chat-response-over-sse)。两端共用[读取 SSE 事件](reading-sse.md)中的两份传输文件。依赖版本见[包安装配置](getting-started.md)。

传输层把字节转换成文本增量，并处理取消、错误与完成。组件累积这些增量，再把完整字符串传给渲染器。

常规的助手回复，每条消息使用一个 `<AIMarkdown>` 实例。仅在各个逻辑章节能独立解析，并且需要单独的 UI 或元数据时，才拆分为多个渲染器。一次网络读取可能停在字符、SSE 事件、代码块围栏或数学公式的中间，不能当作 Markdown 的边界。

示例基于 React 19、浏览器原生的 Fetch/Streams API 以及与 Next.js 兼容的 Route Handler。安装 React 适配器、提供排版样式表的 `@ai-markdown/styles`，并在导入样式时显式安装 KaTeX：

```sh
pnpm add @ai-markdown/react @ai-markdown/styles katex
```

<span id="what-youll-build"></span>

## 你将构建的内容

下方的单条消息完整链路实现了以下功能：

- 接收 JSON 请求体、返回 SSE 响应的 `POST /api/chat` 接口。
- 共用的响应检查和 SSE 读取器。连接在收到 `done` 之前关闭，按错误处理。
- 具备取消旧请求、忽略过时更新、在新轮次清空状态并在出错后保留已收到文本的 React Effect。
- 首段可见文字出现前显示等待提示；生成期间显示流式光标和停止按钮。

把下面的文件放在同一目录：

| 文件               | 获取位置                                                         |
| ------------------ | ---------------------------------------------------------------- |
| `chat-protocol.ts` | [检查响应和事件](reading-sse.md#chat-protocol)                   |
| `read-sse.ts`      | [从字节中读出完整事件](reading-sse.md#read-sse-data)             |
| `ChatMessage.tsx`  | [下方的组件](#approach-a-single-aimarkdown-with-growing-content) |

路由放在 [`app/api/chat/route.ts`](#streaming-api-route)。

该接口内部使用了一个确定性的 Echo 生成器，无需配置 LLM 账号即可直接运行。你只需将该生成器替换为对应模型供应商的增量迭代器即可。身份鉴权、会话持久化和模型选择由你的业务应用自行管理。

<span id="transport-contract-json-inside-sse"></span>

## 传输契约：SSE 内嵌 JSON

每个事件携带一个 JSON 对象。`delta` 包含新增文本，最后以 `done` 结束，出错时发送带消息的 `error`。JSON 编码可以避免 Markdown 中的换行和反斜杠与 SSE 的行尾混淆。[共享 SSE 指南](reading-sse.md#request-and-events)给出了完整的请求与响应，以及 [`chat-protocol.ts`](reading-sse.md#chat-protocol)。

<span id="a-reader-that-survives-network-boundaries"></span>

<span id="抵御网络断包的读取器"></span>

## 能处理网络拆分的读取器

`readSseData` 会接好被网络读取拆开的字符、行和事件，再逐条交出完整的 `data`。从共享指南复制 [`read-sse.ts`](reading-sse.md#read-sse-data)，那里还说明了读取器的适用范围，并附有[测试](reading-sse.md#client-checks)。

如果 SDK 已经解码了流，直接使用它输出的文本，不需要这两份文件。

<span id="approach-a-single-aimarkdown-with-growing-content"></span>

## 方案 A：单 `<AIMarkdown>` 持续累积内容

当 `id` 或 `prompt` 改变时，组件会启动新请求。清理函数会中止上一次请求，每次更新前也会检查该请求的 `signal`，因此迟到的响应无法改动新消息。开发环境下严格模式（Strict Mode）重放 Effect 时，客户端同样依靠这一步保证安全。

```tsx
// ChatMessage.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import { readSseData } from './read-sse';
import { parseChatEvent, requireEventStream } from './chat-protocol';

interface ChatMessageProps {
  id: string;
  prompt: string;
}

type Status = 'waiting' | 'streaming' | 'done' | 'stopped' | 'error';

export function ChatMessage({ id, prompt }: ChatMessageProps) {
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<Status>('waiting');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    abortRef.current = controller;
    setContent('');
    setError(null);
    setStatus('waiting');

    async function run() {
      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
          body: JSON.stringify({ prompt }),
          signal: controller.signal,
        });
        for await (const data of readSseData(requireEventStream(response))) {
          if (controller.signal.aborted) return;
          const event = parseChatEvent(data);
          if (event.type === 'error') throw new Error(event.message);
          if (event.type === 'done') {
            setStatus('done');
            return;
          }
          setContent((previous) => previous + event.text);
          setStatus('streaming');
        }
        throw new Error('Stream ended before the done event');
      } catch (cause) {
        // Stop, a new prompt and unmounting all abort this request.
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : 'Chat request failed');
        setStatus('error');
      }
    }

    void run();
    return () => controller.abort();
  }, [id, prompt]);

  function stop() {
    abortRef.current?.abort();
    setStatus('stopped');
  }

  const pending = status === 'waiting' || status === 'streaming';
  return (
    <section className="chat-message" aria-label="Assistant message" aria-busy={pending}>
      {pending && content === '' && <p role="status">Waiting for a response…</p>}
      <AIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />
      {pending && (
        <button type="button" onClick={stop}>
          Stop
        </button>
      )}
      {status === 'stopped' && <p role="status">Response stopped.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
```

在调用处请使用稳定的组件 key。对于全新的独立请求或重新生成轮次，传入新的请求 key 可以防止上一轮的状态在 Effect 重置之前闪现：

```tsx
<ChatMessage key={requestId} id={messageId} prompt={prompt} />
```

中止客户端请求并不代表服务端模型提供商已经停止计费计算。当供应商 API 支持取消时，请将服务端的 request signal 传递给模型提供商。严格模式可能在 Effect 重放期间启动并中止请求；执行持久化副作用的后端应具备自己的请求标识与幂等策略。

<span id="render-with-mantine"></span>

### 用 Mantine 渲染

保留上面的请求代码。完成 [Mantine 快速开始](quick-start.md?framework=mantine)后，替换 `ChatMessage.tsx` 中的渲染器：

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

然后在外层加上 Provider：

```tsx
// MantineChat.tsx
'use client';

import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import { ChatMessage } from './ChatMessage';

const adapter = createHighlightJsAdapter(hljs);

export function MantineChat({ id, prompt }: { id: string; prompt: string }) {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <ChatMessage key={id} id={id} prompt={prompt} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

样式按快速开始导入，不再使用 `@ai-markdown/styles/markdown.css`。如果应用已经配置了这些 Provider，直接在其中渲染 `ChatMessage`。

<span id="why-this-works"></span>

### 为什么该方案效果良好

React 适配器接收的是累积的完整内容，因此未修改的前缀能够享受增量解析和块级缓存。能否命中仍然取决于源文本语法：未闭合的语法结构或未解析的引用可能会导致活动尾部较长。该示例并不保证每 Token 耗费恒定计算量。

`streaming` 状态在等待输入或接收数据期间持续为 true，在完成、停止或出错时变为 false。内置光标在缺少合适文本锚点时会主动隐去，因此显式的等待段落覆盖了首个 Token 产生前的状态。`aria-busy` 传达了消息的活动状态，避免将每个 Token 都变成屏幕阅读器的动态播报。

`documentId` 为脚注和允许的 HTML ID 提供了稳定的命名空间。单一实例不需要注册表容器；该消息内部的引用直接在同一份解析树中就能被正确定位。

<span id="nextjs-app-router-specifics"></span>

## Next.js App Router 细节

请将交互式请求状态和包含函数的渲染器配置放置在客户端组件（Client Component）中。React 适配器发布的入口保留了其客户端边界，但应用程序自身的 Hook 和回调函数仍需要放置在客户端模块中。切勿尝试跨服务端与客户端的可序列化 props 边界传递组件函数、预处理器或 URL 校验回调；请在客户端封装层中定义它们。

<span id="css-imports-go-in-layouttsx"></span>

### 在 `layout.tsx` 中导入 CSS

根布局是确立样式表加载顺序最清晰的位置：

```tsx
// app/layout.tsx
import type { ReactNode } from 'react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
import './globals.css';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

也可以在组件内导入样式。使用上面的 Mantine 示例时，需要设置 Provider 和适配器，并按 [Mantine 样式清单](../reference/react-mantine.md#css-dependencies)的顺序导入样式。将 highlight.js 的配色主题放在 Mantine 样式之前。

<span id="streaming-api-route"></span>

### 流式 API 路由

该路由使用了 Web 标准的 `Request`、`Response` 与 `ReadableStream` 类型。每次 pull 只发送一个事件。流需要数据时才产出下一个事件，不会一次把整条回答放进队列：

```ts
// app/api/chat/route.ts
export async function POST(request: Request) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'Expected JSON' }, { status: 400 });
  }
  const prompt = input && typeof input === 'object' && 'prompt' in input ? input.prompt : undefined;
  if (typeof prompt !== 'string' || prompt.length === 0) {
    return Response.json({ error: 'A prompt is required' }, { status: 400 });
  }

  async function* generate() {
    const answer = `# Echo\n\n${prompt}\n`;
    // 把这个迭代器替换为模型供应商的文本增量迭代器。
    for (const character of answer) {
      if (request.signal.aborted) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
      if (request.signal.aborted) return;
      yield character;
    }
  }

  const iterator = generate();
  const encoder = new TextEncoder();
  let cancelled = false;
  const encode = (event: object) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await iterator.next();
        if (cancelled) return;
        if (request.signal.aborted) {
          controller.close();
          return;
        }
        if (next.done) {
          controller.enqueue(encode({ type: 'done' }));
          controller.close();
        } else {
          controller.enqueue(encode({ type: 'delta', text: next.value }));
        }
      } catch {
        if (!cancelled) {
          controller.enqueue(encode({ type: 'error', message: 'Generation failed' }));
          controller.close();
        }
      }
    },
    async cancel() {
      cancelled = true;
      await iterator.return(undefined);
    },
  });

  return new Response(body, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
    },
  });
}
```

这里的缓冲响应头仅是对兼容代理服务器的提示，并非端到端的传输保障。如果部署后内容仍然一大批一大批地到达，请检查网络链路上的中间代理。平滑流式输出可以调整视觉展示节奏，但无法在网络真正送达之前凭空生成内容。

<span id="approach-b-chunked-rendering-with-aimarkdowndocuments"></span>

## 方案 B：使用 `<AIMarkdownDocuments>` 按 chunk 渲染

独立渲染器适用于能够独立解析且具有各自元数据、控制按钮或生命周期的逻辑章节。服务端必须明确暴露这些逻辑边界，不能将每一次底层的网络读取直接当作独立的 Markdown 文档片段。

推荐的应用层事件格式为 `{ type: 'chunk', index, text, done }`，其中 `text` 属于该逻辑章节的增量，`done` 标记该章节结束。在更新状态之前请先进行校验。保持服务端索引稳定；如果 chunk 乱序到达，请显式排序：

```tsx
interface Chunk {
  index: number;
  text: string;
  done: boolean;
}
interface ChunkEvent {
  type: 'chunk';
  index: number;
  text: string;
  done: boolean;
}

function applyChunk(previous: Chunk[], event: ChunkEvent): Chunk[] {
  if (!Number.isSafeInteger(event.index) || event.index < 0) throw new Error('Invalid chunk index');
  const existing = previous.find((chunk) => chunk.index === event.index);
  if (existing?.done) throw new Error('Received content for a completed chunk');
  const next = {
    index: event.index,
    text: (existing?.text ?? '') + event.text,
    done: event.done,
  };
  return [...previous.filter((chunk) => chunk.index !== event.index), next].sort((a, b) => a.index - b.index);
}
```

请求取消、HTTP 校验、SSE 读取器以及整体的完成/错误处理与方案 A 保持一致。全局的 `done` 事件应当在所有逻辑章节均传输完毕后方才到达。在出错或取消时，请清除状态中的活跃标记，避免任何 chunk 永久处于生成中状态。

```tsx
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/react';

function ChunkedMessage({ id, chunks, pending }: { id: string; chunks: Chunk[]; pending: boolean }) {
  return (
    <AIMarkdownDocuments>
      {chunks.map((chunk) => (
        <AIMarkdown
          key={chunk.index}
          documentId={id}
          documentIndex={chunk.index}
          content={chunk.text}
          streaming={pending && !chunk.done}
          streamingCursor={AIMarkdownStreamingCursor}
        />
      ))}
    </AIMarkdownDocuments>
  );
}
```

每个活跃的 chunk 只要拥有合法的文本锚点，就会获得一个光标。该示例允许同时存在多个活跃 chunk；只有当服务端严格串行推送时，才能保证仅有最后一个 chunk 在流式生成。如果多个分段同时接收内容，但希望逐段显示、始终只有一处在出字，请使用文档级的轮流显示。

跨 chunk 协调负责共享脚注编号与引用定义。它**不会**拼接跨组件被切断的段落、延续列表序号，也不会闭合在另一个实例中打开的代码围栏。请保持 `blockMemo` 开启；关闭后，每个 chunk 都会独立渲染，不再参与协调。`documentIndex` 负责对已挂载 chunk 的注册表贡献进行排序，但无法保留已卸载 chunk 的定义。在引入虚拟化之前，请阅读[多段回答与共享引用](documents-and-references.md)。

<span id="add-smooth-reveal-without-changing-the-protocol"></span>

## 在不修改协议的前提下增加平滑流式输出

将原始累积的源文本传给平滑外壳组件，或使用 Hook 编写自定义封装层。其返回的 `streaming` 描述的是视觉呈现状态，该状态在数据源结束之后仍可能持续保持活跃：

```tsx
import AIMarkdown, { useSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';

function SmoothMessage({ content, pending }: { content: string; pending: boolean }) {
  const { flush, ...visible } = useSmoothStream({ content, streaming: pending, pacing: 'balanced' });
  return (
    <div aria-busy={visible.streaming}>
      <AIMarkdown {...visible} streamingCursor={AIMarkdownStreamingCursor} />
      {visible.streaming && (
        <button type="button" onClick={flush}>
          Show available text
        </button>
      )}
    </div>
  );
}
```

若新到达的内容需要播放打字动画，请以空内容挂载组件。以非空内容挂载时，传入的文本会立即完整显示，这样水合结果才能一致，滚回旧消息时也不会重新播放。在协调队列中，等待输入期间请使用 `smoothWaiting` 挂载空占位组件；否则 `streaming` 为 `false` 的空 chunk 会被当作已完成。关于排空回调、结束判定、字素边界以及减少动画偏好支持，请参阅[平滑流式输出指南](smooth-streaming.md)。

<span id="choosing-between-a-and-b"></span>

## 方案 A 与方案 B 的权衡选择

| 业务诉求                 | 累积消息                   | 逻辑 chunk                            |
| ------------------------ | -------------------------- | ------------------------------------- |
| 最简单的状态与请求管理   | 单个字符串与单一渲染器     | 管理各个章节的状态与顺序              |
| 跨传输增量的复杂语法     | 解析前先累积完字符串       | 必须在各个独立章节内部完成累积        |
| 贯穿整条消息的引用解析   | 单一解析器直接解析全部内容 | 需要注册表容器并共享文档 ID           |
| 各章节独立的控制或元数据 | 需要在应用层建立对应结构   | 天然契合的组件边界                    |
| 列表虚拟滚动             | 保持消息始终挂载           | 需要处理 chunk 卸载导致的定义贡献丢失 |
| 平滑视觉展开             | 单个 Hook 或外壳即可       | 可选用按挂载顺序的轮流呈现机制        |

<span id="integration-checks"></span>

## 集成验证核对清单

先运行[读取器测试](reading-sse.md#client-checks)。它覆盖被拆开的字符与事件、格式错误的数据、不符的响应类型以及缺少 `done` 的情况。同一节还提供了模拟服务器，可以用来试用组件。

在组件中点击停止按钮，在文字到达期间更换提问，再试一次没有正文的正常完成。旧请求不能向新轮次追加内容；任何终态都必须清除 `streaming`。对于多 chunk 模式，还需验证后置定义、乱序到达、重复完成信号以及从未接收到任何文本的空章节。

保持组件和策略函数引用稳定，切勿在 Markdown 源码末尾强行拼接光标符号。如果高频更新导致页面卡顿，在应用层建立有界的增量合并缓冲是延迟与性能之间合理的工程权衡；请测量性能并确保在结束时 flush 最终内容。块级缓存能够显著减少重复工作，但无法彻底消除每次内容更新带来的开销。
