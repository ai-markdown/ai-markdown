# React hooks

Hooks for custom components and wrapper components, exported from `@ai-markdown/react`. For Vue, see its [composables](../../reference/vue.md#composable-reference).

## Choose a hook

| Hook                                                           | Returns                                         | Call it inside          |
| -------------------------------------------------------------- | ----------------------------------------------- | ----------------------- |
| [`useAIMarkdownState()`](#useaimarkdownstate)                  | Whether content is still arriving               | `<AIMarkdown>`          |
| [`useAIMarkdownTheme()`](#useaimarkdowntheme)                  | Font size, variant and color scheme             | `<AIMarkdown>`          |
| [`useAIMarkdownMetadata()`](#useaimarkdownmetadatatmetadata)   | The `metadata` prop                             | `<AIMarkdown>`          |
| [`useAIMarkdownDocument()`](#useaimarkdowndocument)            | Document ID and anchor prefix                   | `<AIMarkdown>`          |
| [`useAIMarkdownBehaviors()`](#useaimarkdownbehaviors)          | Rendering options and added groups              | `<AIMarkdown>`          |
| [`useSmoothStream()`](#usesmoothstreamoptions)                 | Evenly paced content                            | Any component           |
| [`useDocumentSmoothStream()`](#usedocumentsmoothstreamoptions) | Paced content, one section after another        | `<AIMarkdownDocuments>` |
| [`useDocumentRegistry()`](document-registry.md)                | References shared between sections              | `<AIMarkdownDocuments>` |
| [`useStableValue()`](#usestablevaluetvalue-t)                  | The previous reference while the value is equal | Any component           |

"Inside `<AIMarkdown>`" means a component that it renders, such as an entry of `customComponents`, `Typography` or the cursor. Elsewhere these hooks throw.

<span id="the-five-narrow-hooks"></span>
<span id="hooks"></span>

## Context hooks

Each hook updates the component only when its own value changes.

### `useAIMarkdownState()`

```tsx
function CodeActions({ onCopy }: { onCopy: () => void }) {
  const { streaming } = useAIMarkdownState();
  return streaming ? null : (
    <button type="button" onClick={onCopy}>
      Copy
    </button>
  );
}
```

| Field       | Type      | Description                       |
| ----------- | --------- | --------------------------------- |
| `streaming` | `boolean` | Whether content is still arriving |

Groups of an [`AIMarkdownStateProvider`](#additive-providers) are included.

### `useAIMarkdownTheme()`

```tsx
function Chart() {
  const { colorScheme } = useAIMarkdownTheme();
  return <div className={colorScheme === 'dark' ? 'chart-dark' : 'chart'} />;
}
```

| Field         | Type                    | Description                  |
| ------------- | ----------------------- | ---------------------------- |
| `fontSize`    | `string`                | Base font size with its unit |
| `variant`     | `AIMarkdownVariant`     | Typography variant           |
| `colorScheme` | `AIMarkdownColorScheme` | Color scheme                 |

### `useAIMarkdownMetadata<TMetadata>()`

```tsx
function Source() {
  const meta = useAIMarkdownMetadata<{ sourceName: string }>();
  return meta ? <cite>{meta.sourceName}</cite> : null;
}
```

Returns the `metadata` of the nearest `<AIMarkdown>`, or `undefined` without one. The type argument is not checked at runtime. See [Metadata](../metadata-context.md) and [React types](../typescript-generics.md#typed-hook).

### `useAIMarkdownDocument()`

```tsx
function Heading({ id, children }: { id: string; children: React.ReactNode }) {
  const { clobberPrefix } = useAIMarkdownDocument();
  return <h2 id={`${clobberPrefix}${id}`}>{children}</h2>;
}
```

| Field                | Type      | Description                                                                                       |
| -------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `documentId`         | `string`  | The ID you passed or a generated one                                                              |
| `documentIdExplicit` | `boolean` | Whether you passed the ID. Generated IDs never share references                                   |
| `clobberPrefix`      | `string`  | Prefix of all IDs and `#` links in the document. Its form may change, so do not rebuild it        |
| `scope`              | `object`  | Identity of the document, for example as a `WeakMap` key. Sections that share references share it |

### `useAIMarkdownBehaviors()`

```tsx
function FormulaHint() {
  const { math } = useAIMarkdownBehaviors();
  return math ? <p>Formulas are supported.</p> : null;
}
```

| Field                      | Type                        | Description                                                                     |
| -------------------------- | --------------------------- | ------------------------------------------------------------------------------- |
| `math`                     | `boolean`                   | [`math`](react-props.md#math) in effect                                         |
| `blockMemo`                | `boolean`                   | [`blockMemo`](react-props.md#blockmemo) in effect                               |
| `incrementalParse`         | `boolean \| 'conservative'` | [`incrementalParse`](react-props.md#incrementalparse) in effect                 |
| `preserveOrphanReferences` | `boolean`                   | [`preserveOrphanReferences`](react-props.md#preserveorphanreferences) in effect |

Groups of an [`AIMarkdownBehaviorsProvider`](#additive-providers) are included.

### `useAIMarkdown()` — the aggregate

Returns all five at once:

```tsx
const { document, metadata, state, theme, behaviors } = useAIMarkdown();
```

The component updates when any of them changes. Prefer the single hooks in components that appear often.

<span id="pacing-hooks"></span>

## Smooth output hooks

Use these when your own component renders the Markdown. Otherwise use [`<AIMarkdownSmoothStream>`](../smooth-streaming.md).

### `useSmoothStream(options)`

```tsx
function PacedMessage({ text, producing }: { text: string; producing: boolean }) {
  const { flush, ...smooth } = useSmoothStream({ content: text, streaming: producing });
  return (
    <>
      <AIMarkdown {...smooth} />
      {smooth.streaming && (
        <button type="button" onClick={flush}>
          Show now
        </button>
      )}
    </>
  );
}
```

| Option      | Type                                     | Default         | Description                              |
| ----------- | ---------------------------------------- | --------------- | ---------------------------------------- |
| `content`   | `string`                                 | Required        | All text received so far                 |
| `streaming` | `boolean`                                | `false`         | Whether content is still arriving        |
| `pacing`    | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'`    | Pacing preset                            |
| `onDrained` | `() => void`                             | None            | Runs when hidden text has become visible |
| `now`       | `() => number`                           | System clock    | Clock for tests                          |
| `schedule`  | `(callback) => () => void`               | Animation frame | Frame scheduler for tests                |

It returns `{ content, streaming, flush }`: the visible text, whether text is still appearing, and a function that shows the rest. See [Smooth output](../smooth-streaming.md#api-reference).

### `useDocumentSmoothStream(options)`

Shows the sections of a document one after another. Pass the same `documentId` to the hook and the renderer:

```tsx
function PacedSection({ id, text, producing }: { id: string; text: string; producing: boolean }) {
  const { flush, ...smooth } = useDocumentSmoothStream({ documentId: id, content: text, streaming: producing });
  return <AIMarkdown {...smooth} documentId={id} />;
}
```

It accepts the options above, and:

| Option       | Type      | Default | Description                                                 |
| ------------ | --------- | ------- | ----------------------------------------------------------- |
| `documentId` | `string`  | None    | The shared document. Without it, the section is independent |
| `waiting`    | `boolean` | `false` | Keeps the place of an empty section in the queue            |

## Stability helpers

### `useStableValue<T>(value: T)`

Returns the previous reference while the new value is deeply equal:

```tsx
import { useStableValue } from '@ai-markdown/react';

export function useStableConfig(config: { compact: boolean }) {
  return useStableValue(config);
}
```

The comparison runs on every render, so avoid it for large objects. Do not mutate the result.

### `useStableRecord(record, table)`

Applies one policy to each key of an object of props:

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

| Policy         | Behavior                                                         | Use for                  |
| -------------- | ---------------------------------------------------------------- | ------------------------ |
| `DEEP_EQUAL`   | Keeps the previous reference while the value is deeply equal     | Plain data               |
| `WARN_ONLY`    | Passes the value on, warns in development when it keeps changing | Functions and components |
| `PASS_THROUGH` | Passes the value on                                              | Opaque data              |

Define the table outside render. Keys missing from it are dropped. `<AIMarkdown>` already does this for its own props.

## Additive providers

`AIMarkdownBehaviorsProvider` and `AIMarkdownStateProvider` add groups to `useAIMarkdownBehaviors()` and `useAIMarkdownState()`. Use them for the options of a wrapper component or your own message states. Place them outside `<AIMarkdown>`:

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

- `streaming` and the four behavior props are reserved. Passing them is a type error and has no effect.
- The inner provider wins when two use the same key.
- Keep `value` stable. A new object updates every component that reads the context.
- Do not pass data that changes with every token. Use [metadata](../metadata-context.md#frequently-changing-values).
- Read a group through [one typed hook](../typescript-generics.md#behavior-groups) that applies its defaults.

<span id="group-key-registry"></span>

### Group key registration

Group keys share one namespace, and a duplicate is overridden without a warning. Published wrapper packages register their key here with a pull request. Applications should use a specific name such as `chatPanel`.

| Group key   | Context   | Owner                        |
| ----------- | --------- | ---------------------------- |
| `codeBlock` | behaviors | `@ai-markdown/react-mantine` |

A registered key does not become a built-in key within a major version.
