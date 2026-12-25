# React hooks and providers

Read renderer state in a custom component, control how fast text appears, or pass a wrapper's own options down. Every hook here is exported from `@ai-markdown/react`. Component props are in [React props](react-props.md). Vue has its own [composables](../../reference/vue.md#composable-reference).

## Choose a hook

| You need                                                | Use                                                                               | Call it                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------ |
| Whether the answer is still arriving                    | [`useAIMarkdownState()`](#the-five-narrow-hooks)                                  | Inside `<AIMarkdown>`          |
| Font size, variant or color scheme                      | [`useAIMarkdownTheme()`](#the-five-narrow-hooks)                                  | Inside `<AIMarkdown>`          |
| A message id, callback or other application data        | [`useAIMarkdownMetadata()`](#useaimarkdownmetadatatmetadata)                      | Inside `<AIMarkdown>`          |
| The document id or the prefix for an anchor             | [`useAIMarkdownDocument()`](#the-five-narrow-hooks)                               | Inside `<AIMarkdown>`          |
| The rendering switches or a wrapper's options           | [`useAIMarkdownBehaviors()`](#the-five-narrow-hooks)                              | Inside `<AIMarkdown>`          |
| Text that appears at a steady pace in your own renderer | [`useSmoothStream()`](#pacing-hooks)                                              | Where you render the Markdown  |
| The same, with several chunks taking turns              | [`useDocumentSmoothStream()`](#pacing-hooks)                                      | Inside `<AIMarkdownDocuments>` |
| Definitions and footnote numbers shared between chunks  | [`useDocumentRegistry()`](../../reference/react.md#usedocumentregistrydocumentid) | Inside `<AIMarkdownDocuments>` |
| The same reference while a value stays equal            | [`useStableValue()`](#usestablevaluetvalue-t)                                     | Any component                  |

"Inside `<AIMarkdown>`" means in a component that it renders: an entry of `customComponents`, `Typography`, `ExtraStyles` or the cursor, or one of their children. A component next to `<AIMarkdown>` cannot use these hooks; they throw there.

## Hooks

<span id="the-five-narrow-hooks"></span>

### Context hooks

Each hook subscribes to one context, so it is not notified when another one changes. A parent that renders can still render your component again.

| Hook                                 | Returns                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `useAIMarkdownState()`               | `{ streaming, …extension state groups }`                                           |
| `useAIMarkdownTheme()`               | `{ fontSize, variant, colorScheme }`                                               |
| `useAIMarkdownDocument()`            | `{ documentId, documentIdExplicit, clobberPrefix, scope }`                         |
| `useAIMarkdownBehaviors()`           | `{ math, blockMemo, incrementalParse, preserveOrphanReferences, …wrapper groups }` |
| `useAIMarkdownMetadata<TMetadata>()` | `TMetadata \| undefined`                                                           |

This code block reads two of them:

```tsx
import type { PropsWithChildren } from 'react';
import { useAIMarkdownState, useAIMarkdownTheme } from '@ai-markdown/react';

function CustomCodeBlock({ children }: PropsWithChildren) {
  const { streaming } = useAIMarkdownState();
  const { colorScheme } = useAIMarkdownTheme();

  if (streaming) {
    return <pre className={`streaming ${colorScheme}`}>{children}</pre>;
  }
  return <pre className={colorScheme}>{children}</pre>;
}
```

To read the data of a message, see [Message data](../metadata-context.md#pass-metadata-and-read-it).

Field reference:

| Field                                           | Hook                       | Type                        | Description                                                                                                                                                                                                        |
| ----------------------------------------------- | -------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `streaming`                                     | `useAIMarkdownState()`     | `boolean`                   | Whether content is still arriving, as passed to the renderer.                                                                                                                                                      |
| `fontSize`                                      | `useAIMarkdownTheme()`     | `string`                    | Resolved CSS length; a number prop has already become pixels.                                                                                                                                                      |
| `variant`                                       | `useAIMarkdownTheme()`     | `AIMarkdownVariant`         | Active typography variant.                                                                                                                                                                                         |
| `colorScheme`                                   | `useAIMarkdownTheme()`     | `AIMarkdownColorScheme`     | Active color scheme.                                                                                                                                                                                               |
| `documentId`                                    | `useAIMarkdownDocument()`  | `string`                    | The id you passed, or one generated with `useId()`.                                                                                                                                                                |
| `documentIdExplicit`                            | `useAIMarkdownDocument()`  | `boolean`                   | Whether you passed the id. A generated id never joins a shared document.                                                                                                                                           |
| `clobberPrefix`                                 | `useAIMarkdownDocument()`  | `string`                    | Prefix of the ids and `#` links in this document. Use it when your component creates anchors. Its exact form may change between versions, so do not rebuild it.                                                    |
| `scope`                                         | `useAIMarkdownDocument()`  | `object`                    | Identity for state that belongs to the whole document, for example a `WeakMap` key. Renderers that share an explicit `documentId` inside `<AIMarkdownDocuments>` share one object; any other renderer has its own. |
| `math`, `blockMemo`, `preserveOrphanReferences` | `useAIMarkdownBehaviors()` | `boolean`                   | The values in effect after defaults, named like the props.                                                                                                                                                         |
| `incrementalParse`                              | `useAIMarkdownBehaviors()` | `boolean \| 'conservative'` | The value in effect after defaults.                                                                                                                                                                                |

### `useAIMarkdown()` — the aggregate

Returns all five at once:

```tsx
const { document, metadata, state, theme, behaviors } = useAIMarkdown();
```

It subscribes to **all five contexts** and renders again when any of them changes, including every `streaming` change. Prefer the narrow hooks in components that appear often or are expensive to render.

### `useAIMarkdownMetadata<TMetadata>()`

Returns the `metadata` of the nearest `<AIMarkdown>`, or `undefined` if it received none. The type argument is your assertion; nothing checks it at runtime. [Message data](../metadata-context.md) covers scope, updates and values that change often. [React types](../typescript-generics.md#read-it-through-one-hook) shows how to keep the assertion in one place.

<span id="pacing-hooks"></span>

## Smooth output hooks

Use these when your own component renders the Markdown. Otherwise [`<AIMarkdownSmoothStream>`](../../reference/react.md#aimarkdownsmoothstream) does the same with less code. Do not use both for the same text.

| Hook                               | Accepts                                                          | Returns                         |
| ---------------------------------- | ---------------------------------------------------------------- | ------------------------------- |
| `useSmoothStream(options)`         | `content`, `streaming`, `pacing`, `onDrained`, `now`, `schedule` | `{ content, streaming, flush }` |
| `useDocumentSmoothStream(options)` | The same, plus `documentId` and `waiting`                        | The same                        |

Render the returned `content` and `streaming`, not the source values. With `useDocumentSmoothStream`, pass the same `documentId` to the hook and to the renderer.

[Smooth output](../smooth-streaming.md#stop-show-now-or-replace) has a complete component with Stop and Show now buttons, explains [when `onDrained` runs](../smooth-streaming.md#know-when-all-text-is-visible), and lists [every option with its default](../smooth-streaming.md#api-reference).

## Stability helpers

These work in any React component. You need them mostly when you write a wrapper.

### `useStableValue<T>(value: T)`

Compares the new value with the last committed one and returns the old reference while they are deeply equal. `useMemo` and `useEffect` can then depend on it. The comparison runs on every render, so avoid it for large objects. Never mutate the returned object.

```tsx
import { useStableValue } from '@ai-markdown/react';

export function useStableConfig(config: { compact: boolean }) {
  return useStableValue(config);
}
```

### `useStableRecord(record, table)`

Applies one policy per key to an object of props:

- `DEEP_EQUAL` returns the previous reference while the value is deeply equal. Use it for plain data.
- `WARN_ONLY` passes the value through and warns in development when its reference keeps changing. Use it for functions and components.
- `PASS_THROUGH` does nothing, which is how `metadata` is treated.

Keys missing from the table are dropped from the result. Define the table at module scope, and include only the props your wrapper handles itself. `<AIMarkdown>` already does this for the props you forward to it.

```tsx
import { useStableRecord, AIMarkdownStabilityPolicy, type AIMarkdownStabilityTable } from '@ai-markdown/react';

interface PanelOptions {
  compact: boolean;
}

const TABLE: AIMarkdownStabilityTable<{ panel: Partial<PanelOptions> | undefined }> = {
  panel: AIMarkdownStabilityPolicy.DEEP_EQUAL,
};

export function usePanelOptions(panel: Partial<PanelOptions> | undefined) {
  return useStableRecord({ panel }, TABLE);
}
```

## Additive Providers

`AIMarkdownBehaviorsProvider` and `AIMarkdownStateProvider` add your own groups to what `useAIMarkdownBehaviors()` and `useAIMarkdownState()` return. Use the first for options of a wrapper's components, and the second for stages of a message such as "aborted" or "reasoning". Put the provider **outside** `<AIMarkdown>`:

```tsx
import { useMemo } from 'react';
import AIMarkdown, {
  AIMarkdownBehaviorsProvider,
  type AIMarkdownBehaviorGroups,
  type AIMarkdownProps,
} from '@ai-markdown/react';

type MyMarkdownProps = AIMarkdownProps & { panel?: { compact: boolean } };

const NO_GROUPS: AIMarkdownBehaviorGroups = Object.freeze({});

function MyMarkdown({ panel, ...rest }: MyMarkdownProps) {
  // Absent prop → contribute NO group (an outer app-level Provider's
  // `panel` group then stays visible); present prop wins via inner-wins.
  const groups = useMemo<AIMarkdownBehaviorGroups>(() => (panel != null ? { panel } : NO_GROUPS), [panel]);
  return (
    <AIMarkdownBehaviorsProvider value={groups}>
      <AIMarkdown {...rest} />
    </AIMarkdownBehaviorsProvider>
  );
}
```

- **Built-in keys are reserved.** `streaming` and the four behavior props come only from `<AIMarkdown>`. Passing them to a provider is a type error and has no effect at runtime.
- **The inner provider wins** when two of them use the same group key.
- **Keep `value` stable**, as `useMemo` does above. A new object notifies every reader of that context.
- **Do not send per-token data through a provider.** Every reader would render on each token. Use [a live value in metadata](../metadata-context.md#frequently-changing-values).
- **Apply defaults in one place.** Read a group through one hook of your own that also fills in the defaults, as `useMantineCodeBlockOptions()` does. See [typing a behavior group](../typescript-generics.md#behavior-groups).

<span id="group-key-registry"></span>

### Group key registration

All wrappers and the application share one namespace per context, and a duplicate key is overridden **silently**. Wrapper packages register their key here with a pull request before release. Applications should use a name of their own, such as `chatPanel` instead of `panel`.

| Group key   | Context   | Owner                        |
| ----------- | --------- | ---------------------------- |
| `codeBlock` | behaviors | `@ai-markdown/react-mantine` |

**Reservation policy**: a registered key will not become a built-in key within a stable major version, because that would break the wrappers that use it. Prerelease APIs may still change.
