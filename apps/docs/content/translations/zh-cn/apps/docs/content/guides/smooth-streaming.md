# 平滑输出

模型的输出时快时慢：一次来 40 个字，停 300 毫秒，又连着来三批。每到一批就渲染，回答会一顿一顿地往外跳。`AIMarkdownSmoothStream` 接收的仍是你本来要传给 `<AIMarkdown>` 的累积全文，再以更平稳的节奏显示出来。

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

```tsx
import { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

export function PacedMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return <MantineAIMarkdown {...smooth} streamingCursor={AIMarkdownStreamingCursor} />;
}
```

`AIMarkdownSmoothStream` 渲染的是 React 基础组件，所以 Mantine 要用 Hook，再把结果传给 `MantineAIMarkdown`。

<!-- /framework-tabs -->

`content` 传入截至目前收到的全文。`streaming` 在数据源正常结束、出错或被停止之前保持为 true。组件接受 `<AIMarkdown>` 的全部 props，插件、自定义组件、清洗和共享引用的用法都不变。

<span id="decide-whether-to-smooth"></span>
<span id="when-to-use-it"></span>
<span id="判断要不要平滑显示"></span>

## 适用场景

| 输入                                                    | 使用                                     |
| ------------------------------------------------------- | ---------------------------------------- |
| 正在生成的回答，一批一批到达，跳动明显                  | `AIMarkdownSmoothStream`                 |
| 历史回答，或一次就完整返回的回答                        | `<AIMarkdown>`                           |
| SDK 已经在逐词放出的文本                                | `<AIMarkdown>`，或把原始文本交给平滑组件 |
| 用户在系统中设置了[减少动态效果](#reduced-motion-users) | `<AIMarkdown>`                           |

节奏只由一层控制。如果传输层的辅助工具已经在模拟打字，再叠一层就会互相追赶，速度忽快忽慢。

<span id="choose-the-lifecycle-deliberately"></span>
<span id="明确选择生命周期表现"></span>
<span id="what-animates-and-what-appears-at-once"></span>
<span id="reveal-rules"></span>
<span id="哪些内容会逐步显示哪些会立即出现"></span>

## 显示规则

首次渲染时已有的文字会完整显示，只有之后追加的文字才逐步出现。用两种方式显示同一句话，对比一下：

| 首次渲染                         | 下一次更新                                 | 读者看到               |
| -------------------------------- | ------------------------------------------ | ---------------------- |
| `content="今天下雨。"`           | 无                                         | 整句话立即出现         |
| `content=""`、`streaming={true}` | `content="今天下雨。"`、`streaming={true}` | 从第一个字开始逐步出现 |

这样服务端 HTML 与水合结果才能一致。虚拟列表滚回一条旧消息时，也不会重新打一遍字。

| 变化                                   | 读者看到                                             | 显示完成回调                   |
| -------------------------------------- | ---------------------------------------------------- | ------------------------------ |
| 挂载时已有文字                         | 全部文字，包括最后一个字                             | 不触发                         |
| `streaming` 为 true 时追加             | 文字逐步增加，最后一个字等到后续文字或结束信号才出现 | 不触发，中途追上也不算         |
| `streaming` 变为 false，还有文字未显示 | 剩余文字在很短的收尾时间内显示完                     | 最后一个字出现时触发一次       |
| 替换或缩短 `content`                   | 新文字立即出现                                       | 不触发，被替换的那一轮没有完成 |
| 结束之后又追加文字                     | 从当前位置继续逐步显示                               | 这一轮结束时再触发一次         |
| `streaming` 一直为 false 时追加        | 新文字立即出现                                       | 不触发                         |

Hook 在 effect 中同步输入，所以替换的内容比新 props 晚一次提交才出现在页面上。只有同一帧内截图或断言 DOM 时才需要留意。

想让重新生成的回答也逐步显示，请在第一段新文字到来之前，先把 `content` 设为空字符串、`streaming` 设为 true。如果直接用新文字替换旧文字，开头那部分会立即出现。

<span id="how-pacing-works"></span>
<span id="节奏控制原理"></span>
<span id="set-the-pace"></span>
<span id="pacing-presets"></span>
<span id="设置显示节奏"></span>

## 节奏预设

`smoothPacing` 有三个预设。可以在输出途中切换，不会重新开始。

| 预设               | 两批之间预留的时间  | 计划的最大延迟 | 什么时候选                   |
| ------------------ | ------------------- | -------------- | ---------------------------- |
| `balanced`（默认） | 约 1 个预计到达间隔 | 2.5 秒         | 没有特别要求                 |
| `smooth`           | 约 1.7 个间隔       | 3.5 秒         | 两批相隔较久，匀速最重要     |
| `responsive`       | 约 0.45 个间隔      | 0.8 秒         | 宁可偶尔停顿，也要紧跟数据源 |

控制器记录最近几次到达的间隔，估计下一批何时会来，并争取在那之前把手头的文字显示完。同一批文字的显示速度保持均匀。出现两次较慢的间隔后，它就会适应更慢的数据源。节奏稳定之后，单独一次长停顿不会改变它。

如果数据源的发送间隔超过预设的最大延迟，当前这批显示完后就会停下来等待。`responsive` 在更短的间隔下也可能停顿。解决办法是让服务端发得更勤、每次更少。加大缓冲只会增加延迟。

以上都是调度目标。标签页在后台或主线程繁忙时，某一帧可能推迟，下一帧会补上。

文字按字素簇前进，emoji 和组合字符会整个出现。运行环境没有 `Intl.Segmenter` 时改按码点前进，由多个码点连成的 emoji 可能分几步出现。

<span id="the-streaming-prop-shifts-one-step"></span>
<span id="streaming-prop-顺延一步"></span>
<span id="when-the-source-has-finished-but-text-is-still-appearing"></span>
<span id="completion-state"></span>
<span id="数据已收完文字还在显示"></span>

## 完成状态

这里有两个状态。你传入的 `streaming` 表示数据源是否还在输出。内部渲染器的 `streaming` 会一直保持为 true，直到文字也显示完，所以光标会跟到最后。自定义组件通过 `useAIMarkdownState().streaming` 读到的是后者。

数据源结束后，剩余文字会在一段收尾时间内显示完，长短根据之前的到达速度计算。`smooth` 至少 320 毫秒，`balanced` 至少 240 毫秒，`responsive` 至少 150 毫秒，最长为各自的三倍。React `<Activity>` 隐藏时，这段计时会暂停，恢复显示后继续。

假设服务端在第 10.0 秒发来最后一个事件，此时还有两句话没显示：

| 时间     | 数据源 | 你传入的 `streaming` | 渲染器的 `streaming` | 适合做什么                         |
| -------- | ------ | -------------------- | -------------------- | ---------------------------------- |
| 10.0 秒  | 已结束 | `false`              | `true`               | 保存全文，允许发起新请求           |
| 片刻之后 | 已结束 | `false`              | `false`              | 显示回答的操作按钮，移动焦点或滚动 |

<span id="know-when-all-text-is-visible"></span>
<span id="completion-callback"></span>
<span id="如何知道文字全部显示完"></span>

### 完成回调

| 使用位置                                                  | 对应的名字                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------- |
| React 组件 `<AIMarkdownSmoothStream>`                     | `onSmoothDrained` prop                                                    |
| React Hook `useSmoothStream` 和 `useDocumentSmoothStream` | `onDrained` 选项                                                          |
| Vue 模板中的 `<AIMarkdownSmoothStream>`                   | `@smooth-drained` 事件                                                    |
| Vue 的同名组合式函数                                      | 输入中的 `onDrained`，输入应写成[读取实时值的 getter](#custom-components) |

回调表示之前未显示的文字已经显示完，不表示请求成功。没有文字需要逐步显示时不会触发，例如空回答、挂载时就有的文字和直接替换。停止或请求失败时，如果还有收到但未显示的文字，等它们显示完，回调照样会触发。

「复制」按钮何时出现之类的状态，在每种情况下都要有结果，请读取 Hook 返回的 `streaming`。回调适合只执行一次的动作。保存回答要以传输层报告成功为准，保存的应当是你自己的全文，不是目前可见的部分。

<span id="stop-show-now-or-replace"></span>

## 停止、立即显示与替换

这是三件不同的事。停止会结束生成，立即显示会结束动画，替换会改变文字。

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';

interface PacedAnswerProps {
  markdown: string;
  producing: boolean;
  onStop: () => void;
}

export function PacedAnswer({ markdown, producing, onStop }: PacedAnswerProps) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return (
    <article aria-busy={smooth.streaming}>
      <AIMarkdown {...smooth} streamingCursor={AIMarkdownStreamingCursor} />
      {producing && (
        <button type="button" onClick={onStop}>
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
import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const props = defineProps<{ markdown: string; producing: boolean }>();
const emit = defineEmits<{ stop: [] }>();
const { content, streaming, flush } = useSmoothStream(() => ({
  content: props.markdown,
  streaming: props.producing,
}));
</script>

<template>
  <article :aria-busy="streaming">
    <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
    <button v-if="producing" type="button" @click="emit('stop')">Stop</button>
    <button v-if="streaming" type="button" @click="flush">Show now</button>
  </article>
</template>
```

**React + Mantine**

同 React 的写法，把 `AIMarkdown` 换成 `MantineAIMarkdown`。

<!-- /framework-tabs -->

停止由你的应用实现，在其中取消请求并把 `producing` 设为 false。已经收到但还没显示的文字，有三种处理方式：

| 停止后想要的效果         | 怎么做                                                                       | 结果                                 |
| ------------------------ | ---------------------------------------------------------------------------- | ------------------------------------ |
| 让收到的文字显示完       | 取消请求，把 `producing` 设为 false                                          | 文字再显示片刻，随后光标消失         |
| 立即显示收到的文字       | 同时调用 `flush()`                                                           | 文字全部出现，最后一个字可能稍晚片刻 |
| 只保留当时已经看到的文字 | 把 Hook 或组合式函数返回的 `content` 存为回答，同时把 `producing` 设为 false | 未显示的文字被丢弃，不触发回调       |

`flush()` 不会停止请求。数据源尚未结束时，它会留下最后一个字，因为那可能只是半个 emoji。后续文字到达，或 `streaming` 变为 false 后，这个字才会出现。组件被 React `<Activity>` 隐藏期间，`flush()` 不起作用。

<span id="composing-with-wrappers"></span>
<span id="与封装层配合使用"></span>
<span id="use-the-hook-with-mantine-or-your-own-wrapper"></span>
<span id="in-vue"></span>
<span id="smooth-the-visible-output"></span>
<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="finish-replace-and-unmount"></span>
<span id="在-vue-中使用"></span>
<span id="启用平滑呈现"></span>
<span id="自定义封装层"></span>
<span id="结束替换与卸载"></span>
<span id="在-mantine-或自己的封装中使用-hook"></span>
<span id="custom-components"></span>

## 自定义组件

需要[立即显示按钮](#stop-show-now-or-replace)、自己的封装，或 Mantine 时，请使用 `useSmoothStream`。它返回目前可见的 `content`、仍在显示时为 true 的 `streaming`，以及 `flush`。复制和保存时请使用你自己的完整文本。

在 Vue 中，请在 setup 里调用它，并像上面的例子那样传入 getter，这样才能跟踪 prop 的更新。普通对象只适合固定的输入。返回的 `content` 和 `streaming` 是只读的计算属性 ref，在脚本中用 `.value` 读取。

<span id="multi-chunk-documents-turn-taking"></span>
<span id="多-chunk-文档轮流呈现"></span>
<span id="reveal-sections-in-order"></span>
<span id="多段文档轮流显示"></span>

## 分段内容依次显示

只有一条回答已经[拆成可独立解析的分段](documents-and-references.md)时才需要这一节，例如中间夹着工具卡片。在 `<AIMarkdownDocuments>` 中，`documentId` 相同的平滑分段会依次显示。前面的分段都已结束输出并显示完，后一段才开始。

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

自己封装时，调用 `useDocumentSmoothStream`，并给 Hook 和组件传入相同的 ID：

<!-- framework-tabs -->

**React**

```tsx
const smooth = useDocumentSmoothStream({ documentId: id, content, streaming });
return <MantineAIMarkdown {...smooth} documentId={id} />;
```

**Vue**

```ts
const { content, streaming } = useDocumentSmoothStream(() => ({
  documentId: props.id,
  content: props.markdown,
  streaming: props.producing,
}));
```

渲染时，把同一个 ID 传给 `AIMarkdown`。

<!-- /framework-tabs -->

**后面的分段要先以空内容挂载。** 只有首次渲染时没有文字的分段才会等待。如果等第一段文字到达才创建分段，这些文字会立即出现，可能与前一段同时显示。请在分段或工具调用开始时就创建它，传入 `content=""` 和 [`smoothWaiting`](#empty-chunks-awaiting-their-first-input)，之后再追加文字。

- 等待中的分段不显示文字，也没有光标。轮到它时，等待期间收到的文字按节奏显示。如果数据源已经结束，则适用上面的收尾时间。
- 挂载时已有文字的分段会立即显示。后面以空内容挂载的分段仍要等它。
- 完成状态会保留。已完成的分段再次输出时，已经开始显示的后续分段不会被收回。
- 移除一个分段后，后面的分段不再等它。
- 每个 `documentId` 各有一个队列，两条回答可以同时显示。
- 工具卡片和普通 `<AIMarkdown>` 分段不参与排队，渲染后立即出现。

给某个分段设置 `smoothCoordination={false}`，它就独立显示。在 `<AIMarkdownDocuments>` 上设置 `smoothTurnTaking={false}`，可关闭整个队列。正在等待的分段会立即放行，如果它的数据源已经结束，文字会一次全部出现。

React 与 Vue 的完整示例见[让分段依次显示](documents-and-references.md#reveal-sections-one-after-another)，两边的队列规则相同。

<span id="api-reference"></span>

## API 参考

下面列出 React 的名称。Vue 的 prop、事件和组合式函数作用相同，类型见 [Vue 参考](../reference/vue.md#composable-reference)。

<span id="aimarkdownsmoothstream-extra-props"></span>

### `<AIMarkdownSmoothStream>` 扩展 props

| prop                 | 类型                                     | 默认值       | 说明                                                                                     |
| -------------------- | ---------------------------------------- | ------------ | ---------------------------------------------------------------------------------------- |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | 节奏预设，输出途中可以更改                                                               |
| `onSmoothDrained`    | `() => void`                             | —            | 每一轮有未显示文字的输出，在显示完时调用一次。可以写内联函数，但组件的 `memo` 会因此失效 |
| `smoothWaiting`      | `boolean`                                | `false`      | 为空分段保留队列位置，直到开始输入或以空内容结束                                         |
| `smoothCoordination` | `boolean`                                | `true`       | 与同一文档的其他平滑分段轮流显示，设为 `false` 则独立显示                                |

其余 props 都传给 `<AIMarkdown>`。轮流显示还需要显式的 `documentId`，以及开启了 `smoothTurnTaking`（默认开启）的 [`<AIMarkdownDocuments>`](documents-and-references.md#aimarkdowndocuments-props)。

### `useSmoothStream(options)`

```ts
function useSmoothStream(options: UseSmoothStreamOptions): UseSmoothStreamResult;

interface UseSmoothStreamResult {
  content: string;
  streaming: boolean;
  flush: () => void;
}
```

Hook 和这两个类型都从 `@ai-markdown/react` 导入。

| 选项        | 类型                                   | 默认值与行为                                                            |
| ----------- | -------------------------------------- | ----------------------------------------------------------------------- |
| `content`   | `string`                               | 必填，截至目前收到的全文                                                |
| `streaming` | `boolean`                              | `false`，数据源是否还在输出                                             |
| `pacing`    | `SmoothStreamPacing`                   | `'balanced'`，输出途中可以更改                                          |
| `onDrained` | `() => void`                           | 每一轮有未显示文字的输出，在显示完时调用一次。始终调用最新传入的函数    |
| `now`       | `() => number`                         | 测试用的时钟，Hook 首次运行时读取                                       |
| `schedule`  | `(callback: () => void) => () => void` | 测试用的帧调度器，Hook 首次运行时读取。必须异步执行回调，并返回取消函数 |

返回值中，`content` 是目前可见的部分。`streaming` 在数据源仍在输出或还有文字未显示时为 true。`flush` 的引用保持不变，用来显示已收到的文字，不会停止数据源。

### `useDocumentSmoothStream(options)`

```ts
function useDocumentSmoothStream(options: UseDocumentSmoothStreamOptions): UseSmoothStreamResult;

interface UseDocumentSmoothStreamOptions extends UseSmoothStreamOptions {
  documentId?: string | undefined;
  waiting?: boolean | undefined;
}
```

组件内部使用的就是这个 Hook。传入非空的 `documentId` 并处于 `<AIMarkdownDocuments>` 之内时，它会加入该文档的队列，否则与 `useSmoothStream` 相同。`waiting` 对应组件的 `smoothWaiting`。

挂载期间不要更改 `documentId`。分段等待时，`flush()` 不起作用，`onDrained` 也不会触发。如果文字在等待期间重新生成，读者只会看到最终版本，所以它显示完时会触发回调。

<span id="outside-react"></span>
<span id="在-react-之外使用"></span>

### `createSmoothStreamController(options)`

Hook 底层的控制器不依赖 React 和 DOM，可以直接用在其他环境：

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

`@ai-markdown/react` 也导出同一个函数及其类型。

| 成员                  | 作用                                                           |
| --------------------- | -------------------------------------------------------------- |
| `update(source)`      | 设置累积全文。追加的文字逐步显示，首次调用和其他改动立即显示   |
| `finish()`            | 标记数据源结束，开始收尾计时。之后再调用 `update` 会继续输出   |
| `snap(source)`        | 立即显示 `source`                                              |
| `flush()`             | 立即显示当前可以显示的文字，数据源未结束时留下最后一个字       |
| `subscribe(listener)` | 可见文字变化时调用 `listener`，返回取消订阅函数                |
| `getVisible()`        | 返回目前可见的部分                                             |
| `isDrained()`         | 可见文字是否已与全文一致                                       |
| `dispose()`           | 取消待执行的帧并移除订阅者。之后再调用其他方法会重新启用控制器 |

<span id="advanced-numeric-control"></span>
<span id="高级数值控制"></span>
<span id="numeric-options"></span>

#### 数值选项

除 `pacing`、`now` 和 `schedule` 外，控制器还允许逐项覆盖 `SmoothStreamPacingParams` 的字段：`bufferFactor`、`correctionTauMs`、`minCharsPerSecond`、`drainMs` 和 `maxLagMs`。各预设的数值从 `SMOOTH_STREAM_PACING_PRESETS` 导出。`NaN` 和 `Infinity` 会退回预设值。修改 `drainMs` 后，下一次输出结束时生效。`emaTauMs` 已弃用，不起作用。

<span id="why-this-composes-well-here"></span>
<span id="与增量解析配合"></span>
<span id="rendering-cost"></span>
<span id="performance"></span>
<span id="渲染开销"></span>

## 性能

平滑显示最多每个动画帧更新一次文字，比网络更频繁。每次可见的文字都是在上一次的基础上延长，所以渲染器可以复用已完成的块，主要解析尚未完成的末尾。请保持 `blockMemo` 和 `incrementalParse` 开启，两者默认都是开启的。

单帧仍可能很慢。很长的未完成块、扫描全文的 `contentPreprocessors`、语法高亮、页面布局和你自己的组件都会增加开销，有些语法还会触发全文解析。请先了解[增量解析何时回退](incremental-rendering.md#incremental-parse-prefix-freeze)，再用与实际消息相近的内容[测量](incremental-rendering.md#profiling)。

<span id="behavior-details"></span>
<span id="核心行为细节"></span>
<span id="footguns"></span>
<span id="避坑指南"></span>
<span id="fix-common-problems"></span>
<span id="common-problems"></span>
<span id="解决常见问题"></span>

## 常见问题

<span id="forgetting-to-flip-streaming-to-false"></span>
<span id="忘记将-streaming-重置为-false"></span>
<span id="the-last-character-or-the-cursor-never-settles"></span>
<span id="最后一个字不出现或光标一直不消失"></span>

### 最后一个字或光标未结束

这是因为 `streaming` 仍为 true。正常完成、出错和取消时都要把它设为 false，并以传输层的真实事件为准。文档中有多个平滑分段时，某一段始终不结束，后面的分段也会一直不显示。如果某段等待了约十秒，而它前面的分段毫无进展，开发版本会在控制台给出警告。

<span id="empty-chunks-awaiting-their-first-input"></span>
<span id="等待首次输入的空-chunk"></span>
<span id="空分段还在等待首次输入"></span>

### 空分段的等待状态

`streaming={false}` 的空分段会被当作已完成的空结果，从而让出位置。如果要在输入开始之前挂载分段，请从首次渲染起就设置 `smoothWaiting`：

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

开始输入，或请求以空内容结束时，清除这个标记。它不会显示光标，也不会拦住已经到达的文字。已经完成的分段无法用它重新排队，需要时请用新的 key 挂载一个新分段。

<span id="chunks-inserted-out-of-mount-order"></span>
<span id="偏离挂载顺序插入的-chunk"></span>
<span id="中途插入的分段迟迟不显示"></span>

### 插入的分段未显示

轮流显示按挂载顺序进行。[`documentIndex`](documents-and-references.md#reorder-and-remove-sections) 决定引用和脚注的顺序，不影响显示次序。后来插到中间的分段会排在队尾，在其他分段完成之前，那个位置是空的。请给它设置 `smoothCoordination={false}`。

<span id="documentid-written-twice-on-the-manual-path"></span>
<span id="手动路径下-documentid-重复传入引发的不一致"></span>

### Hook 和组件的 `documentId` 不一致

`useDocumentSmoothStream` 和你渲染的组件各自接收 `documentId`。两者不同时不会报错，但分段会在一个文档里排队，在另一个文档里共享引用。`AIMarkdownSmoothStream` 会把同一个值传给两边。

<span id="recycling-the-actively-streaming-chunk-in-a-virtualized-list"></span>
<span id="虚拟列表中回收正在流式展开的-chunk"></span>

### 虚拟列表卸载了正在显示的分段

卸载正在显示的分段，会放行下一段。再滚回来时，两段可能同时增长。请让正在显示的分段保持挂载。

<span id="registry-fanout-with-many-sibling-chunks"></span>
<span id="大量兄弟-chunk-下的注册表广播开销"></span>

### 分段很多时更新变慢

逐步显示定义或脚注正文时，每一步都会更新该文档的共享引用。链接和脚注标记只在自己的目标或编号变化时更新，但每个分段的渲染器和共享脚注列表都会收到通知。等待中的分段不增加这项开销。如果性能分析显示问题出在这里，请减少分段，布局允许时改用一个渲染器。

<span id="disabling-block-memo-while-smoothing"></span>
<span id="在平滑流式输出时关闭块级缓存"></span>

### 平滑显示时关闭了块级缓存

`blockMemo={false}` 会同时关闭增量解析，每一帧都要重新解析整条消息。

<span id="stacking-a-second-pacing-layer"></span>
<span id="叠加双重节奏控制"></span>
<span id="uneven-pace"></span>
<span id="显示速度忽快忽慢"></span>

### 显示速度不均匀

多半是输入已经被控制过节奏。请把传输层收到的原始文本直接交给组件。

<span id="reduced-motion-users"></span>
<span id="偏好减少动画的用户适配"></span>
<span id="reduced-motion"></span>
<span id="用户希望减少动态效果"></span>

### 减少动态效果

逐步出现的文字是普通内容，因此库不会根据 `prefers-reduced-motion` 自动关闭平滑显示。用户有此偏好时，请换用普通组件：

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

文字仍会随到达更新。[内置光标](streaming-cursor.md#check-reduced-motion)会通过自己的 CSS 遵循这项偏好。

<span id="asserting-on-wall-clock-timing-in-tests"></span>
<span id="在单元测试中断言物理时钟"></span>
<span id="control-time-in-tests"></span>
<span id="测试结果受真实时间影响"></span>

### 在测试中控制时间

向 Hook 或控制器传入 `now` 和 `schedule`，自行推进时间。等待真实计时器会让测试结果取决于机器速度。

源码：[控制器](../../../../packages/engine/src/components/smoothStream/controller.ts)、[React Hook](../../../../packages/react/src/components/smoothStream/useSmoothStream.ts) 和[文档感知 Hook](../../../../packages/react/src/components/smoothStream/useDocumentSmoothStream.ts)。
