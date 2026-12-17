# React 元数据上下文

本页示例使用 React。Vue 提供同样的通道：在 `AIMarkdown` 渲染的组件的 setup 中调用 `useAIMarkdownMetadata<T>()`，得到指向 `metadata` prop 的只读 computed ref；调用 `useAIMarkdownState()` 读取 `streaming`。映射组件和作用域元素插槽也可以直接接收 `metadata` 与 `streaming`。下文关于 Provider 结构和渲染开销的讨论针对 React 适配器。参见 [Vue 参考](../reference/vue.md#component-props)和[安装配置](getting-started.md)。

`metadata` 通过独立的 React Context，把应用数据传给自定义 Markdown 组件，例如消息 ID、操作回调或引用记录。这些数据不需要参与 Markdown 解析配置。库会原样传递对象，不复制，也不做深比较。

```tsx
import AIMarkdown, { useAIMarkdownMetadata, type AIMarkdownCustomComponents } from '@ai-markdown/react';

interface ChatMeta {
  messageId: string;
  onCopyCode: (code: string) => void;
  onCitationClick: (label: string) => void;
}

const CopyablePre: NonNullable<AIMarkdownCustomComponents['pre']> = ({ node, children, ...props }) => {
  const meta = useAIMarkdownMetadata<ChatMeta>();
  const code = node?.children[0];
  const source =
    code?.type === 'element' && code.tagName === 'code'
      ? code.children.map((child) => (child.type === 'text' ? child.value : '')).join('')
      : '';
  return (
    <div>
      <button type="button" disabled={!meta} onClick={() => meta?.onCopyCode(source)}>
        Copy code
      </button>
      <pre {...props}>{children}</pre>
    </div>
  );
};
const COMPONENTS = { pre: CopyablePre } satisfies AIMarkdownCustomComponents;

<AIMarkdown<ChatMeta>
  content={markdown}
  metadata={{ messageId: msg.id, onCopyCode: handleCopy, onCitationClick: handleCitation }}
  customComponents={COMPONENTS}
/>;
```

Hook 返回 `ChatMeta | undefined`，需要处理未提供元数据的情况。泛型只提供编译期类型信息，不能保证运行时渲染器确实收到了匹配的元数据。包含 HTML 回退和剪贴板错误处理的复制示例见[自定义组件](custom-components.md#custom-code-block-with-copy-button-react-no-mantine)。

<span id="why-a-separate-context"></span>

## 为什么采用独立的 Context？

`<AIMarkdown>` 内部划分了五个系统级 React Context（文档、元数据、状态、主题、行为配置——各自配套专属的细粒度 Hook）。其中与本文相关的核心设计为：

- **元数据 Context（Metadata context）**——以不透明黑盒形式承载调用方传入的 `metadata`。通过 `useAIMarkdownMetadata()` 进行读取。**Markdown 内容主体本身并不订阅此 Context**。

为什么要隔离它？因为在聊天界面中，元数据变化通常很常见——父组件每次渲染都重新构造 `metadata={{ onCopy: …, messageId: … }}` 是 React 的默认写法。如果元数据与主题或流式状态等共用同一个 Context，**每次元数据变化都会让整个 Markdown 主体重新渲染**，流式内容的块级缓存也就失去了作用。

元数据引用变化不会使解析缓存和块转换缓存失效，但订阅该 Context 的自定义组件仍会重新渲染。行内对象和回调可以正常使用；当订阅组件开销较大时，可保持它们的引用稳定，减少不必要的更新。

```text
parent render → new `metadata` object
  → the metadata context value changes
  → components that call `useAIMarkdownMetadata` re-render
  → the other four context values are unchanged
  → AIMarkdownContent is memoized on its own stable props
    and does NOT re-render
  → the per-block memo cache is untouched
```

实际保证的是缓存：`metadata` 变化时，`AIMarkdownContent` 及其块级缓存的输出不会重新执行。部分外层（`<Typography>` 包装器和两个 Context Provider 本身）确实会重新执行一次，因为它们的 `children` JSX 在每次渲染时都是新元素——这只是几次开销很小的重渲染，不会重新走一遍 Markdown 流水线。“元数据变化不会重渲染 Markdown 主体”这句话，是“不会使块级缓存失效”的简略说法，后者才是真正的性能保证。

这也是库**有意不对** `metadata` 做稳定化处理的原因。库不调用 `useStableValue(metadata)`——那样需要在每次渲染时深比较一个任意的、可能非常庞大的对象（例如包含完整消息历史的聊天会话）。只有当自定义组件对元数据做引用相等判断时，才需要由使用方自行稳定它。

---

<span id="recipes"></span>

## 常见用法

<span id="pass-copy--regenerate--edit-callbacks-to-a-code-block"></span>

### 为代码块传递复制、重新生成、编辑操作回调

把操作按钮放在 `<pre>` 外，并从代码节点读取文本，不要直接把 React children 转成字符串。下例使用 ref，在代码包含嵌套高亮标签时也能取得显示文本：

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

上述方案复制的是屏幕上展示的文本内容。如果语法高亮器或格式化插件改变了视觉展示结构，可以通过组件自身的 props 传递原始代码，或者从对应的 hast 文本节点中读取。元数据仅作为操作动作的传输通道；具体复制代码的哪种数据表现形态由业务组件自行决定。

<span id="resolve-citations-to-ui-state"></span>

### 将自定义引文协议解析为 UI 交互状态

```tsx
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

该模式可与 [URL 清洗](url-sanitization.md) 配合使用：在两道关卡都放行 `cite://` 后，LLM 就可以输出引用标记，由自定义组件在渲染时解析。应用仍需验证最终目标 URL。

<span id="per-message-identity-for-analytics"></span>

### 结合消息标识进行埋点数据统计

```tsx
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

在不改动 Markdown 源码或流水线配置的前提下，可以随时更新回调函数的实现。由于使用元数据的组件能实时获取最新的 Provider 状态，当组件内部包含较多衍生逻辑时，保持回调引用的稳定依然是推荐的最佳实践。

<span id="per-message-thinking-indicator-while-streaming"></span>

### 流式生成期间展示单条消息专属的“思考中”状态

下述示例中的 `Spinner` 属于业务组件，接收一个开始时间戳参数。请将其放置在代码块元素外层，确保复制代码时不会把状态提示文本夹杂进去：

```tsx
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

请注意，`useAIMarkdownState()` 与 `useAIMarkdownMetadata()` 可以完全自由组合使用——虽然它们源自不同的底层 Context，但业务组件可以同时按需调用两者。

---

<span id="typing-the-metadata-generic"></span>

## 为元数据泛型声明类型

调用 `useAIMarkdownMetadata<TMetadata>()` 本质上是一种**调用方断言**，而非自动推导出的安全类型。TypeScript 在编译期无法真正验证上层的 `<AIMarkdown>` Provider 实际注入的 `metadata` 是否确实符合 `TMetadata` 的结构契约。一旦类型断言有误，字段在编译期看似正常，而在运行时读取却会变成 `undefined`。

推荐的最佳工程实践是在统一的模块中集中定义类型规范，并封装项目专属的包装 Hook：

```ts
// my-chat/metadata.ts
import { useAIMarkdownMetadata } from '@ai-markdown/react';

export interface ChatMeta {
  messageId: string;
  onCopyCode: (code: string) => void;
}

export const useChatMeta = () => useAIMarkdownMetadata<ChatMeta>();
```

此时业务组件只需统一引入 `useChatMeta()`——所有的类型断言收敛在单处维护：

```tsx
function MyCodeBlock() {
  const meta = useChatMeta(); // 类型为 ChatMeta | undefined
}
```

这完全对齐了 `@ai-markdown/react-mantine` 官方包内部封装 `useMantineAIMarkdownMetadata` 的设计模式。关于在行为分组中应用该模式的进阶用法，请参阅 [TypeScript 泛型](typescript-generics.md) 与 [通过子包进行功能扩展](extending-via-subpackage.md)。

---

<span id="metadata-vs-render-facing-props-vs-prop-drilling"></span>

## Metadata 与渲染 props 及 prop 逐层透传的选型比对

| 适用场景与数据特征                                                                      | 推荐选型通道                                                                                                                                 |
| :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| 影响 Markdown **核心呈现逻辑**的数据（主题方案、基准字号、流式标记、文档 ID）           | 直接作为 `<AIMarkdown>` 的平铺 props 传入，并通过匹配的专属 Hook 读取（`useAIMarkdownTheme`、`useAIMarkdownState`、`useAIMarkdownDocument`） |
| 自定义组件所需的**应用级业务回调、ID 或业务数据**（极少改变标准 Markdown 的解析与渲染） | 使用元数据通道（通过 `metadata` prop 传入，调用 `useAIMarkdownMetadata` 读取）                                                               |
| 仅传递给某个特定单一直接子组件的一次性私有数据                                          | 直接作为自定义组件自身的常规 props 传递                                                                                                      |
| 已经存在于应用全局 Context 中的系统状态                                                 | 在自定义组件内部直接调用对应的 Context 读取——完全无需绕道 `metadata` 转手                                                                    |

本库绝不**强制绑架**你必须使用 `metadata`。如果你的应用中已经引入了 Redux、Zustand 或项目专属的全局聊天状态 Context，自定义组件可以直接调用它们。`metadata` 的价值在于当你缺乏现成的轻量方案时提供阻力最小的直达通道——并且自动为你提供重渲染隔离的性能保护。

---

<span id="footguns"></span>

## 避坑指南

<span id="forgetting-that-metadata-can-be-undefined"></span>

### 遗漏处理 `metadata` 可能为 `undefined` 的边界情况

```ts
// ⚠️ 没有向 Provider 传入 metadata 时会崩溃。
const meta = useAIMarkdownMetadata<ChatMeta>();
meta.onCopyCode(code);

// ✅ 使用可选链。
meta?.onCopyCode(code);

// ✅ 或者做防御性断言。
if (!meta) throw new Error('ChatMeta is required for this component');
```

正因如此，该 Hook 的返回类型被设计为 `TMetadata | undefined`。使用可选链调用的开销几乎为零；而忽视这一点则可能在调用方遗漏传递该 prop 时引发难以捉摸的运行时崩溃。

<span id="stabilizing-metadata-when-you-dont-need-to"></span>

### 在不需要时稳定元数据

是否稳定元数据引用，应根据订阅组件的开销判断。小型、低频的数据可以直接使用行内对象。记忆化的对象同样有用：字段没有变化时，它不会触发 Context 通知，即使订阅组件没有把 metadata 显式写进依赖数组。

```tsx
// 写在你的消息组件内；把每个响应式字段都放进依赖数组。
const metadata = useMemo(() => ({ onCopy, messageId }), [onCopy, messageId]);
<AIMarkdown content={content} metadata={metadata} />;
```

这不会屏蔽回调或 ID 的真实变化：任一依赖改变都会生成新的 Provider 值。如果回调在父组件每次渲染时重新创建，应按需要在其来源处稳定它。对于高频数据，可以传入稳定的外部 Store，并让组件只订阅所需状态。

<span id="storing-huge-state-trees-in-metadata"></span>

### 避免在 `metadata` 中挂载巨型状态树

库不检查 `metadata` 的内部字段，也不对它做深比较。引用改变时，Context 会通知订阅者；引用不变时不会因该值触发通知。因此：

- 只要 `metadata` 的引用发生改变，所有读取 `metadata` 的组件均会接收到 Context 刷新通知，即便某个具体组件所读取的局部字段并未改变。
- 对于典型的聊天元数据（几个回调、几个 ID），这**完全没有问题**。
- 如果每次都传入新分配的、包含上万条消息的对话记录，所有元数据订阅组件都会观察到这次引用变化，即使它所选取的那条消息并未改变。传入同一个引用可以避免这次通知，但不会提供细粒度订阅。

对于复杂的大型状态，建议让 `metadata` 保持精简（选择器 / ID），将厚重的状态树交由专门的响应式状态库（Zustand、Jotai、Redux 或配合 `useSyncExternalStore` 的私有 Context）接管。

<span id="calling-useaimarkdownmetadata-outside-a-custom-component"></span>

### 在自定义组件外部错误调用 `useAIMarkdownMetadata`

该 Hook 只能在 `<AIMarkdown>` 组件树内部调用。在树外调用（例如一个仅仅渲染在 `<AIMarkdown>` 旁边的兄弟组件）会抛出错误，与其他上下文 Hook 一致，React 和 Vue 都是如此。请把读取逻辑移到树内（作为自定义组件），或直接从原始来源（state、props、Store）读取同一份数据。

<span id="stable-containers-and-live-subscriptions"></span>

## 稳定容器句柄与实时响应式订阅

对于高频变化的数据，可以通过元数据传入**稳定的 Store 对象**，避免每次更新都替换 `metadata`。Store 必须提供订阅机制，组件才能响应其变化。直接修改 `metadata.progress` 不会通知 React，普通 ref 也不是响应式 Store。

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

const NO_SUBSCRIPTION = () => () => {};
const ZERO = () => 0;

function ProgressLabel() {
  const store = useAIMarkdownMetadata<ProgressMeta>()?.progress;
  const progress = useSyncExternalStore(
    store?.subscribe ?? NO_SUBSCRIPTION,
    store?.getSnapshot ?? ZERO,
    store?.getServerSnapshot ?? ZERO
  );
  return <span>{progress}%</span>;
}
```

Store 方法的引用应保持稳定，相关字段未变时，快照也应保持相等。SSR 需要提供与客户端首次水合值一致的服务端快照。元数据负责传递稳定的 Store，具体更新由 Store 订阅处理。

<span id="provider-boundaries-and-safe-application-data"></span>

## Provider 作用域边界与应用级安全数据流

元数据属于最近的 Markdown 实例的 Provider。位于该组件树之外的兄弟组件不会仅因 `documentId` 相同就能读取它。跨 chunk 协调共享的是引用数据，不会在 chunk 之间合并元数据。请显式地为每个 chunk 提供各自的消息数据，或共享同一个 Store 句柄。

如果自定义引文组件将 `cite://42` 转换为从元数据中读取的真实跳转 URL，该转换操作发生在 Markdown 内置的 URL 清洗链路之后。因此，应用程序必须针对引文 Store 中取出的真实目标 URL 执行严格的链接安全校验。在 Markdown 安全关卡中放行自定义引文协议，仅代表该协议标记能够合法流经 Markdown 语法树；它绝不担保后续从外部应用状态中读取出来的任意数据是天然安全的。

测试时可保持 `content` 不变并替换回调、尝试不传 `metadata`，以及同时挂载两个使用不同 ID 和回调的实例，检查组件是否读取最新回调、正确处理空值并保持实例隔离。实现与测试见 [`context.tsx`](../../../../packages/react/src/context.tsx)、[`context.test.tsx`](../../../../packages/react/src/context.test.tsx) 和 [`contextsV2.test.tsx`](../../../../packages/react/src/contextsV2.test.tsx)。
