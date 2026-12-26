# Read SSE events

Turn the bytes of a `POST` response into text for [`content`](streaming-input.md). The files work with React, Vue and Mantine.

- **No dependencies** - Fetch and standard web APIs only.
- **Split reads** - characters, lines and events may be cut anywhere.
- **Cancellation** - leaving the loop cancels the response.

| File                   | Purpose                                                                |
| ---------------------- | ---------------------------------------------------------------------- |
| `chat-protocol.ts`     | [Validate the response and events](#chat-protocol)                     |
| `read-sse.ts`          | [Parse events](#read-sse-data)                                         |
| `chat-stream.test.mjs` | [Test the reader](#run-the-reader-tests), optional                     |
| `mock-chat-server.mjs` | [Use mock data](#try-the-component-without-a-model) instead of a model |

- For a complete chat with these files and the steps to start it, see [Chat message component](chat.md#chat-message-component).
- If your SDK already returns decoded text, skip this page. See [Deltas and snapshots](streaming-input.md#tell-deltas-from-snapshots).

<span id="request-and-events"></span>
<span id="one-request-from-start-to-finish"></span>

## Request and response example

```http
POST /api/chat HTTP/1.1
Content-Type: application/json
Accept: text/event-stream

{"prompt":"How is the weather?"}
```

The server answers with status 200 and `Content-Type: text/event-stream`. Each event carries one JSON object and ends with a blank line, including the last one:

```text
data: {"type":"delta","text":"Rain "}

data: {"type":"delta","text":"today"}

data: {"type":"done"}

```

`delta`, `done` and `error` are the event types of this example, not part of SSE. For another protocol, change `parseChatEvent` below.

<span id="chat-protocol"></span>
<span id="check-the-response-and-its-events"></span>

## Validate the response and events

Save this file as `chat-protocol.ts`:

```ts
// chat-protocol.ts
export type ChatEvent = { type: 'delta'; text: string } | { type: 'done' } | { type: 'error'; message: string };

export function requireEventStream(response: Response): ReadableStream<Uint8Array> {
  function reject(message: string): never {
    void response.body?.cancel().catch(() => {});
    throw new Error(message);
  }

  if (!response.ok) reject(`Chat request failed (${response.status})`);
  if (!response.body) reject('Chat response has no body');
  const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (mediaType !== 'text/event-stream') reject('Expected an SSE response');
  return response.body;
}

export function parseChatEvent(data: string): ChatEvent {
  const value: unknown = JSON.parse(data);
  if (!value || typeof value !== 'object') throw new Error('Invalid chat event');
  const event = value as Record<string, unknown>;
  if (event.type === 'delta' && typeof event.text === 'string') {
    return { type: 'delta', text: event.text };
  }
  if (event.type === 'done') return { type: 'done' };
  if (event.type === 'error' && typeof event.message === 'string') {
    return { type: 'error', message: event.message };
  }
  throw new Error('Unknown chat event');
}
```

- `requireEventStream` checks the status and media type before parsing. If either check fails, it cancels the response body.
- `parseChatEvent` checks the fields, not only the JSON syntax.
- Send each delta as JSON, so that line breaks in the Markdown cannot end an SSE line. Append `text` without trimming it.

<span id="read-sse-data"></span>
<span id="read-complete-events-from-the-bytes"></span>

## Parse events

Save this file as `read-sse.ts`:

```ts
// read-sse.ts
export async function* readSseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let data: string[] = [];
  let reachedEof = false;
  let skipLf = false;

  function* takeLines(): Generator<string> {
    while (buffer.length > 0) {
      // CR ends a line immediately. The LF in CRLF may arrive in the next read.
      if (skipLf && buffer[0] === '\n') buffer = buffer.slice(1);
      skipLf = false;
      const at = buffer.search(/[\r\n]/);
      if (at < 0) break;
      skipLf = buffer[at] === '\r';
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (line === '') {
        if (data.length > 0) yield data.join('\n');
        data = [];
        continue;
      }
      if (line.startsWith(':')) continue; // SSE comment / heartbeat
      const colon = line.indexOf(':');
      const field = colon < 0 ? line : line.slice(0, colon);
      let value = colon < 0 ? '' : line.slice(colon + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'data') data.push(value);
      // event/id/retry are intentionally unused by this POST protocol.
    }
  }

  try {
    while (!reachedEof) {
      const { value, done } = await reader.read();
      reachedEof = done;
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      yield* takeLines();
    }
  } finally {
    // Leaving after `done` or an application error stops the body too.
    if (!reachedEof) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
```

- One `TextDecoder` serves the whole response and keeps the unfinished bytes of a character.
- LF, CRLF and CR end a line. Several `data:` lines in one event are joined with a newline.
- An event without its closing blank line is dropped at the end of the connection.
- Named events, `id`, `retry` and reconnection are not supported.

<span id="consume-answer"></span>
<span id="build-the-answer"></span>

## Accumulate text

Append the `text` of each `delta` to the current message. The [chat message component](chat.md#chat-message-component) already contains this loop.

```ts
import { parseChatEvent, requireEventStream } from './chat-protocol';
import { readSseData } from './read-sse';

export async function consumeAnswer(response: Response, signal: AbortSignal, append: (delta: string) => void) {
  for await (const data of readSseData(requireEventStream(response))) {
    if (signal.aborted) return 'stopped';
    const event = parseChatEvent(data);
    if (event.type === 'done') return 'done';
    if (event.type === 'error') throw new Error(event.message);
    append(event.text);
  }
  if (signal.aborted) return 'stopped';
  throw new Error('Stream ended before the done event');
}
```

Create an `AbortController` for each request and pass its `signal` to both `fetch` and `consumeAnswer`. Stop calls `controller.abort()`, which can make `fetch` or a pending read throw. Check `signal.aborted` in `catch` and ignore errors and late updates from cancelled requests.

| Event                            | Text                   | State                                         |
| -------------------------------- | ---------------------- | --------------------------------------------- |
| `done`                           | Keep                   | Finished                                      |
| Connection closed without `done` | Keep                   | Incomplete                                    |
| `error` or a failed read         | Keep                   | Error                                         |
| Stop                             | Keep the text so far   | Abort this request and mark it as stopped     |
| Retry                            | Clear only this reply  | Use a new message `id` and repeat the prompt  |
| Send a new prompt                | Keep existing messages | Add a message and let other requests continue |

<span id="client-checks"></span>
<span id="test-the-reader-and-your-client"></span>

## Testing

<span id="run-the-reader-tests"></span>

### Test the reader

Save this file beside the other two. It sends the response one byte at a time:

```js
// chat-stream.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseChatEvent, requireEventStream } from './chat-protocol.ts';
import { readSseData } from './read-sse.ts';

const frame = (event) => `data: ${JSON.stringify(event)}\n\n`;
// ☔ takes 3 bytes and 🌂 takes 4, so both arrive in pieces.
const first = frame({ type: 'delta', text: 'Rain ☔ ' });
const second = frame({ type: 'delta', text: 'today 🌂' });
const done = frame({ type: 'done' });

function respond(source, { type = 'text/event-stream', status = 200, cancel } = {}) {
  const body = new ReadableStream({
    start(controller) {
      for (const byte of new TextEncoder().encode(source)) controller.enqueue(Uint8Array.of(byte));
      if (!cancel) controller.close(); // Leave the stream open when testing cancellation.
    },
    cancel,
  });
  return new Response(body, { status, headers: { 'content-type': type } });
}

async function read(response) {
  let text = '';
  for await (const data of readSseData(requireEventStream(response))) {
    const event = parseChatEvent(data);
    if (event.type === 'done') return { text, end: 'done' };
    if (event.type === 'error') return { text, end: event.message };
    text += event.text;
  }
  return { text, end: 'incomplete' };
}

test('joins split characters, line endings and events', async () => {
  const source = `: ping\n\n${first}${second}${done}`;
  for (const eol of ['\n', '\r\n', '\r']) {
    assert.deepEqual(await read(respond(source.replaceAll('\n', eol))), { text: 'Rain ☔ today 🌂', end: 'done' });
  }
});

test('joins several data lines before parsing', async () => {
  const source = 'data: {"type":"delta",\r\ndata: "text":"# Rain ☔\\n\\ntoday"}\r\n\r\n';
  assert.deepEqual(await read(respond(source + done)), { text: '# Rain ☔\n\ntoday', end: 'done' });
});

test('keeps partial text when the answer is incomplete or fails', async () => {
  assert.deepEqual(await read(respond(first)), { text: 'Rain ☔ ', end: 'incomplete' });
  assert.deepEqual(await read(respond(first + done.trimEnd())), { text: 'Rain ☔ ', end: 'incomplete' });
  const failed = frame({ type: 'error', message: 'Generation failed' });
  assert.deepEqual(await read(respond(first + failed)), { text: 'Rain ☔ ', end: 'Generation failed' });
});

test('rejects malformed events', async () => {
  await assert.rejects(read(respond('data: {"type"\n\n')), SyntaxError);
  await assert.rejects(read(respond(frame({ type: 'delta', text: 0 }))), /Unknown chat event/);
});

test('dispatches CR-terminated done and cancels the stream before EOF', async ({ mock }) => {
  const cancel = mock.fn();
  const response = respond(done.replaceAll('\n', '\r'), { cancel });
  assert.equal((await read(response)).end, 'done');
  assert.equal(cancel.mock.callCount(), 1);
});

test('cancels responses with a failed status or wrong media type', async ({ mock }) => {
  const accepted = respond(first + done, { type: 'Text/Event-Stream; charset=utf-8' });
  assert.equal((await read(accepted)).end, 'done');
  for (const [status, type, error] of [
    [503, 'text/event-stream', /503/],
    [200, 'text/plain', /Expected an SSE response/],
    [200, 'text/event-stream-extra', /Expected an SSE response/],
  ]) {
    const cancel = mock.fn();
    await assert.rejects(read(respond(first, { status, type, cancel })), error);
    assert.equal(cancel.mock.callCount(), 1);
  }
});
```

Run it with Node 22.18 or later:

```sh
node --test chat-stream.test.mjs
```

<span id="try-the-component-without-a-model"></span>

### Use mock data

Save this server in the project root. It slowly sends a message with bold text, a link, a formula and code, without a model or an API key:

```js
// mock-chat-server.mjs
import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';

const answer = `**Rain** today, up to 12 mm. See the [forecast](https://example.com/forecast).

Water on a roof: $V = A \\times d$

\`\`\`js
const litres = 80 * 12;
\`\`\`
`;
const deltas = answer.match(/[^]{1,8}/g).map((text) => ({ type: 'delta', text }));
const done = { type: 'done' };
const sections = [
  { type: 'section', index: 0, text: 'Checking the **forecast**.[^1]', done: true },
  { type: 'tool', index: 1, name: 'forecast', result: null },
  { type: 'section', index: 2, text: '', done: false },
  { type: 'tool', index: 1, name: 'forecast', result: '12 mm' },
  { type: 'section', index: 2, text: 'Take an umbrella.', done: false },
  { type: 'section', index: 2, text: '\n\n[^1]: Weather service', done: true },
];

const replies = {
  cut: deltas.slice(0, 5),
  error: [...deltas.slice(0, 5), { type: 'error', message: 'Generation failed' }],
  tool: [...sections, done],
};

createServer(async (request, response) => {
  if (request.method !== 'POST' || request.url !== '/api/chat') return response.writeHead(404).end();
  let prompt;
  try {
    let body = '';
    for await (const chunk of request.setEncoding('utf8')) body += chunk;
    prompt = JSON.parse(body)?.prompt;
  } catch {
    // Reported below as a missing prompt.
  }
  if (typeof prompt !== 'string' || prompt === '') return response.writeHead(400).end('A prompt is required');

  response.writeHead(200, {
    'content-type': prompt === 'plain' ? 'text/plain' : 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
  });
  const events = replies[prompt] ?? [...deltas, done];
  const bytes = Buffer.from(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''));
  // Send 10 bytes at a time, so that events arrive in pieces.
  for (let at = 0; at < bytes.length; at += 10) {
    if (response.destroyed) return;
    response.write(bytes.subarray(at, at + 10));
    await wait(25);
  }
  response.end();
}).listen(8787, '127.0.0.1');
```

Start it with `node mock-chat-server.mjs`, then send a request:

```sh
curl -N http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"prompt":"How is the weather?"}'
```

In a Vite app, forward `/api` to it. This is the complete configuration file:

<!-- framework-tabs -->

**React**

```ts
// vite.config.ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});
```

**Vue**

```ts
// vite.config.ts
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
});
```

<!-- /framework-tabs -->

In Next.js, use the [server route](chat.md#server-route) instead.

<span id="check-the-component"></span>

### Test the component

Only `mock-chat-server.mjs` treats `cut`, `error`, `plain` and `tool` as special prompts. The example server route echoes them like any other prompt.

| Prompt or action                  | Expected result                                                                  |
| --------------------------------- | -------------------------------------------------------------------------------- |
| Any other prompt                  | The full message appears once, and the Stop button becomes Retry                 |
| `cut`                             | The first words stay, with the error “Stream ended before the done event”        |
| `error`                           | The first words stay, with the error “Generation failed”                         |
| `plain`                           | No text, with the error “Expected an SSE response”                               |
| `tool`                            | The error “Unknown chat event”. Needs [Split rendering](chat.md#split-rendering) |
| Stop while text is arriving       | The text stays and “Response stopped.” appears                                   |
| Retry immediately after stopping  | This reply starts over without any late text from the old request                |
| Send a new prompt while streaming | Both replies update independently                                                |

<span id="find-the-failing-layer"></span>

## FAQ

<span id="no-text-appears"></span>

### No output

Check the status, the `text/event-stream` type and the blank line after each event. If everything arrives at the end, a proxy or compression is buffering the response.

<span id="characters-are-garbled"></span>

### Garbled characters

A decoder is created for each read. Use one `TextDecoder` with `{ stream: true }` for the whole response.

<span id="paragraphs-run-together"></span>

### Merged paragraphs

Encode each delta with `JSON.stringify` on the server, and append `text` without trimming it.

<span id="text-repeats-as-in-今天今天下雨"></span>

### Repeated text

The source sends [snapshots](streaming-input.md#tell-deltas-from-snapshots), but the client appends them.

<span id="text-still-appears-after-stop"></span>

### Output after stopping

- If `content` keeps growing, check the abort signal before every update.
- If it does not, [smooth output](smooth-streaming.md#stop-show-now-or-replace) is revealing text received earlier. To show the rest at once, call `flush()` after `useSmoothStream` has processed `streaming: false`.
