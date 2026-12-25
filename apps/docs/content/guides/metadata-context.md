# Metadata

Give the custom components inside an answer the data of their message, such as its ID, its source or a callback. Pass it as `metadata`. The library passes it on unchanged and does not read it.

<span id="metadata-vs-render-facing-props-vs-prop-drilling"></span>
<span id="what-belongs-in-metadata"></span>

## Suitable data

| Data                                                             | Where to put it                                                                                                                                                                     |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A message ID, a source or a callback that custom components need | `metadata`                                                                                                                                                                          |
| Theme, font size, streaming state or document ID                 | Props of the Markdown component. Custom components read them with the [React hooks](api/react-hooks.md#choose-a-hook) or [Vue composables](../reference/vue.md#context-composables) |
| State that already lives in a store of your application          | Read that store in the custom component                                                                                                                                             |
| A value that changes on every token                              | A [live value](#frequently-changing-values) inside `metadata`                                                                                                                       |

<span id="forgetting-that-metadata-can-be-undefined"></span>
<span id="pass-metadata-and-read-it"></span>

## Pass and read metadata

This component shows the source of an answer below every quote:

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

Define the component map once and let the data come in through `metadata`. If you build the map from message data instead, its elements are created anew whenever that data changes.

Without a `metadata` prop, the value is `undefined`, so check for it.

<span id="scope-one-answer-one-value"></span>
<span id="provider-boundaries-and-safe-application-data"></span>
<span id="calling-useaimarkdownmetadata-outside-a-custom-component"></span>

## Scope

A custom component reads the metadata of the nearest Markdown component above it. Two answers on one page therefore keep their own values:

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

To check this, render two messages with the text `> Rain today` and the sources "Weather station" and "Radar". Each button reports the ID of its own message. Then change only the second source. Its label changes, and everything else stays as it is.

- A component next to the Markdown component cannot read the value. The call throws there. Use your own state instead.
- [Sections of one answer](documents-and-references.md) share references, not metadata. Pass it to every section.
- A Markdown component inside a custom component has a scope of its own.

<span id="why-a-separate-context"></span>
<span id="stabilizing-metadata-when-you-dont-need-to"></span>
<span id="what-a-change-updates"></span>

## Update behavior

A new `metadata` object updates every component that reads it. The Markdown is not parsed again, and finished blocks stay as they are. In React, keep the object stable with `useMemo` if the readers are expensive or the parent renders often.

<span id="stable-containers-and-live-subscriptions"></span>
<span id="storing-huge-state-trees-in-metadata"></span>

## Frequently changing values

For a value that changes many times a second, keep the `metadata` object the same and put something in it that components can follow. Only those components then update:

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

Pass `metadata={{ progress: store }}` with a stable object, and call `store.set(40)` as work proceeds. The label shows `40%`. Changing a field in place without a subscription updates nothing, because React is not told about it.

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

Create the object in the script, `const metadata = { progress }`, where `progress` is a `ref`, and pass `:metadata="metadata"`. Set `progress.value = 40` as work proceeds, and the label shows `40%`. Don't write `{ progress }` in the template: Vue would pass the current number instead of the ref.

<!-- /framework-tabs -->

The same approach suits large state. Pass an ID and select the message from your store instead of passing a whole transcript.

<span id="typing-the-metadata-generic"></span>
<span id="add-types"></span>

## Types

The type you give to `useAIMarkdownMetadata` states what you expect. It is not checked against the component above, so keep the type and the call in one file:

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

Write `<AIMarkdown<AnswerMeta> … />` to have missing fields reported where you pass the data. See [React types](typescript-generics.md).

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
<span id="pass-copy--regenerate--edit-callbacks-to-a-code-block"></span>
<span id="resolve-citations-to-ui-state"></span>
<span id="per-message-identity-for-analytics"></span>
<span id="per-message-thinking-indicator-while-streaming"></span>

## Example: resolve citations

The model writes `[1](cite://42)`, and the component looks up the real address:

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

Allow `cite:` in [both URL checks](url-sanitization.md#allowing-a-custom-scheme) first; otherwise the address never reaches this component. Those checks have already run when you insert the real address, so validate it yourself.

The same pattern serves other actions: call `metadata.onRegenerate()` from a button in your own [code block](custom-components.md#custom-code-block), or report a clicked link with the message ID.
