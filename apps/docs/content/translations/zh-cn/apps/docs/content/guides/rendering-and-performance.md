# 性能

内容增长时，`AIMarkdown` 保留已完成的块，主要解析新增的末尾。两项优化在 React 和 Vue 中默认开启。

- **块复用**（`blockMemo`）：已完成的块不会重新渲染。
- **增量解析**（`incrementalParse`）：只解析仍可能变化的文字。
- **与 `streaming` 无关**：对其他追加的文字同样有效。
- **选项需要保持稳定**：每次渲染都创建新函数或新组件，会让优化失效。

<span id="diagnose-performance-problems"></span>
<span id="find-the-expensive-stage"></span>
<span id="找出最耗时的阶段"></span>

## 定位性能问题

| 现象                           | 原因                         | 解决办法                                |
| ------------------------------ | ---------------------------- | --------------------------------------- |
| 每次更新都重新渲染已完成的段落 | 选项在渲染过程中创建         | [保持选项稳定](#keep-options-stable)    |
| 工作量随整条消息增长           | 改动了前面的文字，不只是末尾 | [仅追加内容](#append-only)              |
| 长表格或长段落变慢             | 同一个块在增长，需要重复解析 | [避免过长的块](#avoid-very-long-blocks) |
| 更新次数超过浏览器能绘制的次数 | 网络包小而多                 | [合并更新](#batch-updates)              |
| Markdown 很快，页面仍然卡顿    | 高亮、图表、布局或自定义组件 | [性能测量](#measure-performance)        |

<span id="keep-options-stable"></span>
<span id="per-render-closure-as-prop"></span>
<span id="footguns-1"></span>
<span id="避坑指南-1"></span>
<span id="在渲染函数内临时创建闭包并作为-prop-传递"></span>

## 保持选项稳定

组件映射表、插件列表和函数都在渲染之外创建一次：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { defaultUrlTransform, type UrlTransform } from '@ai-markdown/react';
import { AnswerLink } from './AnswerLink';

// ✅ Created once, when the module loads.
const components = { a: AnswerLink };
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} customComponents={components} urlTransform={allowAppLinks} />;
}

// ⚠️ A new function on every render: all finished blocks render again.
export function SlowAnswer({ content }: { content: string }) {
  return <AIMarkdown content={content} urlTransform={(url, key, node) => defaultUrlTransform(url, key, node)} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { defaultUrlTransform, type UrlTransform } from '@ai-markdown/vue';
import AnswerLink from './AnswerLink.vue';

defineProps<{ content: string }>();
// ✅ Created once for this component.
const components = { a: AnswerLink };
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);
</script>

<template>
  <!-- ⚠️ Writing the function here instead would create a new one on every render. -->
  <AIMarkdown :content="content" :custom-components="components" :url-transform="allowAppLinks" />
</template>
```

<!-- /framework-tabs -->

| 每次渲染都创建的选项              | 影响                                      |
| --------------------------------- | ----------------------------------------- |
| `urlTransform`                    | 所有已完成的块重新渲染                    |
| `contentPreprocessors`            | 函数重新执行，结果相同时块不变            |
| `customComponents`，组件相同      | 每次更新都要比较，块不变                  |
| `customComponents`，组件内联定义  | 元素重新创建，丢失状态和焦点              |
| `sanitizeSchema`、`enginePlugins` | 每次更新都要比较，块不变                  |
| `metadata`                        | 只更新[读取它的组件](metadata-context.md) |

选项反复变化时，开发环境会给出警告。无法在渲染之外创建的值，可以用 `useStableValue` 保持稳定：

```tsx
import { useStableValue } from '@ai-markdown/react';

const metadata = useStableValue({ id: message.id, source: message.source });
```

<span id="comparison"></span>
<span id="compare-stable-and-inline-component-maps"></span>
<span id="对比稳定和行内的组件映射"></span>

### 示例对比

下面的组件渲染 100 个链接，并输出重新渲染的数量：

```tsx
import { useEffect, useState } from 'react';
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

let linkRenders = 0;

function Link({ href, children }: { href?: string; children?: React.ReactNode }) {
  linkRenders += 1;
  return <a href={href}>{children}</a>;
}

const STABLE: AIMarkdownCustomComponents = { a: Link };
const LONG_MESSAGE = Array.from({ length: 100 }, (_, i) => `Paragraph ${i} has a [link](/page/${i}).`).join('\n\n');

export function CompareComponentMaps({ inline }: { inline: boolean }) {
  const [content, setContent] = useState(LONG_MESSAGE);
  const components: AIMarkdownCustomComponents = inline ? { a: (props) => <Link {...props} /> } : STABLE;

  useEffect(() => {
    console.log(inline ? 'inline' : 'stable', linkRenders);
    linkRenders = 0;
  });

  return (
    <>
      <button type="button" onClick={() => setContent((text) => text + '\n\nOne more paragraph.')}>
        Append
      </button>
      <AIMarkdown content={content} streaming customComponents={components} />
    </>
  );
}
```

| 组件映射表     | 每次追加时重新渲染的链接 | 已有的链接 |
| -------------- | ------------------------ | ---------- |
| 只创建一次     | 0                        | 保留       |
| 每次渲染都创建 | 100                      | 重新创建   |

两种情况的 HTML 相同。请先关闭 React 严格模式，它会重复渲染，影响计数。

<span id="append-only"></span>
<span id="disabling-block-memo-as-a-perf-fix"></span>
<span id="误以为关闭-block-memo-能修复性能"></span>

## 仅追加内容

传入目前收到的全文，并且只在末尾追加。

- 预处理器改动前面的文字时，整条消息都要重新解析。
- 未闭合的代码围栏或列表会留在需要重复解析的部分。
- 不要追加光标字符，请使用[流式光标](streaming-cursor.md)。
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
<span id="streaming-patterns"></span>
<span id="approach-a--single-aimarkdown-with-growing-content"></span>
<span id="approach-b--chunked-with-aimarkdowndocuments"></span>
<span id="variant-streaming-cursor"></span>
<span id="流式架构模式选型"></span>
<span id="方案-a单实例-aimarkdown-承载递增内容"></span>
<span id="方案-b多-chunk-配合-aimarkdowndocuments"></span>
<span id="衍生方案流式打字机光标"></span>
<span id="误将-streaming-当作推迟渲染的暂停信号"></span>

## 合并更新

按固定间隔合并零碎的片段，最后一个片段立即显示：

```ts
let latest = '';
let timer: ReturnType<typeof setTimeout> | undefined;

export function push(content: string, done: boolean, show: (content: string) => void) {
  latest = content;
  if (done) {
    clearTimeout(timer);
    timer = undefined;
    show(latest);
  } else {
    timer ??= setTimeout(() => {
      timer = undefined;
      show(latest);
    }, 50);
  }
}
```

- 不要使用每来一个片段就重新计时的防抖，否则持续输出时什么都不会显示。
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
  const sorted = times.slice(1).sort((a, b) => a - b); // The first update also mounts the component.
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
  return { total: sorted.reduce((sum, time) => sum + time, 0), median: at(0.5), p95: at(0.95) };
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

完成后把 `streaming` 设为 `false`。这里只统计解析和渲染，不包括布局、绘制和平滑输出。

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

| 要测量的部分 | 改动                       |
| ------------ | -------------------------- |
| 增量解析     | `incrementalParse={false}` |
| 代码高亮     | 去掉高亮器                 |
| 图表         | 从内容中去掉图表代码围栏   |
| 自定义组件   | 去掉 `customComponents`    |

不要先从 `blockMemo={false}` 开始，它会同时改变好几项。React 开发构建可以用[阶段计时](incremental-rendering.md#built-in-stage-timing-dev-builds-only)区分解析和渲染。

<span id="4-check-the-output-then-record-the-times"></span>
<span id="4-先核对输出再记录耗时"></span>

### 4. 核对输出并记录耗时

先比较最终的文字、链接、脚注和代码。输出不同时，耗时无法比较。然后记录：

- 适配器版本、功能、设备、浏览器和构建方式
- 首次可见结果的时间
- 后续更新的中位数和 P95
- 最长的阻塞任务
- 运行次数和波动

差异小于各次运行之间的波动时，不能得出结论。

<span id="5-compare-with-a-reference"></span>

### 5. 与参考值比较

一条 [2 万字符的测试消息](verification.md#block-reuse)，在性能较好的笔记本处理器上，每次更新的中位数是 1.6–1.7 毫秒，P95 约 6 毫秒。关闭块复用后，分别约为 11 毫秒和 20 毫秒。单次更新低于 16 毫秒，就能在 60 Hz 屏幕的一帧内完成。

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
