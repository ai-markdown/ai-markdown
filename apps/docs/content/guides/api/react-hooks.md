# React hooks

Hooks for custom components and wrapper components, exported from `@ai-markdown/react`. For Vue, see its [composables](../../reference/vue.md#composable-reference).

## Choose a hook

| Hook                                                           | Returns                                         | Call it inside          |
| -------------------------------------------------------------- | ----------------------------------------------- | ----------------------- |
| [`useAIMarkdownState()`](#useaimarkdownstate)                  | Renderer streaming state                        | `<AIMarkdown>`          |
| [`useAIMarkdownTheme()`](#useaimarkdowntheme)                  | Font size, variant and color scheme             | `<AIMarkdown>`          |
| [`useAIMarkdownMetadata()`](#useaimarkdownmetadatatmetadata)   | The `metadata` prop                             | `<AIMarkdown>`          |
| [`useAIMarkdownDocument()`](#useaimarkdowndocument)            | Document ID and anchor prefix                   | `<AIMarkdown>`          |
| [`useAIMarkdownBehaviors()`](#useaimarkdownbehaviors)          | Rendering options and added groups              | `<AIMarkdown>`          |
| [`useAIMarkdown()`](#useaimarkdown--the-aggregate)             | All five contexts                               | `<AIMarkdown>`          |
| [`useSmoothStream()`](#usesmoothstreamoptions)                 | Evenly paced content                            | Any component           |
| [`useDocumentSmoothStream()`](#usedocumentsmoothstreamoptions) | Paced content, one section after another        | `<AIMarkdownDocuments>` |
| [`useDocumentRegistry()`](document-registry.md)                | References shared between sections              | `<AIMarkdownDocuments>` |
| [`useStableValue()`](#usestablevaluetvalue-t)                  | The previous reference while the value is equal | Any component           |
| [`useStableRecord()`](#usestablerecordrecord-table)            | A record with one stability policy per key      | Any component           |

"Inside `<AIMarkdown>`" means a component that it renders, such as an entry of `customComponents`, `Typography` or the cursor. Elsewhere these hooks throw.

<span id="the-five-narrow-hooks"></span>
<span id="hooks"></span>

## Context hooks

Each of the five hooks subscribes to one context. Parent renders can still update the component. This custom `pre` reads the streaming state and theme together.

```tsx
import AIMarkdown, {
  useAIMarkdownState,
  useAIMarkdownTheme,
  type AIMarkdownCustomComponents,
} from '@ai-markdown/react';

const components: AIMarkdownCustomComponents = {
  pre: function CodeBlock({ node, className, ...props }) {
    const { streaming } = useAIMarkdownState();
    const { colorScheme } = useAIMarkdownTheme();
    const classes = [className, streaming && 'streaming', colorScheme].filter(Boolean);
    return <pre {...props} className={classes.join(' ')} />;
  },
};

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} colorScheme="dark" customComponents={components} />;
}
```

### `useAIMarkdownState()`

| Field       | Type      | Description                                    |
| ----------- | --------- | ---------------------------------------------- |
| `streaming` | `boolean` | The `streaming` value received by the renderer |

With [smooth output](../smooth-streaming.md#completion-state), `streaming` stays `true` while the last text appears and is `false` while a section waits for its turn. Groups of an [`AIMarkdownStateProvider`](#additive-providers) are included.

### `useAIMarkdownTheme()`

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

Returns the nearest renderer’s `metadata` or `undefined` if that prop is missing. The hook throws outside `<AIMarkdown>` and does not check the type argument at runtime. See [Metadata](../metadata-context.md) and [React types](../typescript-generics.md#typed-hook).

### `useAIMarkdownDocument()`

Markdown headings have no `id` by default. When adding a heading inside a custom component, pass a name unique to the document, as in `<Heading name="summary">Summary</Heading>`.

```tsx
function Heading({ name, children }: { name: string; children: React.ReactNode }) {
  const { clobberPrefix } = useAIMarkdownDocument();
  return <h2 id={`${clobberPrefix}${name}`}>{children}</h2>;
}
```

| Field                | Type      | Description                                                                                       |
| -------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `documentId`         | `string`  | The ID you passed or a generated one                                                              |
| `documentIdExplicit` | `boolean` | Whether you passed the ID. Generated IDs never share references                                   |
| `clobberPrefix`      | `string`  | Prefix for custom anchors and matching `#` links. Its form may change, so read it from this hook  |
| `scope`              | `object`  | Identity of the document, for example as a `WeakMap` key. Sections that share references share it |

### `useAIMarkdownBehaviors()`

Returns the behavior settings of this section with defaults filled in.

```tsx
function FormulaHint() {
  const { math } = useAIMarkdownBehaviors();
  return math ? <p>Formulas are supported.</p> : null;
}
```

| Field                      | Type                        | Description                                                                                                                          |
| -------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `math`                     | `boolean`                   | [Formula rendering](react-props.md#math)                                                                                             |
| `blockMemo`                | `boolean`                   | [Block reuse](react-props.md#blockmemo)                                                                                              |
| `incrementalParse`         | `boolean \| 'conservative'` | [Incremental parsing](react-props.md#incrementalparse). The renderer always parses in full on the server or with `blockMemo={false}` |
| `preserveOrphanReferences` | `boolean`                   | [Unreferenced footnotes](react-props.md#preserveorphanreferences). The document wrapper overrides this value when rendering          |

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

| Option      | Type                                     | Default         | Description                                                                           |
| ----------- | ---------------------------------------- | --------------- | ------------------------------------------------------------------------------------- |
| `content`   | `string`                                 | Required        | All text received so far                                                              |
| `streaming` | `boolean`                                | `false`         | Whether content is still arriving                                                     |
| `pacing`    | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'`    | Pacing preset                                                                         |
| `onDrained` | `() => void`                             | None            | Runs just before the last text reaches the DOM, only if there was text left to reveal |
| `now`       | `() => number`                           | System clock    | Clock for tests                                                                       |
| `schedule`  | `(callback: () => void) => () => void`   | Animation frame | Frame scheduler for tests                                                             |

Pass the returned `content` and `streaming` to the renderer. During a live stream, `flush()` reveals the confirmed text and holds back the last character. See [Stop, show now or replace](../smooth-streaming.md#stop-show-now-or-replace).

### `useDocumentSmoothStream(options)`

Inside `<AIMarkdownDocuments>`, mount each section with empty `content` to [reveal sections in order](../smooth-streaming.md#reveal-sections-in-order). Pass the same `documentId` to the hook and the renderer.

```tsx
function PacedSection({ id, text, producing }: { id: string; text: string; producing: boolean }) {
  const { content, streaming } = useDocumentSmoothStream({ documentId: id, content: text, streaming: producing });
  return <AIMarkdown content={content} streaming={streaming} documentId={id} />;
}
```

It accepts the options above, and:

| Option       | Type      | Default | Description                                                               |
| ------------ | --------- | ------- | ------------------------------------------------------------------------- |
| `documentId` | `string`  | None    | The shared document. Without it, the section is independent               |
| `waiting`    | `boolean` | `false` | Reserves a place. Clear it when input starts or an empty result completes |

- Without a document wrapper, or with `smoothTurnTaking={false}`, the hook behaves like `useSmoothStream`.
- Keep `documentId` fixed while mounted. For a new message, include its ID in the `key` of `PacedSection` to remount it.
- While queued, `content` is `''`, `streaming` is `false` and `flush()` does nothing. If the text changes while queued, revealing the final version can still trigger `onDrained`.

## Stability helpers

### `useStableValue<T>(value: T)`

Returns the previous reference when the new value deeply equals the last committed value. Discarded renders leave that reference unchanged.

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

Pass only the fields your wrapper handles. Define a policy for every key outside render. The hook can return the original object, so filter out unwanted fields before calling it.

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
  // Omit the group to keep an outer provider's panel settings.
  const groups = useMemo<AIMarkdownBehaviorGroups>(() => (panel != null ? { panel } : NO_GROUPS), [panel]);
  return (
    <AIMarkdownBehaviorsProvider value={groups}>
      <AIMarkdown {...rest} />
    </AIMarkdownBehaviorsProvider>
  );
}
```

- The state provider reserves `streaming`. The behaviors provider reserves `math`, `blockMemo`, `incrementalParse` and `preserveOrphanReferences`.
- TypeScript rejects reserved keys. At runtime `<AIMarkdown>` supplies their values.
- Keep `value` stable. A new object updates every component that reads the context.
- Do not pass data that changes with every token. Use [metadata](../metadata-context.md#frequently-changing-values).
- Read a group through [one typed hook](../typescript-generics.md#behavior-groups) that applies its defaults.

<span id="group-key-registry"></span>

### Group key registration

Within each context, an inner provider silently replaces any outer group with the same key. Published wrapper packages register their key here with a pull request. Applications should use a specific name such as `chatPanel`.

| Group key   | Context   | Owner                        |
| ----------- | --------- | ---------------------------- |
| `codeBlock` | behaviors | `@ai-markdown/react-mantine` |

A registered key does not become a built-in key within a major version.
