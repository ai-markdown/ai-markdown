# Read shared references

Build a source panel or a citation count from the footnotes and links that the [sections of one answer](../documents-and-references.md) share.

<span id="reading-the-registry-usedocumentregistry"></span>
<span id="read-shared-references-in-your-own-component"></span>

## `useDocumentRegistry`

<!-- framework-tabs -->

**React**

```ts
function useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean): Registry | null;
```

**Vue**

```ts
function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit?: MaybeRefOrGetter<boolean | undefined>
): ComputedRef<Registry | null>;
```

<!-- /framework-tabs -->

Call it inside `AIMarkdownDocuments` with the answer's `documentId`. It returns the registry of that document, or `null` outside the wrapper and for an empty ID. Reading does not add a section to the document.

In a component rendered inside `AIMarkdown`, take both arguments from `useAIMarkdownDocument()`. An independent component then gets `null`.

<span id="reactively-reading-the-registry"></span>
<span id="expecting-registry-to-update-during-a-render"></span>
<span id="subscribe-to-changes"></span>

## Subscribe to updates

The registry changes after sections mount, outside your framework's state. A component that reads it only once misses definitions that arrive later. This helper reads a value again after every change. Save it as `useRegistryValue`:

<!-- framework-tabs -->

**React**

```tsx
import { useSyncExternalStore } from 'react';
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

export function useRegistryValue<T>(documentId: string, select: (registry: Registry | null) => T): T {
  const registry = useDocumentRegistry(documentId);
  useSyncExternalStore(
    (notify) => (registry ? registry.subscribe(notify) : () => {}),
    () => registry?.version ?? 0,
    () => 0
  );
  return select(registry);
}
```

**Vue**

```ts
import { computed, onMounted, shallowRef, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { useDocumentRegistry, type Registry } from '@ai-markdown/vue';

export function useRegistryValue<T>(
  documentId: MaybeRefOrGetter<string>,
  select: (registry: Registry | null) => T
): ComputedRef<T> {
  const registry = useDocumentRegistry(documentId);
  const version = shallowRef(0);
  onMounted(() => {
    watch(
      registry,
      (current, _previous, onCleanup) => {
        const update = () => {
          version.value = current?.version ?? 0;
        };
        update();
        if (current) onCleanup(current.subscribe(update));
      },
      { immediate: true }
    );
  });
  return computed(() => {
    void version.value;
    return select(registry.value);
  });
}
```

<!-- /framework-tabs -->

The registry is empty on the server and during hydration.

<span id="recipe-per-label-footnote-number-badge"></span>
<span id="recipe-counting-refs-per-label"></span>
<span id="show-a-footnote-number-or-count"></span>

### Footnote numbers and counts

<!-- framework-tabs -->

**React**

```tsx
import { useRegistryValue } from './useRegistryValue';

export function FootnoteUsage({ documentId, label }: { documentId: string; label: string }) {
  const { number, count } = useRegistryValue(documentId, (registry) => ({
    number: registry?.globalNumber(label) ?? null,
    count: registry?.getRefsForLabel(label) ?? 0,
  }));
  return number === null ? null : <span>{`Source ${number}, cited ${count}×`}</span>;
}
```

**Vue**

```vue
<script setup lang="ts">
import { useRegistryValue } from './useRegistryValue';

const props = defineProps<{ documentId: string; label: string }>();
const usage = useRegistryValue(
  () => props.documentId,
  (registry) => ({
    number: registry?.globalNumber(props.label) ?? null,
    count: registry?.getRefsForLabel(props.label) ?? 0,
  })
);
</script>

<template>
  <span v-if="usage.number !== null">Source {{ usage.number }}, cited {{ usage.count }}×</span>
</template>
```

<!-- /framework-tabs -->

`getRefsForLabel` counts footnote citations in the main text. Citations inside other footnotes are numbered but not counted. For links and images, count the entries in `chunkData` yourself.

<span id="recipe-backlink-panel-via-resolvelinkdef"></span>
<span id="list-the-link-sources"></span>

### Link source list

<!-- framework-tabs -->

**React**

```tsx
import { defaultUrlTransform } from '@ai-markdown/react';
import { useRegistryValue } from './useRegistryValue';

const link: Parameters<typeof defaultUrlTransform>[2] = {
  type: 'element',
  tagName: 'a',
  properties: {},
  children: [],
};

export function SourcePanel({ documentId, labels }: { documentId: string; labels: string[] }) {
  const sources = useRegistryValue(documentId, (registry) =>
    labels.map((label) => {
      const source = registry?.resolveLinkDef(label);
      return { label, title: source?.title, href: source && defaultUrlTransform(source.url, 'href', link) };
    })
  );
  return (
    <ul>
      {sources.map(({ label, title, href }) => (
        <li key={label}>
          {href ? (
            <a href={href} title={title}>
              {label}
            </a>
          ) : (
            label
          )}
        </li>
      ))}
    </ul>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { defaultUrlTransform } from '@ai-markdown/vue';
import { useRegistryValue } from './useRegistryValue';

const props = defineProps<{ documentId: string; labels: string[] }>();
const link: Parameters<typeof defaultUrlTransform>[2] = {
  type: 'element',
  tagName: 'a',
  properties: {},
  children: [],
};
const sources = useRegistryValue(
  () => props.documentId,
  (registry) =>
    props.labels.map((label) => {
      const source = registry?.resolveLinkDef(label);
      return { label, title: source?.title, href: source && defaultUrlTransform(source.url, 'href', link) };
    })
);
</script>

<template>
  <ul>
    <li v-for="{ label, title, href } in sources" :key="label">
      <a v-if="href" :href="href" :title="title">{{ label }}</a>
      <template v-else>{{ label }}</template>
    </li>
  </ul>
</template>
```

<!-- /framework-tabs -->

`resolveLinkDef` returns the address as written, for example `javascript:alert(1)`. Always apply a URL policy before using it. `defaultUrlTransform` is the library's default. If your sections use a custom one, apply that here too. See [URL sanitization](../url-sanitization.md#trusting-defurl-from-usedocumentregistry-without-sanitizing).

<span id="registry-surface-read-only"></span>
<span id="mutating-registry-returned-objects"></span>

## Registry fields and methods

| Field or method                                     | Returns                          | Purpose                                                                                      |
| --------------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------- |
| `chunkOrder`                                        | `readonly symbol[]`              | Mounted sections in document order                                                           |
| `chunkData`                                         | `ReadonlyMap<symbol, ChunkData>` | References and definitions of each section                                                   |
| `labelSet`                                          | `{ footnoteLabels, linkLabels }` | All labels defined in the document, as read-only sets                                        |
| `version`                                           | `number`                         | Increases on every change                                                                    |
| `subscribe(cb)`                                     | `() => void`                     | Calls `cb` after changes; returns unsubscribe                                                |
| `subscribeLabel(kind, label, cb)`                   | `() => void`                     | Follows one `'link'` or `'footnote'` label; images use `'link'`                              |
| `canonicalFootnoteFor(label)`                       | `symbol \| null`                 | The section whose footnote definition is used                                                |
| `canonicalLinkFor(label)`                           | `symbol \| null`                 | The section whose link definition is used                                                    |
| `globalNumber(label)`                               | `number \| null`                 | Footnote number in the document                                                              |
| `resolveLinkDef(label)`                             | `LinkDef \| null`                | `identifier`, unsanitized `url` and optional `title`                                         |
| `getRefsForLabel(label)`                            | `number`                         | Footnote citations in the main text                                                          |
| `globalOccurrenceForRef(chunkSym, label, localIdx)` | `number \| null`                 | Position of one section's citation among all citations of that label; `localIdx` starts at 1 |

Treat everything the registry returns as read-only. Changing a returned `LinkDef` changes it for every reader. The types `Registry`, `ChunkData`, `FootnoteDef`, `LinkDef`, `RefRecord` and `RefKind` are exported from both framework packages.

<span id="label-notification-routing"></span>
<span id="follow-one-label"></span>

### Subscribe to one label

`subscribeLabel` suits a component that shows a single source.

- A link listener runs when the definition in use, its URL or its title changes.
- A footnote listener runs when the definition in use, the number or the citation counts change. This includes renumbering caused by an earlier section.
- Changes that cancel out within the same microtask may not notify.

Use `subscribe` for footnote text, `chunkData` or a view of the whole document.

<span id="whats-not-exposed"></span>

### Internal data

The registry has no public methods to register or change sections, and nothing returns the symbol of the current section. If you are writing a framework adapter, use the [registration contract](core-engine-contracts.md).
