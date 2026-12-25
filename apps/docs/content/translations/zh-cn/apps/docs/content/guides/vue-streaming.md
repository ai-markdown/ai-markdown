# Vue 聊天

在 Vue 中边生成边显示聊天回答。读者可以停止和重试，连接失败时会看到错误提示。

请先按 [Vue 快速开始](quick-start.md?framework=vue)显示出一段 Markdown。如果 SDK 直接给你文本，不需要自己读取 HTTP 流，请看[SDK 返回文本时](#render-incoming-text)。

<span id="stream-a-chat-response-over-sse"></span>
<span id="build-the-chat-message"></span>

## 编写聊天消息组件

把三个文件放在一起：

1. [`chat-protocol.ts`](reading-sse.md#chat-protocol) 检查响应和每个事件。
2. [`read-sse.ts`](reading-sse.md#read-sse-data) 从网络数据中读出完整事件。
3. 下面的 `ChatMessage.vue` 发送请求并显示回答。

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

每次回答都传入新的 `id`：

```vue
<ChatMessage :id="requestId" :prompt="prompt" />
```

组件向 `POST /api/chat` 发送 `{ "prompt": "…" }`，接收带文字的 `delta` 事件，最后收到 `done` 或 `error`。完整例子见[请求与响应格式](reading-sse.md#request-and-events)。还没有接口时，可以用[模拟服务器](reading-sse.md#try-the-component-without-a-model)试运行。

<span id="stop-retry-and-errors"></span>

## 停止、重试与错误

| 发生了什么                  | 读者看到                   | 组件做了什么                        |
| --------------------------- | -------------------------- | ----------------------------------- |
| 读者点击停止                | 已收到的文字保留，光标消失 | 取消请求，把 `pending` 设为 `false` |
| 传入新的 `id`，问题可以不变 | 回答清空，重新开始显示     | 取消旧请求，发起新请求              |
| 服务器发来 `error`          | 已收到的文字和错误信息     | 结束这条回答                        |
| 连接在 `done` 之前断开      | 已收到的文字和错误提示     | 按未完成的回答处理                  |
| 组件被移除                  | 无                         | 取消请求                            |

要重试，请保持 `prompt` 不变，换一个 `id`。

每个请求都会检查自己的取消信号，所以迟到的文字不会混进新的回答。`streaming` 跟随 `pending`，停止、出错或断开后都会变为 `false`。库不会设置 `aria-busy`，示例把它设在消息容器上。

接上自己的接口后，请按[组件检查表](reading-sse.md#check-the-component)试一遍，重点试停止和中途断开。

<span id="render-incoming-text"></span>
<span id="text-from-an-sdk"></span>

## SDK 返回文本时

SDK 已经解码好数据流时，用一个 ref 保存完整文本，另一个 ref 保存请求状态：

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

这里假定每次回调只给出新增的文字。有些 SDK 每次都给出整条回答，追加之前请先[区分这两种情况](streaming-input.md#tell-deltas-from-snapshots)。

<span id="smooth-the-visible-output"></span>
<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="finish-replace-and-unmount"></span>
<span id="customize-the-cursor"></span>
<span id="基础流式更新"></span>
<span id="用-sse-接收流式聊天回答"></span>
<span id="启用平滑呈现"></span>
<span id="自定义封装层"></span>
<span id="结束替换与卸载"></span>
<span id="定制光标"></span>
<span id="improve-the-answer"></span>

## 继续完善

| 想要的效果               | 怎么改                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| 让文字匀速出现           | 把 `AIMarkdown` 换成 `AIMarkdownSmoothStream`，见[在 Vue 中平滑输出](smooth-streaming.md#in-vue) |
| 更换光标                 | 传入自己的[指示器](streaming-cursor.md#custom-indicators)                                        |
| 高亮并复制代码           | 注册[代码块组件](code-blocks.md)                                                                 |
| 把表格下载为 CSV         | 注册 [Vue 表格组件](rich-components.md#table-in-vue)                                             |
| 让一条回答的各段共用脚注 | 把各段放进 [`AIMarkdownDocuments`](documents-and-references.md)                                  |
| 在服务端渲染页面         | 检查[水合和请求时机](vue-ssr.md)                                                                 |

以上改动都不影响请求代码。
