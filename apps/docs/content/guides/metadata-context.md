# Metadata

`metadata` passes application data, such as a message ID or a callback, to the [custom components](custom-components.md) inside the content.

- **Any object** - passed on unchanged and never read by the library.
- **One value for each component** - messages on the same page do not share it.
- **No new parsing** - changing `metadata` updates the components and Vue slots that read it.

<span id="forgetting-that-metadata-can-be-undefined"></span>
<span id="pass-copy--regenerate--edit-callbacks-to-a-code-block"></span>
<span id="per-message-identity-for-analytics"></span>
<span id="pass-metadata-and-read-it"></span>

## Usage

This component shows the source of a message below every quote:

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

Use the React example with `MantineAIMarkdown` in place of `AIMarkdown`. The hook still comes from `@ai-markdown/react`.

<!-- /framework-tabs -->

- Without `metadata`, the value is `undefined`.
- Define the component map once. Do not build it from message data, or its elements are created again on every change.

### Vue slots

A [slot](custom-components.md#vue-slots) receives `metadata` directly, without a composable:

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

<span id="metadata-vs-render-facing-props-vs-prop-drilling"></span>
<span id="per-message-thinking-indicator-while-streaming"></span>
<span id="what-belongs-in-metadata"></span>

## Suitable data

| Data                                           | Where to put it                                                                                                                                          |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Message ID, source, callbacks                  | `metadata`                                                                                                                                               |
| Theme, font size, streaming state, document ID | Props of the Markdown component, read with [React hooks](api/react-hooks.md#choose-a-hook) or [Vue composables](../reference/vue.md#context-composables) |
| State in an application store                  | The store itself, read in the custom component                                                                                                           |
| A value that changes on every token            | A [store or ref](#frequently-changing-values) inside `metadata`                                                                                          |
| A whole transcript                             | Your store. Pass only an ID                                                                                                                              |

For a status indicator, [read the streaming state and metadata together](custom-components.md#pass-data).

<span id="scope-one-answer-one-value"></span>
<span id="provider-boundaries-and-safe-application-data"></span>
<span id="calling-useaimarkdownmetadata-outside-a-custom-component"></span>

## Scope

A custom component reads the metadata of the nearest Markdown component above it:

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

- Outside a Markdown component, the hook or composable throws.
- [Sections of one document](documents-and-references.md) do not share metadata. Pass it to each section.
- A Markdown component inside a custom component has its own scope.

<span id="why-a-separate-context"></span>
<span id="stabilizing-metadata-when-you-dont-need-to"></span>
<span id="what-a-change-updates"></span>

## Update behavior

Passing a new object updates every component that reads `metadata` without parsing the content again. If a Vue slot reads `metadata`, the [blocks that use the slot](../reference/vue.md#finished-blocks) also render again. When the parent renders often, reuse the object until its data changes.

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

<span id="stable-containers-and-live-subscriptions"></span>
<span id="storing-huge-state-trees-in-metadata"></span>

## Frequently changing values

Keep the `metadata` object stable. Use a store with a subscription in React or a ref in Vue to update the progress label.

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

<span id="typing-the-metadata-generic"></span>
<span id="add-types"></span>

## Types

The type argument is not checked against the component above. Keep the type and the call in one file:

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

Write `<AIMarkdown<AnswerMeta> … />` to check the object where it is passed. See [React types](typescript-generics.md).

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

<span id="footguns"></span>
<span id="recipes"></span>
<span id="resolve-citations-to-ui-state"></span>

## Example: resolve citations

The content contains `[1](cite://42)`. The component looks up citation `42` in the metadata and links to its URL:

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

- `cite:` is not an allowed protocol, so `sanitizeSchema` and `urlTransform` both have to accept it. See [Custom protocols](url-sanitization.md#allowing-a-custom-scheme).
- An unknown number is shown as plain text.
- Pass on all attributes. Footnotes use the same `a` component.
- Validate the citation URLs in your own data. The checks have already run.
