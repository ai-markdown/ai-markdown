# 读取 SSE 事件

把 `POST` 响应的字节转换为 [`content`](streaming-input.md) 所需的文本。这些文件适用于 React、Vue 和 Mantine。

- **无依赖**：只使用 Fetch 和标准 Web API。
- **支持任意截断**：字符、行和事件可以在任何位置断开。
- **支持取消**：退出循环即取消响应。

| 文件                   | 用途                                                         |
| ---------------------- | ------------------------------------------------------------ |
| `chat-protocol.ts`     | [校验响应与事件](#chat-protocol)                             |
| `read-sse.ts`          | [解析事件](#read-sse-data)                                   |
| `chat-stream.test.mjs` | [测试读取器](#run-the-reader-tests)，可选                    |
| `mock-chat-server.mjs` | [使用模拟数据](#try-the-component-without-a-model)，代替模型 |

- 使用这些文件的完整聊天示例和启动步骤，见[聊天消息组件](chat.md#chat-message-component)。
- SDK 已经返回解码后的文本时，可以跳过本页。参见[增量与快照](streaming-input.md#tell-deltas-from-snapshots)。

<span id="request-and-response-example"></span>
<span id="request-and-events"></span>
<span id="one-request-from-start-to-finish"></span>
<span id="一次完整的请求与响应"></span>

## 请求与响应示例

```http
POST /api/chat HTTP/1.1
Content-Type: application/json
Accept: text/event-stream

{"prompt":"How is the weather?"}
```

服务端返回状态码 200 和 `Content-Type: text/event-stream`。每个事件携带一个 JSON 对象，并以空行结束，最后一个事件也不例外：

```text
data: {"type":"delta","text":"Rain "}

data: {"type":"delta","text":"today"}

data: {"type":"done"}

```

`delta`、`done` 和 `error` 是本例自定的事件类型，不属于 SSE 标准。使用其他协议时，修改下面的 `parseChatEvent`。

<span id="validate-the-response-and-events"></span>
<span id="chat-protocol"></span>
<span id="check-the-response-and-its-events"></span>
<span id="检查响应和事件"></span>

## 校验响应与事件

保存为 `chat-protocol.ts`：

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

- `requireEventStream` 在解析前检查状态码和媒体类型。检查失败时取消读取响应体。
- `parseChatEvent` 除了 JSON 语法，还会检查字段。
- 每个增量都用 JSON 发送，这样 Markdown 中的换行不会截断 SSE 行。追加 `text` 时不要去除空白。

<span id="parse-events"></span>
<span id="read-sse-data"></span>
<span id="read-complete-events-from-the-bytes"></span>
<span id="从字节中读出完整事件"></span>

## 解析事件

保存为 `read-sse.ts`：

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

- 整个响应共用一个 `TextDecoder`，由它保留字符中尚未完整的字节。
- LF、CRLF 和 CR 都可以结束一行。同一事件的多个 `data:` 行以换行连接。
- 连接结束时，缺少结尾空行的事件会被丢弃。
- 不支持命名事件、`id`、`retry` 和自动重连。

<span id="accumulate-text"></span>
<span id="consume-answer"></span>
<span id="build-the-answer"></span>
<span id="累积回答"></span>

## 累积文本

每收到一个 `delta`，就把 `text` 追加到当前消息。[聊天消息组件](chat.md#chat-message-component)已经包含这个循环。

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

每个请求使用独立的 `AbortController`，把它的 `signal` 同时传给 `fetch` 和 `consumeAnswer`。停止时调用 `controller.abort()`，此时 `fetch` 或正在等待的读取可能抛出错误。在 `catch` 中检查 `signal.aborted`，忽略已取消请求的错误和后续更新。

| 事件                  | 文本             | 状态                            |
| --------------------- | ---------------- | ------------------------------- |
| `done`                | 保留             | 已完成                          |
| 连接关闭但没有 `done` | 保留             | 不完整                          |
| `error` 或读取失败    | 保留             | 出错                            |
| 停止                  | 保留已收到的文本 | 取消当前请求，标记为已停止      |
| 重试                  | 只清空这条回复   | 更换消息 `id`，重新发送同一提问 |
| 发送新提问            | 保留已有消息     | 新增一条消息，其他请求不受影响  |

<span id="testing"></span>
<span id="client-checks"></span>
<span id="test-the-reader-and-your-client"></span>
<span id="测试读取器和客户端"></span>

## 测试

<span id="test-the-reader"></span>
<span id="run-the-reader-tests"></span>
<span id="运行读取器测试"></span>

### 测试读取器

保存到另外两个文件旁边。它每次只发送一个字节：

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

使用 Node 22.18 或更高版本运行：

```sh
node --test chat-stream.test.mjs
```

<span id="use-mock-data"></span>
<span id="try-the-component-without-a-model"></span>
<span id="不接模型也能试用组件"></span>

### 使用模拟数据

把下面的文件保存到项目根目录。它会缓慢发送一条包含加粗、链接、公式和代码的消息，不需要模型或 API 密钥：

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

用 `node mock-chat-server.mjs` 启动，然后发送请求：

```sh
curl -N http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"prompt":"How is the weather?"}'
```

在 Vite 应用中，把 `/api` 转发给它。以下是完整的配置文件：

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

在 Next.js 中，请改用[服务端路由](chat.md#server-route)。

<span id="test-the-component"></span>
<span id="check-the-component"></span>
<span id="检查组件"></span>

### 测试组件

只有 `mock-chat-server.mjs` 会对 `cut`、`error`、`plain` 和 `tool` 做特殊处理。示例中的服务端路由会像处理其他提问一样原样返回这些文本。

| 提问或操作           | 预期结果                                                                         |
| -------------------- | -------------------------------------------------------------------------------- |
| 其他任意内容         | 完整的消息出现一次，停止按钮变为重试按钮                                         |
| `cut`                | 保留开头的文字，显示错误 `Stream ended before the done event`                    |
| `error`              | 保留开头的文字，显示错误 `Generation failed`                                     |
| `plain`              | 没有文字，显示错误 `Expected an SSE response`                                    |
| `tool`               | 显示错误 `Unknown chat event`。需要按[分段渲染](chat.md#split-rendering)修改组件 |
| 流式输出时点击 Stop  | 保留已收到的文本，显示 `Response stopped.`                                       |
| 停止后立即点击 Retry | 清空这条回复并重新开始，旧请求的文本不会混入                                     |
| 流式输出时发送新提问 | 两条回复分别更新                                                                 |

<span id="faq"></span>
<span id="find-the-failing-layer"></span>
<span id="判断问题出在哪一层"></span>

## 常见问题

<span id="no-output"></span>
<span id="no-text-appears"></span>
<span id="没有任何文字"></span>

### 没有输出

检查状态码、`text/event-stream` 类型，以及每个事件后面的空行。如果内容在最后一次性到达，说明代理或压缩缓冲了响应。

<span id="garbled-characters"></span>
<span id="characters-are-garbled"></span>
<span id="出现乱码"></span>

### 乱码

每次读取都创建了新的解码器。整个响应应共用一个 `TextDecoder`，并传入 `{ stream: true }`。

<span id="merged-paragraphs"></span>
<span id="paragraphs-run-together"></span>
<span id="段落连在一起"></span>

### 段落合并

服务端用 `JSON.stringify` 编码每个增量，客户端追加 `text` 时不要去除空白。

<span id="repeated-text"></span>
<span id="text-repeats-as-in-今天今天下雨"></span>
<span id="文字重复例如今天今天下雨"></span>

### 文字重复

数据源发送的是[快照](streaming-input.md#tell-deltas-from-snapshots)，客户端却在追加。

<span id="output-after-stopping"></span>
<span id="text-still-appears-after-stop"></span>
<span id="停止后仍有文字出现"></span>

### 停止后仍有输出

- 如果 `content` 仍在增长，每次更新前都要检查取消信号。
- 如果没有增长，则是[平滑输出](smooth-streaming.md#stop-show-now-or-replace)在显示之前收到的文字。要立即显示剩余文字，等 `useSmoothStream` 处理完 `streaming: false` 后再调用 `flush()`。
