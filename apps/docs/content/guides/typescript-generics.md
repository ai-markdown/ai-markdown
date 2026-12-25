# React TypeScript types

`AIMarkdown` has one type parameter, `TMetadata`: the type of the `metadata` prop. `AIMarkdownSmoothStream` has the same one. All other props have fixed types. For Vue, see its [context and types](../reference/vue.md).

```ts
function AIMarkdown<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(
  props: AIMarkdownProps<TMetadata>
): ReactElement;
```

<span id="derive-metadata-from-a-message-type"></span>

## Metadata types

<span id="extending-metadata"></span>

Start from the message type that your application already has, and pick the fields that custom components need:

```tsx
import AIMarkdown, { useAIMarkdownMetadata } from '@ai-markdown/react';

interface Message {
  id: string;
  text: string;
  sourceName: string;
}

// Reuse the field types of the message, then add the callback.
type AnswerMeta = Pick<Message, 'id' | 'sourceName'> & {
  onOpenSource: (id: string) => void;
};

export const useAnswerMeta = () => useAIMarkdownMetadata<AnswerMeta>();

export function Answer({ message, onOpenSource }: { message: Message; onOpenSource: (id: string) => void }) {
  // Compiles: every field of AnswerMeta is present.
  return (
    <AIMarkdown<AnswerMeta>
      content={message.text}
      metadata={{ id: message.id, sourceName: message.sourceName, onOpenSource }}
    />
  );
}

export function BrokenAnswer({ message }: { message: Message }) {
  return (
    <AIMarkdown<AnswerMeta>
      content={message.text}
      // @ts-expect-error onOpenSource is missing.
      metadata={{ id: message.id, sourceName: message.sourceName }}
    />
  );
}
```

Write `<AIMarkdown<AnswerMeta>` with the type argument. Without it, TypeScript infers the type from the object you pass, so a missing field is not reported.

Use a plain `type` or `interface` for your metadata. Do not extend `AIMarkdownMetadata`: it is a `Record<string, any>`, so a misspelled field would then compile as `any`.

<span id="read-it-through-one-hook"></span>

## Typed hook

<span id="the-assertion-problem-and-where-it-lives-now"></span>
<span id="asserting-a-wider-tmetadata-than-the-provider-supplies"></span>

```tsx
function SourceLabel() {
  const meta = useAnswerMeta(); // AnswerMeta | undefined
  if (!meta) return null;
  return <cite>{meta.sourceName}</cite>; // sourceName is a string here
}
```

The type argument of `useAIMarkdownMetadata` is an assertion. TypeScript cannot see which `<AIMarkdown>` a component ends up in, so reading `onOpenSource` still compiles when the renderer left it out, and the value is `undefined` at runtime. Export one hook, `useAnswerMeta` above, next to the component that passes the data. A mismatch is then easy to find.

Handle `undefined` even so: the renderer may have received no metadata. See [Message data](metadata-context.md) for scope and updates.

<span id="preserve-inference-in-wrappers"></span>

## Generic wrapper components

Pass the type parameter on. `memo` drops it, so restore the signature when you export the component:

```tsx
import { memo } from 'react';
import AIMarkdown, { type AIMarkdownMetadata, type AIMarkdownProps } from '@ai-markdown/react';

interface MessageMarkdownProps<T extends AIMarkdownMetadata> extends AIMarkdownProps<T> {
  compact?: boolean;
}

function MessageMarkdownImpl<T extends AIMarkdownMetadata = AIMarkdownMetadata>({
  compact,
  ...props
}: MessageMarkdownProps<T>) {
  return (
    <div data-compact={compact || undefined}>
      <AIMarkdown<T> {...props} />
    </div>
  );
}

export const MessageMarkdown = memo(MessageMarkdownImpl) as typeof MessageMarkdownImpl;
```

`<MessageMarkdown<AnswerMeta> … />` now checks `metadata` like the original. The assertion restores only the signature; it checks nothing at runtime.

## Behavior groups

A wrapper's own options travel through [`AIMarkdownBehaviorsProvider`](api/react-hooks.md#additive-providers). `useAIMarkdownBehaviors()` has no type parameter and returns such a group as `object | undefined`. Assert the type and apply the defaults in one hook:

```ts
import { useMemo } from 'react';
import { useAIMarkdownBehaviors } from '@ai-markdown/react';

interface PanelGroup {
  compact?: boolean | undefined;
  title?: string | undefined;
}

interface ResolvedPanelGroup {
  compact: boolean;
  title: string | undefined;
}

export function usePanelGroup(): ResolvedPanelGroup {
  // The only assertion for this group.
  const group = useAIMarkdownBehaviors().panel as PanelGroup | undefined;
  return useMemo(() => ({ compact: group?.compact ?? false, title: group?.title }), [group]);
}
```

<span id="scattering-as-assertions-at-read-sites"></span>

Read the group only through this hook. If `behaviors.panel as PanelGroup` appears in several files, their defaults will drift apart.

List the fields of the result yourself, as above. `Required<PanelGroup>` keeps `undefined` under `exactOptionalPropertyTypes`, and `{ ...defaults, ...group }` lets an explicit `undefined` replace a default. [React integrations](extending-via-subpackage.md) builds a complete wrapper.

## Available type imports

<span id="other-typed-streaming-surfaces"></span>

Import these from `@ai-markdown/react`:

| What you are typing                                              | Type                                                                                                                        |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Props of a component you wrap                                    | `AIMarkdownProps<T>`, `AIMarkdownSmoothStreamProps<T>`, `AIMarkdownDocumentsProps`                                          |
| Groups for `defineTheme`, `defineBehaviors` and `definePipeline` | `AIMarkdownThemeProps`, `AIMarkdownBehaviorProps`, `AIMarkdownPipelineProps`                                                |
| A map of element components                                      | `AIMarkdownCustomComponents`                                                                                                |
| A typography or extra-styles component                           | `AIMarkdownTypographyComponent`, `AIMarkdownExtraStylesComponent`                                                           |
| A custom cursor indicator                                        | `AIMarkdownStreamingIndicatorComponent`, `AIMarkdownStreamingIndicatorProps`                                                |
| A preprocessor                                                   | `AIMDContentPreprocessor`                                                                                                   |
| A URL or HTML policy                                             | `UrlTransform`, `SanitizeSchema`                                                                                            |
| Plugin objects and their stored names                            | `AIMarkdownEnginePlugin`, `AIMarkdownEnginePluginName`                                                                      |
| Footnote and task labels                                         | `AIMarkdownAccessibilityLabels`                                                                                             |
| Values from the context hooks                                    | `AIMarkdownThemeInfo`, `AIMarkdownDocumentInfo`, `AIMarkdownStateCore`, `AIMarkdownBehaviorsCore`, `AIMarkdownAggregate<T>` |
| Groups for an additive provider                                  | `AIMarkdownBehaviorGroups`, `AIMarkdownStateGroups`                                                                         |
| Options and results of the pacing hooks                          | `UseSmoothStreamOptions`, `UseDocumentSmoothStreamOptions`, `UseSmoothStreamResult`                                         |

[Exported API](../reference/react.md#types) has the complete list. Types of the code, table, image and diagram components come from [their own entries](../reference/react.md#the-nine-import-paths).

The Mantine package has its own prop and option types, [listed in its reference](../reference/react-mantine.md):

```ts
import type { MantineAIMarkdownProps, MantineCodeBlockOptions } from '@ai-markdown/react-mantine';
```

## Optional inputs and `exactOptionalPropertyTypes`

For props and options, `undefined` means the same as leaving them out, and the types allow it. A wrapper can forward a value that may be missing, even with `exactOptionalPropertyTypes` on:

```tsx
function Message({ text, documentId }: { text: string; documentId?: string | undefined }) {
  return <AIMarkdown content={text} documentId={documentId} />;
}
```

The same holds inside maps. `customComponents={{ pre: enabled ? MyPre : undefined }}` keeps the default `pre`, and a label set to `undefined` keeps its default text. For the `renderers` of a code block, `undefined` keeps the built-in renderer and `false` turns it off.

Because the types include `undefined`, narrow them by value:

- `if (props.documentId !== undefined)` proves that the value is there. `if ('documentId' in props)` does not.
- With `exactOptionalPropertyTypes`, `Required<Pick<AIMarkdownProps, 'variant'>>` still includes `undefined`. Use `{ [K in 'variant']-?: Exclude<AIMarkdownProps[K], undefined> }`.
- An entry read back from a `renderers` map can be `undefined`; check it before use.

Values the library returns, such as the result of `useMantineCodeBlockOptions()`, list guaranteed members without `undefined`.

## Check fragments without widening away useful types

`satisfies` checks the element names and props of a component map and keeps its exact shape. Annotate a URL callback with `UrlTransform`, so that `node` has the type `defaultUrlTransform` expects:

```tsx
import {
  defaultUrlTransform,
  definePipeline,
  type AIMarkdownCustomComponents,
  type UrlTransform,
} from '@ai-markdown/react';

const components = {
  img: ({ src, alt }) => <img src={src} alt={alt} loading="lazy" />,
} satisfies AIMarkdownCustomComponents;

const urlTransform: UrlTransform = (url, key, node) =>
  key === 'src' && url.startsWith('http:') ? '' : defaultUrlTransform(url, key, node);

export const pipeline = definePipeline({ customComponents: components, urlTransform });
// Use it as <AIMarkdown content={text} {...pipeline} />.
```

`defineTheme`, `defineBehaviors` and `definePipeline` check the fields and freeze the object, but not the objects nested in it. They do not merge defaults or validate JSON. Validate stored settings yourself, and map stored plugin names back to the exported plugin objects.

## API stability of `UrlTransform` and `SanitizeSchema`

`UrlTransform` follows `react-markdown`, and `SanitizeSchema` follows the default schema type of `rehype-sanitize`. A new major version of those packages can change them. Build a schema with [`extendSanitizeSchema`](url-sanitization.md#sanitizeschema-gate-1-via-extendsanitizeschema) rather than by hand, and most of these changes will not reach your code.

<span id="footguns"></span>
<span id="passing-v1x-style-generic-arguments"></span>
<span id="upgrade-from-two-type-arguments"></span>

## Migrate from two type arguments

Version 1.x had a configuration type as the first argument. Remove it:

```tsx
<AIMarkdown<MyConfig, ChatMeta> … /> // ✗ compile error since v2 — one parameter only
<AIMarkdown<ChatMeta> … />           // ✓
```

The same applies to `AIMarkdownProps` and `MantineAIMarkdownProps`. The [migration guide](migrating-to-v2.md#generic-signature-mapping-ts-users) maps every signature.

The exported names are defined in [`react/src/index.tsx`](../../../../packages/react/src/index.tsx) and the context types in [`context.tsx`](../../../../packages/react/src/context.tsx).
