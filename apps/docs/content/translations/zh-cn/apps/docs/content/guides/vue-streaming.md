# Vue 流式渲染

使用响应式状态保存完整 Markdown 源文本和生产端状态。先完成 [Vue 接入](getting-started.md#vue-35)，传输术语和取消语义见[流式输入](streaming-input.md)。普通更新传入完整的 `content`；需要平滑动画时使用 `AIMarkdownSmoothStream`。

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

先完成 [Vue 快速开始](vue-quick-start.md)。把共享的[事件解析函数](streaming-chat-example.md#transport-contract-json-inside-sse)保存为 `chat-protocol.ts`，把 [SSE 读取函数](streaming-chat-example.md#a-reader-that-survives-network-boundaries)保存为 `read-sse.ts`，与 `ChatMessage.vue` 放在同一目录。这两个文件只用到 TypeScript 和浏览器 API。[示例接口](streaming-chat-example.md#streaming-api-route)接收 JSON 格式的提问，逐次发送 `delta` 事件，以 `done` 或 `error` 结束。

即使重复提问，每次回答也要传入新的 `id`。组件挂载后才发起请求。`id` 或 `prompt` 变化时，组件会取消上一次请求。点击停止按钮会保留已收到的内容。

```vue
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';
import { parseChatEvent } from './chat-protocol';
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
        if (!response.ok || !response.body) throw new Error('Chat request failed (' + response.status + ')');
        for await (const data of readSseData(response.body)) {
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

组件卸载时，侦听器也会取消请求。检查 `signal` 可以阻止旧请求的文本进入新回答。`finally` 中的身份检查可以防止旧请求提前结束新回答的加载状态。若连接在收到 `done` 之前断开，组件会提示错误。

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

节奏（pacing）接受 `smooth`、`balanced`（组件默认值）或 `responsive`。初始内容直接显示，包括 SSR 与重新挂载；后续追加可以逐步显示，替换则直接切换到新内容。生产端结束后可能仍有积压文本；显示状态的 `streaming` 在积压排空后才结束。

每次积压的文本显示完毕时，组件发出一次 `smoothDrained` 事件（模板中写作 `@smooth-drained`）。两个平滑流式组合式函数都接受 `onDrained` 回调。

<span id="build-a-custom-wrapper-with-a-live-getter"></span>

## 自定义封装层

在 setup 中调用组合式函数。普通对象可用于固定输入。要跟踪更新，请传入响应式对象、ref 或 getter。下面的封装组件每次都从 props 中读取最新值。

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

`flush()` 显示当前可释放的内容，但活跃流最后一个未确认字素仍可能保留；它不会中止传输。初始内容与 SSR 不从空字符串回放。替换源文本会直接切换内容；卸载释放控制器、观察和协调成员关系。文档身份或协调资格变化会释放旧订阅。

组合式函数的输入和返回值详见 [Vue 参考](../reference/vue.md#composable-reference)。

<span id="customize-the-cursor"></span>

## 定制光标

React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。默认动画遵循减少动态效果的系统偏好。代码、数学、图片以及不受支持的尾部会隐藏测量光标，不会将它放到前面的段落上；未完成的图片与已完成的图片一样隐藏光标。你自己的组件可以[声明光标能否进入它](../reference/vue.md#cursor-behavior)。

要替换外观，可将自己的指示器传给定位组件的 `indicator` prop，再通过 `streamingCursor` 传入绑定好的组件。参见[自定义指示器](streaming-cursor.md#custom-indicators)。

排队中的分块渲染为空，在文档中保留自己的位置，直到轮到它显示。在输入到达前设置 `smoothWaiting` 可预留轮次。开始接收输入或确认结果为空时，将其设回 `false`。

组件与组合式函数的契约，参阅 [Vue 示例](storybook:vue/)和[完整的 Vue 参考](../reference/vue.md#smooth-streaming-and-turn-taking)。
