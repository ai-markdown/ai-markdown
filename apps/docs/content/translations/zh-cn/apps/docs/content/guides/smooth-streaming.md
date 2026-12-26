# 平滑输出

`AIMarkdownSmoothStream` 让成批到达的文字匀速显示。传入的文本和 props 与 `AIMarkdown` 相同。

- **自适应节奏**：跟随数据源的速度，提供三种预设。
- **字符完整**：emoji 和组合字符一次显示。
- **仅作用于新文字**：历史消息、服务端 HTML 和重新挂载的组件直接完整显示。
- **渲染方式不变**：插件、自定义组件和共享引用照常使用。

<span id="usage"></span>
<span id="smooth-the-visible-output"></span>
<span id="启用平滑呈现"></span>
<span id="decide-whether-to-smooth"></span>
<span id="判断要不要平滑显示"></span>

## 用法

<!-- framework-tabs -->

**React**

```tsx
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function PacedMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  return (
    <AIMarkdownSmoothStream content={markdown} streaming={producing} streamingCursor={AIMarkdownStreamingCursor} />
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

defineProps<{ markdown: string; producing: boolean }>();
</script>

<template>
  <AIMarkdownSmoothStream :content="markdown" :streaming="producing" :streaming-cursor="AIMarkdownStreamingCursor" />
</template>
```

**React + Mantine**

先按[渲染 Markdown](quick-start.md?framework=mantine#render-markdown)配置 Mantine 的 Provider 和样式。

```tsx
import { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

export function PacedMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return <MantineAIMarkdown {...smooth} streamingCursor={AIMarkdownStreamingCursor} />;
}
```

<!-- /framework-tabs -->

- 传入目前收到的全文。数据源完成、出错或停止之前，`streaming` 保持开启。
- 历史消息，以及 SDK 已经逐词放出的文本，使用 `AIMarkdown`。

<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="in-vue"></span>
<span id="自定义封装层"></span>
<span id="complete-example"></span>

## 完整示例

这个组件加入了[语法补全](incomplete-markdown.md)、光标，以及“停止”和“立即显示”按钮。补全和按钮取决于文字是否仍在显示，因此使用 `useSmoothStream`。

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor, createRemendPreprocessor, useSmoothStream } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

const REPAIR = [createRemendPreprocessor()];

interface StreamingMessageProps {
  markdown: string;
  producing: boolean;
  onStop: (visible: string) => void;
}

export function StreamingMessage({ markdown, producing, onStop }: StreamingMessageProps) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return (
    <article aria-busy={smooth.streaming}>
      <AIMarkdown
        {...smooth}
        contentPreprocessors={smooth.streaming ? REPAIR : undefined}
        streamingCursor={AIMarkdownStreamingCursor}
      />
      {producing && (
        <button type="button" onClick={() => onStop(smooth.content)}>
          Stop
        </button>
      )}
      {smooth.streaming && (
        <button type="button" onClick={flush}>
          Show now
        </button>
      )}
    </article>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownStreamingCursor, createRemendPreprocessor, useSmoothStream } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const REPAIR = [createRemendPreprocessor()];

const props = defineProps<{ markdown: string; producing: boolean }>();
const emit = defineEmits<{ stop: [visible: string] }>();
const { content, streaming, flush } = useSmoothStream(() => ({
  content: props.markdown,
  streaming: props.producing,
}));
</script>

<template>
  <article :aria-busy="streaming">
    <AIMarkdown
      :content="content"
      :streaming="streaming"
      :content-preprocessors="streaming ? REPAIR : undefined"
      :streaming-cursor="AIMarkdownStreamingCursor"
    />
    <button v-if="producing" type="button" @click="emit('stop', content)">Stop</button>
    <button v-if="streaming" type="button" @click="flush">Show now</button>
  </article>
</template>
```

**React + Mantine**

先按[渲染 Markdown](quick-start.md?framework=mantine#render-markdown)配置 Mantine 的 Provider 和样式。

```tsx
import { AIMarkdownStreamingCursor, createRemendPreprocessor, useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@ai-markdown/react-mantine/styles.css';

const REPAIR = [createRemendPreprocessor()];

interface StreamingMessageProps {
  markdown: string;
  producing: boolean;
  onStop: (visible: string) => void;
}

export function StreamingMessage({ markdown, producing, onStop }: StreamingMessageProps) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return (
    <article aria-busy={smooth.streaming}>
      <MantineAIMarkdown
        {...smooth}
        contentPreprocessors={smooth.streaming ? REPAIR : undefined}
        streamingCursor={AIMarkdownStreamingCursor}
      />
      {producing && (
        <button type="button" onClick={() => onStop(smooth.content)}>
          Stop
        </button>
      )}
      {smooth.streaming && (
        <button type="button" onClick={flush}>
          Show now
        </button>
      )}
    </article>
  );
}
```

<!-- /framework-tabs -->

返回的 `streaming` 在最后的文字显示之前一直为 `true`，补全和光标也保持到那时。

<span id="pacing-presets"></span>
<span id="how-pacing-works"></span>
<span id="set-the-pace"></span>
<span id="节奏控制原理"></span>
<span id="设置显示节奏"></span>

## 节奏预设

用 `smoothPacing` 选择预设，输出途中可以更改。

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownSmoothStream content={markdown} streaming={producing} smoothPacing="responsive" />
```

**Vue**

```vue
<AIMarkdownSmoothStream :content="markdown" :streaming="producing" smooth-pacing="responsive" />
```

<!-- /framework-tabs -->

| 预设               | 预留的缓冲（以到达间隔计） | 调度窗口上限 | 适用于           |
| ------------------ | -------------------------- | ------------ | ---------------- |
| `balanced`（默认） | 约 1 个                    | 2.5 秒       | 大多数消息       |
| `smooth`           | 约 1.7 个                  | 3.5 秒       | 片段间隔较长时   |
| `responsive`       | 约 0.45 个                 | 0.8 秒       | 需要紧跟数据源时 |

- 控制器测量最近的到达间隔，出现两次较慢的间隔后即会适应。
- 表中时间是调度目标。最后一个字要等到下一段文字或数据源结束才会显示。
- 如果片段间隔超过调度窗口，文字会停顿。请让服务端更频繁地发送较小的片段。
- 标签页在后台或主线程繁忙时，某一帧可能延迟，下一帧会补上。

<span id="stop-show-now-or-replace"></span>

## 停止、立即显示与替换

停止时，取消请求并把 `producing` 设为 `false`。已收到但尚未显示的文字有三种处理方式：

| 结果       | 做法                                               |
| ---------- | -------------------------------------------------- |
| 继续显示完 | 不需要其他操作                                     |
| 立即显示   | 等 Hook 收到 `streaming: false` 后再调用 `flush()` |
| 丢弃       | 用 Hook 返回的 `content` 替换原来的文本            |

[完整示例](#complete-example)通过 `onStop` 或 `@stop` 传出已显示的文字。下面的处理函数会丢弃其余文字。需要保留时，去掉使用 `visible` 的那一行。

<!-- framework-tabs -->

**React**

```tsx
function stop(visible: string) {
  request.abort();
  setProducing(false);
  setMarkdown(visible);
}

<StreamingMessage markdown={markdown} producing={producing} onStop={stop} />;
```

**Vue**

```ts
function stop(visible: string) {
  request.abort();
  producing.value = false;
  markdown.value = visible;
}
```

```vue
<StreamingMessage :markdown="markdown" :producing="producing" @stop="stop" />
```

<!-- /framework-tabs -->

`flush()` 不会停止请求。数据源仍在输出时，它会保留最后一个字，以免显示半个 emoji。要在停止时显示全文，等 `StreamingMessage` 处理完 `producing` 的变化后再调用 `flush()`。

- **React**：点击停止时用 ref 记下这次操作。在 `useSmoothStream` 之后声明 `useEffect`，当 `producing` 变为 `false` 且标记存在时，清除标记并调用 `flush()`。
- **Vue**：父组件在 `@stop` 中同步把 `producing` 设为 `false`。子组件发出事件后，先 `await nextTick()`，再调用 `flush()`。

<span id="completion-callback"></span>
<span id="know-when-all-text-is-visible"></span>
<span id="如何知道文字全部显示完"></span>

## 完成回调

数据源结束时若还有文字待显示，组件会在最后几个字写入页面前调用一次 `onSmoothDrained`。滚动或测量前，React 用 `requestAnimationFrame` 等到下一帧，Vue 用 `nextTick` 等待更新。

<!-- framework-tabs -->

**React**

```tsx
import { useRef } from 'react';
import { AIMarkdownSmoothStream } from '@ai-markdown/react';

export function ScrollingMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  const scrollToEnd = () => requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'end' }));
  return (
    <>
      <AIMarkdownSmoothStream content={markdown} streaming={producing} onSmoothDrained={scrollToEnd} />
      <div ref={end} />
    </>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue';
import { AIMarkdownSmoothStream } from '@ai-markdown/vue';

defineProps<{ markdown: string; producing: boolean }>();
const end = useTemplateRef<HTMLElement>('end');
const scrollToEnd = () => nextTick(() => end.value?.scrollIntoView({ block: 'end' }));
</script>

<template>
  <AIMarkdownSmoothStream :content="markdown" :streaming="producing" @smooth-drained="scrollToEnd" />
  <div ref="end" />
</template>
```

<!-- /framework-tabs -->

- 在 Hook 和组合式函数中，对应的选项是 `onDrained`。
- 空消息、挂载时已有的文字和直接替换的文字都不会触发回调。
- 排队期间替换了文字，轮到该分段时就从空字符串开始显示最终版本。只要有文字要显示，显示完时仍会触发回调。
- 停止或出错后，保留的剩余文字显示完也会触发回调。请求是否成功请看请求状态。

<span id="completion-state"></span>
<span id="the-streaming-prop-shifts-one-step"></span>
<span id="when-the-source-has-finished-but-text-is-still-appearing"></span>
<span id="streaming-prop-顺延一步"></span>
<span id="数据已收完文字还在显示"></span>

### 完成状态

| 时刻                       | 传入的 `streaming` | 渲染器的 `streaming` | 适合的操作                                         |
| -------------------------- | ------------------ | -------------------- | -------------------------------------------------- |
| 分段正在排队               | `true` 或 `false`  | `false`              | 暂不移动焦点。可见文字为空，无光标，`flush()` 无效 |
| 数据源结束，仍有文字在显示 | `false`            | `true`               | 保存消息，允许新的请求                             |
| 文字全部显示               | `false`            | `false`              | 显示消息操作，移动焦点                             |

- 判断非空消息是否显示完，要确认数据源已结束，且 Hook 返回的 `content` 与收到的全文相同。空结果以请求状态为准。
- [流式光标](streaming-cursor.md)和 `useAIMarkdownState().streaming` 以渲染器的值为准。
- 收尾时间的基准值为 `smooth` 320 毫秒、`balanced` 240 毫秒、`responsive` 150 毫秒。控制器把目标时长设为基准值的 1 到 3 倍，实际显示时间受帧调度影响。
- 组件被 React `<Activity>` 或 Vue `<KeepAlive>` 隐藏时，文字暂停显示，恢复后继续。

<span id="reveal-rules"></span>
<span id="finish-replace-and-unmount"></span>
<span id="结束替换与卸载"></span>
<span id="choose-the-lifecycle-deliberately"></span>
<span id="what-animates-and-what-appears-at-once"></span>
<span id="明确选择生命周期表现"></span>
<span id="哪些内容会逐步显示哪些会立即出现"></span>

## 显示规则

| 变化                                     | 显示                                     | 回调             |
| ---------------------------------------- | ---------------------------------------- | ---------------- |
| 挂载时已有文字                           | 立即全部显示                             | 否               |
| `streaming` 为 `true` 时追加             | 按节奏显示，最后一个字等待后续文字或结束 | 否               |
| `streaming` 变为 `false`，还有文字待显示 | 逐步显示剩余文字                         | 显示完时一次     |
| 已开始显示后替换或缩短 `content`         | 同步输入后直接显示新文字                 | 否               |
| 重新开启 `streaming` 后追加              | 从当前文字继续显示                       | 本轮显示完时一次 |
| `streaming` 一直为 `false` 时追加        | 立即显示新文字                           | 否               |

- 新消息需要动画时，以空字符串挂载。
- 重新生成时，先让组件用空的 `content` 渲染一次，再追加文字。卸载会清理控制器和订阅。
- 运行环境没有 `Intl.Segmenter` 时，由多个码点组成的 emoji 可能分几步出现。

<span id="custom-components"></span>
<span id="composing-with-wrappers"></span>
<span id="与封装层配合使用"></span>
<span id="use-the-hook-with-mantine-or-your-own-wrapper"></span>
<span id="在-mantine-或自己的封装中使用-hook"></span>

## 自定义组件

`useSmoothStream` 返回可见的 `content`、`streaming` 和 `flush`，供自己的组件使用。复制和保存时使用完整文本。

Vue 中可像[完整示例](smooth-streaming.md?framework=vue#complete-example)那样用 getter 读取最新的 props。把 props 复制到普通对象只能得到初始值。返回的 `content` 和 `streaming` 是只读计算属性，在脚本中通过 `.value` 读取。

<span id="reveal-sections-in-order"></span>
<span id="multi-chunk-documents-turn-taking"></span>
<span id="多-chunk-文档轮流呈现"></span>
<span id="多段文档轮流显示"></span>

## 分段内容依次显示

在[分段渲染](documents-and-references.md)中，`documentId` 相同的平滑分段依次显示：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownDocuments>
  <AIMarkdownSmoothStream documentId={id} content={a} streaming={aLive} />
  <AIMarkdownSmoothStream documentId={id} content={b} streaming={bLive} />
</AIMarkdownDocuments>
```

**Vue**

```vue
<AIMarkdownDocuments>
  <AIMarkdownSmoothStream :document-id="id" :content="a" :streaming="aLive" />
  <AIMarkdownSmoothStream :document-id="id" :content="b" :streaming="bLive" />
</AIMarkdownDocuments>
```

<!-- /framework-tabs -->

前面的分段都结束并显示完后，才轮到下一段。分段按挂载顺序入队，Vue 同一批挂载或激活的分段按 DOM 顺序入队。[`documentIndex`](documents-and-references.md#reorder-and-remove-sections) 不改变队列顺序。

- 后面的分段以空 `content` 挂载。挂载时已有文字的分段会立即显示。数据的处理方式见[从事件到分段](documents-and-references.md#from-events-to-sections)。
- 分段完成、停止或出错时，都把 `streaming` 和 `smoothWaiting` 设为 `false`，否则后面的分段不会显示。
- 每个 `documentId` 有自己的队列。工具卡片和普通 `AIMarkdown` 分段不参与排队。
- 分段卸载后，后面的分段不再等待它。已完成的分段恢复输出也不会重新阻塞队列。新消息需要重新排队时，请换用新的 `key`。

<span id="empty-sections"></span>
<span id="empty-chunks-awaiting-their-first-input"></span>
<span id="等待首次输入的空-chunk"></span>
<span id="空分段还在等待首次输入"></span>

### 空分段

默认情况下，`streaming` 关闭的空分段视为已完成。等待首个片段时，从挂载起就把 `smoothWaiting` 设为 `true`。开始接收文字，或请求未返回文字就结束、停止或出错时，设回 `false`。

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownSmoothStream
  documentId="answer"
  content={text}
  streaming={status === 'streaming'}
  smoothWaiting={status === 'waiting'}
/>
```

**Vue**

```vue
<AIMarkdownSmoothStream
  document-id="answer"
  :content="text"
  :streaming="status === 'streaming'"
  :smooth-waiting="status === 'waiting'"
/>
```

<!-- /framework-tabs -->

<span id="independent-sections"></span>

### 独立显示的分段

把 `smoothCoordination` 设为 `false`，该分段不参与排队：

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownSmoothStream documentId={id} content={note} streaming={noteLive} smoothCoordination={false} />
```

**Vue**

```vue
<AIMarkdownSmoothStream :document-id="id" :content="note" :streaming="noteLive" :smooth-coordination="false" />
```

<!-- /framework-tabs -->

把 `AIMarkdownDocuments` 的 `smoothTurnTaking` 设为 `false`，可以关闭整个队列。在 Vue 模板中写作 `:smooth-turn-taking="false"`。关闭排队时，仍在等待且输入已结束的分段会一次显示全部文字。

<span id="sections-in-your-own-component"></span>
<span id="documentid-written-twice-on-the-manual-path"></span>
<span id="手动路径下-documentid-重复传入引发的不一致"></span>
<span id="hook-和组件的-documentid-不一致"></span>

### 自定义组件中的分段

`useDocumentSmoothStream` 让自定义组件加入队列。下面的组件还包含[语法补全](incomplete-markdown.md)、光标和“立即显示”按钮，也适用于一次送达多个分段的数据源，例如 [`useChat`](chat.md#smooth-sections)：

<!-- framework-tabs -->

**React**

```tsx
// TextPart.tsx
import { useEffect, useState } from 'react';
import AIMarkdown, {
  AIMarkdownStreamingCursor,
  createRemendPreprocessor,
  useDocumentSmoothStream,
} from '@ai-markdown/react';

const REPAIR = [createRemendPreprocessor()];

interface TextPartProps {
  documentId: string;
  text: string;
  live: boolean; // the message arrived after the page was opened
  streaming: boolean; // this part still receives text
}

export function TextPart({ documentId, text, live, streaming }: TextPartProps) {
  // A live section mounts empty and joins the queue. A saved one shows its text at once.
  const [ready, setReady] = useState(!live);
  useEffect(() => setReady(true), []);

  const { flush, ...smooth } = useDocumentSmoothStream({
    documentId,
    content: ready ? text : '',
    streaming: streaming || !ready,
  });

  return (
    <>
      <AIMarkdown
        {...smooth}
        documentId={documentId}
        contentPreprocessors={smooth.streaming ? REPAIR : undefined}
        streamingCursor={AIMarkdownStreamingCursor}
      />
      {smooth.streaming && smooth.content && (
        <button type="button" onClick={flush}>
          Show now
        </button>
      )}
    </>
  );
}
```

**Vue**

```vue
<!-- TextPart.vue -->
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AIMarkdown, {
  AIMarkdownStreamingCursor,
  createRemendPreprocessor,
  useDocumentSmoothStream,
} from '@ai-markdown/vue';

const REPAIR = [createRemendPreprocessor()];

const props = defineProps<{
  documentId: string;
  text: string;
  live: boolean; // the message arrived after the page was opened
  streaming: boolean; // this part still receives text
}>();

// A live section mounts empty and joins the queue. A saved one shows its text at once.
const ready = ref(!props.live);
onMounted(() => (ready.value = true));

const { content, streaming, flush } = useDocumentSmoothStream(() => ({
  documentId: props.documentId,
  content: ready.value ? props.text : '',
  streaming: props.streaming || !ready.value,
}));
</script>

<template>
  <AIMarkdown
    :content="content"
    :document-id="documentId"
    :streaming="streaming"
    :content-preprocessors="streaming ? REPAIR : undefined"
    :streaming-cursor="AIMarkdownStreamingCursor"
  />
  <button v-if="streaming && content" type="button" @click="flush">Show now</button>
</template>
```

<!-- /framework-tabs -->

- Hook 或组合式函数与渲染组件要使用同一个非空 `documentId`。切换文档时用新的 `key` 重新挂载。使用 Mantine 时，把 `AIMarkdown` 换成 `MantineAIMarkdown`。
- 前面的分段还在显示时，`content` 保持为空，调用 `flush` 也不起作用，因此按钮不显示。

<span id="api-reference"></span>

## API 参考

Vue 模板使用短横线形式的名称，例如 `smooth-pacing`，以及 `@smooth-drained` 事件。Vue 的全部类型见 [Vue 参考](../reference/vue.md#composable-reference)。

<span id="aimarkdownsmoothstream-extra-props"></span>
<span id="aimarkdownsmoothstream-扩展-props"></span>

### `<AIMarkdownSmoothStream>` props

接受 `AIMarkdown` 的全部 props，另外还有：

| 名称                 | 类型                                     | 默认值       | 说明                                                                      |
| -------------------- | ---------------------------------------- | ------------ | ------------------------------------------------------------------------- |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | 节奏预设                                                                  |
| `onSmoothDrained`    | `() => void`                             | —            | 每轮有剩余文字时，在最后一次 DOM 更新前调用一次                           |
| `smoothWaiting`      | `boolean`                                | `false`      | [为空分段保留队列位置](#empty-sections)，开始接收文字或确认结果为空时清除 |
| `smoothCoordination` | `boolean`                                | `true`       | 与文档的其他分段依次显示                                                  |

### `useSmoothStream(options)`

| 选项        | 类型                                   | 默认值       | 说明                                         |
| ----------- | -------------------------------------- | ------------ | -------------------------------------------- |
| `content`   | `string`                               | 必填         | 目前收到的全文                               |
| `streaming` | `boolean`                              | `false`      | 数据源是否仍在输出                           |
| `pacing`    | `SmoothStreamPacing`                   | `'balanced'` | 节奏预设                                     |
| `onDrained` | `() => void`                           | —            | 与 `onSmoothDrained` 相同                    |
| `now`       | `() => number`                         | —            | 测试用的时钟                                 |
| `schedule`  | `(callback: () => void) => () => void` | —            | 测试用的帧调度器，异步执行回调并返回取消函数 |

`now` 和 `schedule` 只在 Hook 首次运行时读取。

<!-- framework-tabs -->

**React**

```ts
interface UseSmoothStreamResult {
  content: string;
  streaming: boolean;
  flush: () => void;
}
```

**Vue**

以 getter 传入选项，组合式函数返回 ref：

```ts
import type { ComputedRef } from 'vue';

interface UseSmoothStreamResult {
  content: ComputedRef<string>;
  streaming: ComputedRef<boolean>;
  flush: () => void;
}
```

<!-- /framework-tabs -->

### `useDocumentSmoothStream(options)`

接受相同的选项，另外还有：

| 选项         | 类型      | 说明                                          |
| ------------ | --------- | --------------------------------------------- |
| `documentId` | `string`  | 要加入的队列。不传时与 `useSmoothStream` 相同 |
| `waiting`    | `boolean` | 与 `smoothWaiting` 相同                       |

在 `AIMarkdownDocuments` 内传入非空 `documentId` 才会排队。等待前面的分段时，`content` 为空，`streaming` 为 `false`，`flush()` 无效。回调时机见[完成回调](#completion-callback)。

<span id="outside-react"></span>
<span id="在-react-之外使用"></span>

### `createSmoothStreamController(options)`

Hook 底层的控制器不依赖框架和 DOM。已使用 `@ai-markdown/react` 或 `@ai-markdown/vue` 时，可以直接从对应的包导入。要像下面这样单独使用引擎，先运行 `pnpm add @ai-markdown/engine katex`。

```ts
import { createSmoothStreamController } from '@ai-markdown/engine';

const controller = createSmoothStreamController({ pacing: 'balanced' });
controller.update(''); // Initialize empty if the first append should animate.
const unsubscribe = controller.subscribe(() => render(controller.getVisible()));
render(controller.getVisible()); // subscribe does not emit the initial snapshot.
socket.on('token', (accumulated) => controller.update(accumulated));
socket.on('done', () => controller.finish());
// On host teardown: remove socket listeners, unsubscribe(), controller.dispose().
```

| 成员                  | 说明                                                         |
| --------------------- | ------------------------------------------------------------ |
| `update(source)`      | 设置全文。首次调用以及追加以外的变化立即显示                 |
| `finish()`            | 确认末尾字符并开始收尾。之后调用 `update` 追加文字可继续输出 |
| `snap(source)`        | 立即显示 `source`                                            |
| `flush()`             | 显示已确认的文字。要包含末尾字符，先调用 `finish()`          |
| `subscribe(listener)` | 可见文字变化时执行，返回取消订阅函数                         |
| `getVisible()`        | 返回可见文字                                                 |
| `isDrained()`         | 文字是否已全部显示                                           |
| `dispose()`           | 取消待执行的帧并移除订阅者                                   |

<span id="numeric-options"></span>
<span id="advanced-numeric-control"></span>
<span id="高级数值控制"></span>

#### 数值选项

控制器还接受 `bufferFactor`、`correctionTauMs`、`minCharsPerSecond`、`drainMs` 和 `maxLagMs`，用于覆盖预设。预设的数值见 `SMOOTH_STREAM_PACING_PRESETS`。`emaTauMs` 已弃用，不起作用。

<span id="performance"></span>
<span id="why-this-composes-well-here"></span>
<span id="rendering-cost"></span>
<span id="registry-fanout-with-many-sibling-chunks"></span>
<span id="disabling-block-memo-while-smoothing"></span>
<span id="与增量解析配合"></span>
<span id="渲染开销"></span>
<span id="大量兄弟-chunk-下的注册表广播开销"></span>
<span id="分段很多时更新变慢"></span>
<span id="在平滑流式输出时关闭块级缓存"></span>
<span id="平滑显示时关闭了块级缓存"></span>

## 性能

- 文字最多每个动画帧更新一次，比网络更新更频繁。
- 保持 `blockMemo` 和 `incrementalParse` 开启，两者默认都已开启。关闭 `blockMemo` 后，每一帧都会解析整条消息。
- 共享引用的多个分段会一起更新。如果[性能分析](rendering-and-performance.md)中出现这一项，请减少分段。

<span id="faq"></span>
<span id="behavior-details"></span>
<span id="footguns"></span>
<span id="fix-common-problems"></span>
<span id="核心行为细节"></span>
<span id="避坑指南"></span>
<span id="解决常见问题"></span>

## 常见问题

<span id="the-last-character-is-missing-or-the-cursor-stays"></span>
<span id="the-last-character-or-the-cursor-never-settles"></span>
<span id="forgetting-to-flip-streaming-to-false"></span>
<span id="忘记将-streaming-重置为-false"></span>
<span id="最后一个字不出现或光标一直不消失"></span>
<span id="最后一个字或光标未结束"></span>

### 最后一个字不出现，或光标不消失

`streaming` 仍为 `true`。完成、出错和停止时都要设为 `false`。

<span id="an-inserted-section-stays-hidden"></span>
<span id="chunks-inserted-out-of-mount-order"></span>
<span id="偏离挂载顺序插入的-chunk"></span>
<span id="中途插入的分段迟迟不显示"></span>

### 插入的分段未显示

先检查前面已结束的分段是否已将 `streaming` 和 [`smoothWaiting`](#empty-sections) 都设为 `false`。后插入的分段排在队尾，如需独立显示，把它的 `smoothCoordination` 设为 `false`。

<span id="two-sections-appear-at-the-same-time-in-a-virtualized-list"></span>
<span id="recycling-the-actively-streaming-chunk-in-a-virtualized-list"></span>
<span id="虚拟列表中回收正在流式展开的-chunk"></span>
<span id="虚拟列表卸载了正在显示的分段"></span>

### 虚拟列表中两个分段同时显示

正在显示的分段被卸载，后一个分段随之开始。请让正在显示的分段保持挂载。

<span id="uneven-pace"></span>
<span id="stacking-a-second-pacing-layer"></span>
<span id="叠加双重节奏控制"></span>
<span id="显示速度忽快忽慢"></span>

### 显示速度不均匀

传入的文本已经被其他代码（例如 SDK）平滑处理过。请直接传入从网络收到的文本。

<span id="reduced-motion"></span>
<span id="reduced-motion-users"></span>
<span id="偏好减少动画的用户适配"></span>
<span id="用户希望减少动态效果"></span>

### 减少动态效果

库不会根据 `prefers-reduced-motion` 关闭平滑显示。请为这些用户使用普通组件：

<!-- framework-tabs -->

**React**

```tsx
import { useSyncExternalStore } from 'react';
import AIMarkdown, { AIMarkdownSmoothStream, type AIMarkdownProps } from '@ai-markdown/react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(notify: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function MotionAwareMessage(props: AIMarkdownProps) {
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
  return reduced ? <AIMarkdown {...props} /> : <AIMarkdownSmoothStream {...props} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AIMarkdown, { AIMarkdownSmoothStream } from '@ai-markdown/vue';

defineProps<{ content: string; streaming: boolean }>();
const reduced = ref(false);
let media: MediaQueryList | undefined;
const update = () => (reduced.value = Boolean(media?.matches));

onMounted(() => {
  media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', update);
  update();
});
onBeforeUnmount(() => media?.removeEventListener('change', update));
</script>

<template>
  <component :is="reduced ? AIMarkdown : AIMarkdownSmoothStream" :content="content" :streaming="streaming" />
</template>
```

<!-- /framework-tabs -->

<span id="control-time-in-tests"></span>
<span id="asserting-on-wall-clock-timing-in-tests"></span>
<span id="在单元测试中断言物理时钟"></span>
<span id="测试结果受真实时间影响"></span>

### 在测试中控制时间

向 Hook 或控制器传入 `now` 和 `schedule`，在测试中推进时间。
