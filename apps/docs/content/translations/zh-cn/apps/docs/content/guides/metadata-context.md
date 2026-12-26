# 元数据

`metadata` 把消息 ID、回调等应用数据交给内容中的[自定义组件](custom-components.md)。

- **任意对象**：原样传递，库不会读取其中的内容。
- **各组件独立**：同一页面上的消息互不共享。
- **不会重新解析**：更换 `metadata` 时，读取它的组件和 Vue 插槽会更新。

<span id="usage"></span>
<span id="forgetting-that-metadata-can-be-undefined"></span>
<span id="pass-copy--regenerate--edit-callbacks-to-a-code-block"></span>
<span id="per-message-identity-for-analytics"></span>
<span id="为代码块传递复制重新生成编辑操作回调"></span>
<span id="结合消息标识进行埋点数据统计"></span>
<span id="pass-metadata-and-read-it"></span>
<span id="footguns"></span>
<span id="calling-useaimarkdownmetadata-outside-a-custom-component"></span>
<span id="recipes"></span>
<span id="避坑指南"></span>
<span id="遗漏处理-metadata-可能为-undefined-的边界情况"></span>
<span id="在自定义组件外部错误调用-useaimarkdownmetadata"></span>
<span id="常见用法"></span>
<span id="传入并读取元数据"></span>

## 用法

下面的组件在每个引用块下方显示消息来源：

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

- 没有传入 `metadata` 时，值为 `undefined`。
- 组件映射表只定义一次。不要用消息数据构建它，否则每次变化都会重新创建元素。

<span id="vue-slots"></span>

### Vue 插槽

[插槽](custom-components.md#vue-slots)直接收到 `metadata`，不需要组合式函数：

```vue
<script setup lang="ts">
import type { FunctionalComponent, VNodeChild } from 'vue';
import AIMarkdown from '@ai-markdown/vue';

defineProps<{ text: string; messageId: string }>();
const Children: FunctionalComponent<{ nodes: VNodeChild[] }> = (props) => props.nodes;
Children.props = ['nodes'];
</script>

<template>
  <AIMarkdown :content="text" :metadata="{ messageId }">
    <template #blockquote="{ properties, children, metadata }">
      <blockquote v-bind="properties" :data-message="metadata?.messageId"><Children :nodes="children" /></blockquote>
    </template>
  </AIMarkdown>
</template>
```

<span id="suitable-data"></span>
<span id="metadata-vs-render-facing-props-vs-prop-drilling"></span>
<span id="per-message-thinking-indicator-while-streaming"></span>
<span id="流式生成期间展示单条消息专属的思考中状态"></span>
<span id="what-belongs-in-metadata"></span>
<span id="什么信息适合放进元数据"></span>
<span id="metadata-与渲染-props-及-prop-逐层透传的选型比对"></span>

## 适用的数据

| 数据                          | 存放位置                                                                                                                                  |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 消息 ID、来源、回调           | `metadata`                                                                                                                                |
| 主题、字号、流式状态、文档 ID | Markdown 组件的 props，用 [React Hook](api/react-hooks.md#choose-a-hook) 或 [Vue 组合式函数](../reference/vue.md#context-composables)读取 |
| 应用 Store 中的状态           | Store 本身，在自定义组件中读取                                                                                                            |
| 随每个 token 变化的值         | `metadata` 中的 [Store 或 ref](#frequently-changing-values)                                                                               |
| 完整的对话记录                | 应用的 Store，只传入 ID                                                                                                                   |

显示消息状态时，可以[一起读取流式状态和元数据](custom-components.md#pass-data)。

<span id="scope"></span>
<span id="scope-one-answer-one-value"></span>
<span id="provider-boundaries-and-safe-application-data"></span>
<span id="作用域每条回答各用各的值"></span>
<span id="provider-作用域边界与应用级安全数据流"></span>

## 作用域

自定义组件读取上层最近的 Markdown 组件的元数据：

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

- 在 Markdown 组件之外调用 Hook 或组合式函数会抛出错误。
- [同一文档的各分段](documents-and-references.md)不共享元数据，需要分别传入。
- 自定义组件中嵌套的 Markdown 组件有自己的作用域。

<span id="update-behavior"></span>
<span id="why-a-separate-context"></span>
<span id="stabilizing-metadata-when-you-dont-need-to"></span>
<span id="what-a-change-updates"></span>
<span id="为什么采用独立的-context"></span>
<span id="在不需要时稳定元数据"></span>
<span id="元数据变化会更新什么"></span>

## 更新行为

传入新对象时，读取 `metadata` 的组件会更新，内容不会重新解析。如果 Vue 插槽读取了 `metadata`，[使用该插槽的块](../reference/vue.md#finished-blocks)也会重新渲染。父组件频繁渲染时，数据不变就复用同一个对象。

<!-- framework-tabs -->

**React**

```tsx
const metadata = useMemo(() => ({ messageId, sourceName, onOpenSource }), [messageId, sourceName, onOpenSource]);
```

**Vue**

```ts
const metadata = computed(() => ({ messageId: props.messageId, sourceName: props.sourceName, onOpenSource }));
```

<!-- /framework-tabs -->

<span id="frequently-changing-values"></span>
<span id="stable-containers-and-live-subscriptions"></span>
<span id="storing-huge-state-trees-in-metadata"></span>
<span id="稳定容器句柄与实时响应式订阅"></span>
<span id="稳定的-store-与实时订阅"></span>
<span id="避免在-metadata-中挂载巨型状态树"></span>

## 高频更新的值

复用同一个 `metadata` 对象。React 通过订阅 Store 更新进度，Vue 用 ref 更新进度。

<!-- framework-tabs -->

**React**

```tsx
import { useState, useSyncExternalStore } from 'react';
import AIMarkdown, { useAIMarkdownMetadata } from '@ai-markdown/react';

interface ProgressMeta {
  progress: ReturnType<typeof createProgressStore>;
}

function createProgressStore() {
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

function ProgressLabel() {
  const store = useAIMarkdownMetadata<ProgressMeta>()?.progress;
  const progress = useSyncExternalStore(
    store?.subscribe ?? NO_SUBSCRIPTION,
    store?.getSnapshot ?? ZERO,
    store?.getServerSnapshot ?? ZERO
  );
  return <span>{progress}%</span>;
}

const components = { strong: ProgressLabel };

export function ProgressExample() {
  const [metadata] = useState(() => ({ progress: createProgressStore() }));
  return (
    <>
      <AIMarkdown content="**Loading**" metadata={metadata} customComponents={components} />
      <button type="button" onClick={() => metadata.progress.set(40)}>
        Continue
      </button>
    </>
  );
}
```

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

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import ProgressLabel from './ProgressLabel.vue';

const progress = ref(0);
// Create the object here. In the template, `{ progress }` would pass the number instead of the ref.
const metadata = { progress };
const components = { strong: ProgressLabel };
</script>

<template>
  <AIMarkdown content="**Loading**" :metadata="metadata" :custom-components="components" />
  <button type="button" @click="progress = 40">Continue</button>
</template>
```

<!-- /framework-tabs -->

<span id="types"></span>
<span id="typing-the-metadata-generic"></span>
<span id="add-types"></span>
<span id="为元数据泛型声明类型"></span>
<span id="补上类型"></span>

## 类型

类型参数不会与上层组件核对。请把类型和调用放在同一个文件中：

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

在传入的位置写 `<AIMarkdown<AnswerMeta> … />`，可以检查对象的类型。参见 [React 类型](typescript-generics.md)。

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
<span id="resolve-citations-to-ui-state"></span>
<span id="将自定义引文协议解析为-ui-交互状态"></span>

## 示例：解析引文

内容中包含 `[1](cite://42)`。组件在元数据中查找编号 `42`，并链接到对应的 URL：

<!-- framework-tabs -->

**React**

```tsx
import { useMemo } from 'react';
import AIMarkdown, {
  defaultUrlTransform,
  extendSanitizeSchema,
  useAIMarkdownMetadata,
  type AIMarkdownCustomComponents,
  type UrlTransform,
} from '@ai-markdown/react';

type Citations = Map<string, { title: string; url: string }>;

const CitedLink: NonNullable<AIMarkdownCustomComponents['a']> = ({ node, href, children, ...props }) => {
  const citations = useAIMarkdownMetadata<{ citations: Citations }>()?.citations;
  if (!href?.startsWith('cite://')) {
    return (
      <a {...props} href={href}>
        {children}
      </a>
    );
  }
  const citation = citations?.get(href.slice('cite://'.length));
  if (!citation) return <span>{children}</span>;
  return (
    <a {...props} href={citation.url} title={citation.title}>
      {children}
    </a>
  );
};

const components = { a: CitedLink } satisfies AIMarkdownCustomComponents;
const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('cite');
});
const urlTransform: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('cite://') ? url : defaultUrlTransform(url, key, node);

export function CitedAnswer({ text, citations }: { text: string; citations: Citations }) {
  const metadata = useMemo(() => ({ citations }), [citations]);
  return (
    <AIMarkdown
      content={text}
      metadata={metadata}
      customComponents={components}
      sanitizeSchema={schema}
      urlTransform={urlTransform}
    />
  );
}
```

**Vue**

```vue
<!-- CitedLink.vue -->
<script setup lang="ts">
import { computed } from 'vue';
import { useAIMarkdownMetadata } from '@ai-markdown/vue';
import type { Citations } from './citations';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ href?: string }>();
const meta = useAIMarkdownMetadata<{ citations: Citations }>();
const isCitation = computed(() => props.href?.startsWith('cite://') ?? false);
const citation = computed(() =>
  isCitation.value ? meta.value?.citations.get(props.href!.slice('cite://'.length)) : undefined
);
</script>

<template>
  <a v-if="!isCitation" v-bind="$attrs" :href="href"><slot /></a>
  <a v-else-if="citation" v-bind="$attrs" :href="citation.url" :title="citation.title"><slot /></a>
  <span v-else><slot /></span>
</template>
```

```ts
// citations.ts
import { defaultUrlTransform, extendSanitizeSchema, type SanitizeSchema, type UrlTransform } from '@ai-markdown/vue';

export type Citations = Map<string, { title: string; url: string }>;

export const schema: SanitizeSchema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('cite');
});
export const urlTransform: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('cite://') ? url : defaultUrlTransform(url, key, node);
```

```vue
<!-- CitedAnswer.vue -->
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import CitedLink from './CitedLink.vue';
import { schema, urlTransform, type Citations } from './citations';

defineProps<{ text: string; citations: Citations }>();
const components = { a: CitedLink };
</script>

<template>
  <AIMarkdown
    :content="text"
    :metadata="{ citations }"
    :custom-components="components"
    :sanitize-schema="schema"
    :url-transform="urlTransform"
  />
</template>
```

<!-- /framework-tabs -->

- `cite:` 不是默认允许的协议，`sanitizeSchema` 和 `urlTransform` 都要放行。参见[自定义协议](url-sanitization.md#allowing-a-custom-scheme)。
- 找不到的编号显示为普通文字。
- 要传递全部属性，脚注也使用同一个 `a` 组件。
- 引文的 URL 来自你的数据，需要自行验证。此时检查已经执行完毕。
