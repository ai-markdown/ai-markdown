# 流式聊天

聊天消息组件，在生成期间显示响应内容，包含停止、重试和错误处理。

<span id="chat-message-component"></span>
<span id="stream-a-chat-response-over-sse"></span>
<span id="approach-a-single-aimarkdown-with-growing-content"></span>
<span id="what-youll-build"></span>
<span id="transport-contract-json-inside-sse"></span>
<span id="a-reader-that-survives-network-boundaries"></span>
<span id="render-with-mantine"></span>
<span id="你将构建的内容"></span>
<span id="传输契约sse-内嵌-json"></span>
<span id="抵御网络断包的读取器"></span>
<span id="能处理网络拆分的读取器"></span>
<span id="方案-a单-aimarkdown-持续累积内容"></span>
<span id="用-mantine-渲染"></span>

## 聊天消息组件

组件使用[读取 SSE](reading-sse.md) 中的两个辅助文件。把 [`chat-protocol.ts`](reading-sse.md#chat-protocol) 和 [`read-sse.ts`](reading-sse.md#read-sse-data) 复制到同一目录。

<!-- framework-tabs -->

**React**

```tsx
// ChatMessage.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';
import { parseChatEvent, requireEventStream } from './chat-protocol';
import { readSseData } from './read-sse';

export function ChatMessage({ id, prompt }: { id: string; prompt: string }) {
  const [content, setContent] = useState('');
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const current = useRef<AbortController | null>(null);

  function stop() {
    current.current?.abort();
    setPending(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    current.current = controller;
    const { signal } = controller;
    setContent('');
    setError('');
    setPending(true);

    async function run() {
      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
          body: JSON.stringify({ prompt }),
          signal,
        });
        for await (const data of readSseData(requireEventStream(response))) {
          if (signal.aborted) return;
          const event = parseChatEvent(data);
          if (event.type === 'done') return;
          if (event.type === 'error') throw new Error(event.message);
          setContent((text) => text + event.text);
        }
        throw new Error('Stream ended before the done event');
      } catch (cause) {
        if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'Chat request failed');
      } finally {
        if (!signal.aborted) setPending(false);
      }
    }

    void run();
    return () => controller.abort();
  }, [id, prompt]);

  return (
    <article aria-busy={pending}>
      {pending && !content && <p role="status">Waiting for a response…</p>}
      <AIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />
      {pending && (
        <button type="button" onClick={stop}>
          Stop
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
```

每条消息使用新的 `id`：

```tsx
<ChatMessage key={answerId} id={answerId} prompt={prompt} />
```

**Vue**

```vue
<!-- ChatMessage.vue -->
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';
import { parseChatEvent, requireEventStream } from './chat-protocol';
import { readSseData } from './read-sse';

const props = defineProps<{ id: string; prompt: string }>();
const content = ref('');
const pending = ref(true);
const error = ref('');
let current: AbortController | undefined;

function stop() {
  current?.abort();
  pending.value = false;
}

onMounted(() => {
  watch(
    [() => props.id, () => props.prompt],
    async ([, prompt], _, onCleanup) => {
      const controller = new AbortController();
      current = controller;
      const { signal } = controller;
      onCleanup(() => controller.abort());
      content.value = '';
      error.value = '';
      pending.value = true;

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
          body: JSON.stringify({ prompt }),
          signal,
        });
        for await (const data of readSseData(requireEventStream(response))) {
          if (signal.aborted) return;
          const event = parseChatEvent(data);
          if (event.type === 'done') return;
          if (event.type === 'error') throw new Error(event.message);
          content.value += event.text;
        }
        throw new Error('Stream ended before the done event');
      } catch (cause) {
        if (!signal.aborted) error.value = cause instanceof Error ? cause.message : 'Chat request failed';
      } finally {
        if (!signal.aborted) pending.value = false;
      }
    },
    { immediate: true }
  );
});
</script>

<template>
  <article :aria-busy="pending">
    <p v-if="pending && !content" role="status">Waiting for a response…</p>
    <AIMarkdown
      :content="content"
      :document-id="id"
      :streaming="pending"
      :streaming-cursor="AIMarkdownStreamingCursor"
    />
    <button v-if="pending" type="button" @click="stop">Stop</button>
    <p v-if="error" role="alert">{{ error }}</p>
  </article>
</template>
```

每条消息使用新的 `id`：

```vue
<ChatMessage :key="answerId" :id="answerId" :prompt="prompt" />
```

**React + Mantine**

使用 React 标签中的 `ChatMessage.tsx`，移除其中两个样式表，并替换渲染器：

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

在 Mantine 的 Provider 中渲染：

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

样式表按[快速开始](quick-start.md?framework=mantine#render-markdown)导入。

<!-- /framework-tabs -->

- 组件向 `POST /api/chat` 发送 `{ "prompt": "…" }`，接收 `delta` 事件，最后是 `done` 或 `error`。参见[事件格式](reading-sse.md#request-and-events)。
- 没有接口时，使用[模拟服务器](reading-sse.md#try-the-component-without-a-model)或[下面的路由](#server-route)。

<span id="stop-retry-and-error-handling"></span>
<span id="why-this-works"></span>
<span id="为什么该方案效果良好"></span>

## 停止、重试与错误处理

| 事件                      | 显示效果                   | 组件行为                            |
| ------------------------- | -------------------------- | ----------------------------------- |
| 点击停止                  | 保留已收到的文本，移除光标 | 取消请求，把 `pending` 设为 `false` |
| 新的 `id`，问题相同或不同 | 清空消息并重新开始         | 取消旧请求，发送新请求              |
| `error` 事件              | 已收到的文本和错误信息     | 结束消息                            |
| 连接在 `done` 之前关闭    | 已收到的文本和错误信息     | 视为不完整的消息                    |
| 组件卸载                  | 无                         | 取消请求                            |

- **重试**：更换 `id`，保持 `prompt` 不变。
- **迟到的文本**：每个请求检查自己的取消信号，不会写入新的消息。
- **服务端取消**：在浏览器中取消请求不一定会停止模型。服务商支持取消时，把请求信号传给它。
- **严格模式**：开发环境中，React 会把每个请求发起两次，并取消第一次。

<span id="use-an-sdk"></span>
<span id="render-incoming-text"></span>

## 接入 SDK

SDK 已经解码数据流时，把文本追加到状态中。`subscribe` 代表 SDK 的调用，返回取消函数：

<!-- framework-tabs -->

**React**

```tsx
import { useEffect, useState } from 'react';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

type Subscribe = (events: { onText: (text: string) => void; onEnd: () => void }) => () => void;

export function SdkAnswer({ subscribe }: { subscribe: Subscribe }) {
  const [content, setContent] = useState('');
  const [streaming, setStreaming] = useState(true);

  useEffect(() => {
    setContent('');
    setStreaming(true);
    return subscribe({
      onText: (text) => setContent((previous) => previous + text),
      onEnd: () => setStreaming(false),
    });
  }, [subscribe]);

  return <AIMarkdown content={content} streaming={streaming} streamingCursor={AIMarkdownStreamingCursor} />;
}
```

保持 `subscribe` 引用稳定，例如使用 `useCallback`。传入新函数会开始新的消息。

**Vue**

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

type Subscribe = (events: { onText: (text: string) => void; onEnd: () => void }) => () => void;

const props = defineProps<{ subscribe: Subscribe }>();
const content = ref('');
const streaming = ref(true);
let cancel: (() => void) | undefined;

onMounted(() => {
  cancel = props.subscribe({
    onText: (text) => (content.value += text),
    onEnd: () => (streaming.value = false),
  });
});
onBeforeUnmount(() => cancel?.());
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
</template>
```

显示新消息时，使用新的 `key`。

<!-- /framework-tabs -->

有些 SDK 每次返回全文，这时应直接赋值，不要追加。参见[增量与快照](streaming-input.md#tell-deltas-from-snapshots)。

<span id="server-route"></span>
<span id="streaming-api-route"></span>
<span id="流式-api-路由"></span>

## 服务端路由

此路由适用于 Next.js，以及使用 Web 标准 `Request` 和 `Response` 的服务端。它原样返回提问，接入时把 `generate` 替换为服务商的文本流：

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
    // Replace this iterator with the provider's text-delta iterator.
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

部署后如果文本成批到达，检查是否有代理在缓冲响应。`x-accel-buffering` 可以在兼容的代理中关闭缓冲。

<span id="nextjs-app-router-specifics"></span>
<span id="css-imports-go-in-layouttsx"></span>
<span id="nextjs-app-router-细节"></span>
<span id="在-layouttsx-中导入-css"></span>

### Next.js

消息组件以 `'use client'` 开头，自定义组件和回调也在客户端文件中定义。样式表在根布局中导入：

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

<span id="split-rendering"></span>
<span id="approach-b-chunked-rendering-with-aimarkdowndocuments"></span>
<span id="choosing-between-a-and-b"></span>
<span id="方案-b使用-aimarkdowndocuments-按-chunk-渲染"></span>
<span id="方案-a-与方案-b-的权衡选择"></span>

## 分段渲染

工具卡片等其他界面把一条消息隔开时，每个分段使用一个组件。要求见[分段渲染](documents-and-references.md)。

每段文本附带分段序号，例如 `{ "type": "section", "index": 0, "text": "…", "done": false }`，最后发送整体的 `done`。下面的函数收集各个分段，不要求按顺序到达：

```ts
// sections.ts
export interface Section {
  index: number;
  text: string;
  done: boolean;
}

export function applySection(previous: Section[], event: Section): Section[] {
  if (!Number.isSafeInteger(event.index) || event.index < 0) throw new Error('Invalid section index');
  const existing = previous.find((section) => section.index === event.index);
  if (existing?.done) throw new Error('Received text for a finished section');
  const next = { index: event.index, text: (existing?.text ?? '') + event.text, done: event.done };
  return [...previous.filter((section) => section !== existing), next].sort((a, b) => a.index - b.index);
}
```

在同一个 `AIMarkdownDocuments` 中渲染这些分段：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import type { Section } from './sections';

export function SectionedAnswer({ id, sections, pending }: { id: string; sections: Section[]; pending: boolean }) {
  return (
    <AIMarkdownDocuments>
      {sections.map((section) => (
        <AIMarkdown
          key={section.index}
          documentId={id}
          documentIndex={section.index}
          content={section.text}
          streaming={pending && !section.done}
          streamingCursor={AIMarkdownStreamingCursor}
        />
      ))}
    </AIMarkdownDocuments>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import type { Section } from './sections';

defineProps<{ id: string; sections: Section[]; pending: boolean }>();
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown
      v-for="section in sections"
      :key="section.index"
      :document-id="id"
      :document-index="section.index"
      :content="section.text"
      :streaming="pending && !section.done"
      :streaming-cursor="AIMarkdownStreamingCursor"
    />
  </AIMarkdownDocuments>
</template>
```

<!-- /framework-tabs -->

- 请求以任何方式结束时，都要把 `pending` 设为 `false`。
- 每个正在输出的分段都显示自己的光标。依次显示分段的方法见[平滑分段](documents-and-references.md#reveal-sections-one-after-another)。

<span id="verification"></span>
<span id="integration-checks"></span>
<span id="check-your-integration"></span>
<span id="集成验证核对清单"></span>
<span id="检查你的接入"></span>

## 验证

- 使用自己的接口执行[组件检查](reading-sse.md#check-the-component)，包括停止和连接中断。
- 文本到达期间更换提问，旧文本不能出现在新消息中。
- 正常完成一条没有文本的消息，等待提示和停止按钮应当消失。
- 使用分段时，测试迟到的定义、乱序的分段和空分段。

<span id="next-steps"></span>
<span id="add-smooth-reveal-without-changing-the-protocol"></span>
<span id="customize-the-cursor"></span>
<span id="在不修改协议的前提下增加平滑流式输出"></span>
<span id="smooth-the-visible-output"></span>
<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="finish-replace-and-unmount"></span>
<span id="基础流式更新"></span>
<span id="用-sse-接收流式聊天回答"></span>
<span id="启用平滑呈现"></span>
<span id="自定义封装层"></span>
<span id="结束替换与卸载"></span>
<span id="定制光标"></span>

## 后续步骤

- [平滑输出](smooth-streaming.md)
- [自定义光标](streaming-cursor.md#custom-indicator)
- [代码块](code-blocks.md)和[表格](tables.md)
- [React 服务端渲染](react-ssr.md)和 [Vue 服务端渲染](vue-ssr.md)
