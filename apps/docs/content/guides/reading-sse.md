# Read SSE events

Turn the bytes of a `POST` response into text for [`content`](streaming-input.md). The two TypeScript files on this page work with React, Vue and Mantine.

- **No dependencies** - Fetch and standard web APIs only.
- **Split reads** - characters, lines and events may be cut anywhere.
- **Cancellation** - leaving the loop cancels the response.

If your SDK already returns decoded text, skip this page and check its [update form](streaming-input.md#tell-deltas-from-snapshots).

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
data: {"type":"delta","text":"今天"}

data: {"type":"delta","text":"下雨"}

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
  if (!response.ok) throw new Error(`Chat request failed (${response.status})`);
  if (!response.body) throw new Error('Chat response has no body');
  const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (mediaType !== 'text/event-stream') throw new Error('Expected an SSE response');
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

- `requireEventStream` rejects failed responses, login pages and JSON errors before anything is parsed.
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

  function* takeLines(final: boolean): Generator<string> {
    while (true) {
      const at = buffer.search(/[\r\n]/);
      if (at < 0) break;
      // A final CR in a network read may be the first half of CRLF.
      if (buffer[at] === '\r' && at === buffer.length - 1 && !final) break;
      const width = buffer[at] === '\r' && buffer[at + 1] === '\n' ? 2 : 1;
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + width);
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
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        reachedEof = true;
        buffer += decoder.decode();
        yield* takeLines(true);
        return; // An unterminated event is not dispatched at EOF.
      }
      buffer += decoder.decode(value, { stream: true });
      yield* takeLines(false);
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

Call the two functions in this order. The [chat components](chat.md#chat-message-component) already contain this loop.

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

Pass the same `signal` to `fetch`. Aborting usually makes the pending read throw, so check `signal.aborted` in `catch` before showing an error.

| Event                            | Text                     | State                                        |
| -------------------------------- | ------------------------ | -------------------------------------------- |
| `done`                           | Keep                     | Finished                                     |
| Connection closed without `done` | Keep                     | Incomplete                                   |
| `error` or a failed read         | Keep                     | Error                                        |
| Stop                             | Keep, and accept no more | Stopped                                      |
| New prompt                       | Clear                    | Abort the old request and ignore its updates |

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
const today = frame({ type: 'delta', text: '今天' });
const rain = frame({ type: 'delta', text: '下雨' });
const done = frame({ type: 'done' });

function respond(source, contentType = 'text/event-stream') {
  const body = new ReadableStream({
    start(controller) {
      for (const byte of new TextEncoder().encode(source)) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  return new Response(body, { headers: { 'content-type': contentType } });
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
  const source = `: ping\n\n${today}${rain}${done}`;
  for (const eol of ['\n', '\r\n', '\r']) {
    assert.deepEqual(await read(respond(source.replaceAll('\n', eol))), { text: '今天下雨', end: 'done' });
  }
});

test('joins several data lines before parsing', async () => {
  const source = 'data: {"type":"delta",\ndata: "text":"# 今天\\n\\n下雨"}\n\n';
  assert.deepEqual(await read(respond(source + done)), { text: '# 今天\n\n下雨', end: 'done' });
});

test('keeps partial text when the answer is incomplete or fails', async () => {
  assert.deepEqual(await read(respond(today)), { text: '今天', end: 'incomplete' });
  assert.deepEqual(await read(respond(today + done.trimEnd())), { text: '今天', end: 'incomplete' });
  const failed = frame({ type: 'error', message: 'Generation failed' });
  assert.deepEqual(await read(respond(today + failed)), { text: '今天', end: 'Generation failed' });
});

test('rejects malformed events', async () => {
  await assert.rejects(read(respond('data: {"type"\n\n')), SyntaxError);
  await assert.rejects(read(respond(frame({ type: 'delta', text: 0 }))), /Unknown chat event/);
});

test('checks the status and media type', async () => {
  const accepted = respond(today + done, 'Text/Event-Stream; charset=utf-8');
  assert.equal((await read(accepted)).end, 'done');
  for (const type of ['text/plain', 'text/event-stream-extra']) {
    await assert.rejects(read(respond(today + done, type)), /Expected an SSE response/);
  }
  assert.throws(() => requireEventStream(new Response('', { status: 503 })), /503/);
});
```

Run it with Node 22.18 or later:

```sh
node --test chat-stream.test.mjs
```

<span id="try-the-component-without-a-model"></span>

### Use mock data

This server sends the example slowly, without a model or an API key:

```js
// mock-chat-server.mjs
import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';

const frame = (event) => `data: ${JSON.stringify(event)}\n\n`;
const today = frame({ type: 'delta', text: '今天' });
const rain = frame({ type: 'delta', text: '下雨' });
const done = frame({ type: 'done' });
const failed = frame({ type: 'error', message: 'Generation failed' });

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
  // Use the prompts "cut", "error" and "plain" to try the failures.
  let events = today + rain + done;
  if (prompt === 'cut') events = today;
  if (prompt === 'error') events = today + failed;
  for (const byte of Buffer.from(events)) {
    if (response.destroyed) return;
    response.write(Uint8Array.of(byte));
    await wait(20);
  }
  response.end();
}).listen(8787, '127.0.0.1');
```

Start it with `node mock-chat-server.mjs`, then send a request:

```sh
curl -N http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"prompt":"How is the weather?"}'
```

In a Vite app, forward `/api` to it:

```ts
server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
```

In Next.js, use the [route handler](chat.md#server-route) instead.

<span id="check-the-component"></span>

### Test the component

| Prompt or action        | Expected result                                       |
| ----------------------- | ----------------------------------------------------- |
| Any other prompt        | 今天下雨 appears once, and the Stop button disappears |
| `cut`                   | 今天 stays, with an incomplete message error          |
| `error`                 | 今天 stays, with “Generation failed”                  |
| `plain`                 | No text, with an error about the response type        |
| Stop after 今天         | 今天 stays, and nothing is added                      |
| A new prompt after 今天 | Only the new text is shown                            |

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
- If it does not, [smooth output](smooth-streaming.md) is showing text received earlier. Call `flush` to show it at once.
