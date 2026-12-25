# Vue 接入 SSE 聊天与平滑输出

在 [Vue 快速开始](vue-quick-start.md)的基础上，用响应式状态分别保存完整 Markdown 和请求是否仍在进行。每次更新都把完整文本传给 `content`。

- 接口返回 SSE 时，从 [ChatMessage.vue](#stream-a-chat-response-over-sse) 开始，接入停止、重试和错误提示。
- SDK 已经返回文本时，先[区分增量和快照](streaming-input.md#tell-deltas-from-snapshots)，再按下一节更新。
- 文字出现得太快时，保留请求逻辑，改用[平滑输出](#smooth-the-visible-output)。

<span id="render-incoming-text"></span>

## 基础流式更新

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const content = ref('');
const streaming = ref(false);

function start() {
  content.value = '';
  streaming.value = true;
}

function append(decodedText: string) {
  if (streaming.value) content.value += decodedText;
}

function finish() {
  streaming.value = false;
}

// 把这些函数接到传输层的开始、解码文本和结束事件上。
// 取消时也要中止该传输；finish() 只更新渲染器状态。
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
</template>
```

`streaming` 控制光标显示，并通过 `useAIMarkdownState()` 和 `streaming` prop 传给组件。库不会设置 `aria-busy`，请在自己的消息容器上标注。它不是增量解析开关；客户端的 `incrementalParse` 默认已为 `true`。渲染数学时，还需按接入指南导入 KaTeX 样式。

<span id="stream-a-chat-response-over-sse"></span>

## 用 SSE 接收流式聊天回答

先完成 [Vue 快速开始](vue-quick-start.md)，再把三份文件放在同一目录：

1. 复制 [`chat-protocol.ts`](reading-sse.md#chat-protocol)，用于检查响应和每个事件。
2. 复制 [`read-sse.ts`](reading-sse.md#read-sse-data)，用于从响应字节中读出完整事件。
3. 将下面的组件保存为 `ChatMessage.vue`。

组件向 `POST /api/chat` 发送 `{ "prompt": "…" }`，接收若干 `delta` 事件，以 `done` 或 `error` 结束。格式见[完整的请求与响应](reading-sse.md#request-and-events)。还没有接口时，可以使用[模拟服务器和 Vite 代理](reading-sse.md#try-the-component-without-a-model)。

每次回答都要传入新的 `id`，用同一个问题重试时也一样。组件挂载后才发起请求。`id` 或 `prompt` 变化时，组件会取消上一次请求。点击停止按钮会保留已收到的内容。

```vue
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';
import { parseChatEvent, requireEventStream } from './chat-protocol';
import { readSseData } from './read-sse';

const props = defineProps<{ id: string; prompt: string }>();
const content = ref('');
const pending = ref(false);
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
        if (current === controller) {
          current = undefined;
          pending.value = false;
        }
      }
    },
    { immediate: true }
  );
});
</script>

<template>
  <article :aria-busy="pending">
    <AIMarkdown :content="content" :streaming="pending" :streaming-cursor="AIMarkdownStreamingCursor" />
  </article>
  <button v-if="pending" type="button" @click="stop">Stop</button>
  <p v-if="error" role="alert">{{ error }}</p>
</template>
```

组件卸载时，侦听器也会取消请求。检查 `signal` 可以阻止旧请求的文本进入新回答。`finally` 中的身份检查可以防止旧请求提前结束新回答的加载状态。请求失败、响应不是 SSE，或连接在收到 `done` 之前断开时，组件会提示错误，并保留已收到的文本。

每次请求都传入新的 `id`：

```vue
<ChatMessage :id="requestId" :prompt="prompt" />
```

按[组件检查表](reading-sse.md#check-the-component)试一试停止、更换提问和回答中断。要让这条回答平滑显示，把组件中的 `AIMarkdown` 换成下文的平滑版本即可，请求代码保持不变。

回答中含有表格时，可以[接入 Vue 表格组件](rich-components.md#table-in-vue)并下载 CSV。使用服务端渲染时，按 [Vue SSR 指南](vue-ssr.md)检查水合和请求的启动时机。

<span id="smooth-the-visible-output"></span>

## 启用平滑呈现

将 `AIMarkdown` 替换为 `AIMarkdownSmoothStream`，即可为后续追加的内容控制节奏：

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const content = ref('');
const streaming = ref(true);
// 把解码后的文本追加到 content.value；结束时设置 streaming.value = false。
</script>

<template>
  <AIMarkdownSmoothStream
    :content="content"
    :streaming="streaming"
    :streaming-cursor="AIMarkdownStreamingCursor"
    smooth-pacing="balanced"
  />
</template>
```

节奏（pacing）接受 `smooth`、`balanced`（组件默认值）或 `responsive`。初始内容直接显示，包括 SSR 与重新挂载；后续追加可以逐步显示，替换则直接切换到新内容。生成端结束后可能仍有积压文本；显示状态的 `streaming` 在积压排空后才结束。

每次积压的文本显示完毕时，组件发出一次 [`smoothDrained`](../reference/vue.md#smoothdrained) 事件（模板中写作 `@smooth-drained`）。两个平滑流式组合式函数都接受 `onDrained` 回调。

<span id="build-a-custom-wrapper-with-a-live-getter"></span>

## 自定义封装层

在 setup 中调用组合式函数。普通对象可用于固定输入。要跟踪更新，请传入响应式对象、ref 或 getter。下面的封装组件每次都从 ref 中读取最新值。

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const source = ref('');
const producing = ref(true);
const { content, streaming, flush } = useSmoothStream(() => ({
  content: source.value,
  streaming: producing.value,
  pacing: 'responsive',
}));
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
  <button type="button" @click="flush">Reveal available text</button>
</template>
```

返回的 `content` 和 `streaming` 是只读 computed ref。模板会解包上面这些顶层 ref；渲染函数必须读取 `.value`。组合式函数在卸载时释放其侦听器和控制器。

要轮流显示分块，请将它们挂载在同一个启用了 `smoothTurnTaking`（默认开启）的 `AIMarkdownDocuments` 容器中，各分块的 `useDocumentSmoothStream` getter 需返回相同的非空 `documentId`。省略该 ID 即可独立显示。排队期间，返回的 `content` 为空，`streaming` 为 `false`。详见 [Vue 文档与引用](vue-documents.md)。

<span id="finish-replace-and-unmount"></span>

## 结束、替换与卸载

`flush()` 显示当前可释放的内容，但活跃流最后一个未确认字素仍可能保留；它不会中止传输。初始内容和 SSR 输出会直接显示，不会从空字符串重新播放。替换源文本会直接切换内容。组件卸载时会释放控制器和侦听器，并退出文档协调。文档 ID 改变，或不再满足协调条件时，会取消原来的订阅。

组合式函数的输入和返回值详见 [Vue 参考](../reference/vue.md#composable-reference)。

<span id="customize-the-cursor"></span>

## 定制光标

React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。默认动画遵循减少动态效果的系统偏好。末尾是代码、公式、图片或不受支持的内容时，光标会隐藏，不会退回前面的段落；未完成的图片与已完成的图片一样隐藏光标。你自己的组件可以[声明光标能否进入它](../reference/vue.md#cursor-behavior)。

要替换外观，可将自己的指示器传给定位组件的 `indicator` prop，再通过 `streamingCursor` 传入绑定好的组件。参见[自定义指示器](streaming-cursor.md#custom-indicators)。

排队中的分块渲染为空，在文档中保留自己的位置，直到轮到它显示。在输入到达前设置 `smoothWaiting` 可预留轮次。开始接收输入或确认结果为空时，将其设回 `false`。

组件与组合式函数的契约，参阅 [Vue 示例](storybook:vue/)和[完整的 Vue 参考](../reference/vue.md#smooth-streaming-and-turn-taking)。
