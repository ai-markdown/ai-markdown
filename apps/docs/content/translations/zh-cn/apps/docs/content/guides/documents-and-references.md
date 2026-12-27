# 分段渲染

文档容器 `AIMarkdownDocuments` 让多个 Markdown 组件作为同一个文档工作，共享链接定义、图片定义和脚注。适用于在消息中间插入工具卡片或其他组件。

- **共享引用**：最后一个分段中的来源，可以解析第一个分段中的引用。
- **一份脚注列表**：所有分段统一编号，显示在末尾。
- **消息相互独立**：每个 `documentId` 是一个单独的文档。
- **按顺序显示**：使用平滑输出时，分段可以[依次显示](#reveal-sections-one-after-another)。

大多数消息只需要一个组件，无论分多少个网络包到达。按[流式输入](streaming-input.md)累积文本即可。

<span id="usage"></span>
<span id="split-around-a-tool-card"></span>
<span id="share-definitions-across-sections"></span>
<span id="add-and-withdraw-a-late-source"></span>
<span id="implement-it-in-your-framework"></span>
<span id="用工具卡片隔开两段正文"></span>
<span id="在具体框架中实现"></span>
<span id="在你的框架中实现"></span>
<span id="在章节间共享定义"></span>
<span id="添加和撤销后到的来源"></span>

## 用法

用一个 `AIMarkdownDocuments` 包裹所有分段，并传入相同的 `documentId`。示例中的按钮用来添加和移除包含来源的分段：

<!-- framework-tabs -->

**React**

```tsx
import { useState } from 'react';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

const body: Part[] = [
  { id: 'before', kind: 'text', markdown: 'Errors began at 14:05.[^log] Follow the [runbook][rb].' },
  { id: 'search', kind: 'tool', summary: '3 log entries found' },
  { id: 'after', kind: 'text', markdown: 'Service recovered at 14:20.[^log]' },
];
const sources: Part = {
  id: 'sources',
  kind: 'text',
  markdown: '[^log]: Gateway log, 14:05 to 14:20 UTC.\n\n[rb]: https://example.com/runbook',
};

export default function IncidentAnswer() {
  const [hasSources, setHasSources] = useState(false);
  const parts = hasSources ? [...body, sources] : body;

  return (
    <>
      <button type="button" onClick={() => setHasSources((value) => !value)}>
        {hasSources ? 'Remove sources' : 'Add sources'}
      </button>
      <AIMarkdownDocuments>
        {parts.map((part) =>
          part.kind === 'text' ? (
            <AIMarkdown key={part.id} content={part.markdown} documentId="answer-1" />
          ) : (
            <aside key={part.id}>{part.summary}</aside>
          )
        )}
      </AIMarkdownDocuments>
    </>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

const body: Part[] = [
  { id: 'before', kind: 'text', markdown: 'Errors began at 14:05.[^log] Follow the [runbook][rb].' },
  { id: 'search', kind: 'tool', summary: '3 log entries found' },
  { id: 'after', kind: 'text', markdown: 'Service recovered at 14:20.[^log]' },
];
const sources: Part = {
  id: 'sources',
  kind: 'text',
  markdown: '[^log]: Gateway log, 14:05 to 14:20 UTC.\n\n[rb]: https://example.com/runbook',
};
const hasSources = ref(false);
const parts = computed(() => (hasSources.value ? [...body, sources] : body));
</script>

<template>
  <button type="button" @click="hasSources = !hasSources">
    {{ hasSources ? 'Remove sources' : 'Add sources' }}
  </button>
  <AIMarkdownDocuments>
    <template v-for="part in parts" :key="part.id">
      <AIMarkdown v-if="part.kind === 'text'" :content="part.markdown" document-id="answer-1" />
      <aside v-else>{{ part.summary }}</aside>
    </template>
  </AIMarkdownDocuments>
</template>
```

**React + Mantine**

把 `IncidentAnswer` 放在[渲染 Markdown](quick-start.md?framework=mantine#render-markdown) 示例的 Provider 内。

```tsx
import { useState } from 'react';
import { AIMarkdownDocuments } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@ai-markdown/react-mantine/styles.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

const body: Part[] = [
  { id: 'before', kind: 'text', markdown: 'Errors began at 14:05.[^log] Follow the [runbook][rb].' },
  { id: 'search', kind: 'tool', summary: '3 log entries found' },
  { id: 'after', kind: 'text', markdown: 'Service recovered at 14:20.[^log]' },
];
const sources: Part = {
  id: 'sources',
  kind: 'text',
  markdown: '[^log]: Gateway log, 14:05 to 14:20 UTC.\n\n[rb]: https://example.com/runbook',
};

export default function IncidentAnswer() {
  const [hasSources, setHasSources] = useState(false);
  const parts = hasSources ? [...body, sources] : body;

  return (
    <>
      <button type="button" onClick={() => setHasSources((value) => !value)}>
        {hasSources ? 'Remove sources' : 'Add sources'}
      </button>
      <AIMarkdownDocuments>
        {parts.map((part) =>
          part.kind === 'text' ? (
            <MantineAIMarkdown key={part.id} content={part.markdown} documentId="answer-1" />
          ) : (
            <aside key={part.id}>{part.summary}</aside>
          )
        )}
      </AIMarkdownDocuments>
    </>
  );
}
```

<!-- /framework-tabs -->

- 没有来源时，`[^log]` 和 `[runbook][rb]` 保持为文字。
- 添加来源后，两处引用都变为 1，runbook 变为链接，末尾出现一份脚注列表。
- 移除该分段后，引用和链接恢复为文字。

<span id="when-to-split"></span>
<span id="when-to-use"></span>
<span id="choose-the-boundary-deliberately"></span>
<span id="streaming-patterns"></span>
<span id="choose-between-one-and-several-renderers"></span>
<span id="approach-a-re-rendering-the-same-aimarkdown-with-growing-content"></span>
<span id="approach-b-one-aimarkdown-per-logical-markdown-chunk-chunked"></span>
<span id="谨慎选择渲染边界"></span>
<span id="何时需要使用"></span>
<span id="wrap-the-sections-of-one-answer"></span>
<span id="把同一条回答的分段包起来"></span>
<span id="流式接入模式"></span>
<span id="选择一个还是多个渲染器"></span>
<span id="方案-a在同一个-aimarkdown-上更新累积内容累积模式"></span>
<span id="方案-b每个逻辑-chunk-对应一个-aimarkdown多-chunk-模式"></span>
<span id="先决定要不要拆分"></span>

## 何时拆分

| 内容                         | 渲染方式                                  |
| ---------------------------- | ----------------------------------------- |
| 一条消息分多个网络包到达     | 一个组件                                  |
| 多条消息，各有自己的引用     | 每条消息一个组件，不共享 ID               |
| 完整的分段之间有工具卡片     | 每个分段一个组件，使用相同的 `documentId` |
| 服务端 HTML 需要解析所有引用 | 一个组件，传入全文                        |

用服务端事件描述分段的方式见[流式聊天](chat.md#split-rendering)。

<span id="requirements"></span>
<span id="check-that-each-section-can-stand-alone"></span>
<span id="确认每一段都能单独解析"></span>

### 拆分要求

每个分段本身必须是完整的 Markdown。代码块、表格、列表、公式和强调不能延续到下一个分段。下面的拆分会破坏两个部分：

````text
Run the build:

```sh
pnpm install
````

````text
pnpm build

```

Then deploy.
````

<span id="keys-and-documentid"></span>
<span id="the-documentid-rule"></span>
<span id="give-sections-stable-keys-and-one-documentid"></span>
<span id="forgetting-to-share-documentid-across-chunks"></span>
<span id="sharing-documentid-without-the-wrapper"></span>
<span id="using-a-non-stable-documentid"></span>
<span id="identity-order-and-isolation"></span>
<span id="give-each-section-a-stable-identity"></span>
<span id="身份顺序与隔离"></span>
<span id="documentid-命名规范"></span>
<span id="忘记在-chunk-间共享-documentid"></span>
<span id="共享了-documentid-却省略了-aimarkdowndocuments-容器"></span>
<span id="传入不稳定的-documentid"></span>
<span id="为章节使用稳定的标识"></span>
<span id="使用稳定的-key-和同一个-documentid"></span>

## key 与 `documentId`

两者都取自业务数据。key 标识分段，`documentId` 标识消息。

| 设置                          | 结果                              |
| ----------------------------- | --------------------------------- |
| 同一个文档容器中使用相同的 ID | 共享引用                          |
| 没有 ID 或 ID 为空            | 分段独立                          |
| ID 相同但没有文档容器         | 不共享，脚注的 HTML ID 可能冲突   |
| ID 不同                       | 各自独立的文档                    |
| 不同文档容器中使用相同的 ID   | 不共享，脚注的 HTML ID 仍可能冲突 |
| 每次渲染都生成新的 ID         | 每次都重建共享引用                |

同一页面上的每条消息都要用不同的 `documentId`，以免 `[^1]` 跳到其他消息的脚注。共享引用需要保持 `blockMemo` 开启（默认）。

<span id="long-ids"></span>
<span id="long-ids-are-auto-hashed"></span>
<span id="auto-generated-ids"></span>
<span id="自动生成的-id"></span>
<span id="超长-id-自动哈希缩写"></span>
<span id="较长的-id-会自动缩短"></span>

### 长 ID 的缩短规则

超过 16 个字符的 ID 在 HTML 的 `id` 和 `href` 属性中会缩短。`useAIMarkdownDocument()` 返回的 `documentId` 是原始值，`clobberPrefix` 是属性前缀。没有 ID 的组件会由框架分配一个稳定的 ID。

<span id="what-is-shared"></span>
<span id="what-gets-coordinated"></span>
<span id="let-earlier-sections-read-later-sources"></span>
<span id="late-definitions-and-footnotes"></span>
<span id="后置定义与脚注"></span>
<span id="后到的定义与脚注"></span>
<span id="哪些内容会被跨-chunk-协调"></span>
<span id="让前面的分段读取后到的来源"></span>

## 共享范围

| Markdown                                  | 共享内容                 |
| ----------------------------------------- | ------------------------ |
| `[^label]` 和 `[^label]: text`            | 编号、返回链接和脚注列表 |
| `[text][label]` 和 `[label]: url "title"` | 地址和标题               |
| `![alt][label]` 和 `[label]: url "title"` | 地址和标题               |

- 包含定义的分段挂载后，引用随即解析，之后跟随定义变化。
- 同一标签有多个定义时，使用文档顺序中的第一个。
- 多次引用同一条脚注时，编号相同，每处引用各有一个返回链接。
- 脚注可以互相引用。只被其他脚注引用的脚注，编号排在最后。
- 每个分段使用自己的 `urlTransform` 和 `sanitizeSchema`，对来自其他分段的定义也是如此。请为所有分段传入相同的规则，参见 [URL 规则](url-sanitization.md#cross-chunk-symmetry)。
- [图片组件](images.md)会把所有分段的图片放在同一个预览图集中。

制作来源面板或引用计数，见[共享引用](api/document-registry.md)。

<span id="reorder-and-remove-sections"></span>
<span id="variant-hybrid-chunked--virtualization"></span>
<span id="cache-and-restore-a-section"></span>
<span id="进阶变体多-chunk-结合虚拟化列表"></span>
<span id="缓存并恢复章节"></span>

## 调整顺序与移除分段

分段挂载时默认按 DOM 顺序排列。要指定引用和脚注的顺序，请为每个分段传入 `documentIndex`。

<!-- framework-tabs -->

**React**

```tsx
{
  sections.map((section, index) => (
    <AIMarkdown key={section.id} content={section.markdown} documentId={answerId} documentIndex={index} />
  ));
}
```

**Vue**

```vue
<AIMarkdown
  v-for="(section, index) in sections"
  :key="section.id"
  :content="section.markdown"
  :document-id="answerId"
  :document-index="index"
/>
```

<!-- /framework-tabs -->

适用于以下情况：

- 带 key 的分段移动位置，但没有重新挂载
- Portal、`<Teleport>` 或虚拟列表把分段放到 DOM 的其他位置
- [自定义排版组件](custom-typography.md)没有把 ref 传给 DOM 元素

带 `documentIndex` 的分段排在未指定的分段之前。序号相同时，先注册的排在前面。

<span id="unmount-and-remount"></span>
<span id="lifecycle-how-chunks-register-with-the-registry"></span>
<span id="生命周期chunk-如何向注册表登记"></span>

### 卸载与重新挂载

只有已挂载的分段提供引用和定义。脚注列表显示在文档顺序中的最后一个已挂载分段。

- 卸载分段或更改其 `documentId` 后，该分段会离开原文档。脚注重新编号，引用改用下一个可用定义，没有定义时恢复为文字。
- 在虚拟列表中，把 `AIMarkdownDocuments` 放在列表行外层，并保持包含定义的分段挂载。只保留序号无法保留定义。
- React [Activity](../reference/react.md#section-order) 隐藏的分段和 Vue [KeepAlive](vue-ssr.md#keepalive) 缓存的分段会暂时离开文档，重新显示时再加入。
- 最后一个分段释放后，再次挂载会使用新的注册表。参见[从准备一帧到释放](api/core-engine-contracts.md#one-frame-from-preparation-to-release)。

<span id="reveal-sections-one-after-another"></span>
<span id="add-smooth-output-and-turns"></span>
<span id="coordinate-smooth-sections"></span>
<span id="加入平滑输出与轮流显示"></span>
<span id="让章节依次显示"></span>

## 依次显示分段

挂载时内容为空的 `AIMarkdownSmoothStream` 会等前面的分段结束并全部显示后再开始。挂载时已有的文字会立即显示。

在流式聊天的[分段渲染](chat.md#split-rendering)示例中，替换 `MessageParts` 里的渲染器，保留原有 props，包括 `streaming` 的条件 `pending && !part.done`。

<!-- framework-tabs -->

**React**

```diff
 // MessageParts.tsx
-import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/react';
+import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';

-          <AIMarkdown
+          <AIMarkdownSmoothStream
```

**Vue**

```diff
 <!-- MessageParts.vue -->
-import AIMarkdown, { AIMarkdownDocuments, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
+import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';

-      <AIMarkdown
+      <AIMarkdownSmoothStream
```

<!-- /framework-tabs -->

- 分段挂载时加入队列。Vue 中同一批挂载或重新激活的分段按 DOM 顺序入队，后续批次排在队尾。
- `documentIndex` 不改变队列顺序。如果文字可能乱序到达，先按显示顺序为每个分段发送一个 `section` 事件，设置 `text: ''` 和 `done: false`。
- 分段挂载期间保持 `documentId` 不变。新消息或重试时，给消息换一个 key，让各分段重新挂载。
- 工具卡片立即显示，不参与排队。

<span id="from-events-to-sections"></span>

### 从事件到分段

在 `ChatMessage` 中，先挂载空分段，再处理该分段的第一个事件，即使它已经包含全部文字。所有分段和工具事件仍由 `applyPart` 处理，工具结果按序号更新已有卡片。

<!-- framework-tabs -->

**React**

```diff
 // ChatMessage.tsx
 import { useEffect, useRef, useState } from 'react';
+import { flushSync } from 'react-dom';

           if (event.type === 'error') throw new Error(event.message);
+          const isNewSection = event.type === 'section' && !received.some((part) => part.index === event.index);
+          if (isNewSection) {
+            received = applyPart(received, { ...event, text: '', done: false });
+            flushSync(() => setParts(received));
+          }
           received = applyPart(received, event);
-          setParts(received);
+          // Commit a complete first event before the queue releases the section.
+          if (isNewSection && event.done) flushSync(() => setParts(received));
+          else setParts(received);

-    <article aria-busy={pending}>
+    <article>
```

**Vue**

```diff
 <!-- ChatMessage.vue -->
-import { onMounted, ref, watch } from 'vue';
+import { nextTick, onMounted, ref, watch } from 'vue';

           if (event.type === 'error') throw new Error(event.message);
+          if (event.type === 'section' && !parts.value.some((part) => part.index === event.index)) {
+            parts.value = applyPart(parts.value, { ...event, text: '', done: false });
+            await nextTick();
+            if (signal.aborted) return;
+          }
           parts.value = applyPart(parts.value, event);

-  <article :aria-busy="pending">
+  <article>
```

<!-- /framework-tabs -->

- 发送 `tool` 试用。首段的引用会保留，天气卡片更新为 `12 mm`，最后一段提供脚注定义。
- `streaming` 开启时，空分段会保留队列位置。关闭时也要保留位置，可以把 `smoothWaiting` 设为 `true`。收到首个文字片段或分段结束时设回 `false`，空响应、出错和停止时也一样。参见[空分段](smooth-streaming.md#empty-chunks-awaiting-their-first-input)。
- `pending` 只跟踪请求状态。请求结束后，排队的分段可能还没显示完，因此示例移除了消息上的 `aria-busy`。需要等全部分段显示完再执行的操作，见[完成状态](smooth-streaming.md#completion-state)。
- 使用 `useChat` 时，参见[平滑显示各分段](chat.md#smooth-sections)。独立显示的分段和自定义组件见[平滑输出](smooth-streaming.md#multi-chunk-documents-turn-taking)。

<span id="vue-specific-behavior"></span>
<span id="aimarkdowndocuments-props-配置"></span>
<span id="vue-特有行为"></span>

## `<AIMarkdownDocuments>` props

| 名称                       | 类型      | 默认值 | 说明                                              |
| -------------------------- | --------- | ------ | ------------------------------------------------- |
| `preserveOrphanReferences` | `boolean` | `true` | 保留尚未被引用的脚注定义，优先于分段上的同名 prop |
| `smoothTurnTaking`         | `boolean` | `true` | 同一文档的平滑分段依次显示                        |

<span id="nesting"></span>
<span id="nesting-aimarkdowndocuments"></span>
<span id="nested-wrappers-throw-dev--degrade-prod"></span>
<span id="嵌套-aimarkdowndocuments-容器"></span>
<span id="嵌套容器开发环境抛错--生产环境降级"></span>
<span id="不要嵌套开发时抛错生产环境降级"></span>

### 嵌套限制

文档容器不能嵌套。开发环境会抛出错误，生产环境会记录错误并使用外层的文档容器。一个文档容器可以包含任意数量的文档。

<span id="server-rendering"></span>
<span id="when-shared-references-become-available"></span>
<span id="server-rendering-and-the-first-client-frame"></span>
<span id="what-the-server-html-contains"></span>
<span id="account-for-server-rendering"></span>
<span id="服务端-html-包含什么"></span>
<span id="共享引用何时可用"></span>
<span id="服务端渲染与客户端首帧水合"></span>
<span id="服务端渲染与客户端首帧"></span>
<span id="考虑服务端渲染"></span>

## 服务端渲染

在服务端 HTML 和水合期间，每个分段有各自的脚注列表。如果定义在其他分段，引用会先显示为文字，等分段挂载后再解析。

- 来源面板开始水合时，其他分段可能已经注册。面板挂载前请使用空快照，参见[订阅更新](api/document-registry.md#subscribe-to-updates)。
- 不要把服务端 HTML 中的脚注 ID 保存为永久链接。
- 如果服务端 HTML 中的引用都需要解析好，用一个组件渲染完整内容。
- 详见 [React 服务端渲染](react-ssr.md)和 [Vue 服务端渲染](vue-ssr.md)。

<span id="accessible-names"></span>

## 无障碍名称

为每个分段传入相同的 [`accessibilityLabels`](interface-text.md#accessible-names)，服务端和客户端也要一致。

<span id="faq"></span>
<span id="verification"></span>
<span id="footguns"></span>
<span id="check-your-integration"></span>
<span id="checking-a-coordinated-integration"></span>
<span id="避坑指南"></span>
<span id="协调集成的验证清单"></span>
<span id="检查你的接入"></span>
<span id="验证"></span>

## 常见问题

<span id="citations-stay-as-text"></span>

### 引用保持为文字

检查以下几点：

- 所有分段都在同一个 `AIMarkdownDocuments` 中
- 所有分段的 `documentId` 相同且不为空
- 没有关闭 `blockMemo`
- 包含定义的分段已挂载

<span id="footnotes-of-two-messages-are-mixed"></span>

### 两条消息的脚注混在一起

两条消息使用了相同的 `documentId`。请使用消息 ID。

<span id="a-later-section-never-appears"></span>

### 后面的分段一直不显示

检查前面的分段是否仍将 `streaming` 或 `smoothWaiting` 设为 `true`。分段结束、出错或停止时，两者都要设为 `false`，即使没有收到文字。
