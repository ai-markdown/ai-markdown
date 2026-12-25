# 流式聊天

边生成边显示聊天回答。读者可以停止和重试，连接失败时会看到错误提示。

请先按[快速开始](quick-start.md)显示出一段 Markdown。如果 SDK 直接给你文本，不需要自己读取 HTTP 流，请看[SDK 返回文本时](#text-from-an-sdk)。

<span id="build-the-chat-message"></span>
<span id="stream-a-chat-response-over-sse"></span>
<span id="approach-a-single-aimarkdown-with-growing-content"></span>
<span id="what-youll-build"></span>
<span id="transport-contract-json-inside-sse"></span>
<span id="a-reader-that-survives-network-boundaries"></span>
<span id="你将构建的内容"></span>
<span id="传输契约sse-内嵌-json"></span>
<span id="抵御网络断包的读取器"></span>
<span id="能处理网络拆分的读取器"></span>
<span id="方案-a单-aimarkdown-持续累积内容"></span>

## 编写聊天消息组件

把三个文件放在一起：

1. [`chat-protocol.ts`](reading-sse.md#chat-protocol) 检查响应和每个事件。
2. [`read-sse.ts`](reading-sse.md#read-sse-data) 从网络数据中读出完整事件。
3. 下面的消息组件发送请求并显示回答。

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

每次回答都使用新的 `id`：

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

每次回答都使用新的 `id`：

```vue
<ChatMessage :key="answerId" :id="answerId" :prompt="prompt" />
```

**React + Mantine**

<span id="render-with-mantine"></span>
<span id="用-mantine-渲染"></span>

使用 React 标签中的 `ChatMessage.tsx`，去掉其中两份样式表，并更换渲染器：

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

再把消息放进 Mantine 的 Provider。应用里已经有这些 Provider 时，直接在其中渲染 `ChatMessage`。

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

组件向 `POST /api/chat` 发送 `{ "prompt": "…" }`，接收带文字的 `delta` 事件，最后收到 `done` 或 `error`。参见[请求与响应格式](reading-sse.md#request-and-events)。还没有接口时，可以用[模拟服务器](reading-sse.md#try-the-component-without-a-model)或[下面的路由](#add-a-server-route)。

<span id="stop-retry-and-errors"></span>
<span id="why-this-works"></span>
<span id="为什么该方案效果良好"></span>

## 停止、重试与错误

| 发生了什么                  | 读者看到                   | 组件做了什么                        |
| --------------------------- | -------------------------- | ----------------------------------- |
| 读者点击停止                | 已收到的文字保留，光标消失 | 取消请求，把 `pending` 设为 `false` |
| 传入新的 `id`，问题可以不变 | 回答清空，重新开始显示     | 取消旧请求，发起新请求              |
| 服务器发来 `error`          | 已收到的文字和错误信息     | 结束这条回答                        |
| 连接在 `done` 之前断开      | 已收到的文字和错误提示     | 按未完成的回答处理                  |
| 组件被移除                  | 无                         | 取消请求                            |

要重试，请保持 `prompt` 不变，换一个 `id`。

每个请求都会检查自己的取消信号，所以迟到的文字不会混进新的回答。`streaming` 跟随 `pending`，停止、出错或断开后都会变为 `false`。库不会设置 `aria-busy`，示例把它设在消息容器上。

在浏览器中取消请求，不一定能让模型停下。模型服务的接口支持取消时，请把服务端的请求信号传给它。在开发环境中，React 严格模式会把每个请求发起两次，并取消第一次。

<span id="text-from-an-sdk"></span>
<span id="render-incoming-text"></span>

## SDK 返回文本时

SDK 已经解码好数据流时，把完整文本保存在状态里，每收到一段就接上。下面的 `subscribe` 代表你的 SDK 调用，它返回一个用来取消的函数。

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

请让 `subscribe` 保持不变，例如使用 `useCallback`。换成新函数就会开始一条新回答。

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

显示新的回答时，请给组件换一个 `key`。

<!-- /framework-tabs -->

这里假定每次回调只给出新增的文字。有些 SDK 每次都给出整条回答，追加之前请先[区分这两种情况](streaming-input.md#tell-deltas-from-snapshots)。

<span id="add-a-server-route"></span>
<span id="streaming-api-route"></span>
<span id="流式-api-路由"></span>

## 添加服务端路由

这个路由可以用在 Next.js，以及任何使用 Web 标准 `Request` 和 `Response` 的服务端。它会原样返回提问，所以没有模型也能运行。接入时只需把 `generate` 换成模型服务的文本流。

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

每次 `pull` 只发送一个事件，客户端读多快，路由就产出多快。`x-accel-buffering` 请求兼容的代理不要攒着文字。如果部署后文字仍然成批到达，请检查链路中是否有代理在缓冲。

<span id="use-it-in-a-nextjs-app"></span>
<span id="nextjs-app-router-specifics"></span>
<span id="css-imports-go-in-layouttsx"></span>
<span id="nextjs-app-router-细节"></span>
<span id="在-layouttsx-中导入-css"></span>

### 在 Next.js 应用中使用

消息组件要放在以 `'use client'` 开头的文件中。自定义组件、预处理器和 URL 回调也要在那里定义，因为函数不能从服务端组件传过来。请在根布局中导入样式表，这样顺序是确定的：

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

<span id="show-an-answer-in-several-sections"></span>
<span id="approach-b-chunked-rendering-with-aimarkdowndocuments"></span>
<span id="choosing-between-a-and-b"></span>
<span id="方案-b使用-aimarkdowndocuments-按-chunk-渲染"></span>
<span id="方案-a-与方案-b-的权衡选择"></span>

## 把一条回答分段显示

只有服务端知道一段完整内容在哪里结束时才这样做，例如中间夹着工具卡片。一次网络读取不是这样的边界。请先看[什么时候拆分回答](documents-and-references.md)。

每次发送文字时带上分段的序号，例如 `{ "type": "section", "index": 0, "text": "…", "done": false }`，所有分段完成后再发送整体的 `done`。下面的函数把一个事件并入列表，分段乱序到达时也能处理：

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

渲染这个列表：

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

请求、停止和错误处理沿用聊天消息组件的写法。无论请求怎样结束，`pending` 都会变为 `false`，不会有分段一直停在生成状态。

多个分段可以同时生成，这时每段都会显示光标。要让它们依次显示，请使用[平滑分段](documents-and-references.md#reveal-sections-one-after-another)。

<span id="improve-the-answer"></span>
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

## 继续完善

| 想要的效果       | 看哪里                                            |
| ---------------- | ------------------------------------------------- |
| 让文字匀速出现   | [平滑输出](smooth-streaming.md)                   |
| 更换光标         | [流式光标](streaming-cursor.md#custom-indicators) |
| 高亮并复制代码   | [代码块](code-blocks.md)                          |
| 把表格下载为 CSV | [表格](tables.md)                                 |
| 在服务端渲染页面 | [React SSR](react-ssr.md) · [Vue SSR](vue-ssr.md) |

以上改动都不影响请求代码。

<span id="check-your-integration"></span>
<span id="integration-checks"></span>
<span id="集成验证核对清单"></span>

## 检查你的接入

- 接上自己的接口后，按[组件检查表](reading-sse.md#check-the-component)试一遍，重点试停止和中途断开。
- 文字到达期间更换提问。旧回答不能再往新回答里添加内容。
- 试一次没有任何文字的正常完成。等待提示和停止按钮都应当消失。
- 使用分段时，试一试定义最后才到、分段乱序到达，以及某一段始终没有文字。
