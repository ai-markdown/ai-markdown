# Streaming chat

A chat message component that shows the response while it is generated, with stop, retry and error handling.

<span id="stream-a-chat-response-over-sse"></span>
<span id="approach-a-single-aimarkdown-with-growing-content"></span>
<span id="what-youll-build"></span>
<span id="transport-contract-json-inside-sse"></span>
<span id="a-reader-that-survives-network-boundaries"></span>
<span id="render-with-mantine"></span>

## Chat message component

The component uses two helpers from [Read SSE](reading-sse.md). Copy [`chat-protocol.ts`](reading-sse.md#chat-protocol) and [`read-sse.ts`](reading-sse.md#read-sse-data) next to it.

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

Use a new `id` for every message:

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

Use a new `id` for every message:

```vue
<ChatMessage :key="answerId" :id="answerId" :prompt="prompt" />
```

**React + Mantine**

Use `ChatMessage.tsx` from the React tab. Remove its two stylesheets and replace the renderer:

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

Render it inside the Mantine providers:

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

Import the stylesheets from the [quick start](quick-start.md?framework=mantine#render-markdown).

<!-- /framework-tabs -->

- It sends `{ "prompt": "…" }` to `POST /api/chat` and expects `delta` events, then `done` or `error`. See the [event format](reading-sse.md#request-and-events).
- Without an endpoint, use the [mock server](reading-sse.md#try-the-component-without-a-model) or the [route below](#server-route).

<span id="why-this-works"></span>

## Stop, retry and error handling

| Event                           | Display                                     | Component                                        |
| ------------------------------- | ------------------------------------------- | ------------------------------------------------ |
| Stop button                     | Keeps the received text, removes the cursor | Aborts the request and sets `pending` to `false` |
| New `id`, same or new prompt    | Clears the message and starts again         | Aborts the old request and sends a new one       |
| `error` event                   | Received text and the error message         | Ends the message                                 |
| Connection closed before `done` | Received text and an error message          | Treats the message as incomplete                 |
| Component unmounted             | None                                        | Aborts the request                               |

- **Retry**: change `id` and keep the same `prompt`.
- **Late text**: each request checks its own abort signal, so it cannot reach a newer message.
- **Cancel on the server**: aborting in the browser does not always stop the model. Pass the request signal to your provider if it supports cancellation.
- **Strict Mode**: in development, React starts each request twice and aborts the first.

<span id="render-incoming-text"></span>

## Use an SDK

If the SDK already decodes the stream, append its text to state. `subscribe` stands for the SDK call and returns a cancel function:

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

Keep `subscribe` stable, for example with `useCallback`. A new function starts a new message.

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

Use a new `key` for a new message.

<!-- /framework-tabs -->

Some SDKs return the full text every time. In that case, assign it instead of appending. See [Deltas and snapshots](streaming-input.md#tell-deltas-from-snapshots).

<span id="streaming-api-route"></span>

## Server route

This route works in Next.js and in servers that use the Web `Request` and `Response` types. It echoes the prompt. Replace `generate` with the text stream of your provider:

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

Start the message component with `'use client'`, and define custom components and callbacks in client files. Import the stylesheets in the root layout:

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

<span id="approach-b-chunked-rendering-with-aimarkdowndocuments"></span>
<span id="choosing-between-a-and-b"></span>

## Split rendering

Use one component per section when other UI, such as a tool card, separates parts of a message. See [Split rendering](documents-and-references.md) for the requirements.

Send the section index with each piece, for example `{ "type": "section", "index": 0, "text": "…", "done": false }`, and the overall `done` at the end. This function collects the sections, in any order:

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

Render the sections in one `AIMarkdownDocuments`:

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

- When the request ends for any reason, set `pending` to `false`.
- Each active section shows its own cursor. To reveal sections one at a time, see [smooth sections](documents-and-references.md#reveal-sections-one-after-another).

<span id="integration-checks"></span>
<span id="check-your-integration"></span>

## Verification

- Run the [component checks](reading-sse.md#check-the-component) against your endpoint, including stop and a broken connection.
- Change the prompt while text is arriving. Old text must not appear in the new message.
- Complete a message without text. The waiting message and the stop button disappear.
- With sections, test late definitions, sections out of order and an empty section.

<span id="add-smooth-reveal-without-changing-the-protocol"></span>
<span id="customize-the-cursor"></span>

## Next steps

- [Smooth output](smooth-streaming.md)
- [Custom cursor](streaming-cursor.md#custom-indicator)
- [Code blocks](code-blocks.md) and [tables](tables.md)
- [React server rendering](react-ssr.md) and [Vue server rendering](vue-ssr.md)
