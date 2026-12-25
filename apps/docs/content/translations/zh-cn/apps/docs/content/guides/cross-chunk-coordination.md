# React 文档与引用协调

一条回答由多个 `<AIMarkdown>` 组件显示（例如中间夹着工具卡片），并且各段要共享脚注、链接或图片时，使用本篇的做法。还没确定要不要拆分，请先看[文档与引用](documents-and-references.md)。Vue 用法见 [Vue 文档协调](vue-documents.md)。

<span id="when-to-use"></span>
<span id="何时需要使用"></span>
<span id="wrap-the-sections-of-one-answer"></span>

## 把同一条回答的分段包起来

把各分段放进 `<AIMarkdownDocuments>`，并都传入这条回答的 ID。下面的例子有两段文字，中间是工具卡片。点击按钮可以加入或移除来源所在的分段。

```tsx
import { useState } from 'react';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

type Part = { id: string; kind: 'text'; markdown: string } | { id: string; kind: 'tool'; summary: string };

function AnswerView({ id, parts }: { id: string; parts: Part[] }) {
  return (
    <AIMarkdownDocuments>
      {parts.map((part) =>
        part.kind === 'text' ? (
          <AIMarkdown key={part.id} content={part.markdown} documentId={id} />
        ) : (
          <aside key={part.id}>{part.summary}</aside>
        )
      )}
    </AIMarkdownDocuments>
  );
}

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
  return (
    <>
      <button type="button" onClick={() => setHasSources((value) => !value)}>
        {hasSources ? 'Remove sources' : 'Add sources'}
      </button>
      <AnswerView id="answer-1" parts={hasSources ? [...body, sources] : body} />
    </>
  );
}
```

加入来源之前，`[^log]` 和 `[runbook][rb]` 按原文显示。加入之后，两处引用都显示 1，runbook 变成链接，末尾出现一份脚注列表。移除来源，又会变回原文。

每个分段都必须是[能单独解析的 Markdown](documents-and-references.md#check-that-each-section-can-stand-alone)。普通聊天文本请累积起来，更新同一个组件。

<span id="the-documentid-rule"></span>
<span id="documentid-命名规范"></span>
<span id="give-sections-stable-keys-and-one-documentid"></span>

## 使用稳定的 key 和同一个 `documentId`

React key 标识分段，`documentId` 标识分段所属的回答。两者都应取自你的数据。不同的回答使用不同的 `documentId`，这样两条回答都可以使用 `[^1]`。

| 代码中的写法                             | 结果                                      |
| ---------------------------------------- | ----------------------------------------- |
| 在包装组件内，使用相同的非空 ID          | 各分段共享引用                            |
| 没有 ID、空字符串或 `null`               | 组件保持独立                              |
| ID 相同，但没有包装组件                  | 不共享任何内容，脚注的 HTML ID 还可能重复 |
| 同一个包装组件内使用不同的 ID            | 各自是独立的文档                          |
| 每次渲染都换新 ID，例如用了 `Date.now()` | 每次渲染都要注销并重新注册                |

<span id="forgetting-to-share-documentid-across-chunks"></span>
<span id="忘记在-chunk-间共享-documentid"></span>
<span id="sharing-documentid-without-the-wrapper"></span>
<span id="共享了-documentid-却省略了-aimarkdowndocuments-容器"></span>
<span id="using-a-non-stable-documentid"></span>
<span id="传入不稳定的-documentid"></span>

```tsx
// ⚠️ 没有共享 ID：各分段保持独立。
<AIMarkdownDocuments>
  {chunks.map((chunk) => <AIMarkdown key={chunk.id} content={chunk.markdown} />)}
</AIMarkdownDocuments>

// ✅ 整条回答使用一个稳定的 ID。
<AIMarkdownDocuments>
  {chunks.map((chunk) => <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />)}
</AIMarkdownDocuments>
```

`blockMemo` 保持开启（默认值）。设置 `blockMemo={false}` 后，组件会独立渲染。

<span id="auto-generated-ids"></span>
<span id="自动生成的-id"></span>

独立组件的 ID 来自 React 的 `useId()`。它能避免不同消息的脚注锚点冲突，在服务端渲染时也保持稳定。

<span id="long-ids-are-auto-hashed"></span>
<span id="超长-id-自动哈希缩写"></span>

### 较长的 ID 会自动缩短

超过 16 个字符的 ID 在写入 HTML 的 `id` 和 `href` 时会缩短。`useAIMarkdownDocument()` 返回的 `documentId` 是你传入的原值，`clobberPrefix` 是属性中实际使用的前缀。注册表使用原始 ID。

<span id="what-gets-coordinated"></span>
<span id="哪些内容会被跨-chunk-协调"></span>
<span id="let-earlier-sections-read-later-sources"></span>

## 让前面的分段读取后到的来源

| Markdown                                  | 分段之间共享什么             |
| ----------------------------------------- | ---------------------------- |
| `[^label]` 和 `[^label]: text`            | 编号、双向链接和一份脚注列表 |
| `[text][label]` 和 `[label]: url "title"` | URL 和标题                   |
| `![alt][label]` 和 `[label]: url "title"` | URL 和标题                   |

链接和图片共用一套标签，脚注标签单独一套。`[text](https://example.com)` 这样的行内链接不需要协调。

- **定义后到。** 定义所在的分段挂载后，前面分段中的引用随即解析。
- **定义改变或消失。** 引用会跟着变化。如果另一个分段也定义了同一标签，就改用那个定义。
- **标签重复定义。** 采用文档顺序中的第一个。
- **脚注列表。** 整份文档只有一份列表，由最后一段显示。最后一段换了，列表也会跟着移动。

定义可以写在任何位置，包括脚注内部。只被其他脚注引用的脚注，编号排在正文引用的脚注之后。参见[重复引用的例子](documents-and-references.md#late-definitions-and-footnotes)。

即使定义来自其他分段，每个分段仍对自己显示的链接和图片应用自己的 `urlTransform` 与 `sanitizeSchema`。除非有意区分，否则请给每个分段传入相同的策略。参见[跨分段的 URL 策略](url-sanitization.md#cross-chunk-symmetry)。

<span id="variant-hybrid-chunked--virtualization"></span>
<span id="进阶变体多-chunk-结合虚拟化列表"></span>
<span id="reorder-and-remove-sections"></span>

## 调整顺序与移除分段

分段挂载时会按页面顺序排列。在末尾增加、在中间插入或重新挂载分段，都无需额外处理。

带 key 的分段只是移动位置时，React 不会重新挂载它。如果列表可以重新排序，或虚拟列表的显示顺序与 DOM 不同，请给每个分段传入 `documentIndex`：

```tsx
function DocumentRow({ id, index, markdown }: { id: string; index: number; markdown: string }) {
  return <AIMarkdown content={markdown} documentId={id} documentIndex={index} />;
}
```

有索引的分段排在没有索引的分段之前。索引相同时，按注册顺序排列。portal 和部分自定义排版组件也需要索引，见[完整的适用情况](documents-and-references.md#identity-order-and-isolation)。

只有已挂载的分段参与协调。虚拟列表移除某个标签唯一的定义后，引用会变回原文，脚注列表则由仍挂载的最后一段显示。请让包含定义的分段保持挂载。如果整条回答必须随时可以跳转，就只用一个组件。`<AIMarkdownDocuments>` 要放在虚拟列表各行的外层，避免滚动时被移除。

<span id="reading-the-registry-usedocumentregistry"></span>
<span id="读取注册表usedocumentregistry"></span>
<span id="read-shared-references-in-your-own-component"></span>

## 在自己的组件中读取共享引用

```ts
function useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean): Registry | null;
```

来源面板、引用计数等功能可以使用这个 Hook。在 `<AIMarkdownDocuments>` 内，它返回该文档的注册表。在包装组件之外或 ID 为空时，返回 `null`。`documentIdExplicit` 默认为 `true`。如果组件渲染在 `<AIMarkdown>` 内部，请把 `useAIMarkdownDocument()` 返回的这两个值一起传入，这样独立组件会得到 `null`。

读取注册表不会给文档增加分段。

<span id="reactively-reading-the-registry"></span>
<span id="响应式读取注册表"></span>
<span id="expecting-registry-to-update-during-a-render"></span>
<span id="期望-registry-在渲染期间瞬间更新"></span>
<span id="subscribe-to-changes"></span>

### 订阅变化

注册表在分段提交之后才更新，而且不属于 React 状态。只读取一次的组件会漏掉后到的定义。请订阅 `version`：

```tsx
import { useSyncExternalStore } from 'react';
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

function useRegistryVersion(registry: Registry | null): number {
  return useSyncExternalStore(
    (cb) => (registry ? registry.subscribe(cb) : () => {}),
    () => registry?.version ?? 0,
    () => 0 // 服务端渲染和水合都发生在贡献 effect 之前。
  );
}

function FootnoteCount({ documentId }: { documentId: string }) {
  const registry = useDocumentRegistry(documentId);
  useRegistryVersion(registry); // version 增加时重新渲染
  return <span>{registry?.labelSet.footnoteLabels.size ?? 0} footnotes</span>;
}
```

<span id="recipe-backlink-panel-via-resolvelinkdef"></span>
<span id="实战示例基于-resolvelinkdef-构建引用面板"></span>
<span id="list-the-link-sources"></span>

### 列出链接来源

这个面板显示每个标签指向哪里。把它放在同一个 `<AIMarkdownDocuments>` 内，其中用到了上面的 `useRegistryVersion`。

```tsx
import { useDocumentRegistry, defaultUrlTransform } from '@ai-markdown/react';

// urlTransform 的第三个参数是 hast 节点，用一个最小的替身即可。
const A_NODE: Parameters<typeof defaultUrlTransform>[2] = {
  type: 'element',
  tagName: 'a',
  properties: {},
  children: [],
};

function SourcePanel({ documentId, labels }: { documentId: string; labels: string[] }) {
  const registry = useDocumentRegistry(documentId);
  useRegistryVersion(registry);

  if (!registry) return null;

  return (
    <aside>
      <h3>References</h3>
      <ul>
        {labels.map((label) => {
          const def = registry.resolveLinkDef(label);
          if (!def) return <li key={label}>{label} — unresolved</li>;
          // def.url 是原文中的地址，可能是 javascript:alert(1)。
          // 用作属性之前，先应用 URL 策略。
          const href = defaultUrlTransform(def.url, 'href', A_NODE);
          return (
            <li key={label}>
              <a href={href || undefined} title={def.title}>
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
```

`defaultUrlTransform` 是库的默认策略。如果各分段使用自定义策略，这里也要使用相同的策略。参见 [URL 清洗](url-sanitization.md#trusting-defurl-from-usedocumentregistry-without-sanitizing)。

<span id="recipe-per-label-footnote-number-badge"></span>
<span id="实战示例按标签显示脚注编号角标"></span>
<span id="recipe-counting-refs-per-label"></span>
<span id="实战示例统计单个标签的引用次数"></span>
<span id="show-a-footnote-number-or-count"></span>

### 显示脚注编号或引用次数

```tsx
function FootnoteUsage({ documentId, label }: { documentId: string; label: string }) {
  const registry = useDocumentRegistry(documentId);
  useRegistryVersion(registry);
  const number = registry?.globalNumber(label) ?? null;
  const count = registry?.getRefsForLabel(label) ?? 0;
  return number === null ? null : (
    <span>
      [{number}] cited {count}×
    </span>
  );
}
```

`getRefsForLabel` 统计正文中的脚注引用。写在其他脚注里的引用有编号，但不计数。链接和图片的引用次数需要自行从 `registry.chunkData` 统计。

<span id="registry-surface-read-only"></span>
<span id="registry-接口说明只读"></span>

### `Registry` 接口（只读）

| 字段或方法                                          | 返回值                                          | 用途                                                             |
| --------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| `chunkOrder`                                        | `readonly symbol[]`                             | 已挂载的分段，按文档顺序排列                                     |
| `chunkData`                                         | `ReadonlyMap<symbol, ChunkData>`                | 每个分段的引用和定义                                             |
| `labelSet`                                          | `{ footnoteLabels, linkLabels }`（ReadonlySet） | 文档中定义过的全部标签                                           |
| `version`                                           | `number`                                        | 每次变化都会增加                                                 |
| `subscribe(cb)`                                     | `() => void`                                    | 变化后调用 `cb`，返回取消订阅函数                                |
| `subscribeLabel(kind, label, cb)`                   | `() => void`                                    | 跟踪一个 `'link'` 或 `'footnote'` 标签，图片使用 `'link'`        |
| `canonicalFootnoteFor(label)`                       | `symbol \| null`                                | 当前采用的脚注定义来自哪个分段                                   |
| `canonicalLinkFor(label)`                           | `symbol \| null`                                | 当前采用的链接定义来自哪个分段                                   |
| `globalNumber(label)`                               | `number \| null`                                | 脚注在整份文档中的编号                                           |
| `resolveLinkDef(label)`                             | `LinkDef \| null`                               | `identifier`、未经清洗的 `url` 和可选的 `title`                  |
| `getRefsForLabel(label)`                            | `number`                                        | 正文中的脚注引用次数                                             |
| `globalOccurrenceForRef(chunkSym, label, localIdx)` | `number \| null`                                | 某分段中的一处引用在该标签全部引用中的序号，`localIdx` 从 1 开始 |

`Registry`、`ChunkData`、`FootnoteDef`、`LinkDef`、`RefRecord` 和 `RefKind` 都以类型形式从 `@ai-markdown/react` 导出。

<span id="mutating-registry-returned-objects"></span>
<span id="原地修改注册表返回的对象"></span>

注册表返回的内容都应视为只读。修改返回的 `LinkDef` 会影响所有读取者。

<span id="label-notification-routing"></span>
<span id="标签通知路由分发机制"></span>
<span id="follow-one-label"></span>

#### 只跟踪一个标签

只显示一个来源的组件适合使用 `subscribeLabel`。链接的监听函数在采用的定义、URL 或标题变化时执行。脚注的监听函数在采用的定义、编号或引用次数变化时执行，前面的分段引起的重新编号也算在内。同一个微任务内互相抵消的变化可能不会通知。读取脚注正文、`chunkData` 或整份文档时，请使用 `subscribe`。

<span id="whats-not-exposed"></span>
<span id="哪些内容没有被暴露"></span>

### 哪些内容没有公开

注册表没有公开注册或修改分段的方法，也没有 Hook 能取得当前分段的 symbol。请使用 `documentId`、`metadata` 和上面的查询方法。编写框架适配器时，请看[注册契约](api/core-engine-contracts.md)。

<span id="add-smooth-output-and-turns"></span>

## 加入平滑输出与轮流显示

把 `AIMarkdown` 换成 `AIMarkdownSmoothStream`，各分段就会依次逐步显示：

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

一旦知道后面还有文字，就立即加入对应的部分，设为 `markdown: ''` 和 `status: 'waiting'`。如果某部分首次渲染时已有文字，这些文字会立即显示。这部分完成、失败或被停止时，都要把 `status` 设为 `'done'`，内容为空也不例外。否则后面的部分会一直隐藏。

工具卡片加入后立即出现。如果要让它跟在前面的文字之后，请等那段文字[全部显示完](smooth-streaming.md#know-when-all-text-is-visible)再加入。

引用和轮流显示使用同一个 ID，顺序却各自独立。`documentIndex` 改变脚注顺序，轮流显示则按挂载顺序进行。参见[轮流显示](smooth-streaming.md#multi-chunk-documents-turn-taking)。

<span id="aimarkdowndocuments-props-配置"></span>

## `<AIMarkdownDocuments>` props

| prop                       | 类型        | 默认值 | 用途                                                      |
| -------------------------- | ----------- | ------ | --------------------------------------------------------- |
| `preserveOrphanReferences` | `boolean`   | `true` | 保留尚未被引用的脚注定义，会覆盖每个分段的同名 prop       |
| `smoothTurnTaking`         | `boolean`   | `true` | 让同一文档的平滑分段轮流显示，设为 `false` 则各自独立显示 |
| `children`                 | `ReactNode` | —      | 各个分段，以及放在它们之间的内容                          |

<span id="nesting-aimarkdowndocuments"></span>
<span id="嵌套-aimarkdowndocuments-容器"></span>
<span id="nested-wrappers-throw-dev--degrade-prod"></span>
<span id="嵌套容器开发环境抛错--生产环境降级"></span>

### 不要嵌套：开发时抛错，生产环境降级

`<AIMarkdownDocuments>` 内不能再放一个 `<AIMarkdownDocuments>`。开发版本会抛出错误，生产版本会在控制台报错，并使用外层的包装组件。一个包装组件可以容纳任意数量的文档，所以可以在所有消息外面放一个，也可以每条消息放一个。

<span id="streaming-patterns"></span>
<span id="流式接入模式"></span>
<span id="choose-between-one-and-several-renderers"></span>

## 选择一个还是多个渲染器

<span id="approach-a-re-rendering-the-same-aimarkdown-with-growing-content"></span>
<span id="方案-a在同一个-aimarkdown-上更新累积内容累积模式"></span>

**一个渲染器，内容不断增加。** 普通聊天回答使用这种方式，不需要包装组件。

```tsx
function GrowingMessage({ content, done }: { content: string; done: boolean }) {
  return <AIMarkdown content={content} streaming={!done} />;
}
```

<span id="approach-b-one-aimarkdown-per-logical-markdown-chunk-chunked"></span>
<span id="方案-b每个逻辑-chunk-对应一个-aimarkdown多-chunk-模式"></span>

**每个分段一个渲染器。** 数据本身就有完整分段时使用。只给仍在接收文字的分段设置 `streaming`。[聊天指南](streaming-chat-example.md#approach-b-chunked-rendering-with-aimarkdowndocuments)给出了对应的服务端事件和状态处理。

<span id="lifecycle-how-chunks-register-with-the-registry"></span>
<span id="生命周期chunk-如何向注册表登记"></span>
<span id="when-shared-references-become-available"></span>

## 共享引用何时可用

React 提交分段后，分段才在 effect 中发布自己的定义和引用。移除分段时，它们会在清理后很快撤回。严格模式重复执行设置和清理，不会丢失分段。文档的最后一个分段移除后，共享状态也会释放。

<span id="server-rendering-and-the-first-client-frame"></span>
<span id="服务端渲染与客户端首帧水合"></span>

### 服务端渲染与客户端首帧

服务端不执行 effect。每个分段只解析自己的定义，显示自己的脚注列表，定义在别处的引用暂不解析。首次水合渲染的结果与此完全相同，位于不同 `<Suspense>` 边界、较晚水合的分段也是如此。各分段挂载后，引用得到解析，脚注换用共享编号，各自的列表合并为一份。

如果服务端 HTML 必须包含全部解析好的引用，请用一个 `<AIMarkdown>` 渲染全文。参见 [React SSR](react-ssr.md#account-for-shared-references)。

<span id="footguns"></span>
<span id="避坑指南"></span>
<span id="checking-a-coordinated-integration"></span>
<span id="协调集成的验证清单"></span>
<span id="check-your-integration"></span>

## 检查你的接入

1. 先显示引用，再加入定义。引用应当得到解析，所在分段无需重新挂载。
2. 修改定义的 URL 和标题，再移除定义。链接应当先随之更新，然后变回原文。
3. 在最前面插入一个带新脚注的分段。后面的脚注应当重新编号。
4. 让链接和图片使用同一个标签。两者应当采用同一个定义。
5. 用另一个 ID 渲染第二条回答，并使用相同的脚注标签。两条回答应当各有自己的来源和列表。
6. 移除一个分段，再重新挂载。它的脚注应当回到原来的位置。
7. 使用平滑输出时，让第二段等待第一段显示完，再试一次第一段以空内容结束的情况。第二段都应当正常出现。

源码：[文档包装组件](../../../../packages/react/src/components/AIMarkdownDocuments.tsx)、[注册表](../../../../packages/engine/src/components/documentRegistry.ts)和[渲染生命周期](../../../../packages/react/src/components/MarkdownContent.tsx)。
