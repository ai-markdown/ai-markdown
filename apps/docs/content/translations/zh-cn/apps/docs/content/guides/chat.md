# 流式聊天

实现完整的聊天界面：边接收边显示消息，支持停止和重试，并处理出错和断线。

- **使用自己的接口**：从[聊天消息组件](#chat-message-component)开始。
- **使用 Vercel AI SDK**：直接看 [Vercel AI SDK](#vercel-ai-sdk)。
- **使用其他 SDK**：直接看[其他 SDK](#other-sdks)。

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

示例在 Vite 应用中运行，不需要模型。它包含以下文件：

| 文件                                 | 位置       | 来源                                                             |
| ------------------------------------ | ---------- | ---------------------------------------------------------------- |
| `chat-protocol.ts`                   | `src/`     | [校验响应与事件](reading-sse.md#chat-protocol)                   |
| `read-sse.ts`                        | `src/`     | [解析事件](reading-sse.md#read-sse-data)                         |
| `ChatMessage.tsx`、`ChatMessage.vue` | `src/`     | 见下文。发送一次请求并显示消息                                   |
| `Chat.tsx`、`Chat.vue`               | `src/`     | 见下文。保存消息列表和输入框                                     |
| `mock-chat-server.mjs`               | 项目根目录 | [使用模拟数据](reading-sse.md#try-the-component-without-a-model) |
| `vite.config.ts`                     | 项目根目录 | [使用模拟数据](reading-sse.md#try-the-component-without-a-model) |

1. 按[安装](quick-start.md#installation)一节添加依赖。
2. 添加这些文件，并在 `App` 组件中渲染 `Chat`。
3. 在一个终端运行 `node mock-chat-server.mjs`，在另一个终端运行 `pnpm dev`。
4. 发送任意消息。输入 `cut`、`error` 和 `plain` 可以查看各种失败情况。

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

export function ChatMessage({ id, prompt, onRetry }: { id: string; prompt: string; onRetry: () => void }) {
  const [content, setContent] = useState('');
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const controllerRef = useRef<AbortController | null>(null);

  function stop() {
    controllerRef.current?.abort();
    setPending(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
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
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={pending ? stop : onRetry}>
        {pending ? 'Stop' : 'Retry'}
      </button>
    </article>
  );
}
```

`Chat.tsx` 为每条消息生成新的 `id`。重试时更换 `id`，`prompt` 保持不变：

```tsx
// Chat.tsx
'use client';

import { useState } from 'react';
import { ChatMessage } from './ChatMessage';

export function Chat() {
  const [turns, setTurns] = useState<{ id: string; prompt: string }[]>([]);
  const [input, setInput] = useState('');

  function send() {
    if (!input.trim()) return;
    setTurns([...turns, { id: crypto.randomUUID(), prompt: input }]);
    setInput('');
  }

  // The new id clears the message and sends the same prompt again.
  function retry(id: string) {
    setTurns(turns.map((turn) => (turn.id === id ? { ...turn, id: crypto.randomUUID() } : turn)));
  }

  return (
    <main>
      {turns.map(({ id, prompt }) => (
        <section key={id}>
          <p>{prompt}</p>
          <ChatMessage id={id} prompt={prompt} onRetry={() => retry(id)} />
        </section>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <input aria-label="Message" value={input} onChange={(event) => setInput(event.target.value)} />
        <button type="submit">Send</button>
      </form>
    </main>
  );
}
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
const emit = defineEmits<{ retry: [] }>();
const content = ref('');
const pending = ref(true);
const error = ref('');
let activeController: AbortController | undefined;

function stop() {
  activeController?.abort();
  pending.value = false;
}

onMounted(() => {
  watch(
    [() => props.id, () => props.prompt],
    async ([, prompt], _, onCleanup) => {
      const controller = new AbortController();
      activeController = controller;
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
    <p v-if="error" role="alert">{{ error }}</p>
    <button v-if="pending" type="button" @click="stop">Stop</button>
    <button v-else type="button" @click="emit('retry')">Retry</button>
  </article>
</template>
```

`Chat.vue` 为每条消息生成新的 `id`。重试时更换 `id`，`prompt` 保持不变：

```vue
<!-- Chat.vue -->
<script setup lang="ts">
import { ref } from 'vue';
import ChatMessage from './ChatMessage.vue';

const turns = ref<{ id: string; prompt: string }[]>([]);
const input = ref('');

function send() {
  if (!input.value.trim()) return;
  turns.value.push({ id: crypto.randomUUID(), prompt: input.value });
  input.value = '';
}

// The new id clears the message and sends the same prompt again.
function retry(turn: { id: string }) {
  turn.id = crypto.randomUUID();
}
</script>

<template>
  <main>
    <section v-for="turn in turns" :key="turn.id">
      <p>{{ turn.prompt }}</p>
      <ChatMessage :id="turn.id" :prompt="turn.prompt" @retry="retry(turn)" />
    </section>
    <form @submit.prevent="send">
      <input v-model="input" aria-label="Message" />
      <button type="submit">Send</button>
    </form>
  </main>
</template>
```

**React + Mantine**

使用 React 标签中的两个文件。在 `ChatMessage.tsx` 中移除两个样式表，并替换渲染器：

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

在 Mantine 的 Provider 中渲染聊天组件：

```tsx
// MantineChat.tsx
'use client';

import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import { Chat } from './Chat';

const adapter = createHighlightJsAdapter(hljs);

export function MantineChat() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <Chat />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

样式表按[渲染 Markdown](quick-start.md?framework=mantine#render-markdown) 一节导入。

<!-- /framework-tabs -->

组件向 `POST /api/chat` 发送 `{ "prompt": "…" }`，接收 `delta` 事件，最后是 `done` 或 `error`。参见[请求与响应示例](reading-sse.md#request-and-events)。

<span id="stop-retry-and-error-handling"></span>
<span id="why-this-works"></span>
<span id="为什么该方案效果良好"></span>

## 停止、重试与错误处理

| 事件                        | 显示效果                   | 组件行为                            |
| --------------------------- | -------------------------- | ----------------------------------- |
| 点击停止                    | 保留已收到的文本，移除光标 | 取消请求，把 `pending` 设为 `false` |
| 新的 `id`，提问不变或已更改 | 清空消息并重新开始         | 取消旧请求，发送新请求              |
| `error` 事件                | 已收到的文本和错误信息     | 结束消息                            |
| 连接在 `done` 之前关闭      | 已收到的文本和错误信息     | 视为不完整的消息                    |
| 组件卸载                    | 无                         | 取消请求                            |

- **迟到的文本**：每个请求检查自己的取消信号，不会写入新的消息。
- **服务端取消**：在浏览器中取消请求不一定会停止模型。服务商支持取消时，把请求信号传给它。
- **严格模式**：开发环境中，React 会把每个请求发起两次，并取消第一次。

<span id="smooth-output"></span>
<span id="add-smooth-reveal-without-changing-the-protocol"></span>
<span id="在不修改协议的前提下增加平滑流式输出"></span>
<span id="smooth-the-visible-output"></span>
<span id="启用平滑呈现"></span>

### 平滑输出

需要匀速显示文字时，把 `ChatMessage` 的内容传给 `useSmoothStream`。点击 **Show now** 跳过剩余动画：

<!-- framework-tabs -->

**React**

```diff
 // ChatMessage.tsx
-import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
+import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';

   const controllerRef = useRef<AbortController | null>(null);
+  const { flush, ...smooth } = useSmoothStream({ content, streaming: pending });

-      <AIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />
+      <AIMarkdown {...smooth} documentId={id} streamingCursor={AIMarkdownStreamingCursor} />
+      {smooth.streaming && (
+        <button type="button" onClick={flush}>
+          Show now
+        </button>
+      )}
```

**Vue**

```diff
 <!-- ChatMessage.vue -->
-import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
+import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/vue';

 const pending = ref(true);
+const smooth = useSmoothStream(() => ({ content: content.value, streaming: pending.value }));
+const { content: visibleContent, streaming: visibleStreaming, flush } = smooth;

-      :content="content"
+      :content="visibleContent"

-      :streaming="pending"
+      :streaming="visibleStreaming"

     <p v-if="error" role="alert">{{ error }}</p>
+    <button v-if="visibleStreaming" type="button" @click="flush">Show now</button>
```

<!-- /framework-tabs -->

点击停止后，已收到的文字会继续显示完。其他处理方式见[平滑输出](smooth-streaming.md)。

## Vercel AI SDK

`useChat` 负责请求、消息列表、停止和重试。消息中的文本部分用 `AIMarkdown` 渲染。

<!-- framework-tabs -->

**React**

```bash
pnpm add ai @ai-sdk/react zod
```

```tsx
// app/page.tsx
'use client';

import { useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { getToolName, isToolUIPart } from 'ai';
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

export default function Page() {
  const { messages, status, error, sendMessage, stop, regenerate } = useChat();
  const [input, setInput] = useState('');
  const busy = status === 'submitted' || status === 'streaming';
  const last = messages.at(-1);
  const hasText = last?.role === 'assistant' && last.parts.some((part) => part.type === 'text' && part.text);

  return (
    <main>
      {messages.map((message, index) => {
        if (message.role === 'user') {
          return <p key={message.id}>{message.parts.map((part) => (part.type === 'text' ? part.text : ''))}</p>;
        }
        const isStreaming = status === 'streaming' && index === messages.length - 1;
        return (
          <AIMarkdownDocuments key={message.id}>
            {message.parts.map((part, partIndex) => {
              if (part.type === 'text') {
                return (
                  <AIMarkdown
                    key={partIndex}
                    content={part.text}
                    documentId={message.id}
                    streaming={isStreaming && part.state !== 'done'}
                    streamingCursor={AIMarkdownStreamingCursor}
                  />
                );
              }
              if (isToolUIPart(part)) {
                // A tool that was stopped never receives an output state.
                const stopped = !isStreaming && !part.state.startsWith('output-');
                return (
                  <aside key={partIndex}>
                    {getToolName(part)}: {stopped ? 'cancelled' : part.state}
                  </aside>
                );
              }
              return null;
            })}
          </AIMarkdownDocuments>
        );
      })}

      {busy && !hasText && <p role="status">Waiting for the answer…</p>}
      {error && <p role="alert">{error.message}</p>}
      {busy && (
        <button type="button" onClick={() => stop()}>
          Stop
        </button>
      )}
      {!busy && messages.length > 0 && (
        <button type="button" onClick={() => regenerate()}>
          Retry
        </button>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || !input.trim()) return;
          void sendMessage({ text: input });
          setInput('');
        }}
      >
        <input aria-label="Message" value={input} onChange={(event) => setInput(event.target.value)} />
        <button type="submit" disabled={busy}>
          Send
        </button>
      </form>
    </main>
  );
}
```

**Vue**

```bash
pnpm add ai @ai-sdk/vue zod
```

```vue
<!-- AiChat.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useChat } from '@ai-sdk/vue';
import { getToolName, isToolUIPart } from 'ai';
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const { messages, status, error, sendMessage, stop, regenerate } = useChat();
const input = ref('');
const busy = computed(() => status.value === 'submitted' || status.value === 'streaming');
const hasText = computed(() => {
  const last = messages.value.at(-1);
  return last?.role === 'assistant' && last.parts.some((part) => part.type === 'text' && part.text);
});

const isStreaming = (index: number) => status.value === 'streaming' && index === messages.value.length - 1;

function send() {
  if (busy.value || !input.value.trim()) return;
  void sendMessage({ text: input.value });
  input.value = '';
}
</script>

<template>
  <main>
    <template v-for="(message, index) in messages" :key="message.id">
      <p v-if="message.role === 'user'">
        <template v-for="part in message.parts">{{ part.type === 'text' ? part.text : '' }}</template>
      </p>
      <AIMarkdownDocuments v-else>
        <template v-for="(part, partIndex) in message.parts" :key="partIndex">
          <AIMarkdown
            v-if="part.type === 'text'"
            :content="part.text"
            :document-id="message.id"
            :streaming="isStreaming(index) && part.state !== 'done'"
            :streaming-cursor="AIMarkdownStreamingCursor"
          />
          <!-- A tool that was stopped never receives an output state. -->
          <aside v-else-if="isToolUIPart(part)">
            {{ getToolName(part) }}:
            {{ isStreaming(index) || part.state.startsWith('output-') ? part.state : 'cancelled' }}
          </aside>
        </template>
      </AIMarkdownDocuments>
    </template>

    <p v-if="busy && !hasText" role="status">Waiting for the answer…</p>
    <p v-if="error" role="alert">{{ error.message }}</p>
    <button v-if="busy" type="button" @click="stop()">Stop</button>
    <button v-else-if="messages.length > 0" type="button" @click="regenerate()">Retry</button>
    <form @submit.prevent="send">
      <input v-model="input" aria-label="Message" />
      <button type="submit" :disabled="busy">Send</button>
    </form>
  </main>
</template>
```

<!-- /framework-tabs -->

- **`content`**：直接传入 `part.text`。它是目前收到的全文，不要追加。
- **`streaming`**：只在 `status` 为 `streaming` 时，对最后一条消息开启。
- **工具部分**：`message.parts` 按顺序保存文本和工具。每个文本部分对应[分段渲染](documents-and-references.md)的一个分段，工具部分是分段之间的卡片。
- **`documentId`**：同一条消息的各部分共用 `message.id`，因此也共用脚注和链接定义。
- **停止的工具**：被停止的工具调用不会再有结果，因此页面显示为已取消。

<span id="route-with-a-tool"></span>

### 带工具的路由

示例中的模型名称通过 AI Gateway 调用，需要 `AI_GATEWAY_API_KEY`。使用其他服务商时，传入它的模型对象。

```ts
// app/api/chat/route.ts
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  tool,
  toUIMessageStream,
  type UIMessage,
} from 'ai';
import { z } from 'zod';

const forecast = tool({
  description: 'Get the rain forecast for a city',
  inputSchema: z.object({ city: z.string() }),
  execute: async ({ city }) => `${city}: 12 mm of rain`, // Call your weather service here.
});

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();
  const result = streamText({
    model: 'anthropic/claude-sonnet-5.6',
    // A stopped tool call has no result. Without this option, the next request fails.
    messages: await convertToModelMessages(messages, { ignoreIncompleteToolCalls: true }),
    tools: { forecast },
    stopWhen: isStepCount(3), // Lets the model answer after a tool call.
    abortSignal: request.signal,
  });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) });
}
```

- 示例使用 `ai` 的第 7 版。
- 不要把这个路由与 `ChatMessage` 一起使用，两者的事件格式不同。

<span id="try-it-without-an-api-key"></span>

### 没有 API 密钥时试用

这个模型先调用工具，再输出后续内容，其中包含第一个分段引用的脚注：

```ts
// mock-model.ts
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';

type Stream = Awaited<ReturnType<MockLanguageModelV4['doStream']>>['stream'];
type Chunk = Stream extends ReadableStream<infer T> ? T : never;

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

function text(id: string, value: string): Chunk[] {
  const pieces = value.match(/[^]{1,8}/g) ?? [];
  return [
    { type: 'text-start', id },
    ...pieces.map((delta) => ({ type: 'text-delta' as const, id, delta })),
    { type: 'text-end', id },
  ];
}

// First it calls the tool, then it answers with the result.
export const mockModel = new MockLanguageModelV4({
  doStream: async ({ prompt }) => ({
    stream: simulateReadableStream<Chunk>({
      initialDelayInMs: 500,
      chunkDelayInMs: 60,
      chunks:
        prompt.at(-1)?.role === 'tool'
          ? [
              ...text('answer', 'Take an **umbrella with you**.\n\n[^1]: Weather service'),
              { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage },
            ]
          : [
              ...text('intro', 'Checking the **forecast for Oslo**.[^1]'),
              { type: 'tool-call', toolCallId: crypto.randomUUID(), toolName: 'forecast', input: '{"city":"Oslo"}' },
              { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage },
            ],
    }),
  }),
});
```

在路由中导入 `mockModel`，并作为 `model` 传入。不使用 Next.js 时：

1. 把路由保存为项目根目录的 `route.ts`，与 `mock-model.ts` 和 [`server.mjs`](#nodejs) 放在一起。导入模型时要带扩展名，即 `'./mock-model.ts'`。
2. 在 `vite.config.ts` 中加入 `server: { proxy: { '/api': 'http://127.0.0.1:8787' } }`。
3. 运行 `node server.mjs`，再在另一个终端启动 Vite 开发服务器。

<span id="smooth-sections"></span>

### 平滑显示各分段

要让一条消息的各个分段依次匀速显示，把 [`TextPart`](smooth-streaming.md#sections-in-your-own-component) 保存到页面旁边，用它渲染文本部分：

<!-- framework-tabs -->

**React**

```tsx
const [savedIds] = useState(() => new Set(messages.map((message) => message.id)));

// In place of <AIMarkdown>:
<TextPart
  key={partIndex}
  documentId={message.id}
  text={part.text}
  live={!savedIds.has(message.id)}
  streaming={isStreaming && part.state !== 'done'}
/>;
```

**Vue**

```vue
<script setup lang="ts">
const savedIds = new Set(messages.value.map((message) => message.id));
</script>

<template>
  <!-- In place of <AIMarkdown>: -->
  <TextPart
    v-if="part.type === 'text'"
    :document-id="message.id"
    :text="part.text"
    :live="!savedIds.has(message.id)"
    :streaming="isStreaming(index) && part.state !== 'done'"
  />
</template>
```

<!-- /framework-tabs -->

`savedIds` 记录打开页面时已有的消息，它们会直接完整显示。

<span id="other-sdks"></span>
<span id="use-an-sdk"></span>
<span id="render-incoming-text"></span>
<span id="接入-sdk"></span>

## 其他 SDK

SDK 已经解码数据流时，把文本追加到状态中。`subscribe` 代表 SDK 的调用，返回取消函数：

<!-- framework-tabs -->

**React**

```tsx
import { useEffect, useState } from 'react';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

interface Events {
  onText: (text: string) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}

export function SdkAnswer({ subscribe }: { subscribe: (events: Events) => () => void }) {
  const [content, setContent] = useState('');
  const [streaming, setStreaming] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setContent('');
    setError('');
    setStreaming(true);
    return subscribe({
      onText: (text) => setContent((previous) => previous + text),
      onEnd: () => setStreaming(false),
      onError: (message) => {
        setError(message);
        setStreaming(false);
      },
    });
  }, [subscribe]);

  return (
    <>
      <AIMarkdown content={content} streaming={streaming} streamingCursor={AIMarkdownStreamingCursor} />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
```

保持 `subscribe` 引用稳定，例如使用 `useCallback`。传入新函数会开始新的消息。

**Vue**

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

interface Events {
  onText: (text: string) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}

const props = defineProps<{ subscribe: (events: Events) => () => void }>();
const content = ref('');
const streaming = ref(true);
const error = ref('');
let cancel: (() => void) | undefined;

onMounted(() => {
  cancel = props.subscribe({
    onText: (text) => (content.value += text),
    onEnd: () => (streaming.value = false),
    onError: (message) => {
      error.value = message;
      streaming.value = false;
    },
  });
});
onBeforeUnmount(() => cancel?.());
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
  <p v-if="error" role="alert">{{ error }}</p>
</template>
```

显示新消息时，使用新的 `key`。

<!-- /framework-tabs -->

有些 SDK 每次返回全文，这时应直接赋值，不要追加。参见[增量与快照](streaming-input.md#tell-deltas-from-snapshots)。

<span id="server-route"></span>
<span id="streaming-api-route"></span>
<span id="流式-api-路由"></span>

## 服务端路由

此路由响应 `ChatMessage` 的请求，使用 Web 标准的 `Request` 和 `Response`，并原样返回提问。接入时，把 `generate` 替换为服务商的文本流：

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

路由保存为 `app/api/chat/route.ts`，组件文件放在 `app/` 中。页面本身可以是服务端组件：

```tsx
// app/page.tsx
import { Chat } from './Chat';

export default function Page() {
  return <Chat />;
}
```

样式表在根布局中导入。`globals.css` 是应用自己的文件，没有时删除这一行：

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

- 只传字符串等可序列化的 props 时，可以在服务端组件中直接使用 `AIMarkdown`。
- 用到状态、回调或自定义组件时，文件要以 `'use client'` 开头，例如 `Chat.tsx` 和 `ChatMessage.tsx`。

### Node.js

下面的服务不依赖框架，可以运行本页的任意一个路由。把路由保存为同一目录下的 `route.ts`：

```js
// server.mjs
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { POST } from './route.ts';

createServer(async (incoming, outgoing) => {
  if (incoming.method !== 'POST' || incoming.url !== '/api/chat') return outgoing.writeHead(404).end();
  const controller = new AbortController();
  outgoing.on('close', () => controller.abort());
  try {
    const request = new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: Readable.toWeb(incoming),
      duplex: 'half',
      signal: controller.signal,
    });
    const response = await POST(request);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    await pipeline(Readable.fromWeb(response.body), outgoing);
  } catch (error) {
    if (controller.signal.aborted) return;
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  }
}).listen(8787, '127.0.0.1');
```

- 使用 Node 22.18 或更高版本运行 `node server.mjs`。端口与模拟服务相同，Vite 的代理配置不用修改。
- 浏览器断开连接时，模型请求随之取消。
- 使用 Nuxt 时，配置和路由见 [Nuxt](vue-ssr.md#nuxt)。

<span id="split-rendering"></span>
<span id="approach-b-chunked-rendering-with-aimarkdowndocuments"></span>
<span id="choosing-between-a-and-b"></span>
<span id="方案-b使用-aimarkdowndocuments-按-chunk-渲染"></span>
<span id="方案-a-与方案-b-的权衡选择"></span>

## 分段渲染

工具卡片把一条消息隔开时，每个分段使用一个组件。要求见[分段渲染](documents-and-references.md)。

每个事件都带有所属部分的序号。工具事件发送两次，第一次还没有结果：

```text
data: {"type":"section","index":0,"text":"Checking the **forecast**.[^1]","done":true}

data: {"type":"tool","index":1,"name":"forecast","result":null}

data: {"type":"section","index":2,"text":"","done":false}

data: {"type":"tool","index":1,"name":"forecast","result":"12 mm"}

data: {"type":"section","index":2,"text":"Take an umbrella.\n\n[^1]: Weather service","done":true}

data: {"type":"done"}

```

下面的文件校验事件并收集各个部分，不要求按顺序到达：

```ts
// message-parts.ts
import { parseChatEvent, type ChatEvent } from './chat-protocol';

export type MessagePart =
  | { kind: 'text'; index: number; markdown: string; done: boolean }
  | { kind: 'tool'; index: number; name: string; result: string | null };

type PartEvent =
  | { type: 'section'; index: number; text: string; done: boolean }
  | { type: 'tool'; index: number; name: string; result: string | null };

export function parsePartEvent(data: string): PartEvent | Exclude<ChatEvent, { type: 'delta' }> {
  const event = (JSON.parse(data) ?? {}) as Record<string, unknown>;
  const { type, index, text, done, name, result } = event;
  if (typeof index === 'number' && Number.isSafeInteger(index) && index >= 0) {
    if (type === 'section' && typeof text === 'string' && typeof done === 'boolean') {
      return { type, index, text, done };
    }
    if (type === 'tool' && typeof name === 'string' && (typeof result === 'string' || result === null)) {
      return { type, index, name, result };
    }
  }
  const other = parseChatEvent(data);
  if (other.type === 'delta') throw new Error('Expected a section or tool event');
  return other;
}

export function applyPart(previous: MessagePart[], event: PartEvent): MessagePart[] {
  const existing = previous.find((part) => part.index === event.index);
  let next: MessagePart;
  if (event.type === 'tool') {
    next = { kind: 'tool', index: event.index, name: event.name, result: event.result };
  } else {
    const section = existing?.kind === 'text' ? existing : undefined;
    if (section?.done) throw new Error('Received text for a finished section');
    next = { kind: 'text', index: event.index, markdown: (section?.markdown ?? '') + event.text, done: event.done };
  }
  return [...previous.filter((part) => part !== existing), next].sort((a, b) => a.index - b.index);
}
```

在同一个 `AIMarkdownDocuments` 中渲染分段和工具卡片：

<!-- framework-tabs -->

**React**

```tsx
// MessageParts.tsx
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import type { MessagePart } from './message-parts';

export function MessageParts({ id, parts, pending }: { id: string; parts: MessagePart[]; pending: boolean }) {
  return (
    <AIMarkdownDocuments>
      {parts.map((part) =>
        part.kind === 'text' ? (
          <AIMarkdown
            key={part.index}
            documentId={id}
            documentIndex={part.index}
            content={part.markdown}
            streaming={pending && !part.done}
            streamingCursor={AIMarkdownStreamingCursor}
          />
        ) : (
          <aside key={part.index}>
            {part.name}: {part.result ?? 'Running…'}
          </aside>
        )
      )}
    </AIMarkdownDocuments>
  );
}
```

然后修改 `ChatMessage.tsx`，用各个部分代替单一文本：

```diff
 // ChatMessage.tsx
-import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
-import { parseChatEvent, requireEventStream } from './chat-protocol';
+import { requireEventStream } from './chat-protocol';
+import { applyPart, parsePartEvent, type MessagePart } from './message-parts';
+import { MessageParts } from './MessageParts';

-  const [content, setContent] = useState('');
+  const [parts, setParts] = useState<MessagePart[]>([]);

-    setContent('');
+    let received: MessagePart[] = [];
+    setParts(received);

-          const event = parseChatEvent(data);
+          const event = parsePartEvent(data);

-          setContent((text) => text + event.text);
+          received = applyPart(received, event);
+          setParts(received);

-      {pending && !content && <p role="status">Waiting for a response…</p>}
-      <AIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />
+      {pending && parts.length === 0 && <p role="status">Waiting for a response…</p>}
+      <MessageParts id={id} parts={parts} pending={pending} />
```

**Vue**

```vue
<!-- MessageParts.vue -->
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import type { MessagePart } from './message-parts';

defineProps<{ id: string; parts: MessagePart[]; pending: boolean }>();
</script>

<template>
  <AIMarkdownDocuments>
    <template v-for="part in parts" :key="part.index">
      <AIMarkdown
        v-if="part.kind === 'text'"
        :document-id="id"
        :document-index="part.index"
        :content="part.markdown"
        :streaming="pending && !part.done"
        :streaming-cursor="AIMarkdownStreamingCursor"
      />
      <aside v-else>{{ part.name }}: {{ part.result ?? 'Running…' }}</aside>
    </template>
  </AIMarkdownDocuments>
</template>
```

然后修改 `ChatMessage.vue`，用各个部分代替单一文本：

```diff
 <!-- ChatMessage.vue -->
-import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
-import { parseChatEvent, requireEventStream } from './chat-protocol';
+import { requireEventStream } from './chat-protocol';
+import { applyPart, parsePartEvent, type MessagePart } from './message-parts';
+import MessageParts from './MessageParts.vue';

-const content = ref('');
+const parts = ref<MessagePart[]>([]);

-      content.value = '';
+      parts.value = [];

-          const event = parseChatEvent(data);
+          const event = parsePartEvent(data);

-          content.value += event.text;
+          parts.value = applyPart(parts.value, event);

-    <p v-if="pending && !content" role="status">Waiting for a response…</p>
-    <AIMarkdown
-      :content="content"
-      :document-id="id"
-      :streaming="pending"
-      :streaming-cursor="AIMarkdownStreamingCursor"
-    />
+    <p v-if="pending && parts.length === 0" role="status">Waiting for a response…</p>
+    <MessageParts :id="id" :parts="parts" :pending="pending" />
```

<!-- /framework-tabs -->

- 试用时，启动[使用模拟数据](reading-sse.md#try-the-component-without-a-model)一节的服务，并发送 `tool`。修改后的组件只接受 `section` 和 `tool` 事件，不接受 `delta`。
- 请求以任何方式结束时，`pending` 都会变为 `false`，所有光标消失。
- 需要逐段显示时，参见[依次显示分段](documents-and-references.md#reveal-sections-one-after-another)。

<span id="verification"></span>
<span id="integration-checks"></span>
<span id="check-your-integration"></span>
<span id="集成验证核对清单"></span>
<span id="检查你的接入"></span>

## 验证

- 使用自己的接口执行[测试组件](reading-sse.md#check-the-component)中的检查，包括停止和连接中断。
- 文本到达期间重试，旧文本不能出现在新消息中。
- 正常完成一条没有文本的消息，等待提示应当消失，停止按钮变为重试按钮。
- 使用分段时，测试迟到的定义、乱序的分段和空分段。

<span id="next-steps"></span>
<span id="customize-the-cursor"></span>
<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="finish-replace-and-unmount"></span>
<span id="基础流式更新"></span>
<span id="用-sse-接收流式聊天回答"></span>
<span id="自定义封装层"></span>
<span id="结束替换与卸载"></span>
<span id="定制光标"></span>

## 后续步骤

- [平滑输出](smooth-streaming.md)
- [自定义指示符](streaming-cursor.md#custom-indicator)
- [代码块](code-blocks.md)和[表格](tables.md)
- [React 服务端渲染](react-ssr.md)和 [Vue 服务端渲染](vue-ssr.md)
