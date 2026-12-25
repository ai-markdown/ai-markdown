# Streaming chat

Show a chat answer while it is being generated. The reader can stop it, try again, and sees an error when the connection fails.

Start from a page that already renders Markdown with the [quick start](quick-start.md). If your SDK gives you text instead of an HTTP stream, go to [text from an SDK](#text-from-an-sdk).

<span id="stream-a-chat-response-over-sse"></span>
<span id="approach-a-single-aimarkdown-with-growing-content"></span>
<span id="what-youll-build"></span>
<span id="transport-contract-json-inside-sse"></span>
<span id="a-reader-that-survives-network-boundaries"></span>

## Build the chat message

Place three files together:

1. [`chat-protocol.ts`](reading-sse.md#chat-protocol) checks the response and each event.
2. [`read-sse.ts`](reading-sse.md#read-sse-data) reads complete events from the network.
3. The message component below sends the request and displays the answer.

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

Use a new `id` for every answer:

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

Use a new `id` for every answer:

```vue
<ChatMessage :key="answerId" :id="answerId" :prompt="prompt" />
```

**React + Mantine**

<span id="render-with-mantine"></span>

Take `ChatMessage.tsx` from the React tab. Remove its two stylesheets and change the renderer:

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

Then put the message inside the Mantine providers. If your app already has them, render `ChatMessage` there.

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

Load the stylesheets from the [quick start](quick-start.md?framework=mantine#render-markdown).

<!-- /framework-tabs -->

The component sends `{ "prompt": "…" }` to `POST /api/chat`. It expects `delta` events with text, then `done` or `error`. See the [request and response format](reading-sse.md#request-and-events). No endpoint yet? Use the [mock server](reading-sse.md#try-the-component-without-a-model) or the [route below](#add-a-server-route).

<span id="why-this-works"></span>

## Stop, retry and errors

| What happens                                   | What the reader sees                       | What the component does                          |
| ---------------------------------------------- | ------------------------------------------ | ------------------------------------------------ |
| The reader presses Stop                        | The received text stays, the cursor leaves | Aborts the request and sets `pending` to `false` |
| You pass a new `id`, even with the same prompt | An empty answer that fills again           | Aborts the old request and starts a new one      |
| The server sends `error`                       | The received text and the error message    | Ends the answer                                  |
| The connection closes before `done`            | The received text and an error message     | Treats the answer as incomplete                  |
| The component is removed                       | Nothing                                    | Aborts the request                               |

To retry, change `id` and keep the same `prompt`.

Late text cannot reach a newer answer, because each request checks its own abort signal. `streaming` follows `pending`, so it turns `false` after Stop, an error or a broken connection. The library does not set `aria-busy`; the example sets it on the message.

Aborting a request in the browser does not always stop the model. Pass the server's request signal to your provider if its API supports cancellation. In development, React Strict Mode starts each request twice and aborts the first.

<span id="render-incoming-text"></span>

## Text from an SDK

If your SDK already decodes the stream, keep the full text in state and add each piece. Here `subscribe` stands for your SDK's call. It returns a function that cancels.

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

Keep `subscribe` stable, for example with `useCallback`. A new function starts a new answer.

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

Give the component a new `key` for a new answer.

<!-- /framework-tabs -->

This assumes that each callback delivers new text only. Some SDKs deliver the whole answer every time; [tell them apart](streaming-input.md#tell-deltas-from-snapshots) before you append.

<span id="streaming-api-route"></span>

## Add a server route

This route works in Next.js and in any server that uses the Web `Request` and `Response` types. It echoes the prompt, so you can run it without a model. Replace only `generate` with your provider's text stream.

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

Each `pull` sends one event, so the route produces text only as fast as the client reads it. `x-accel-buffering` asks compatible proxies not to hold the text back. If text still arrives in large bursts after you deploy, look for a proxy that buffers it.

<span id="nextjs-app-router-specifics"></span>
<span id="css-imports-go-in-layouttsx"></span>

### Use it in a Next.js app

Put the message component in a file that starts with `'use client'`. Define custom components, preprocessors and URL callbacks there too, because functions cannot be passed from a server component. Import the stylesheets in the root layout for a predictable order:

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

## Show an answer in several sections

Use this only when the server knows where a complete section ends, for example around a tool card. A network read is not such a boundary. Read [when to split an answer](documents-and-references.md) first.

Send the index of the section with each piece, such as `{ "type": "section", "index": 0, "text": "…", "done": false }`, and send the overall `done` after all sections. This function adds an event to the list, also when sections arrive out of order:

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

Render the list:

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

Keep the request, Stop and error handling from the chat message. When the request ends in any way, `pending` becomes `false` and no section stays in the generating state.

Several sections can be active at once, and each then shows a cursor. To reveal them one after another, use [smooth sections](documents-and-references.md#reveal-sections-one-after-another).

<span id="add-smooth-reveal-without-changing-the-protocol"></span>
<span id="customize-the-cursor"></span>

## Improve the answer

| You want to                   | Read                                                      |
| ----------------------------- | --------------------------------------------------------- |
| Reveal text at a steady pace  | [Smooth output](smooth-streaming.md)                      |
| Change the cursor             | [Streaming cursor](streaming-cursor.md#custom-indicators) |
| Highlight code and copy it    | [Code blocks](code-blocks.md)                             |
| Download a table as CSV       | [Tables](tables.md)                                       |
| Render the page on the server | [React SSR](react-ssr.md) · [Vue SSR](vue-ssr.md)         |

The request code stays the same in all of these.

<span id="integration-checks"></span>

## Check your integration

- Go through the [component checks](reading-sse.md#check-the-component) with your own endpoint, in particular Stop and a connection that breaks halfway.
- Change the prompt while text is arriving. The old answer must not add to the new one.
- Complete an answer without any text. The waiting message and the Stop button should disappear.
- With sections, try a definition that arrives last, sections out of order and one that never receives text.
