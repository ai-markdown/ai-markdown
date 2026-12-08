# Vue 流式渲染

使用响应式状态保存完整 Markdown 源文本和生产端状态。先完成 [Vue 接入](getting-started.md#vue-35)，传输术语和取消语义见[流式输入](streaming-input.md)。普通更新传入完整的 `content`；需要平滑动画时使用 `AIMarkdownSmoothStream`。

<span id="render-incoming-text"></span>

## 基础流式更新

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/vue/styles.css';
import '@ai-markdown/styles/cursor.css';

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

`streaming` 控制忙碌状态和光标呈现，不是增量解析开关；客户端的 `incrementalParse` 默认已为 `true`。渲染数学时，还需按接入指南导入 KaTeX 样式。

<span id="smooth-the-visible-output"></span>

## 启用平滑呈现

将 `AIMarkdown` 替换为 `AIMarkdownSmoothStream`，即可为后续追加的内容控制节奏：

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/vue/styles.css';
import '@ai-markdown/styles/cursor.css';

const content = ref('');
const streaming = ref(true);
// 把解码后的文本追加到 content.value；结束时设置 streaming.value = false。
</script>

<template>
  <AIMarkdownSmoothStream
    :content="content"
    :streaming="streaming"
    :streaming-cursor="AIMarkdownStreamingCursor"
    pacing="balanced"
  />
</template>
```

节奏（pacing）接受 `smooth`、`balanced`（组件默认值）或 `responsive`。初始内容直接显示，包括 SSR 与重新挂载；后续追加可以逐步显示，替换则直接切换到新内容。生产端结束后可能仍有积压文本；显示状态的 `streaming` 在积压排空后才结束。

通过组件模板 ref 可调用 `flush()`。生产端仍活跃时，它保留最后一个尚未确认的字素；调用它不代表生产端结束。

<span id="build-a-custom-wrapper-with-a-live-getter"></span>

## 自定义封装层

在 setup 中调用组合式函数。传入读取当前响应式值的 getter，而不是一次性的快照对象：

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/vue';
import '@ai-markdown/vue/styles.css';
import '@ai-markdown/styles/cursor.css';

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

需要感知文档的封装层时，使用 `useDocumentSmoothStream`，其实时 getter 还要提供 `documentId`，并可选提供 `coordinate`；不需要排队时设 `coordinate: false`。它额外返回 computed ref `pending`。队列归属和等待行为见 [Vue 文档与引用](vue-documents.md)。

<span id="finish-replace-and-unmount"></span>

## 结束、替换与卸载

`flush()` 显示当前可释放的内容，但活跃流最后一个未确认字素仍可能保留；它不会中止传输。初始内容与 SSR 不从空字符串回放。替换源文本会直接切换内容；卸载释放控制器、观察和协调成员关系。文档身份或协调资格变化会释放旧订阅。

组合式函数应在组件 setup 调用，控制器及观察器在挂载后创建。组件本身不发出完成事件；若需要监听呈现结束，使用自定义封装层观察返回状态。详见 [Vue 参考](../reference/vue.md)。

<span id="customize-the-cursor"></span>

## 定制光标

React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。默认动画遵循减少动态效果的系统偏好。代码、数学、图片以及不受支持的尾部会隐藏测量光标，不会将它放到前面的段落上；未完成的图片与已完成的图片一样隐藏光标。你自己的组件可以[声明光标能否进入它](../reference/vue.md#cursor-behavior)。

要替换外观，可将自己的指示器传给定位组件的 `indicator` prop，再通过 `streamingCursor` 传入绑定好的组件。参见[自定义指示器](streaming-cursor.md#custom-indicators)。

`waiting` 插槽用于文档轮流呈现：只有位于 `AIMarkdownDocuments` 内、且前面的平滑参与者尚未完成时才显示。独立平滑组件不会等待其他消息。

组件与组合式函数的契约，参阅 [Vue 示例](storybook:vue/)和[完整的 Vue 参考](../reference/vue.md#smooth-streaming-and-turn-taking)。
