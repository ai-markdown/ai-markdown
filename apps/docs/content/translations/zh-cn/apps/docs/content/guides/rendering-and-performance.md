# 性能

较长的回答每秒会增长很多次。渲染器因此保留已完成的块，主要解析新增的末尾，这两项默认都已开启。本页帮你找出自己页面里慢的部分，并保住这些优化。

<span id="find-the-expensive-stage"></span>
<span id="找出最耗时的阶段"></span>
<span id="diagnose-performance-problems"></span>

## 定位性能问题

用浏览器的 Performance 面板录制一次较慢的更新，再从符合的一行开始：

| 看到的现象                       | 可能的原因                           | 怎么处理                                                    |
| -------------------------------- | ------------------------------------ | ----------------------------------------------------------- |
| 每次更新都重新渲染已完成的段落   | 某个选项每次都是新的对象或函数       | [保持选项稳定](#keep-options-stable)                        |
| 只有长表格或没有空行的长段落变慢 | 同一个块在变长，每次都要重新解析     | [限制过长的块](#avoid-very-long-blocks)                     |
| 工作量随整条消息变长             | 改动了前面的文字，而不只是在末尾追加 | [只在末尾追加](#append-only)                                |
| Markdown 很快，页面仍然卡顿      | 高亮、图表、布局或自定义组件         | [测量一条消息](#measure-one-real-message)，每次去掉一个部分 |
| 页面更新的次数远多于能绘制的次数 | 网络包小而多                         | [减少更新次数](#batch-updates)                              |

<span id="keep-options-stable"></span>
<span id="per-render-closure-as-prop"></span>
<span id="footguns-1"></span>
<span id="避坑指南-1"></span>
<span id="在渲染函数内临时创建闭包并作为-prop-传递"></span>

## 保持选项稳定

选项不变，已完成的块才能复用。组件映射表、插件列表和函数都要在渲染之外创建一次：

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

| 选项                                       | 每次渲染都新建会怎样                               |
| ------------------------------------------ | -------------------------------------------------- |
| `urlTransform`                             | 所有已完成的块重新渲染，因为函数无法比较           |
| `contentPreprocessors`                     | 你的函数会重新处理全文。结果不变时，已完成的块保留 |
| `customComponents`，其中的组件没变         | 能识别为相同，但每次更新都要比较                   |
| `customComponents`，其中的组件是内联定义的 | 所有对应元素重新创建，内部的状态和焦点都会丢失     |
| `sanitizeSchema`、`enginePlugins`          | 能识别为相同，但每次更新都要比较                   |
| `metadata`                                 | 只更新[读取它的组件](metadata-context.md)          |

某个选项一直在变时，开发版本会给出警告。如果无法在父组件里保持稳定，可以用 `useStableValue`，内容相同时它返回之前的值。

<span id="compare-stable-and-inline-component-maps"></span>
<span id="对比稳定和行内的组件映射"></span>
<span id="comparison"></span>

### 示例对比

下面的 React 组件渲染 100 个段落，每段一个链接，并统计链接渲染了多少次：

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

在严格模式之外，分别在两种写法下点击 Append：

| 组件映射表     | 每次追加时链接的渲染次数 | 已有的链接 |
| -------------- | ------------------------ | ---------- |
| 只创建一次     | 0                        | 保留       |
| 每次渲染都创建 | 100                      | 重新创建   |

两种写法的 HTML 相同，所以只比较输出看不出多余的工作。

<span id="append-only"></span>
<span id="disabling-block-memo-as-a-perf-fix"></span>
<span id="误以为关闭-block-memo-能修复性能"></span>

## 仅追加内容

始终传入到目前为止的全文，并且只在末尾增加。如果改动了前面的文字，例如预处理器改写全文，整条消息就要重新解析。还没写完的内容，例如没有闭合的代码围栏，也会留在需要重新解析的部分。不要在 `content` 末尾添加光标字符，请使用[流式光标](streaming-cursor.md)。

`blockMemo` 和 `incrementalParse` 请保持开启。关闭 `blockMemo` 会同时关闭增量解析和[共享引用](documents-and-references.md)，它只适合用来排查问题，不能让页面变快。

<span id="building-a-giant-single-block-document"></span>
<span id="构造没有空行的单块长篇文档"></span>
<span id="avoid-very-long-blocks"></span>

## 避免过长的块

还在增长的块无法复用。需要留意两种情况：

- **长表格。** 解析表格的时间按行数的平方增长。只测底层解析器时，500 行用了 69 毫秒，1,000 行 151 毫秒，2,000 行 533 毫秒，而且每增加一行都要重来一次。请让模型输出较短的表格，或者在表格之间[拆分回答](documents-and-references.md)。
- **没有空行的文字。** 几千字的单个段落就是一个块。请让模型分段。

<span id="mistaking-streaming-for-an-in-progress-signal-that-pauses-rendering"></span>
<span id="streaming-patterns"></span>
<span id="流式架构模式选型"></span>
<span id="方案-a单实例-aimarkdown-承载递增内容"></span>
<span id="方案-b多-chunk-配合-aimarkdowndocuments"></span>
<span id="衍生方案流式打字机光标"></span>
<span id="误将-streaming-当作推迟渲染的暂停信号"></span>
<span id="approach-a--single-aimarkdown-with-growing-content"></span>
<span id="approach-b--chunked-with-aimarkdowndocuments"></span>
<span id="variant-streaming-cursor"></span>
<span id="batch-updates"></span>

## 合并更新

如果文字以很多小段到达，可以按固定的短时间合并，例如 50 毫秒，回答结束时立即传入最后一段。不要使用每来一段就重新计时的防抖，否则持续输出时什么都不会显示。如果是想让文字匀速出现，请使用[平滑输出](smooth-streaming.md)。

代码块的高亮和图表已经这样处理，间隔分别是 `highlightIntervalMs` 和 `mermaidIntervalMs`。

<span id="measure-your-app"></span>
<span id="measure-one-real-message"></span>
<span id="measure-performance"></span>
<span id="测量一条真实消息"></span>

## 性能测量

<span id="1-replay-the-same-input"></span>

### 1. 重放相同的输入

从一条真实回答中保存每次更新时的累积文本和到达时间，再按原来的节奏重放。节奏一变，浏览器要处理的更新次数也会变，节奏不同的两次运行不能互相比较。

```ts
export interface Frame {
  at: number; // milliseconds since the first update
  content: string; // everything received so far, not the latest piece
}

export async function replay(frames: Frame[], show: (content: string) => void) {
  const start = performance.now();
  for (const [index, { at, content }] of frames.entries()) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, start + at - performance.now())));
    performance.mark(`answer-update-${index}`);
    show(content);
  }
}
```

在 `show` 里更新传给 `content` 的状态。重放期间保持 `streaming` 开启，等 `replay` 完成后再关闭，与应用的实际流程一致。如果使用平滑输出，还要等文字全部显示完。

<span id="2-keep-everything-else-fixed"></span>

### 2. 固定其他条件

使用生产构建，保持设备、浏览器和开启的功能不变，并带上实际的 CSS、自定义组件、高亮器和 Provider。每次只改一项，例如适配器版本。舍弃一次预热运行，再重复多次。

<span id="3-find-where-the-time-goes"></span>
<span id="3-analyze-the-timing"></span>
<span id="3-找出时间花在哪里"></span>

### 3. 分析耗时

用浏览器的 Performance 面板录制重放过程。`answer-update-*` 标记指出每次更新的起点，面板会分开显示脚本执行、布局和绘制。然后每次改变一个因素再重放：

| 想回答的问题             | 只改这一项                         | 差值说明什么                                           |
| ------------------------ | ---------------------------------- | ------------------------------------------------------ |
| 复用之前的解析有帮助吗？ | 把 `incrementalParse` 设为 `false` | 每次更新都解析整条消息的开销                           |
| 是高亮慢吗？             | 去掉高亮器                         | 高亮计算，以及它额外生成的元素                         |
| 是图表慢吗？             | 重放去掉图表围栏的同一条消息       | 图表的加载、绘制和布局                                 |
| 是自定义组件慢吗？       | 去掉 `customComponents`            | 组件自身的开销，以及每次渲染都传入新映射造成的重复工作 |

不要一开始就关闭 `blockMemo`。它会同时关闭增量解析和共享引用，等于一次改变了好几项。React 开发构建的[阶段计时](incremental-rendering.md#built-in-stage-timing-dev-builds-only)能区分解析、规划和渲染，适合定位开销，不能当作生产环境的耗时。

<span id="4-check-the-output-then-record-the-times"></span>
<span id="4-先核对输出再记录耗时"></span>

### 4. 核对输出并记录耗时

先确认最终的文本、链接、脚注和代码都相同。如果不同，说明两次运行做的工作不一样，耗时也就无法比较。

| 记录项                   | 改动前 | 改动后 |
| ------------------------ | ------ | ------ |
| 适配器版本和开启的功能   |        |        |
| 设备、浏览器和构建方式   |        |        |
| 最终输出是否符合预期     |        |        |
| 首次可见结果             |        |        |
| 后续更新的中位数和 P95   |        |        |
| 最长的阻塞任务           |        |        |
| 运行次数和各次之间的波动 |        |        |

如果差异小于重复运行之间的波动，就先不下结论，再多跑几次。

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
<span id="related-pages"></span>

## 相关文档

- [验证与实测](verification.md)：项目测过什么，以及条件和局限。
- [增量渲染](incremental-rendering.md)：怎样复用、何时回退，以及阶段计时。
- [运行性能测试](benchmarking.md)：用仓库工具比较两份构建。
