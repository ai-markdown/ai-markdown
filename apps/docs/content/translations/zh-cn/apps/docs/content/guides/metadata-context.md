# React 元数据

把消息 ID、来源或回调等数据交给 Markdown 回答内部的自定义组件。Vue 也有这个 prop，可在[插槽和映射组件](../reference/vue.md#component-props)中读取。

<span id="what-belongs-in-metadata"></span>

## 什么信息适合放进元数据

<span id="metadata-vs-render-facing-props-vs-prop-drilling"></span>
<span id="metadata-与渲染-props-及-prop-逐层透传的选型比对"></span>

| 数据                                 | 放在哪里                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| 自定义组件需要的消息 ID、来源或回调  | `metadata`，用 `useAIMarkdownMetadata()` 读取                                   |
| 主题、字号、流式状态或文档 ID        | `<AIMarkdown>` 的 props，用[对应的 Hook](api/react-hooks.md#choose-a-hook) 读取 |
| 应用的 Store 或 Context 中已有的状态 | 在自定义组件中直接读取该 Store 或 Context                                       |
| 随每个 token 变化的值                | [稳定的 Store](#stable-containers-and-live-subscriptions)，可以通过元数据传入   |
| 只有某个由你直接渲染的组件需要的内容 | 普通 prop                                                                       |

库会原样传递 `metadata`，不复制、不比较，也不读取其中的内容。

<span id="pass-metadata-and-read-it"></span>

## 传入并读取元数据

下面的组件会在每个引用块下方显示回答的来源：

```tsx
import AIMarkdown, { useAIMarkdownMetadata, type AIMarkdownCustomComponents } from '@ai-markdown/react';

interface AnswerMeta {
  messageId: string;
  sourceName: string;
  onOpenSource: (messageId: string) => void;
}

const SourceQuote: NonNullable<AIMarkdownCustomComponents['blockquote']> = ({ node, children, ...props }) => {
  const meta = useAIMarkdownMetadata<AnswerMeta>();
  return (
    <blockquote {...props}>
      {children}
      {meta && (
        <button type="button" onClick={() => meta.onOpenSource(meta.messageId)}>
          Source: {meta.sourceName}
        </button>
      )}
    </blockquote>
  );
};

const COMPONENTS = { blockquote: SourceQuote } satisfies AIMarkdownCustomComponents;

export function Answer({ text, metadata }: { text: string; metadata: AnswerMeta }) {
  return <AIMarkdown content={text} metadata={metadata} customComponents={COMPONENTS} />;
}
```

`COMPONENTS` 只在模块作用域定义一次，数据通过 `metadata` 传入。如果用消息数据来构建组件映射表，数据一变，对应元素就会重新挂载。

没有传入元数据时 Hook 返回 `undefined`，因此要先判断。

<span id="scope-one-answer-one-value"></span>

## 作用域：每条回答各用各的值

<span id="provider-boundaries-and-safe-application-data"></span>
<span id="provider-作用域边界与应用级安全数据流"></span>

自定义组件读取的是上层最近的 `<AIMarkdown>` 的元数据，因此同一页上的两条回答互不影响。`Answer` 和 `AnswerMeta` 来自上一个示例：

```tsx
import { useMemo } from 'react';

interface Message {
  id: string;
  text: string;
  sourceName: string;
}

function MessageView({ message, onOpenSource }: { message: Message; onOpenSource: (id: string) => void }) {
  const { id, text, sourceName } = message;
  const metadata = useMemo<AnswerMeta>(
    () => ({ messageId: id, sourceName, onOpenSource }),
    [id, sourceName, onOpenSource]
  );
  return <Answer text={text} metadata={metadata} />;
}

export function Conversation({ messages, onOpenSource }: { messages: Message[]; onOpenSource: (id: string) => void }) {
  return messages.map((message) => <MessageView key={message.id} message={message} onOpenSource={onOpenSource} />);
}
```

可以这样检查：渲染两条正文为 `> Rain today` 的消息，来源分别是 “Weather station” 和 “Radar”，并保持 `onOpenSource` 稳定。每个按钮都应报告自己那条消息的 ID。然后只修改第二条的来源，它的标签会改变，两条回答的正文和第一条的标签都保持不变。

作用域以组件树为界：

- 与 `<AIMarkdown>` 并列的组件读不到这个值，在那里调用 Hook 会抛出错误。请直接从自己的状态中读取。
- 共用 `documentId` 的 chunk 共享引用和脚注，但不共享元数据。请给每个 chunk 都传入。
- 自定义组件中再渲染的 `<AIMarkdown>` 有自己的作用域。它没有 `metadata` prop 时，内部组件读到的是 `undefined`，而不是外层的值。

<span id="what-a-change-updates"></span>

## 元数据变化会更新什么

<span id="why-a-separate-context"></span>
<span id="为什么采用独立的-context"></span>

传入新的 `metadata` 对象时，所有调用 `useAIMarkdownMetadata()` 的组件都会重新渲染，即使它们用到的字段没有变化。元数据使用独立的 Context，所以 Markdown 不会重新解析，已缓存的块仍然有效。排版外壳可能多渲染一次，开销很小。

<span id="stabilizing-metadata-when-you-dont-need-to"></span>
<span id="在不需要时稳定元数据"></span>

只有几个轻量组件读取时，可以直接写内联对象。读取者开销较大或父组件经常渲染时，请像上例那样使用 `useMemo`，前提是其中的回调也保持稳定。库不会代为处理，因为在每次渲染时比较一个任意对象，开销可能比省下的还多。

<span id="stable-containers-and-live-subscriptions"></span>
<span id="稳定容器句柄与实时响应式订阅"></span>

## 稳定的 Store 与实时订阅

如果一个值每秒变化很多次，请保持 `metadata` 对象不变，并在其中放入 Store。组件订阅这个 Store，变化时只有订阅者重新渲染：

```tsx
import { useSyncExternalStore } from 'react';
import { useAIMarkdownMetadata } from '@ai-markdown/react';

interface ProgressStore {
  subscribe: (notify: () => void) => () => void;
  getSnapshot: () => number;
  getServerSnapshot: () => number;
}
interface ProgressMeta {
  progress: ProgressStore;
}

// 每条消息创建一个，并在该消息的生命周期内一直使用它。
export function createProgressStore() {
  let value = 0;
  const listeners = new Set<() => void>();
  return {
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    getSnapshot: () => value,
    getServerSnapshot: () => 0,
    set(next: number) {
      value = next;
      listeners.forEach((notify) => notify());
    },
  };
}

const NO_SUBSCRIPTION = () => () => {};
const ZERO = () => 0;

export function ProgressLabel() {
  const store = useAIMarkdownMetadata<ProgressMeta>()?.progress;
  const progress = useSyncExternalStore(
    store?.subscribe ?? NO_SUBSCRIPTION,
    store?.getSnapshot ?? ZERO,
    store?.getServerSnapshot ?? ZERO
  );
  return <span>{progress}%</span>;
}
```

用稳定的对象传入 `metadata={{ progress: store }}`，工作推进时调用 `store.set(40)`。标签会显示 `40%`，其他读取元数据的组件不会收到通知。

| 做法                                | 读取者会更新吗               |
| ----------------------------------- | ---------------------------- |
| 传入新的 `metadata` 对象            | 会，所有读取者都更新         |
| 对可订阅的 Store 调用 `store.set()` | 会，只更新订阅它的组件       |
| 就地修改 `metadata.progress` 或 ref | 不会，React 不知道发生了变化 |

没有变化时，`getSnapshot` 必须返回相同的值。使用服务端渲染时，`getServerSnapshot` 必须与客户端的首个值一致。

<span id="storing-huge-state-trees-in-metadata"></span>
<span id="避免在-metadata-中挂载巨型状态树"></span>

大型状态也适合这样处理。不要把整个对话记录当作元数据传入，只传 ID，再从 Store 中选取对应消息。

<span id="add-types"></span>

## 补上类型

<span id="typing-the-metadata-generic"></span>
<span id="为元数据泛型声明类型"></span>

`useAIMarkdownMetadata<AnswerMeta>()` 表达的是你的预期，TypeScript 无法拿它与上层的 `<AIMarkdown>` 核对。请把类型和 Hook 放在同一个文件里，让所有组件使用同一个假设：

```ts
// my-chat/metadata.ts
import { useAIMarkdownMetadata } from '@ai-markdown/react';

export interface AnswerMeta {
  messageId: string;
  sourceName: string;
  onOpenSource: (messageId: string) => void;
}

export const useAnswerMeta = () => useAIMarkdownMetadata<AnswerMeta>();
```

在传入的一侧写 `<AIMarkdown<AnswerMeta> … />`，缺少字段时就会报错。能通过编译和不能通过编译的写法，以及泛型封装，见 [React TypeScript 类型](typescript-generics.md)。

<span id="footguns"></span>
<span id="forgetting-that-metadata-can-be-undefined"></span>
<span id="calling-useaimarkdownmetadata-outside-a-custom-component"></span>
<span id="recipes"></span>
<span id="避坑指南"></span>
<span id="遗漏处理-metadata-可能为-undefined-的边界情况"></span>
<span id="在自定义组件外部错误调用-useaimarkdownmetadata"></span>

## 常见用法

<span id="pass-copy--regenerate--edit-callbacks-to-a-code-block"></span>

### 为代码块传递复制、重新生成、编辑操作回调

把这个组件注册为 `pre`。按钮位于 `<pre>` 之外，不会混入复制的文字：

```tsx
import { useRef } from 'react';
import { useAIMarkdownMetadata } from '@ai-markdown/react';

interface ChatActions {
  onCopyCode: (code: string) => void;
  onRegenerate: () => void;
  onEdit: () => void;
}

function ChatCodeBlock({ children }: { children?: React.ReactNode }) {
  const meta = useAIMarkdownMetadata<ChatActions>();
  const pre = useRef<HTMLPreElement>(null);
  return (
    <div>
      <div className="toolbar">
        <button type="button" disabled={!meta} onClick={() => meta?.onCopyCode(pre.current?.textContent ?? '')}>
          Copy
        </button>
        <button type="button" disabled={!meta} onClick={() => meta?.onRegenerate()}>
          Regenerate
        </button>
        <button type="button" disabled={!meta} onClick={() => meta?.onEdit()}>
          Edit
        </button>
      </div>
      <pre ref={pre}>{children}</pre>
    </div>
  );
}
```

这里复制的是屏幕上的文字。如果高亮器或格式化工具改变了显示内容，请从 `node` 读取源码，写法见[完整的复制按钮](custom-components.md#custom-code-block-with-copy-button-react-no-mantine)，其中也处理了剪贴板错误。

<span id="resolve-citations-to-ui-state"></span>

### 将自定义引文协议解析为 UI 交互状态

模型输出 `[1](cite://42)`，由组件查找真实地址：

```tsx
import { useAIMarkdownMetadata } from '@ai-markdown/react';

interface CitationMeta {
  citations: Map<string, { title: string; url: string }>;
}

function CitedLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  const meta = useAIMarkdownMetadata<CitationMeta>();
  if (href?.startsWith('cite://')) {
    const id = href.slice('cite://'.length);
    const c = meta?.citations.get(id);
    if (c)
      return (
        <a href={c.url} title={c.title}>
          {children}
        </a>
      );
  }
  return <a href={href}>{children}</a>;
}
```

请先在[两道 URL 检查](url-sanitization.md#allowing-a-custom-scheme)中放行 `cite:`，否则 `href` 到不了这个组件。填入 `c.url` 时这些检查已经执行完毕，因此你需要自行验证该地址。

<span id="per-message-identity-for-analytics"></span>

### 结合消息标识进行埋点数据统计

```tsx
import { useAIMarkdownMetadata } from '@ai-markdown/react';

interface AnalyticsMeta {
  messageId: string;
  conversationId: string;
  trackEvent: (event: string, props?: Record<string, unknown>) => void;
}

function TrackedLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  const meta = useAIMarkdownMetadata<AnalyticsMeta>();
  return (
    <a
      href={href}
      onClick={() =>
        meta?.trackEvent('link_click', {
          href,
          messageId: meta.messageId,
          conversationId: meta.conversationId,
        })
      }
    >
      {children}
    </a>
  );
}
```

<span id="per-message-thinking-indicator-while-streaming"></span>

### 流式生成期间展示单条消息专属的“思考中”状态

一个组件可以同时使用多个 Hook。`Spinner` 是你的应用中的组件：

```tsx
import { useAIMarkdownMetadata, useAIMarkdownState } from '@ai-markdown/react';

interface StreamMeta {
  thinkingStartedAt: number | null;
}

function CodeWithSpinner({ children }: { children?: React.ReactNode }) {
  const meta = useAIMarkdownMetadata<StreamMeta>();
  const { streaming } = useAIMarkdownState();
  return (
    <div>
      {streaming && meta?.thinkingStartedAt != null && <Spinner since={meta.thinkingStartedAt} />}
      <pre>{children}</pre>
    </div>
  );
}
```

源码见 [`context.tsx`](../../../../packages/react/src/context.tsx)，测试见 [`context.test.tsx`](../../../../packages/react/src/context.test.tsx) 和 [`contextsV2.test.tsx`](../../../../packages/react/src/contextsV2.test.tsx)。
