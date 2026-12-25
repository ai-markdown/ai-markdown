# Read SSE events for a chat response

Turn a `POST` response into text deltas, then hand the accumulated answer to React or Vue. The two TypeScript files on this page have no framework or AI Markdown imports, so both chat examples share them.

For the UI, go to [ChatMessage.vue for Vue](chat.md?framework=vue#chat-message-component) or [ChatMessage.tsx for React and Mantine](chat.md?framework=react#chat-message-component). Each example lists the files to copy from this page.

If your SDK already gives you decoded text, you don't need this page. Go to [Streaming input](streaming-input.md#tell-deltas-from-snapshots) to check whether it sends deltas or snapshots. Start here when you hold the bytes of a Fetch response.

<span id="request-and-events"></span>
<span id="one-request-from-start-to-finish"></span>

## Request and response example

The client sends a JSON prompt:

```http
POST /api/chat HTTP/1.1
Content-Type: application/json
Accept: text/event-stream

{"prompt":"How is the weather?"}
```

The server answers with status 200 and `Content-Type: text/event-stream`. Each event carries one JSON object in `data` and ends with a blank line, including the last one:

```text
data: {"type":"delta","text":"今天"}

data: {"type":"delta","text":"下雨"}

data: {"type":"done"}

```

The sample answer means “It is raining today”. Each of its characters takes three bytes in UTF-8, which makes it a useful test for split reads.

| Event received | Accumulated answer | Producer |
| -------------- | ------------------ | -------- |
| None yet       | Empty string       | Running  |
| First `delta`  | 今天               | Running  |
| Second `delta` | 今天下雨           | Running  |
| `done`         | 今天下雨           | Finished |

`delta`, `done` and `error` are this example's own event types, not part of SSE. If your provider defines another protocol, use its SDK or replace `parseChatEvent` below.

Put the shared files beside your message component:

```text
chat-protocol.ts     checks the response and each event
read-sse.ts          reads complete data values from the bytes
ChatMessage.tsx      React, with or without Mantine
ChatMessage.vue      Vue
```

Copy [`chat-protocol.ts`](#chat-protocol) and [`read-sse.ts`](#read-sse-data), then take the component for [React](chat.md?framework=react#chat-message-component) or [Vue](chat.md?framework=vue#chat-message-component).

<span id="chat-protocol"></span>
<span id="check-the-response-and-its-events"></span>

## Validate the response and events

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

`requireEventStream` rejects a failed or mislabeled response before you parse any of it. A login page or a JSON error then produces a clear message instead of an empty answer. The media type is compared without case or parameters: `Text/Event-Stream; charset=utf-8` passes, while `text/plain` and `text/event-stream-extra` fail.

`parseChatEvent` checks the fields as well as the JSON syntax. `{"type":"delta","text":0}` is valid JSON but not a valid event here, so it throws.

Encoding each delta as JSON also protects the Markdown. A newline in the answer travels as `\n` inside the string and cannot be mistaken for the end of an SSE line. Append `text` exactly as received; trimming it can remove a paragraph break or code indentation.

<span id="read-sse-data"></span>
<span id="read-complete-events-from-the-bytes"></span>

## Parse events

A network read can stop anywhere. The first character of the sample, `今`, is `E4 BB 8A` in UTF-8, and one read may end after `E4 BB`. A read can also contain half a line or several events, so never pass its bytes straight to `JSON.parse`.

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

- One `TextDecoder` serves the whole response and keeps the unfinished bytes of a character until the next read.
- LF, CRLF and CR all end a line, even when CRLF is split between reads.
- A blank line ends an event. Several `data:` lines in one event are joined with a newline.
- An event without its closing blank line is dropped when the connection ends.
- Leaving the loop early cancels the response body and releases the reader.

The reader ignores named events, `id` and `retry`, and it does not reconnect. If your server relies on them, use a client built for that protocol. Don't run a second parser over a stream your transport library already decodes.

<span id="consume-answer"></span>
<span id="build-the-answer"></span>

## Accumulate text

This function shows the order of the calls. The framework components contain the same loop, so you don't need to save it as a third file.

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

Pass the same `signal` to `fetch`. Aborting it usually makes the pending read throw, so check `signal.aborted` in your `catch` before you show an error.

| What happens                         | What the client does                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| `done` arrives                       | Leaves the loop, keeps the text and marks the producer finished                 |
| The connection closes without `done` | Keeps the text and reports an incomplete answer                                 |
| `error` arrives or reading fails     | Keeps the text and shows the error                                              |
| The reader presses Stop              | Aborts the request and accepts no more text                                     |
| A new prompt replaces the old one    | Aborts the old request, which may no longer change text, error or loading state |

After `done` or Stop, a [smooth renderer](streaming-input.md#separate-producer-state-from-displayed-state) may still be revealing text it already received. That is display state, separate from the request.

Continue with the complete component:

- **React:** [`ChatMessage.tsx`](chat.md?framework=react#chat-message-component) runs the request in an effect. With Mantine, keep that request code and [replace the renderer](chat.md?framework=mantine#chat-message-component).
- **Vue:** [`ChatMessage.vue`](chat.md?framework=vue#chat-message-component) starts after mount and watches its props.

<span id="client-checks"></span>
<span id="test-the-reader-and-your-client"></span>

## Testing

<span id="run-the-reader-tests"></span>

### Test the reader

Save this file beside the two shared files. It sends the response one byte at a time, which splits every Chinese character, line ending and event.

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

Node 22.18 or later runs it without extra packages:

```sh
node --test chat-stream.test.mjs
```

<span id="try-the-component-without-a-model"></span>

### Use mock data

This local server needs no framework or API key. It sends the sample answer slowly, one byte per write, so you have time to press Stop or change the prompt.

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

Start it with `node mock-chat-server.mjs`, then watch the raw events arrive:

```sh
curl -N http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"prompt":"How is the weather?"}'
```

In a Vite app, send `/api` requests to it by adding this option to your existing config, then restart the dev server:

```ts
server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
```

Next.js users can run the [route handler](chat.md?framework=react#server-route) instead. It echoes the prompt.

<span id="check-the-component"></span>

### Test the component

With the mock server running, both clients should give the same result:

| Prompt or action             | Expected result                                             |
| ---------------------------- | ----------------------------------------------------------- |
| A prompt not listed below    | 今天下雨 appears once and the Stop button disappears        |
| `cut`                        | 今天 stays and an incomplete-answer error appears           |
| `error`                      | 今天 stays and “Generation failed” appears                  |
| `plain`                      | No answer text, and an error about the response type        |
| Press Stop after 今天        | 今天 stays, nothing is added and the Stop button disappears |
| Change the prompt after 今天 | Only the new answer is shown                                |

<span id="find-the-failing-layer"></span>

## Common problems

<span id="no-text-appears"></span>

### No output

Look at the response in the browser's Network panel. It needs status 200, the `text/event-stream` type and a blank line after every event. If events arrive in one burst at the end, a proxy or compression layer is probably buffering them.

<span id="characters-are-garbled"></span>

### Garbled characters

Use one `TextDecoder` for the whole response with `{ stream: true }`. Creating a decoder for each read breaks characters at the boundary.

<span id="paragraphs-run-together"></span>

### Merged paragraphs

Check that the server encodes each delta with `JSON.stringify` and that the client appends `text` without trimming it.

<span id="text-repeats-as-in-今天今天下雨"></span>

### Repeated text

Your source sends the full text each time, but the client appends it. See [deltas and snapshots](streaming-input.md#tell-deltas-from-snapshots).

<span id="text-still-appears-after-stop"></span>

### Output after stopping

If the accumulated string keeps growing, check the abort signal before every update. If it no longer changes, a smooth renderer is revealing text that arrived earlier. Call its `flush` in [React](smooth-streaming.md) or [Vue](smooth-streaming.md#finish-replace-and-unmount) to show that text at once.
