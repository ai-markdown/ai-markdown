# React chat over SSE

This recipe pairs a React client with a Next.js route. For Vue, follow the [Vue chat example](vue-streaming.md#stream-a-chat-response-over-sse). Both clients use the two transport files from [Read SSE events](reading-sse.md). See [package setup](getting-started.md) for dependencies.

The transport turns bytes into text deltas and handles cancellation, errors and completion. The component accumulates those deltas and passes the full string to the renderer.

Start with one `<AIMarkdown>` per assistant message. Use separate renderers only for independently parseable logical sections that need their own UI or metadata. A network read can end inside a character, an SSE event, a code fence or a formula, so it is not a Markdown boundary.

The examples use React 19, browser Fetch/Streams APIs, and a Next.js-compatible route handler. Install the React adapter, `@ai-markdown/styles` for the typography stylesheet, and KaTeX explicitly when importing its stylesheet:

```sh
pnpm add @ai-markdown/react @ai-markdown/styles katex
```

## What you'll build

The complete single-message path below provides:

- `POST /api/chat` with a JSON request body and an SSE response.
- Shared response checks and an SSE reader. A connection that closes without `done` is an error.
- A React effect that cancels old requests, ignores stale updates, clears state for a new turn, and retains partial text after an error.
- A waiting indicator before the first visible text, a streaming cursor, and a stop button.

Place these files together:

| File               | Where to get it                                                           |
| ------------------ | ------------------------------------------------------------------------- |
| `chat-protocol.ts` | [Check the response and its events](reading-sse.md#chat-protocol)         |
| `read-sse.ts`      | [Read complete events from the bytes](reading-sse.md#read-sse-data)       |
| `ChatMessage.tsx`  | [The component below](#approach-a-single-aimarkdown-with-growing-content) |

The route goes in [`app/api/chat/route.ts`](#streaming-api-route).

The endpoint uses a deterministic echo generator so the example runs without an LLM account. Replace only that generator with your provider's delta iterator. Authentication, conversation persistence, and model selection belong to your application.

## Transport contract: JSON inside SSE

Each event carries one JSON object: `delta` with new text, then `done`, or `error` with a message. JSON keeps newlines and backslashes in the Markdown separate from SSE line endings. The [shared SSE guide](reading-sse.md#request-and-events) shows a full request and response, and provides [`chat-protocol.ts`](reading-sse.md#chat-protocol).

## A reader that survives network boundaries

`readSseData` joins characters, lines and events that were split between network reads, then yields each complete `data` value. Copy [`read-sse.ts`](reading-sse.md#read-sse-data) from the shared guide. It also explains the reader's limits and includes [tests](reading-sse.md#client-checks).

If your SDK already decodes the stream, use its text output and skip both files.

## Approach A: single `<AIMarkdown>` with growing content

The component starts a new request when `id` or `prompt` changes. Cleanup aborts the previous request, and every update checks that request's signal first. A late response therefore cannot change the new message. The same cleanup makes development Strict Mode effect replay safe on the client side.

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

Use a stable message key at the call site. For a new independent request or regeneration round, a new request key also prevents the previous round's state from appearing in the first render before the effect resets it:

```tsx
<ChatMessage key={requestId} id={messageId} prompt={prompt} />
```

Aborting a client request does not guarantee that a provider has stopped billable work. Pass the server request signal to your provider when its API supports cancellation. Strict Mode can start and abort a request during effect replay; a backend that performs persistent side effects should use its own request identity and idempotency policy.

### Render with Mantine

Keep the request code above. After the [Mantine quick start](quick-start.md?framework=mantine), change the renderer inside `ChatMessage.tsx`:

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

<MantineAIMarkdown content={content} documentId={id} streaming={pending} streamingCursor={AIMarkdownStreamingCursor} />;
```

Then wrap the message in the providers:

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

Load the stylesheets from the quick start instead of `@ai-markdown/styles/markdown.css`. If your app already has these providers, render `ChatMessage` inside them.

### Why this works

The React adapter receives accumulated content, so unchanged prefixes are eligible for incremental parsing and block caching. Eligibility still depends on the source grammar: a long open construct or unresolved reference can keep the active tail large. The example does not claim constant work per token.

`streaming` remains true while waiting or receiving data, and becomes false for completion, stop, or error. The built-in cursor hides when there is no suitable text anchor, so the explicit waiting paragraph covers the pre-first-token state. `aria-busy` conveys message activity without making every token a live-region announcement.

`documentId` supplies a stable namespace for footnotes and admitted HTML IDs. A single instance needs no registry wrapper; references within the message already resolve against the same parsed source.

## Next.js App Router specifics

Place interactive request state and function-valued renderer configuration in a client component. The React adapter's published entry preserves its client boundary, but application Hooks and callbacks still need the appropriate client-side module. Do not send component functions, preprocessors, or URL callbacks through a server-to-client serializable prop boundary; define them in the client wrapper.

### CSS imports go in `layout.tsx`

A root layout is a predictable place to establish shared stylesheet order:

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

You can also import styles in a component. For the Mantine example above, configure the providers and adapter, then follow the [stylesheet order](../reference/react-mantine.md#css-dependencies). Import the highlight.js theme before the Mantine stylesheets.

### Streaming API route

This route uses Web `Request`, `Response`, and `ReadableStream` types. Each pull emits one event, so the producer follows stream demand rather than enqueueing the entire reply at once.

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

The buffering header is a hint to compatible proxies, not an end-to-end delivery guarantee. Check your deployed transport if chunks arrive in large bursts. Smooth rendering can change reveal cadence but cannot make text available before the network delivers it.

## Approach B: chunked rendering with `<AIMarkdownDocuments>`

Separate renderers are useful for independently parseable sections with individual metadata, controls, or lifecycle. The server must expose those logical boundaries. It must not label every network read as a separate Markdown document fragment.

A suitable application event is `{ type: 'chunk', index, text, done }`, where `text` is a delta for one logical section and `done` closes that section. Validate it before updating state. Keep the server's index stable and sort sections explicitly if they arrive out of order:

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

Use the same request cancellation, HTTP checks, SSE reader, and overall completion/error handling as Approach A. An overall `done` event should arrive only after all logical sections are complete. On error or cancellation, clear the active lifecycle flags in your state so no chunk remains permanently generating.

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

Each active chunk gets a cursor if it has an eligible text tail. The example allows several active chunks; only a sequential server contract guarantees that the last chunk alone is streaming. For one visual typewriter across concurrent section sources, use document smooth turn-taking.

Cross-chunk coordination shares footnote numbering and reference definitions. It does not join paragraphs, continue a list, or close a code fence opened in another instance. Keep `blockMemo` enabled; the non-memoized path renders each chunk with standalone semantics. `documentIndex` orders the mounted registry contributions, but it cannot preserve definitions belonging to unmounted sections. See [cross-chunk coordination](documents-and-references.md) before adding virtualization.

## Add smooth reveal without changing the protocol

Pass raw accumulated source to the smooth shell, or use the hook for a custom wrapper. Its returned `streaming` describes the visible reveal, which can remain active after source completion:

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

Mount with empty content if new arrivals should animate. Non-empty mounts snap to the supplied text for hydration and scroll-back. In a coordinated queue, mount empty placeholders with `smoothWaiting` while awaiting input; otherwise an empty non-streaming chunk is already complete. See [smooth streaming](smooth-streaming.md) for drain callbacks, completion, grapheme boundaries, and reduced-motion handling.

## Choosing between A and B

| Requirement                         | Growing message              | Logical chunks                              |
| ----------------------------------- | ---------------------------- | ------------------------------------------- |
| Simplest state and request handling | One string and one renderer  | Per-section state and ordering              |
| Syntax spanning transport deltas    | Accumulate before parsing    | Must accumulate within each logical section |
| References across the message       | One parser resolves them     | Registry wrapper and shared document ID     |
| Per-section controls or metadata    | Application structure needed | Natural component boundary                  |
| Virtualization                      | Keep the message mounted     | Account for lost contributions on unmount   |
| Smooth reveal                       | One hook or shell            | Optional mount-ordered turn-taking          |

## Integration checks

Run the [reader tests](reading-sse.md#client-checks) first. They cover split characters and events, malformed data, wrong response types and a missing `done`. The same section includes a mock server for trying the component.

In the component, press Stop, replace the prompt while text is arriving, and complete an answer with no text. Old requests must not append into new turns; every terminal state must clear `streaming`. For chunks, verify late definitions, out-of-order arrivals, duplicate completion, and a section that never receives text.

Keep component and policy references stable, and never append a cursor glyph to the Markdown source. If updates overwhelm the page, bounded upstream batching is a legitimate latency/performance trade-off; measure it and flush the final value. Block caching reduces repeated work but does not eliminate the cost of every update.
