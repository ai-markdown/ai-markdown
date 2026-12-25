# 读取 SSE 事件

本页将 `POST` 请求的响应转换为文本增量，再把累积的回答交给 React 或 Vue。两份 TypeScript 文件不导入框架，也不依赖 AI Markdown，两个聊天示例都使用它们。

直接接入组件时，选择 [Vue 的 ChatMessage.vue](chat.md?framework=vue#chat-message-component) 或 [React 与 Mantine 的 ChatMessage.tsx](chat.md?framework=react#chat-message-component)。两个示例都列出了要从本页复制的文件。

如果 SDK 已经给出解码后的文本，可以跳过本页，直接到[流式输入](streaming-input.md#tell-deltas-from-snapshots)确认它发送的是增量还是快照。拿到的是 Fetch 响应的字节时，从这里开始。

<span id="request-and-events"></span>
<span id="one-request-from-start-to-finish"></span>
<span id="request-and-response-example"></span>
<span id="一次完整的请求与响应"></span>

## 请求与响应示例

客户端发送 JSON 格式的提问：

```http
POST /api/chat HTTP/1.1
Content-Type: application/json
Accept: text/event-stream

{"prompt":"How is the weather?"}
```

服务端返回状态码 200 和 `Content-Type: text/event-stream`。每个事件的 `data` 携带一个 JSON 对象，并以空行结束，最后一个事件也不例外：

```text
data: {"type":"delta","text":"今天"}

data: {"type":"delta","text":"下雨"}

data: {"type":"done"}

```

示例回答中的每个汉字在 UTF-8 中占三个字节，正好用来测试字符被拆开的情况。

| 收到的事件     | 累积的回答 | 生成端 |
| -------------- | ---------- | ------ |
| 尚未收到       | 空字符串   | 进行中 |
| 第一个 `delta` | 今天       | 进行中 |
| 第二个 `delta` | 今天下雨   | 进行中 |
| `done`         | 今天下雨   | 已结束 |

`delta`、`done` 和 `error` 是本示例自定的事件类型，不属于 SSE 规范。如果模型供应商使用其他协议，请使用它的 SDK，或替换下文的 `parseChatEvent`。

把共享文件与消息组件放在同一目录：

```text
chat-protocol.ts     检查响应和每个事件
read-sse.ts          从字节中读出完整的 data
ChatMessage.tsx      React，使用 Mantine 时也选它
ChatMessage.vue      Vue
```

先复制 [`chat-protocol.ts`](#chat-protocol) 和 [`read-sse.ts`](#read-sse-data)，再选择 [React](chat.md?framework=react#chat-message-component) 或 [Vue](chat.md?framework=vue#chat-message-component) 的组件。

<span id="chat-protocol"></span>
<span id="check-the-response-and-its-events"></span>
<span id="validate-the-response-and-events"></span>
<span id="检查响应和事件"></span>

## 校验响应与事件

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

`requireEventStream` 会在解析之前拒绝失败或类型不符的响应。这样，收到登录页或 JSON 错误时，用户能看到明确的提示，不会只得到一条空回答。比较媒体类型时忽略大小写和参数：`Text/Event-Stream; charset=utf-8` 可以通过，`text/plain` 和 `text/event-stream-extra` 会被拒绝。

`parseChatEvent` 除了解析 JSON，还会检查字段。`{"type":"delta","text":0}` 是合法的 JSON，但不是本例的有效事件，因此会抛出错误。

用 JSON 编码每个增量，也能保护 Markdown 的原文。回答中的换行在字符串里写作 `\n`，不会与 SSE 的行尾混淆。请原样追加 `text`，去除首尾空白可能会丢失段落间的空行或代码缩进。

<span id="read-sse-data"></span>
<span id="read-complete-events-from-the-bytes"></span>
<span id="parse-events"></span>
<span id="从字节中读出完整事件"></span>

## 解析事件

一次网络读取可能停在任何位置。示例的第一个字「今」在 UTF-8 中是 `E4 BB 8A`，某次读取可能只到 `E4 BB`。一次读取也可能只有半行，或包含多个事件，所以不能把读到的字节直接交给 `JSON.parse`。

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

- 整个响应共用一个 `TextDecoder`，未读完的字符会保留到下一次读取。
- LF、CRLF 和 CR 都能结束一行，CRLF 被拆到两次读取中也能正确识别。
- 空行表示事件结束。同一事件的多行 `data:` 用换行符连接。
- 连接结束时，缺少结尾空行的事件会被丢弃。
- 提前退出循环时，会取消响应体并释放读取器。

这个读取器不处理命名事件、`id` 和 `retry`，也不会自动重连。如果服务端依赖这些功能，请使用支持相应协议的客户端。传输库已经解码的流，不要再解析一遍。

<span id="consume-answer"></span>
<span id="build-the-answer"></span>
<span id="accumulate-text"></span>
<span id="累积回答"></span>

## 累积文本

下面的函数展示调用顺序。框架组件中已经包含同样的循环，不需要另存为第三个文件。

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

把同一个 `signal` 传给 `fetch`。中止请求后，正在等待的读取通常会抛出异常，因此在 `catch` 中要先检查 `signal.aborted`，再决定是否显示错误。

| 情况                     | 客户端的处理                                   |
| ------------------------ | ---------------------------------------------- |
| 收到 `done`              | 退出循环，保留文本，将生成端标记为已结束       |
| 未收到 `done` 连接就关闭 | 保留文本，提示回答不完整                       |
| 收到 `error` 或读取失败  | 保留文本，显示错误                             |
| 用户点击停止             | 中止请求，不再接收文本                         |
| 新提问替换旧提问         | 中止旧请求，不再允许它修改文本、错误或加载状态 |

收到 `done` 或点击停止后，[平滑渲染器](streaming-input.md#separate-producer-state-from-displayed-state)可能还在显示已经收到的文本。这是显示状态，与请求是否结束无关。

接下来使用完整组件：

- **React：** [`ChatMessage.tsx`](chat.md?framework=react#chat-message-component) 在 Effect 中发起请求。使用 Mantine 时，保留请求代码，[替换渲染器](chat.md?framework=mantine#chat-message-component)即可。
- **Vue：** [`ChatMessage.vue`](chat.md?framework=vue#chat-message-component) 在挂载后发起请求，并侦听 props 的变化。

<span id="client-checks"></span>
<span id="test-the-reader-and-your-client"></span>
<span id="testing"></span>
<span id="测试读取器和客户端"></span>

## 测试

<span id="run-the-reader-tests"></span>
<span id="test-the-reader"></span>
<span id="运行读取器测试"></span>

### 测试读取器

把下面的文件与两份共享文件放在一起。测试每次只发送一个字节，汉字、行尾和事件都会被拆开。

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

使用 Node 22.18 或更高版本运行，不需要安装其他包：

```sh
node --test chat-stream.test.mjs
```

<span id="try-the-component-without-a-model"></span>
<span id="use-mock-data"></span>
<span id="不接模型也能试用组件"></span>

### 使用模拟数据

这个本地服务器不需要框架或 API 密钥。它每次写出一个字节，慢慢发送示例回答，留出时间让你点击停止或更换提问。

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

用 `node mock-chat-server.mjs` 启动，再查看逐步到达的原始事件：

```sh
curl -N http://127.0.0.1:8787/api/chat -H 'content-type: application/json' -d '{"prompt":"How is the weather?"}'
```

在 Vite 应用中，把下面的选项加入现有配置，将 `/api` 请求转发到这个服务器，然后重启开发服务器：

```ts
server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
```

Next.js 用户可以改用[路由处理函数](chat.md?framework=react#server-route)，它会原样返回提问内容。

<span id="check-the-component"></span>
<span id="test-the-component"></span>
<span id="检查组件"></span>

### 测试组件

启动模拟服务器后，两个客户端应得到相同的结果：

| 提问或操作             | 预期结果                                 |
| ---------------------- | ---------------------------------------- |
| 下面未列出的提问       | 「今天下雨」只出现一次，停止按钮消失     |
| `cut`                  | 保留「今天」，提示回答不完整             |
| `error`                | 保留「今天」，显示 “Generation failed”   |
| `plain`                | 没有正文，提示响应类型错误               |
| 出现「今天」后点击停止 | 保留「今天」，不再新增文字，停止按钮消失 |
| 出现「今天」后更换提问 | 只显示新回答                             |

<span id="find-the-failing-layer"></span>
<span id="common-problems"></span>
<span id="判断问题出在哪一层"></span>

## 常见问题

<span id="no-text-appears"></span>
<span id="no-output"></span>
<span id="没有任何文字"></span>

### 没有输出

在浏览器的 Network 面板中查看响应。状态码应为 200，类型应为 `text/event-stream`，每个事件后都应有空行。如果事件在最后一次性到达，可能是代理或压缩层缓冲了响应。

<span id="characters-are-garbled"></span>
<span id="garbled-characters"></span>
<span id="出现乱码"></span>

### 乱码

整个响应使用同一个 `TextDecoder`，并设置 `{ stream: true }`。每次读取都新建解码器，会破坏边界处的字符。

<span id="paragraphs-run-together"></span>
<span id="merged-paragraphs"></span>
<span id="段落连在一起"></span>

### 段落合并

确认服务端用 `JSON.stringify` 编码每个增量，客户端追加 `text` 时没有去除空白。

<span id="text-repeats-as-in-今天今天下雨"></span>
<span id="repeated-text"></span>
<span id="文字重复例如今天今天下雨"></span>

### 文字重复

数据源每次都发送全文，客户端却在追加。参见[增量与快照的区别](streaming-input.md#tell-deltas-from-snapshots)。

<span id="text-still-appears-after-stop"></span>
<span id="output-after-stopping"></span>
<span id="停止后仍有文字出现"></span>

### 停止后仍有输出

如果累积的字符串还在变长，检查每次更新之前是否判断了中止信号。如果字符串已经不变，说明平滑渲染器正在显示先前收到的文本。调用 [React](smooth-streaming.md) 或 [Vue](smooth-streaming.md#finish-replace-and-unmount) 的 `flush`，可以立即显示这些文本。
