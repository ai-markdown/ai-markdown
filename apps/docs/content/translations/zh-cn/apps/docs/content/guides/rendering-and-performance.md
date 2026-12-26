# 性能

内容增长时，`AIMarkdown` 保留已完成的块，主要解析新增的末尾。两项优化在 React 和 Vue 中默认开启。

- **块复用**（`blockMemo`）：输入不变的块可以跳过渲染。
- **增量解析**（`incrementalParse`）：前文稳定时，复用它的解析结果。
- **与 `streaming` 无关**：对其他追加的文字同样有效。
- **保持选项稳定**：复用组件和 `urlTransform` 函数。

<span id="diagnose-performance-problems"></span>
<span id="find-the-expensive-stage"></span>
<span id="找出最耗时的阶段"></span>

## 定位性能问题

| 现象                           | 原因                                  | 解决办法                                            |
| ------------------------------ | ------------------------------------- | --------------------------------------------------- |
| 已完成的段落反复渲染           | 组件类型、回调函数或消息的 `key` 变了 | [保持选项稳定](#keep-options-stable)                |
| 工作量随整条消息增长           | 改动了前面的文字                      | [仅追加内容](#append-only)                          |
| 只追加内容也越来越慢           | 自定义预处理器每次都扫描全文          | [检查全文扫描](content-preprocessors.md#guidelines) |
| 长表格或长段落变慢             | 同一个块在增长，需要重复解析          | [避免过长的块](#avoid-very-long-blocks)             |
| 更新次数超过浏览器能绘制的次数 | 网络包小而多                          | [合并更新](#batch-updates)                          |
| 解析快，渲染慢                 | 自定义组件、高亮或图表耗时            | [分别测量](#measure-performance)                    |
| DOM 更新快，滚动仍卡顿         | 浏览器布局或绘制耗时                  | 查看 Performance 面板                               |

<span id="keep-options-stable"></span>
<span id="per-render-closure-as-prop"></span>
<span id="footguns-1"></span>
<span id="避坑指南-1"></span>
<span id="在渲染函数内临时创建闭包并作为-prop-传递"></span>

## 保持选项稳定

在渲染之外创建组件映射表、插件列表和函数。使用[自定义协议](url-sanitization.md#custom-protocols)时，`sanitizeSchema` 和 `urlTransform` 都要保持稳定。

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/react';

const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} sanitizeSchema={schema} urlTransform={allowAppLinks} />;
}

// This wrapper creates a new function on every render.
export function SlowAnswer({ content }: { content: string }) {
  return (
    <AIMarkdown
      content={content}
      sanitizeSchema={schema}
      urlTransform={(url, key, node) => allowAppLinks(url, key, node)}
    />
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/vue';

defineProps<{ content: string }>();
const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);
</script>

<template>
  <AIMarkdown :content="content" :sanitize-schema="schema" :url-transform="allowAppLinks" />
</template>
```

<!-- /framework-tabs -->

| 每次渲染都创建的选项              | 影响                                                                    |
| --------------------------------- | ----------------------------------------------------------------------- |
| `urlTransform`                    | 所有已完成的块重新渲染                                                  |
| `contentPreprocessors`            | 函数重新执行，结果相同时块不变                                          |
| `customComponents`，组件相同      | 每次更新都要比较，块不变                                                |
| `customComponents`，组件内联定义  | 元素重新创建，丢失状态和焦点                                            |
| `sanitizeSchema`、`enginePlugins` | 内容相同时保留缓存，但每次都要比较                                      |
| `metadata`                        | 更新[读取它的组件](metadata-context.md)，Vue 插槽读取时所在的块也会更新 |

React 的 `useStableValue` 在内容相同时复用上一个对象。部分选项反复变化时，开发环境会给出警告。

```tsx
import { useStableValue } from '@ai-markdown/react';

function useMessageMetadata(message: { id: string; source: string }) {
  return useStableValue({ id: message.id, source: message.source });
}
```

<span id="comparison"></span>
<span id="compare-stable-and-inline-component-maps"></span>
<span id="对比稳定和行内的组件映射"></span>

### 示例对比

在 React 生产构建中只挂载一个示例。点击 **Append**，在控制台查看 100 个链接中有多少个重新渲染。

```tsx
import { useEffect, useState } from 'react';
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

let linkRenders = 0;

const Link = (({ node, ...props }) => {
  linkRenders += 1;
  return <a {...props} />;
}) satisfies NonNullable<AIMarkdownCustomComponents['a']>;

const STABLE: AIMarkdownCustomComponents = { a: Link };
const LONG_MESSAGE = Array.from({ length: 100 }, (_, i) => `Paragraph ${i} has a [link](/page/${i}).`).join('\n\n');

type Mode = 'stable' | 'newMap' | 'newComponent' | 'noMemo';

export function CompareComponentMaps({ mode = 'stable' }: { mode?: Mode }) {
  const [content, setContent] = useState(LONG_MESSAGE);
  let components = STABLE;
  if (mode === 'newMap') components = { a: Link };
  if (mode === 'newComponent') components = { a: (props) => <Link {...props} /> };

  useEffect(() => {
    console.log(mode, linkRenders);
    linkRenders = 0;
  });

  return (
    <>
      <button type="button" onClick={() => setContent((text) => text + '\n\nOne more paragraph.')}>
        Append
      </button>
      <AIMarkdown content={content} streaming customComponents={components} blockMemo={mode !== 'noMemo'} />
    </>
  );
}
```

| `mode`         | 每次渲染的变化                     | 每次追加时重新渲染的链接数 | 原有链接的 DOM 节点 |
| -------------- | ---------------------------------- | -------------------------- | ------------------- |
| `stable`       | 复用映射表和组件                   | 0                          | 保留                |
| `newMap`       | 新映射表，仍用原来的 `Link`        | 0                          | 保留                |
| `newComponent` | 新组件函数                         | 100                        | 替换                |
| `noMemo`       | 复用映射表和组件，关闭 `blockMemo` | 100                        | 保留                |

<span id="append-only"></span>
<span id="streaming-patterns"></span>
<span id="approach-a--single-aimarkdown-with-growing-content"></span>
<span id="approach-b--chunked-with-aimarkdowndocuments"></span>
<span id="variant-streaming-cursor"></span>
<span id="流式架构模式选型"></span>
<span id="方案-a单实例-aimarkdown-承载递增内容"></span>
<span id="方案-b多-chunk-配合-aimarkdowndocuments"></span>
<span id="衍生方案流式打字机光标"></span>
<span id="disabling-block-memo-as-a-perf-fix"></span>
<span id="误以为关闭-block-memo-能修复性能"></span>

## 仅追加内容

把目前收到的全文传给同一个组件。每次更新都换 `key` 会丢失缓存。消息中穿插工具卡片时，参见[何时拆分](documents-and-references.md#when-to-split)。

- 预处理器改动前面的文字时，整条消息都要重新解析。
- 未闭合的代码围栏或列表会留在需要重复解析的部分。
- 不要追加光标字符，请使用[流式光标](streaming-cursor.md#usage)。
- 保持 `blockMemo` 和 `incrementalParse` 开启。关闭 `blockMemo` 会同时关闭增量解析和[共享引用](documents-and-references.md)。

<span id="avoid-very-long-blocks"></span>
<span id="building-a-giant-single-block-document"></span>
<span id="构造没有空行的单块长篇文档"></span>

## 避免过长的块

还在增长的块，每次更新都要重新解析。

- **长表格**：每增加一行都要重新解析整张表，单次解析的耗时按行数的平方增长。仅解析器本身，解析一次 500 行用时 69 毫秒，1,000 行 151 毫秒，2,000 行 533 毫秒。请让模型输出较短的表格，或拆成几张各自带表头的表格。
- **没有空行的文字**：几千字的单个段落就是一个块。请让模型分段。

<span id="batch-updates"></span>
<span id="mistaking-streaming-for-an-in-progress-signal-that-pauses-rendering"></span>
<span id="误将-streaming-当作推迟渲染的暂停信号"></span>

## 合并更新

每个请求用 `const { push, dispose } = createBatcher(show)` 创建独立的计时器。把目前收到的全文传给 `push(content)`，50 毫秒后显示最新内容。

```ts
export function createBatcher(show: (content: string) => void) {
  let latest = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  function dispose() {
    closed = true;
    clearTimeout(timer);
  }

  function push(content: string, done = false) {
    if (closed) return;
    latest = content;
    if (done) {
      dispose();
      show(latest);
      return;
    }
    timer ??= setTimeout(() => {
      timer = undefined;
      show(latest);
    }, 50);
  }

  return { push, dispose };
}
```

- 完成时调用 `push(content, true)`，立即显示最终内容。重试或卸载前调用 `dispose()`，取消待显示的更新。
- 保留第一次设定的显示时间。每来一个片段都重新计时，持续输出时可能一直没有内容。
- 需要文字匀速出现时，请改用[平滑输出](smooth-streaming.md)。
- 代码高亮和图表已经自动合并，间隔分别由 `highlightIntervalMs` 和 `mermaidIntervalMs` 设置。

<span id="measure-performance"></span>
<span id="measure-your-app"></span>
<span id="measure-one-real-message"></span>
<span id="测量一条真实消息"></span>

## 性能测量

<span id="1-replay-the-same-input"></span>

### 1. 重放相同的输入

保存一条真实消息每次更新的文字和到达时间，再按相同节奏重放：

```ts
export interface Frame {
  at: number; // milliseconds since the first update
  content: string; // everything received so far, not the latest piece
}

export async function replay(frames: Frame[], show: (content: string) => void | Promise<void>) {
  const times: number[] = [];
  const start = performance.now();
  for (const [index, { at, content }] of frames.entries()) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, start + at - performance.now())));
    performance.mark(`answer-update-${index}`);
    const before = performance.now();
    await show(content);
    times.push(performance.now() - before);
  }
  return times;
}

export function summarize(times: number[]) {
  const total = times.reduce((sum, time) => sum + time, 0);
  const later = times.slice(1).sort((a, b) => a - b);
  const mid = Math.floor(later.length / 2);
  const median = later.length ? (later[mid]! + later[Math.floor((later.length - 1) / 2)]!) / 2 : null;
  const p95 = later[Math.ceil(later.length * 0.95) - 1] ?? null;
  return { first: times[0] ?? null, total, median, p95 };
}
```

`show` 要等页面更新后才结束：

<!-- framework-tabs -->

**React**

```tsx
import { flushSync } from 'react-dom';

const times = await replay(frames, (content) => flushSync(() => setContent(content)));
console.log(summarize(times));
```

**Vue**

```ts
import { nextTick } from 'vue';

const times = await replay(frames, async (next) => {
  content.value = next;
  await nextTick();
});
console.log(summarize(times));
```

<!-- /framework-tabs -->

完成后把 `streaming` 设为 `false`。`total` 统计所有更新到 DOM 提交为止的耗时之和，包含首次更新 `first`。中位数和 P95 只统计后续更新。延后显示的公式预览、布局、绘制和平滑输出需另测。

<span id="2-keep-everything-else-fixed"></span>

### 2. 固定其他条件

- 使用生产构建、相同的设备和浏览器。
- 带上自己的 CSS、自定义组件和高亮器。
- 每次只改一项。舍弃第一次运行，再重复多次。

<span id="3-analyze-the-timing"></span>
<span id="3-find-where-the-time-goes"></span>
<span id="3-找出时间花在哪里"></span>

### 3. 分析耗时

用浏览器的 Performance 面板录制重放过程，`answer-update-*` 标记指出每次更新的起点。然后每次改变一项：

| 要测量的部分 | 改动                         |
| ------------ | ---------------------------- |
| 增量解析     | `incrementalParse={false}`   |
| 代码高亮     | 去掉高亮器                   |
| 图表         | 保留原代码围栏，关闭图表渲染 |
| 自定义组件   | 去掉 `customComponents`      |

不要先从 `blockMemo={false}` 开始，它会同时改变好几项。React 开发构建可以用[阶段计时](incremental-rendering.md#built-in-stage-timing-dev-builds-only)区分解析和渲染。

<span id="4-check-the-output-then-record-the-times"></span>
<span id="4-先核对输出再记录耗时"></span>

### 4. 核对输出并记录耗时

对比功能相同的两种设置时，先检查最终的文字、链接、脚注和代码是否一致。关闭某项功能有助于定位耗时，但会改变输出。每次运行记录以下信息。

- 适配器版本、功能、设备、浏览器和构建方式
- Performance 面板中首次可见结果的时间
- 后续更新的中位数和 P95
- 最长的阻塞任务
- 运行次数和波动

差异小于各次运行之间的波动时，不能得出结论。

<span id="5-compare-with-a-reference"></span>

### 5. 与参考值比较

对[一条 2 万字符的消息](verification.md#block-reuse)，每次更新的中位数是 1.6–1.7 毫秒，P95 约 6 毫秒。关闭块复用后，分别约为 11 毫秒和 20 毫秒。

60 Hz 屏幕每帧约 16.7 毫秒，布局、绘制和其他脚本也要占用这段时间。请在 Performance 面板检查实际帧间隔。

<span id="related-pages"></span>
<span id="what-incremental-parsing-saves"></span>
<span id="what-the-adapters-share"></span>
<span id="where-the-frameworks-differ"></span>
<span id="keep-update-costs-visible"></span>
<span id="continue-with-measured-guidance"></span>
<span id="增量解析节省了什么"></span>
<span id="适配器共享的部分"></span>
<span id="框架之间的差异"></span>
<span id="让更新成本可见"></span>
<span id="继续阅读有测量依据的指南"></span>

## 相关文档

- [验证与实测](verification.md)
- [增量渲染](incremental-rendering.md)
- [运行性能测试](benchmarking.md)
