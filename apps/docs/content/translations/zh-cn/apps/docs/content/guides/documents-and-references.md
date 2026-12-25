# 多段回答与共享引用

无论一条回答分多少个网络包到达，通常只用一个 Markdown 组件。只有正文中间需要插入别的内容时才拆开，例如工具卡片。拆开后的分段仍可以共享链接、图片和脚注。

<span id="choose-the-boundary-deliberately"></span>
<span id="when-to-use"></span>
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

## 先决定要不要拆分

| 你的内容                                       | 怎样渲染                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------- |
| 一条消息，分很多个包到达                       | 一个组件。[累积文本](streaming-input.md)并更新 `content`              |
| 多条聊天消息，各有各的引用                     | 每条消息一个组件，不共用 ID                                           |
| 一条回答，完整的分段之间夹着工具卡片或折叠面板 | 每个分段一个组件，放进 `AIMarkdownDocuments`，使用相同的 `documentId` |
| 服务端 HTML 必须包含全部解析好的引用           | 一个组件，传入全文                                                    |

共享引用会增加每次更新的工作量。全文都在一个组件里时，用它没有好处。分段回答的服务端事件见[聊天指南](streaming-chat-example.md#approach-b-chunked-rendering-with-aimarkdowndocuments)。

<span id="check-that-each-section-can-stand-alone"></span>

### 确认每一段都能单独解析

每个组件只解析自己的文字。代码围栏、表格、列表、公式或强调在一个组件里开始，就不能在另一个组件里结束。下面这样拆，两段都会出错：

````md
Run the build:

```sh
pnpm install
```
````

````md
pnpm build

```

Then deploy.
```
````

共享引用能补上缺少的定义，但不能替你闭合围栏。请在完整的块之间拆分，或者把文字留在同一个组件里。

<span id="split-around-a-tool-card"></span>
<span id="share-definitions-across-sections"></span>
<span id="add-and-withdraw-a-late-source"></span>
<span id="implement-it-in-your-framework"></span>
<span id="用工具卡片隔开两段正文"></span>
<span id="在具体框架中实现"></span>
<span id="在你的框架中实现"></span>
<span id="在章节间共享定义"></span>
<span id="添加和撤销后到的来源"></span>

## 用工具卡片隔开正文

下面的回答中途调用工具查询日志，来源最后才到。把各分段放进同一个 `AIMarkdownDocuments`，都传入这条回答的 ID。点击按钮可以加入或移除来源所在的分段。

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

使用 Mantine 时，分段改用 `MantineAIMarkdown`，`AIMarkdownDocuments` 仍从 `@ai-markdown/react` 导入。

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

<!-- /framework-tabs -->

| 变化                                            | 读者看到什么                                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| 来源还没到                                      | `[^log]` 和 `[runbook][rb]` 按原文显示                                       |
| 来源到达                                        | 两处引用都变成 1，runbook 变成链接，末尾出现一份脚注列表，其中有两个返回链接 |
| 修改链接定义                                    | 第一段中的链接改用新地址                                                     |
| 移除来源所在的分段                              | 引用和链接变回原文，脚注列表消失                                             |
| 第二条回答 `answer-2` 引用 `[^log]`，但没有定义 | 引用仍按原文显示，不会用到第一条回答的来源                                   |
| `answer-2` 加入 `[^log]: Billing export.`       | 它有自己的脚注 1 和脚注列表                                                  |

<span id="give-sections-stable-keys-and-one-documentid"></span>
<span id="the-documentid-rule"></span>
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

## 使用稳定的 key 和同一个 `documentId`

key 标识分段，`documentId` 标识分段所属的回答。两者都应取自你的数据，例如数据库 ID。模型常重复使用 `[^1]` 这样的标签，所以每条回答都要有自己的 `documentId`。

| 代码中的写法                                        | 结果                                      |
| --------------------------------------------------- | ----------------------------------------- |
| 在同一个包装组件内，使用相同的非空 ID               | 各分段共享引用                            |
| 没有 ID 或 ID 为空，即使在包装组件内                | 组件保持独立                              |
| ID 相同，但没有包装组件                             | 不共享任何内容，脚注的 HTML ID 还可能重复 |
| 同一个包装组件内使用不同的 ID，或使用不同的包装组件 | 各自是独立的文档                          |
| 更改某个分段的 ID                                   | 它的定义和引用归入新文档                  |
| 每次渲染都换新 ID，例如用了 `Date.now()`            | 每次都要注销并重新注册                    |

`blockMemo` 保持开启（默认值）。关闭后，组件会独立渲染。

<span id="long-ids-are-shortened-in-html"></span>
<span id="long-ids-are-auto-hashed"></span>
<span id="auto-generated-ids"></span>
<span id="自动生成的-id"></span>
<span id="超长-id-自动哈希缩写"></span>
<span id="较长的-id-会自动缩短"></span>

### 较长的 ID 在 HTML 中会缩短

超过 16 个字符的 ID 在写入 HTML 的 `id` 和 `href` 时会缩短。`useAIMarkdownDocument()` 返回的 `documentId` 是你传入的原值，`clobberPrefix` 是属性中实际使用的前缀。没有传 ID 的组件由框架自动生成，不同消息的脚注因此不会冲突，在服务端渲染时也保持稳定。

<span id="what-the-sections-share"></span>
<span id="what-gets-coordinated"></span>
<span id="let-earlier-sections-read-later-sources"></span>
<span id="late-definitions-and-footnotes"></span>
<span id="后置定义与脚注"></span>
<span id="后到的定义与脚注"></span>
<span id="哪些内容会被跨-chunk-协调"></span>
<span id="让前面的分段读取后到的来源"></span>

## 分段之间共享什么

| Markdown                                  | 共享的内容                   |
| ----------------------------------------- | ---------------------------- |
| `[^label]` 和 `[^label]: text`            | 编号、双向链接和一份脚注列表 |
| `[text][label]` 和 `[label]: url "title"` | URL 和标题                   |
| `![alt][label]` 和 `[label]: url "title"` | URL 和标题                   |

- **定义后到。** 定义所在的分段挂载后，前面分段中的引用随即解析。
- **定义改变或消失。** 引用会跟着变化。如果另一个分段也定义了同一标签，就改用那个定义。
- **标签重复定义。** 采用文档顺序中的第一个。链接和图片共用一套标签，脚注标签单独一套。
- **脚注列表。** 整份文档只有一份列表，由最后一段显示。

脚注之间也可以互相引用。下面的正文引用了一次 `b`，脚注 `a` 又引用了两次：

```md
First[^a] and second[^b].

[^a]: See [^b] and [^b] again.

[^b]: Details.
```

列表中 `a` 和 `b` 各出现一次。三处 `b` 的编号相同。`b` 后面有三个返回链接，第一个回到正文，后两个依次回到 `a` 中的两处引用。只被其他脚注引用的脚注，编号排在正文引用的脚注之后。

即使定义来自其他分段，每个分段仍使用自己的 `urlTransform` 与 `sanitizeSchema`。除非有意区分，否则请给每个分段传入相同的策略。参见[跨分段的 URL 策略](url-sanitization.md#cross-chunk-symmetry)。

可选的图片组件会把各分段的图片放进同一个预览画廊。你自己的组件也可以用 `useAIMarkdownDocument().scope` 按文档分组，同一文档的分段共享这个对象。在 Vue 中，`scope` 是计算属性 ref。要制作来源面板或引用计数，请看[读取共享引用](api/document-registry.md)。

<span id="reorder-and-remove-sections"></span>
<span id="variant-hybrid-chunked--virtualization"></span>
<span id="cache-and-restore-a-section"></span>
<span id="进阶变体多-chunk-结合虚拟化列表"></span>
<span id="缓存并恢复章节"></span>

## 调整顺序与移除分段

分段挂载时按页面顺序排列。这个顺序决定脚注编号、采用哪个定义，以及由哪一段显示脚注列表。在末尾增加、在中间插入或重新挂载分段，都无需额外处理。

以下情况不能只靠页面顺序，请给**每个**分段传入 `documentIndex`：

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

- 带 key 的分段移动了位置，但没有重新挂载。
- 内容通过 portal 或 Vue `<Teleport>` 显示在别处，或虚拟列表中各行的显示位置与 DOM 顺序不同。
- 各分段所在的 DOM 根节点无法比较先后。
- 自定义排版组件没有把 ref 交给 DOM 元素（React），或分段注册时该元素还不存在。

有索引的分段排在没有索引的分段之前。索引相同时，按注册顺序排列。没有索引、也没有可比较 DOM 元素的分段会排到末尾。停用后很快又激活的分段，可能保留原来的位置。

**只计算已挂载的分段。** 虚拟列表移除某个标签唯一的定义后，对应的引用会变回原文。请让包含定义的分段保持挂载，或者只用一个组件。`AIMarkdownDocuments` 要放在虚拟列表各行的外层，避免滚动时被移除。

**被 Vue `<KeepAlive>` 缓存的分段会退出文档。** 其余脚注重新编号，下一个平滑分段可以开始显示。恢复后，分段回到页面上的原位置，只显示了一部分的内容从停下的地方继续。可以运行 [KeepAlive 示例](vue-ssr.md#keepalive)查看效果。

<span id="reveal-sections-one-after-another"></span>
<span id="add-smooth-output-and-turns"></span>
<span id="coordinate-smooth-sections"></span>
<span id="加入平滑输出与轮流显示"></span>
<span id="让章节依次显示"></span>

## 让分段依次显示

分段改用 `AIMarkdownSmoothStream`。前面的分段都已结束并显示完，后一段才开始：

<!-- framework-tabs -->

**React**

```tsx
import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';

type LivePart =
  | { id: string; kind: 'text'; markdown: string; status: 'waiting' | 'streaming' | 'done' }
  | { id: string; kind: 'tool'; summary: string };

export function LiveAnswer({ id, parts }: { id: string; parts: LivePart[] }) {
  return (
    <AIMarkdownDocuments>
      {parts.map((part) =>
        part.kind === 'text' ? (
          <AIMarkdownSmoothStream
            key={part.id}
            documentId={id}
            content={part.markdown}
            streaming={part.status === 'streaming'}
            smoothWaiting={part.status === 'waiting'}
            streamingCursor={AIMarkdownStreamingCursor}
          />
        ) : (
          <aside key={part.id}>{part.summary}</aside>
        )
      )}
    </AIMarkdownDocuments>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { AIMarkdownDocuments, AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';

type LivePart =
  | { id: string; kind: 'text'; markdown: string; status: 'waiting' | 'streaming' | 'done' }
  | { id: string; kind: 'tool'; summary: string };

defineProps<{ id: string; parts: LivePart[] }>();
</script>

<template>
  <AIMarkdownDocuments>
    <template v-for="part in parts" :key="part.id">
      <AIMarkdownSmoothStream
        v-if="part.kind === 'text'"
        :document-id="id"
        :content="part.markdown"
        :streaming="part.status === 'streaming'"
        :smooth-waiting="part.status === 'waiting'"
        :streaming-cursor="AIMarkdownStreamingCursor"
      />
      <aside v-else>{{ part.summary }}</aside>
    </template>
  </AIMarkdownDocuments>
</template>
```

同一次更新中挂载或重新激活的分段，按页面顺序轮流显示。没有已连接 DOM 元素的分段排在最后。

<!-- /framework-tabs -->

- 一旦知道后面还有文字，就立即加入对应的部分，设为 `markdown: ''` 和 `status: 'waiting'`。如果某部分首次渲染时已有文字，这些文字会立即显示。
- 某部分完成、失败或被停止时，都要把 `status` 设为 `'done'`，内容为空也不例外。否则后面的部分会一直隐藏。
- 工具卡片加入后立即出现。如果要让它跟在前面的文字之后，请等那段文字[全部显示完](smooth-streaming.md#know-when-all-text-is-visible)再加入。
- 轮流显示按挂载顺序进行，`documentIndex` 只改变引用的顺序。
- 已完成的分段不会重新排队。要开始新的一轮，请换用新的 key。

单独退出排队和自定义封装的写法见[轮流显示](smooth-streaming.md#multi-chunk-documents-turn-taking)。

<span id="vue-specific-behavior"></span>
<span id="aimarkdowndocuments-props-配置"></span>
<span id="vue-特有行为"></span>

## `<AIMarkdownDocuments>` props

在 Vue 模板中使用连字符写法，例如 `:smooth-turn-taking="false"`。

| prop                       | 类型      | 默认值 | 用途                                                      |
| -------------------------- | --------- | ------ | --------------------------------------------------------- |
| `preserveOrphanReferences` | `boolean` | `true` | 保留尚未被引用的脚注定义，会覆盖每个分段的同名 prop       |
| `smoothTurnTaking`         | `boolean` | `true` | 让同一文档的平滑分段轮流显示，设为 `false` 则各自独立显示 |

<span id="do-not-nest-wrappers"></span>
<span id="nesting-aimarkdowndocuments"></span>
<span id="nested-wrappers-throw-dev--degrade-prod"></span>
<span id="嵌套-aimarkdowndocuments-容器"></span>
<span id="嵌套容器开发环境抛错--生产环境降级"></span>
<span id="不要嵌套开发时抛错生产环境降级"></span>

### 不要嵌套

`AIMarkdownDocuments` 内不能再放一个 `AIMarkdownDocuments`。开发版本会抛出错误，生产版本会在控制台报错，并使用外层的包装组件。一个包装组件可以容纳任意数量的文档，所以可以在所有消息外面放一个，也可以每条消息放一个。

<span id="server-rendering"></span>
<span id="lifecycle-how-chunks-register-with-the-registry"></span>
<span id="when-shared-references-become-available"></span>
<span id="server-rendering-and-the-first-client-frame"></span>
<span id="what-the-server-html-contains"></span>
<span id="account-for-server-rendering"></span>
<span id="服务端-html-包含什么"></span>
<span id="生命周期chunk-如何向注册表登记"></span>
<span id="共享引用何时可用"></span>
<span id="服务端渲染与客户端首帧水合"></span>
<span id="服务端渲染与客户端首帧"></span>
<span id="考虑服务端渲染"></span>

## 服务端渲染

分段挂载之后才发布自己的定义和引用。因此，服务端渲染和首次水合只使用各分段自己的文字：定义在别处的引用尚未解析，每段也只有自己的脚注列表。挂载之后，各分段才换用共享编号和同一份列表。

脚注 ID 会在这时改变，请不要把之前的 ID 存为永久链接。如果服务端 HTML 必须完整，请把全文交给一个组件渲染。参见 [React SSR](react-ssr.md#account-for-shared-references) 或 [Vue 的前两帧对照](vue-ssr.md#first-two-frames)。

<span id="accessible-names"></span>

## 无障碍名称

读屏软件会读出脚注、返回链接和没有文字的任务框。默认名称是英文，可以用 `accessibilityLabels` 翻译：

```ts
const labels = {
  footnotes: '脚注',
  footnote: (n: number) => '脚注 ' + n,
  footnoteBackref: (n: number, occurrence: number) => '返回脚注 ' + n + ' 的第 ' + occurrence + ' 处引用',
  task: '任务',
};
```

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} accessibilityLabels={labels} />
```

**Vue**

```vue
<AIMarkdown :content="content" :accessibility-labels="labels" />
```

<!-- /framework-tabs -->

同一文档的每个分段都要传入相同的配置，服务端和客户端也要一致。

脚注编号和引用次数都从 1 开始。在工具卡片的例子里，第二个返回链接会读作「返回脚注 1 的第 2 处引用」。`task` 只在任务项没有文字和图片说明时使用。作者写明的名称优先，未配置的字段沿用英文默认值。

<span id="check-your-integration"></span>
<span id="footguns"></span>
<span id="checking-a-coordinated-integration"></span>
<span id="避坑指南"></span>
<span id="协调集成的验证清单"></span>

## 检查你的接入

1. 先显示引用，再加入定义。引用应当得到解析，所在分段无需重新挂载。
2. 修改定义的 URL 和标题，再移除定义。链接应当先随之更新，然后变回原文。
3. 在最前面插入一个带新脚注的分段。后面的脚注应当重新编号。
4. 用另一个 ID 渲染第二条回答，并使用相同的脚注标签。两条回答应当各有自己的来源和列表。
5. 移除一个分段，再重新挂载。它的脚注应当回到原来的位置。
6. 使用平滑输出时，让第二段等待第一段显示完，再试一次第一段以空内容结束的情况。第二段都应当正常出现。

适配器作者请看[注册契约](api/core-engine-contracts.md)。
