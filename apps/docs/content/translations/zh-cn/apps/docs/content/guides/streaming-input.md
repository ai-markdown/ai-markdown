# 流式输入

每次更新时，把目前收到的全文作为 `content` 传入。内容仍在接收时，将 `streaming` 设为 `true`。

- **复用组件**：网络包可能在单词、代码块或公式中间断开。每次更新同一个组件。
- **传入全文**：通常每条消息用一个组件。使用[分段渲染](documents-and-references.md)时，给每个组件传入该分段目前收到的全文。
- **不限数据来源**：Fetch、SDK 或 WebSocket 都可以。请求、解码、取消和重试由应用负责。

<span id="usage"></span>
<span id="use-one-renderer-per-message"></span>
<span id="单条消息使用单一渲染器"></span>

## 用法

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function Message({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

defineProps<{ content: string; streaming: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" />
</template>
```

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@ai-markdown/react-mantine/styles.css';

export function Message({ content, streaming }: { content: string; streaming: boolean }) {
  return <MantineAIMarkdown content={content} streaming={streaming} />;
}
```

<!-- /framework-tabs -->

- 从空字符串开始。收到增量时追加，收到快照时替换。
- 带请求的完整组件见[流式聊天](chat.md)。自行解码响应见[读取 SSE 事件](reading-sse.md)。

<span id="deltas-and-snapshots"></span>
<span id="tell-deltas-from-snapshots"></span>
<span id="区分增量与快照"></span>

## 增量与快照

根据 SDK 对字段的定义选择更新方式。例如，使用 [Vercel AI SDK](chat.md#vercel-ai-sdk) 时，逐次追加 `text-delta` 事件中的 `delta`。使用 `useChat` 时，`part.text` 已经是这个文本部分的快照，直接赋值即可。

| 形式 | 第一次更新 | 第二次更新 | 更新方式 |
| ---- | ---------- | ---------- | -------- |
| 增量 | 今天       | 下雨       | 追加     |
| 快照 | 今天       | 今天下雨   | 替换     |

```ts
// Each update contains only new text.
content += update;

// Each update contains all text received so far.
content = update;
```

仅看日志可能无法区分两者。连续收到 `哈` 和 `哈哈`，作为增量追加后得到 `哈哈哈`，作为快照替换后得到 `哈哈`。

<span id="finish-cancel-and-start-again"></span>
<span id="结束取消与重新开始"></span>

## 完成、取消与重新开始

| 事件     | `content`                  | `streaming` |
| -------- | -------------------------- | ----------- |
| 完成     | 保留                       | `false`     |
| 出错     | 保留已收到的文本           | `false`     |
| 停止     | 取消请求，再保留或清空文本 | `false`     |
| 重新生成 | 设为空字符串               | `true`      |

- 忽略已取消请求的后续更新。
- 可以随时替换 `content`。新文本通常立即显示。分段仍在排队时，轮到它才会开始显示新文本。
- [依次显示分段](documents-and-references.md#reveal-sections-one-after-another)时，新消息的分段要使用新的 key。

<span id="producer-state-and-displayed-state"></span>
<span id="separate-producer-state-from-displayed-state"></span>
<span id="区分生产端状态与展示端状态"></span>
<span id="区分生成端状态与展示端状态"></span>

## 生成状态与显示状态

`streaming` 描述的是数据源。使用[平滑输出](smooth-streaming.md)时，数据源结束后文字可能仍在显示。

- 保存消息、允许下一次请求，以请求状态为准。
- 控件需要等文字全部显示完时，检查[完成状态](smooth-streaming.md#completion-state)。正在排队的分段也会返回 `streaming: false`。
- `streaming` 不控制增量解析。增量解析由 [`incrementalParse`](api/react-props.md) 控制，默认开启。

<span id="related-pages"></span>
<span id="choose-the-framework-recipe"></span>
<span id="选择框架集成方案"></span>

## 相关文档

- [平滑输出](smooth-streaming.md)
- [流式光标](streaming-cursor.md)
- [不完整的 Markdown](incomplete-markdown.md)
- [流式输出时的 Mantine 代码块](../reference/react-mantine.md#streaming-code-source-display-and-asynchronous-work)
