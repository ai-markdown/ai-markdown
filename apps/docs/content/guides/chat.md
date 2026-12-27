# Streaming chat

Build a chat that shows each message while it is received, with stop, retry and error handling.

- **Your own endpoint** - start with the [chat message component](#chat-message-component).
- **Vercel AI SDK** - go to [Vercel AI SDK](#vercel-ai-sdk).
- **Another SDK** - go to [Other SDKs](#other-sdks).

<span id="stream-a-chat-response-over-sse"></span>
<span id="approach-a-single-aimarkdown-with-growing-content"></span>
<span id="what-youll-build"></span>
<span id="transport-contract-json-inside-sse"></span>
<span id="a-reader-that-survives-network-boundaries"></span>
<span id="render-with-mantine"></span>

## Chat message component

The example runs in a Vite app without a model. It has these files:

| File                                 | Location     | Source                                                            |
| ------------------------------------ | ------------ | ----------------------------------------------------------------- |
| `chat-protocol.ts`                   | `src/`       | [Validate the response and events](reading-sse.md#chat-protocol)  |
| `read-sse.ts`                        | `src/`       | [Parse events](reading-sse.md#read-sse-data)                      |
| `ChatMessage.tsx`, `ChatMessage.vue` | `src/`       | Below. Sends one request and shows the message                    |
| `Chat.tsx`, `Chat.vue`               | `src/`       | Below. Holds the messages and the input                           |
| `mock-chat-server.mjs`               | Project root | [Use mock data](reading-sse.md#try-the-component-without-a-model) |
| `vite.config.ts`                     | Project root | [Use mock data](reading-sse.md#try-the-component-without-a-model) |

1. Install the packages as described in [Installation](quick-start.md#installation).
2. Add the files, and render `Chat` in your `App` component.
3. Run `node mock-chat-server.mjs` in one terminal and `pnpm dev` in another.
4. Send any message. The prompts `cut`, `error` and `plain` show the failures.

<!-- framework-tabs -->

**React**

```tsx
// ChatMessage.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
import { parseChatEvent, requireEventStream } from './chat-protocol';
import { readSseData } from './read-sse';

export function ChatMessage({ id, prompt, onRetry }: { id: string; prompt: string; onRetry: () => void }) {
  const [content, setContent] = useState('');
  const [pending, setPending] = useState(true);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState('');
  const controllerRef = useRef<AbortController | null>(null);

  function stop() {
    controllerRef.current?.abort();
    setStopped(true);
    setPending(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    setContent('');
    setError('');
    setStopped(false);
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
        if (!signal.aborted) setError(cause instanceof Error && cause.message ? cause.message : 'Chat request failed');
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
      {stopped && <p role="status">Response stopped.</p>}
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={pending ? stop : onRetry}>
        {pending ? 'Stop' : 'Retry'}
      </button>
    </article>
  );
}
```

`Chat.tsx` gives every message a new `id`. **Retry** replaces the `id` and keeps the `prompt`:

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
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';
import { parseChatEvent, requireEventStream } from './chat-protocol';
import { readSseData } from './read-sse';

const props = defineProps<{ id: string; prompt: string }>();
const emit = defineEmits<{ retry: [] }>();
const content = ref('');
const pending = ref(true);
const stopped = ref(false);
const error = ref('');
let activeController: AbortController | undefined;

function stop() {
  activeController?.abort();
  stopped.value = true;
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
      stopped.value = false;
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
        if (!signal.aborted)
          error.value = cause instanceof Error && cause.message ? cause.message : 'Chat request failed';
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
    <p v-if="stopped" role="status">Response stopped.</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <button v-if="pending" type="button" @click="stop">Stop</button>
    <button v-else type="button" @click="emit('retry')">Retry</button>
  </article>
</template>
```

`Chat.vue` gives every message a new `id`. **Retry** replaces the `id` and keeps the `prompt`:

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

Use both files from the React tab. In `ChatMessage.tsx`, remove the two stylesheets and replace the renderer:

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

Render the chat inside the Mantine providers:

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

Import the stylesheets as described in [Render Markdown](quick-start.md?framework=mantine#render-markdown).

<!-- /framework-tabs -->

The component sends `{ "prompt": "…" }` to `POST /api/chat`. It expects `delta` events, then `done` or `error`. See [Request and response example](reading-sse.md#request-and-events).

<span id="why-this-works"></span>

## Stop, retry and error handling

| Event                           | Display                                      | Component                                         |
| ------------------------------- | -------------------------------------------- | ------------------------------------------------- |
| Send                            | Adds a message                               | Earlier requests continue independently           |
| `done` event                    | Keeps the text and removes the cursor        | Sets `pending` to `false`                         |
| Stop                            | Keeps the text and shows `Response stopped.` | Aborts the request and sets `pending` to `false`  |
| Retry                           | Clears only this message                     | Replaces its `id` and sends the same prompt again |
| `error` event                   | Received text and the error message          | Ends the message                                  |
| Connection closed before `done` | Received text and an error message           | Treats the message as incomplete                  |
| Component unmounted             | None                                         | Aborts the request                                |

- **Replacing a message** - changing `id` or `prompt` cancels the previous request. Each request checks its own abort signal before updating the message.
- **Cancel on the server** - aborting in the browser does not always stop the model. Pass the request signal to your provider if it supports cancellation.
- **Strict Mode** - in development, React can start a request twice and abort the first.
- **Saving messages** - if your server stores messages, include the message `id` in the request body and use it to deduplicate writes. **Retry** generates a new ID.

<span id="add-smooth-reveal-without-changing-the-protocol"></span>

### Smooth output

To reveal the text at an even pace, pass the content of `ChatMessage` through `useSmoothStream`. The **Show now** button skips the remaining animation:

<!-- framework-tabs -->

**React**

```diff
 // ChatMessage.tsx
-import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
+import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';

   const controllerRef = useRef<AbortController | null>(null);
+  const { flush, ...smooth } = useSmoothStream({ content, streaming: pending });

-    <article aria-busy={pending}>
-      {pending && !content && <p role="status">Waiting for a response…</p>}
-      <AIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />
+    <article aria-busy={smooth.streaming}>
+      {pending && !smooth.content && <p role="status">Waiting for a response…</p>}
+      <AIMarkdown {...smooth} documentId={id} streamingCursor={AIMarkdownStreamingCursor} />
+      {smooth.streaming && smooth.content && (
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

-  <article :aria-busy="pending">
-    <p v-if="pending && !content" role="status">Waiting for a response…</p>
+  <article :aria-busy="visibleStreaming">
+    <p v-if="pending && !visibleContent" role="status">Waiting for a response…</p>
     <AIMarkdown
-      :content="content"
+      :content="visibleContent"

-      :streaming="pending"
+      :streaming="visibleStreaming"

     <p v-if="error" role="alert">{{ error }}</p>
+    <button v-if="visibleStreaming && visibleContent" type="button" @click="flush">Show now</button>
```

<!-- /framework-tabs -->

After **Stop**, the request ends immediately. The message stays `aria-busy` until all received text is visible. See [Smooth output](smooth-streaming.md) for other choices.

## Vercel AI SDK

`useChat` handles requests, messages, stop and retry. Follow [Installation](quick-start.md#installation), then add the SDK packages for `ai` version 7:

<!-- framework-tabs -->

**React**

```bash
pnpm add ai@7 @ai-sdk/react zod
```

```tsx
// app/page.tsx
'use client';

import { useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { getToolName, isToolUIPart } from 'ai';
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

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
                const incomplete = !isStreaming && !part.state.startsWith('output-');
                return (
                  <aside key={partIndex}>
                    {getToolName(part)}: {incomplete ? 'incomplete' : part.state}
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
pnpm add ai@7 @ai-sdk/vue zod
```

```vue
<!-- AiChat.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import { useChat } from '@ai-sdk/vue';
import { getToolName, isToolUIPart } from 'ai';
import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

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
          <aside v-else-if="isToolUIPart(part)">
            {{ getToolName(part) }}:
            {{ isStreaming(index) || part.state.startsWith('output-') ? part.state : 'incomplete' }}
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

- **`content`** - `part.text` contains all text received so far for that part. Pass it directly. Join adjacent text parts first if they form a single Markdown block.
- **`streaming`** - turn it on only for the last message while `status` is `streaming`.
- **Tool cards** - keep the order of `message.parts`. Render text on either side of a card separately only if each section can be parsed on its own. See [Requirements](documents-and-references.md#requirements).
- **`documentId`** - the parts of a message share `message.id`, so they also share footnotes and link definitions.
- **Incomplete tools** - if the stream ends before a tool returns a result, the card shows `incomplete`. This can happen after a stop, an error or a disconnect.

### Route with a tool

The model name in this route uses the AI Gateway and needs `AI_GATEWAY_API_KEY`. For another provider, pass its model object.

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
    // Omit tool calls that ended without a result from the next request.
    messages: await convertToModelMessages(messages, { ignoreIncompleteToolCalls: true }),
    tools: { forecast },
    stopWhen: isStepCount(3), // Lets the model answer after a tool call.
    abortSignal: request.signal,
  });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) });
}
```

Do not combine this route with `ChatMessage`. The two use different event formats.

### Try it without an API key

This model calls the tool, then answers with a footnote that belongs to the first section:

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

Import `mockModel` in the route and pass it as `model`. Outside Next.js:

1. Save the route as `route.ts` in the project root, next to `mock-model.ts` and [`server.mjs`](#nodejs). Import the model from `'./mock-model.ts'`, with the extension.
2. Add `server: { proxy: { '/api': 'http://127.0.0.1:8787' } }` to `vite.config.ts`.
3. Render `Page` (React) or `AiChat` (Vue) in `App`. Run `node server.mjs` and start Vite in a second terminal.

### Smooth sections

To reveal sections in order, save [`TextPart`](smooth-streaming.md#sections-in-your-own-component) next to the page component. Replace the import that includes `AIMarkdown`, define `savedIds` after `useChat()` and render text parts with `TextPart`.

<!-- framework-tabs -->

**React**

```tsx
import { AIMarkdownDocuments } from '@ai-markdown/react';
import { TextPart } from './TextPart';

// Inside Page, after useChat():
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
import { AIMarkdownDocuments } from '@ai-markdown/vue';
import TextPart from './TextPart.vue';

// After useChat():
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

`savedIds` holds the messages that were there when the page opened. They appear at once.

<span id="use-an-sdk"></span>
<span id="render-incoming-text"></span>

## Other SDKs

If the SDK returns text deltas, append each one to state. `subscribe` stands for the SDK call and returns a cancel function:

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
    let active = true;
    const cancel = subscribe({
      onText: (text) => {
        if (active) setContent((previous) => previous + text);
      },
      onEnd: () => {
        if (active) setStreaming(false);
      },
      onError: (message) => {
        if (!active) return;
        setError(message);
        setStreaming(false);
      },
    });
    return () => {
      active = false;
      cancel();
    };
  }, [subscribe]);

  return (
    <>
      <AIMarkdown content={content} streaming={streaming} streamingCursor={AIMarkdownStreamingCursor} />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
```

Keep `subscribe` stable, for example with `useCallback`. A new function starts a new message.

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

Use a new `key` for a new message.

<!-- /framework-tabs -->

Some SDKs return the full text every time. In that case, assign it instead of appending. See [Deltas and snapshots](streaming-input.md#tell-deltas-from-snapshots).

<span id="streaming-api-route"></span>

## Server route

This route answers `ChatMessage`. It uses the Web `Request` and `Response` types and echoes the prompt. Replace `generate` with the text stream of your provider:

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

If text arrives in large bursts after deployment, check for a proxy that buffers the response. `x-accel-buffering` disables this in compatible proxies.

<span id="nextjs-app-router-specifics"></span>
<span id="css-imports-go-in-layouttsx"></span>

### Next.js

Save the route as `app/api/chat/route.ts`. Put `Chat.tsx`, `ChatMessage.tsx`, `chat-protocol.ts` and `read-sse.ts` together in `app/`. The page can stay a server component:

```tsx
// app/page.tsx
import { Chat } from './Chat';

export default function Page() {
  return <Chat />;
}
```

Move the stylesheet imports from `ChatMessage.tsx` to the root layout. `globals.css` is your own file. Remove the line if you do not have one:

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

- `AIMarkdown` works directly in a server component when all props are strings or other serializable values.
- A file that uses state, callbacks or custom components must start with `'use client'`, like `Chat.tsx` and `ChatMessage.tsx`.

### Node.js

This server runs either route without a framework. Save the route next to it as `route.ts`:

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

- Run `node server.mjs` with Node 22.18 or later. It uses the same port as the mock server, so the Vite proxy works unchanged.
- When the browser disconnects, this server aborts `request.signal`. Pass the signal to your model provider to cancel generation.
- For Nuxt, see the [Nuxt setup and route](vue-ssr.md#nuxt).

<span id="approach-b-chunked-rendering-with-aimarkdowndocuments"></span>
<span id="choosing-between-a-and-b"></span>

## Split rendering

When a tool card splits a message, use one component per section. Apply the changes below to the original [chat message component](#chat-message-component). See [Requirements](documents-and-references.md#requirements) for where to split.

Each `section` or `tool` event carries an `index`. The tool is sent twice, first without a result:

```text
data: {"type":"section","index":0,"text":"Checking the **forecast**.[^1]","done":true}

data: {"type":"tool","index":1,"name":"forecast","result":null}

data: {"type":"section","index":2,"text":"","done":false}

data: {"type":"tool","index":1,"name":"forecast","result":"12 mm"}

data: {"type":"section","index":2,"text":"Take an umbrella.\n\n[^1]: Weather service","done":true}

data: {"type":"done"}

```

Parts with different indices can arrive in any order. Send events for the same index in sequence, and send `done` only after all sections and tools have finished.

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

Render the sections and tool cards in one `AIMarkdownDocuments`:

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
            {part.name}: {part.result ?? (pending ? 'Running…' : 'No result')}
          </aside>
        )
      )}
    </AIMarkdownDocuments>
  );
}
```

Then change `ChatMessage.tsx` to keep parts instead of one text:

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
+      {pending && parts.every((part) => part.kind === 'text' && !part.markdown) && (
+        <p role="status">Waiting for a response…</p>
+      )}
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
      <aside v-else>{{ part.name }}: {{ part.result ?? (pending ? 'Running…' : 'No result') }}</aside>
    </template>
  </AIMarkdownDocuments>
</template>
```

Then change `ChatMessage.vue` to keep parts instead of one text:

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
+    <p v-if="pending && parts.every((part) => part.kind === 'text' && !part.markdown)" role="status">Waiting for a response…</p>
+    <MessageParts :id="id" :parts="parts" :pending="pending" />
```

<!-- /framework-tabs -->

- To try it, start the server from [Use mock data](reading-sse.md#try-the-component-without-a-model) and send the prompt `tool`. The changed component accepts only `section` and `tool` events, not `delta`.
- When the request ends, `pending` becomes `false`. Without smooth output, all cursors disappear immediately.
- To reveal sections in turn, keep `applyPart` and mount empty sections in order. See [Reveal sections one after another](documents-and-references.md#reveal-sections-one-after-another).

<span id="integration-checks"></span>
<span id="check-your-integration"></span>

## Verification

- Run [Test the component](reading-sse.md#check-the-component) with the mock server. With your own endpoint, simulate the same responses and a broken connection.
- While text is arriving, click **Stop**, then **Retry**. The new message must contain no text from the previous request.
- Complete a message without text. The waiting message disappears, and the Stop button becomes Retry.
- Test late definitions and sections arriving out of order. An empty first section should keep the waiting message until text or a tool card arrives, or the request ends.
- Stop before a tool returns its result. Its card should show **No result**.

<span id="customize-the-cursor"></span>

## Next steps

- [Smooth output](smooth-streaming.md)
- [Custom indicator](streaming-cursor.md#custom-indicator)
- [Code blocks](code-blocks.md) and [tables](tables.md)
- [React server rendering](react-ssr.md) and [Vue server rendering](vue-ssr.md)
