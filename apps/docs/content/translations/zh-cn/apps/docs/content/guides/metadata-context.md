# 元数据

把消息 ID、来源或回调等数据交给回答内部的自定义组件。数据通过 `metadata` 传入，库原样传递，不读取其中的内容。

<span id="what-belongs-in-metadata"></span>
<span id="metadata-vs-render-facing-props-vs-prop-drilling"></span>
<span id="什么信息适合放进元数据"></span>
<span id="metadata-与渲染-props-及-prop-逐层透传的选型比对"></span>
<span id="suitable-data"></span>

## 适用的数据

| 数据                                | 放在哪里                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 自定义组件需要的消息 ID、来源或回调 | `metadata`                                                                                                                                          |
| 主题、字号、流式状态或文档 ID       | Markdown 组件的 props。自定义组件用 [React Hook](api/react-hooks.md#choose-a-hook) 或 [Vue 组合式函数](../reference/vue.md#context-composables)读取 |
| 应用的 Store 中已有的状态           | 在自定义组件中直接读取该 Store                                                                                                                      |
| 随每个 token 变化的值               | 在 `metadata` 中放入[可以跟踪的值](#frequently-changing-values)                                                                                     |

<span id="pass-metadata-and-read-it"></span>
<span id="forgetting-that-metadata-can-be-undefined"></span>
<span id="footguns"></span>
<span id="calling-useaimarkdownmetadata-outside-a-custom-component"></span>
<span id="recipes"></span>
<span id="避坑指南"></span>
<span id="遗漏处理-metadata-可能为-undefined-的边界情况"></span>
<span id="在自定义组件外部错误调用-useaimarkdownmetadata"></span>
<span id="常见用法"></span>
<span id="pass-and-read-metadata"></span>
<span id="传入并读取元数据"></span>

## 传入与读取

下面的组件会在每个引用块下方显示回答的来源：

<!-- framework-tabs -->

**React**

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

**Vue**

```vue
<!-- SourceQuote.vue -->
<script setup lang="ts">
import { useAIMarkdownMetadata } from '@ai-markdown/vue';
import type { AnswerMeta } from './answer-meta';

const meta = useAIMarkdownMetadata<AnswerMeta>();
</script>

<template>
  <blockquote>
    <slot />
    <button v-if="meta" type="button" @click="meta.onOpenSource(meta.messageId)">Source: {{ meta.sourceName }}</button>
  </blockquote>
</template>
```

```ts
// answer-meta.ts
export interface AnswerMeta {
  messageId: string;
  sourceName: string;
  onOpenSource: (messageId: string) => void;
}
```

```vue
<!-- Answer.vue -->
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import SourceQuote from './SourceQuote.vue';
import type { AnswerMeta } from './answer-meta';

defineProps<{ text: string; metadata: AnswerMeta }>();
const components = { blockquote: SourceQuote };
</script>

<template>
  <AIMarkdown :content="text" :metadata="metadata" :custom-components="components" />
</template>
```

**React + Mantine**

使用 React 的示例，把 `AIMarkdown` 换成 `MantineAIMarkdown`。Hook 仍从 `@ai-markdown/react` 导入。

<!-- /framework-tabs -->

组件映射表只定义一次，数据通过 `metadata` 传入。如果用消息数据来构建映射表，数据一变，对应元素就会重新创建。

没有传入 `metadata` 时，读到的是 `undefined`，因此要先判断。

<span id="scope-one-answer-one-value"></span>
<span id="provider-boundaries-and-safe-application-data"></span>
<span id="作用域每条回答各用各的值"></span>
<span id="provider-作用域边界与应用级安全数据流"></span>
<span id="scope"></span>

## 作用域

自定义组件读取的是上层最近的 Markdown 组件的元数据，因此同一页上的两条回答互不影响：

<!-- framework-tabs -->

**React**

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

**Vue**

```vue
<script setup lang="ts">
import Answer from './Answer.vue';

defineProps<{ messages: { id: string; text: string; sourceName: string }[] }>();
const emit = defineEmits<{ openSource: [id: string] }>();
const openSource = (id: string) => emit('openSource', id);
</script>

<template>
  <Answer
    v-for="message in messages"
    :key="message.id"
    :text="message.text"
    :metadata="{ messageId: message.id, sourceName: message.sourceName, onOpenSource: openSource }"
  />
</template>
```

<!-- /framework-tabs -->

可以这样检查：渲染两条正文为 `> Rain today` 的消息，来源分别是 “Weather station” 和 “Radar”。每个按钮都应报告自己那条消息的 ID。然后只修改第二条的来源，只有它的标签会改变。

- 与 Markdown 组件并列的组件读不到这个值，在那里调用会抛出错误。请使用自己的状态。
- [同一条回答的各个分段](documents-and-references.md)共享引用，但不共享元数据。请给每个分段都传入。
- 自定义组件中再渲染的 Markdown 组件有自己的作用域。

<span id="what-a-change-updates"></span>
<span id="why-a-separate-context"></span>
<span id="stabilizing-metadata-when-you-dont-need-to"></span>
<span id="为什么采用独立的-context"></span>
<span id="在不需要时稳定元数据"></span>
<span id="update-behavior"></span>
<span id="元数据变化会更新什么"></span>

## 更新行为

传入新的 `metadata` 对象时，所有读取它的组件都会更新。Markdown 不会重新解析，已完成的块保持不变。在 React 中，如果读取者开销较大或父组件经常渲染，请用 `useMemo` 让对象保持稳定。

<span id="stable-containers-and-live-subscriptions"></span>
<span id="storing-huge-state-trees-in-metadata"></span>
<span id="稳定容器句柄与实时响应式订阅"></span>
<span id="稳定的-store-与实时订阅"></span>
<span id="避免在-metadata-中挂载巨型状态树"></span>
<span id="frequently-changing-values"></span>

## 高频更新的值

如果一个值每秒变化很多次，请保持 `metadata` 对象不变，并在其中放入组件可以跟踪的内容，这样只有相关组件会更新：

<!-- framework-tabs -->

**React**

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

// Create one per message and keep it for the lifetime of that message.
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

用稳定的对象传入 `metadata={{ progress: store }}`，工作推进时调用 `store.set(40)`，标签会显示 `40%`。没有订阅而直接修改字段不会有任何更新，因为 React 不知道发生了变化。

**Vue**

```vue
<!-- ProgressLabel.vue -->
<script setup lang="ts">
import type { Ref } from 'vue';
import { useAIMarkdownMetadata } from '@ai-markdown/vue';

const meta = useAIMarkdownMetadata<{ progress: Ref<number> }>();
</script>

<template>
  <span>{{ meta?.progress.value ?? 0 }}%</span>
</template>
```

在脚本中创建对象 `const metadata = { progress }`，其中 `progress` 是一个 `ref`，再传入 `:metadata="metadata"`。工作推进时设置 `progress.value = 40`，标签会显示 `40%`。不要在模板里直接写 `{ progress }`，那样 Vue 传入的是当前数值，而不是 ref。

<!-- /framework-tabs -->

大型状态也适合这样处理。只传 ID，再从 Store 中选取对应消息，不要传入整个对话记录。

<span id="add-types"></span>
<span id="typing-the-metadata-generic"></span>
<span id="为元数据泛型声明类型"></span>
<span id="types"></span>
<span id="补上类型"></span>

## 类型

写在 `useAIMarkdownMetadata` 上的类型只是你的预期，不会与上层组件核对。请把类型和调用放在同一个文件里：

<!-- framework-tabs -->

**React**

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

在传入数据的地方写 `<AIMarkdown<AnswerMeta> … />`，缺少字段时就会报错。参见 [React 类型](typescript-generics.md)。

**Vue**

```ts
// my-chat/metadata.ts
import { useAIMarkdownMetadata } from '@ai-markdown/vue';

export interface AnswerMeta {
  messageId: string;
  sourceName: string;
  onOpenSource: (messageId: string) => void;
}

export const useAnswerMeta = () => useAIMarkdownMetadata<AnswerMeta>();
```

<!-- /framework-tabs -->

<span id="example-resolve-citations"></span>
<span id="pass-copy--regenerate--edit-callbacks-to-a-code-block"></span>
<span id="resolve-citations-to-ui-state"></span>
<span id="per-message-identity-for-analytics"></span>
<span id="per-message-thinking-indicator-while-streaming"></span>
<span id="为代码块传递复制重新生成编辑操作回调"></span>
<span id="将自定义引文协议解析为-ui-交互状态"></span>
<span id="结合消息标识进行埋点数据统计"></span>
<span id="流式生成期间展示单条消息专属的思考中状态"></span>

## 示例：解析引文

模型输出 `[1](cite://42)`，由组件查找真实地址：

<!-- framework-tabs -->

**React**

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

**Vue**

```vue
<!-- CitedLink.vue, registered as { a: CitedLink } -->
<script setup lang="ts">
import { computed } from 'vue';
import { useAIMarkdownMetadata } from '@ai-markdown/vue';

const props = defineProps<{ href?: string }>();
const meta = useAIMarkdownMetadata<{ citations: Map<string, { title: string; url: string }> }>();
const citation = computed(() =>
  props.href?.startsWith('cite://') ? meta.value?.citations.get(props.href.slice('cite://'.length)) : undefined
);
</script>

<template>
  <a :href="citation?.url ?? href" :title="citation?.title"><slot /></a>
</template>
```

<!-- /framework-tabs -->

请先在[两道 URL 检查](url-sanitization.md#allowing-a-custom-scheme)中放行 `cite:`，否则地址到不了这个组件。填入真实地址时，这些检查已经执行完毕，因此你需要自行验证。

其他操作也可以这样做：在自己的[代码块](custom-components.md#custom-code-block)按钮里调用 `metadata.onRegenerate()`，或者在点击链接时连同消息 ID 一起上报。
