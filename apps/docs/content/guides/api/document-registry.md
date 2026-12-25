# Shared references

`useDocumentRegistry` reads the footnotes and links that the sections of a [split document](../documents-and-references.md) share. Use it for a source panel or a citation count.

- **Read-only** - it returns definitions, numbers and counts, and cannot change them.
- **Updated after mounting** - empty on the server and during hydration.
- **Unsanitized addresses** - links are returned as written. Apply a URL policy before using them.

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

Call it inside `AIMarkdownDocuments` with the `documentId` of the sections. It returns `null` outside the document wrapper and for an empty ID. In a component inside `AIMarkdown`, pass both values from `useAIMarkdownDocument()`.

<span id="reactively-reading-the-registry"></span>
<span id="expecting-registry-to-update-during-a-render"></span>
<span id="subscribe-to-changes"></span>

## Subscribe to updates

The registry changes outside the state of the framework. This helper reads a value again after every change:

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

`getRefsForLabel` counts citations in the main text. Citations inside other footnotes are not counted. For links and images, count the entries in `chunkData`.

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

`resolveLinkDef` returns the address as written, for example `javascript:alert(1)`. Pass it through `defaultUrlTransform` or your own [`urlTransform`](../url-sanitization.md#urls-in-the-document-registry).

<span id="registry-surface-read-only"></span>
<span id="mutating-registry-returned-objects"></span>

## Registry fields and methods

| Field or method                                     | Returns                          | Description                                                                                  |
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

Do not change returned objects, because all readers share them. Both framework packages export the types `Registry`, `ChunkData`, `FootnoteDef`, `LinkDef`, `RefRecord` and `RefKind`.

<span id="label-notification-routing"></span>
<span id="follow-one-label"></span>

### Subscribe to one label

`subscribeLabel` suits a component that shows a single source.

| Kind         | Runs when                                                     |
| ------------ | ------------------------------------------------------------- |
| `'link'`     | The definition in use, its URL or its title changes           |
| `'footnote'` | The definition in use, its number or a citation count changes |

Use `subscribe` for footnote text and `chunkData`.

<span id="whats-not-exposed"></span>

### Internal data

There are no public methods to register or change sections. Framework adapters use the [registration contract](core-engine-contracts.md).
