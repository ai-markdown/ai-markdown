# React metadata

Give the custom components inside a Markdown answer the data of their message, such as its id, its source or a callback. Vue passes the same prop to [slots and mapped components](../reference/vue.md#component-props).

## What belongs in metadata

<span id="metadata-vs-render-facing-props-vs-prop-drilling"></span>

| Data                                                               | Where to put it                                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| A message id, a source or a callback that custom components need   | `metadata`, read with `useAIMarkdownMetadata()`                                                  |
| Theme, font size, streaming state or document id                   | Props of `<AIMarkdown>`, read with the [matching hook](api/react-hooks.md#choose-a-hook)         |
| State that already lives in a store or context of your application | Read that store or context directly in the custom component                                      |
| A value that changes on every token                                | [A stable store](#stable-containers-and-live-subscriptions), passed through metadata if you like |
| Something only one component you render yourself needs             | A normal prop                                                                                    |

The library passes `metadata` through as it is. It does not copy, compare or read it.

## Pass metadata and read it

This component shows the source of an answer below every quote:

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

Define `COMPONENTS` once at module scope and let the data come in through `metadata`. If you build the component map from message data instead, its elements remount whenever that data changes.

The hook returns `undefined` when no metadata was passed, so check for it.

## Scope: one answer, one value

<span id="provider-boundaries-and-safe-application-data"></span>

A custom component reads the metadata of the nearest `<AIMarkdown>` above it. Two answers on the same page therefore keep their own values. `Answer` and `AnswerMeta` come from the previous example:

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

To check this, render two messages with the text `> Rain today` and the sources "Weather station" and "Radar", and keep `onOpenSource` stable. Each button reports the id of its own message. Then change only the second source: its label changes, while the text of both answers and the first label stay as they are.

The scope ends at the component tree:

- A component next to `<AIMarkdown>` cannot read the value. The hook throws there. Read the data from your own state instead.
- Chunks that share a `documentId` share references and footnotes, not metadata. Pass it to every chunk.
- An `<AIMarkdown>` inside a custom component has a scope of its own. Without a `metadata` prop, components in it read `undefined`, not the outer value.

## What a change updates

<span id="why-a-separate-context"></span>

A new `metadata` object renders every component that calls `useAIMarkdownMetadata()`, even if the field it uses is the same. The Markdown is not parsed again and cached blocks stay valid, because metadata has a context of its own. The typography wrapper may render once more, which is cheap.

<span id="stabilizing-metadata-when-you-dont-need-to"></span>

An inline object is fine for a few light components. If the readers are expensive or the parent renders often, use `useMemo` as above. That helps only when the callbacks inside are stable too. The library leaves this to you because comparing an arbitrary object on every render could cost more than it saves.

## Stable containers and live subscriptions

For a value that changes many times a second, keep the `metadata` object the same and put a store in it. Components subscribe to the store, and only they render when it changes:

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

Pass `metadata={{ progress: store }}` with a stable object, and call `store.set(40)` as work proceeds. The label shows `40%`, and other metadata readers are not notified.

| What you do                                      | Does a reader update?                     |
| ------------------------------------------------ | ----------------------------------------- |
| Pass a new `metadata` object                     | Yes, every reader                         |
| Call `store.set()` on a store with subscriptions | Yes, the components that subscribed to it |
| Change `metadata.progress` or a ref in place     | No; React is not told about the change    |

`getSnapshot` must return the same value until something changes. With server rendering, `getServerSnapshot` must match the first client value.

<span id="storing-huge-state-trees-in-metadata"></span>

The same approach suits large state. Do not pass a whole transcript as metadata; pass an id and select the message from your store.

## Add types

<span id="typing-the-metadata-generic"></span>

`useAIMarkdownMetadata<AnswerMeta>()` states what you expect; TypeScript cannot check it against the `<AIMarkdown>` above. Put the type and the hook in one file so that every component makes the same assumption:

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

On the passing side, write `<AIMarkdown<AnswerMeta> … />` to have missing fields reported. [React TypeScript types](typescript-generics.md) shows a call that compiles, one that does not, and generic wrappers.

<span id="footguns"></span>
<span id="forgetting-that-metadata-can-be-undefined"></span>
<span id="calling-useaimarkdownmetadata-outside-a-custom-component"></span>

## Recipes

### Pass copy / regenerate / edit callbacks to a code block

Register this component as `pre`. The buttons stay outside `<pre>`, so they are not part of the copied text:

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

This copies the text on screen. If a highlighter or formatter changes that text, read the source from `node` instead, as in the [complete copy button](custom-components.md#custom-code-block-with-copy-button-react-no-mantine). It also handles clipboard errors.

### Resolve citations to UI state

The model writes `[1](cite://42)`, and the component looks up the real destination:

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

Allow `cite:` in [both URL checks](url-sanitization.md#allowing-a-custom-scheme) first; otherwise `href` never reaches this component. Those checks have already run by the time you insert `c.url`, so validate that address yourself.

### Per-message identity for analytics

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

### Per-message "thinking" indicator while streaming

A component can combine several hooks. `Spinner` is a component of your application:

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

Source: [`context.tsx`](../../../../packages/react/src/context.tsx), with tests in [`context.test.tsx`](../../../../packages/react/src/context.test.tsx) and [`contextsV2.test.tsx`](../../../../packages/react/src/contextsV2.test.tsx).
