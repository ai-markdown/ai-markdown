# React types

`AIMarkdown` and `AIMarkdownSmoothStream` have one type parameter, `TMetadata`: the type of the `metadata` prop. All other props have fixed types. For Vue, see its [reference](../reference/vue.md).

```ts
function AIMarkdown<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(
  props: AIMarkdownProps<TMetadata>
): ReactElement;
```

<span id="derive-metadata-from-a-message-type"></span>
<span id="extending-metadata"></span>

## Metadata types

Pick the fields that custom components need from your own message type:

```tsx
import AIMarkdown, { useAIMarkdownMetadata } from '@ai-markdown/react';

interface Message {
  id: string;
  text: string;
  sourceName: string;
}

// Reuse the field types of the message, then add the callback.
type MessageMeta = Pick<Message, 'id' | 'sourceName'> & {
  onOpenSource: (id: string) => void;
};

export const useMessageMeta = () => useAIMarkdownMetadata<MessageMeta>();

export function ChatMessage({ message, onOpenSource }: { message: Message; onOpenSource: (id: string) => void }) {
  // Compiles: every field of MessageMeta is present.
  return (
    <AIMarkdown<MessageMeta>
      content={message.text}
      metadata={{ id: message.id, sourceName: message.sourceName, onOpenSource }}
    />
  );
}

export function BrokenMessage({ message }: { message: Message }) {
  return (
    <AIMarkdown<MessageMeta>
      content={message.text}
      // @ts-expect-error onOpenSource is missing.
      metadata={{ id: message.id, sourceName: message.sourceName }}
    />
  );
}
```

- Write `<AIMarkdown<MessageMeta>` with the type argument. Without it, the type is inferred from the object, and a missing field is not reported.
- Use a plain `type` or `interface`. `AIMarkdownMetadata` is a `Record<string, any>`, so a type that extends it accepts misspelled fields.

<span id="read-it-through-one-hook"></span>
<span id="the-assertion-problem-and-where-it-lives-now"></span>
<span id="asserting-a-wider-tmetadata-than-the-provider-supplies"></span>

## Typed hook

Read the data through the hook exported above:

```tsx
function SourceLabel() {
  const meta = useMessageMeta(); // MessageMeta | undefined
  if (!meta) return null;
  return <cite>{meta.sourceName}</cite>; // sourceName is a string here
}
```

- The type argument of `useAIMarkdownMetadata` is an assertion. TypeScript does not know which `<AIMarkdown>` surrounds a component.
- Keep the assertion in one hook, next to the component that passes the data.
- Handle `undefined`. The renderer may have received no metadata.

See [Metadata](metadata-context.md) for scope and updates.

## Type of one element component

Index the component map with the tag name. The props of the element and `node` are then typed:

```tsx
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

export const ExternalLink: NonNullable<AIMarkdownCustomComponents['a']> = ({ node, ...props }) => {
  const newTab = /^https?:\/\//i.test(props.href ?? '');
  return <a {...props} {...(newTab && { target: '_blank', rel: 'noopener noreferrer' })} />;
};
```

`NonNullable` removes the `undefined` that the map allows for every entry. See [Custom components](custom-components.md).

<span id="preserve-inference-in-wrappers"></span>

## Generic wrapper components

Pass the type parameter on, and restore it after `memo`, which drops it:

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

`<MessageMarkdown<MessageMeta> … />` now checks `metadata` like the original.

<span id="scattering-as-assertions-at-read-sites"></span>

## Behavior groups

`useAIMarkdownBehaviors()` returns the group of an [additive provider](api/react-hooks.md#additive-providers) as `object | undefined`. Assert the type and apply the defaults in one hook:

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

- List the fields of the result as above. `{ ...defaults, ...group }` lets an explicit `undefined` replace a default.
- See [React integrations](extending-via-subpackage.md) for a complete wrapper component.

<span id="other-typed-streaming-surfaces"></span>

## Available type imports

Import these from `@ai-markdown/react`:

| Purpose                                            | Type                                                                                                                        |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Component props                                    | `AIMarkdownProps<T>`, `AIMarkdownSmoothStreamProps<T>`, `AIMarkdownDocumentsProps`                                          |
| `defineTheme`, `defineBehaviors`, `definePipeline` | `AIMarkdownThemeProps`, `AIMarkdownBehaviorProps`, `AIMarkdownPipelineProps`                                                |
| Component map                                      | `AIMarkdownCustomComponents`                                                                                                |
| Typography and extra styles                        | `AIMarkdownTypographyComponent`, `AIMarkdownExtraStylesComponent`                                                           |
| Cursor indicator                                   | `AIMarkdownStreamingIndicatorComponent`, `AIMarkdownStreamingIndicatorProps`                                                |
| Preprocessor                                       | `AIMDContentPreprocessor`                                                                                                   |
| URL and HTML rules                                 | `UrlTransform`, `SanitizeSchema`                                                                                            |
| Plugins                                            | `AIMarkdownEnginePlugin`, `AIMarkdownEnginePluginName`                                                                      |
| Accessible names                                   | `AIMarkdownAccessibilityLabels`                                                                                             |
| Context hooks                                      | `AIMarkdownThemeInfo`, `AIMarkdownDocumentInfo`, `AIMarkdownStateCore`, `AIMarkdownBehaviorsCore`, `AIMarkdownAggregate<T>` |
| Additive providers                                 | `AIMarkdownBehaviorGroups`, `AIMarkdownStateGroups`                                                                         |
| Smooth output hooks                                | `UseSmoothStreamOptions`, `UseDocumentSmoothStreamOptions`, `UseSmoothStreamResult`                                         |

The [exported API](../reference/react.md#types) has the complete list. Code, table, image and diagram types come from [their own entries](../reference/react.md#the-nine-import-paths). Mantine has its own [prop and option types](../reference/react-mantine.md):

```ts
import type { MantineAIMarkdownProps, MantineCodeBlockOptions } from '@ai-markdown/react-mantine';
```

## Optional inputs and `exactOptionalPropertyTypes`

`undefined` means the same as leaving a prop out, and the types allow it:

```tsx
function Message({ text, documentId }: { text: string; documentId?: string | undefined }) {
  return <AIMarkdown content={text} documentId={documentId} />;
}
```

The same holds inside maps. This keeps the default `pre` when `enabled` is `false`:

```tsx
<AIMarkdown content={content} customComponents={{ pre: enabled ? MyPre : undefined }} />
```

- For the `renderers` of a code block, `undefined` keeps the built-in renderer and `false` turns it off.
- Narrow by value: `props.documentId !== undefined`. `'documentId' in props` proves nothing.
- `Required<Pick<AIMarkdownProps, 'variant'>>` still includes `undefined`. Use `{ [K in 'variant']-?: Exclude<AIMarkdownProps[K], undefined> }`.

<span id="check-fragments-without-widening-away-useful-types"></span>

## Check configuration with `satisfies`

Use `satisfies` for component maps, and annotate URL callbacks with `UrlTransform`:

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

Each define function accepts one group of props. A prop from another group is a type error:

| Function          | Props                                                                                                                |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `defineTheme`     | `fontSize`, `variant`, `colorScheme`, `Typography`, `ExtraStyles`                                                    |
| `defineBehaviors` | `math`, `blockMemo`, `incrementalParse`, `preserveOrphanReferences`                                                  |
| `definePipeline`  | `contentPreprocessors`, `accessibilityLabels`, `urlTransform`, `sanitizeSchema`, `customComponents`, `enginePlugins` |

The functions check the names and freeze the object. They do not merge defaults or validate JSON.

## API stability of `UrlTransform` and `SanitizeSchema`

`UrlTransform` follows `react-markdown`, and `SanitizeSchema` follows `rehype-sanitize`. New major versions of those packages can change them. Build schemas with [`extendSanitizeSchema`](url-sanitization.md#extend-the-html-allowlist) to stay independent of most changes.

<span id="footguns"></span>
<span id="passing-v1x-style-generic-arguments"></span>
<span id="upgrade-from-two-type-arguments"></span>

## Migrate from two type arguments

Version 1.x took a configuration type first. Remove it:

```tsx
<AIMarkdown<MyConfig, ChatMeta> … /> // ✗ compile error since v2 — one parameter only
<AIMarkdown<ChatMeta> … />           // ✓
```

The same applies to `AIMarkdownProps` and `MantineAIMarkdownProps`. See [Upgrading from 1.x](migrating-to-v2.md#generic-signature-mapping-ts-users).
