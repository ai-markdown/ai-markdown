# 读取共享引用

[同一条回答的各个分段](../documents-and-references.md)会共享脚注和链接。你可以读取它们，制作来源面板或引用计数。

<span id="reading-the-registry-usedocumentregistry"></span>
<span id="read-shared-references-in-your-own-component"></span>
<span id="读取注册表usedocumentregistry"></span>
<span id="在自己的组件中读取共享引用"></span>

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

在 `AIMarkdownDocuments` 内调用，传入这条回答的 `documentId`。它返回该文档的注册表。在包装组件之外或 ID 为空时，返回 `null`。读取不会给文档增加分段。

如果组件渲染在 `AIMarkdown` 内部，两个参数都从 `useAIMarkdownDocument()` 取得。这样独立组件会得到 `null`。

<span id="subscribe-to-changes"></span>
<span id="reactively-reading-the-registry"></span>
<span id="expecting-registry-to-update-during-a-render"></span>
<span id="响应式读取注册表"></span>
<span id="期望-registry-在渲染期间瞬间更新"></span>
<span id="subscribe-to-updates"></span>
<span id="订阅变化"></span>

## 订阅更新

注册表在分段挂载之后才更新，而且不属于框架的状态。只读取一次的组件会漏掉后到的定义。下面的辅助函数在每次变化后重新读取，把它保存为 `useRegistryValue`：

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

在服务端和水合期间，注册表是空的。

<span id="show-a-footnote-number-or-count"></span>
<span id="recipe-per-label-footnote-number-badge"></span>
<span id="recipe-counting-refs-per-label"></span>
<span id="实战示例按标签显示脚注编号角标"></span>
<span id="实战示例统计单个标签的引用次数"></span>
<span id="footnote-numbers-and-counts"></span>
<span id="显示脚注编号或引用次数"></span>

### 脚注编号与引用次数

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

`getRefsForLabel` 统计正文中的脚注引用。写在其他脚注里的引用有编号，但不计数。链接和图片的引用次数需要自行从 `chunkData` 统计。

<span id="list-the-link-sources"></span>
<span id="recipe-backlink-panel-via-resolvelinkdef"></span>
<span id="实战示例基于-resolvelinkdef-构建引用面板"></span>
<span id="link-source-list"></span>
<span id="列出链接来源"></span>

### 链接来源列表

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

`resolveLinkDef` 返回原文中的地址，可能是 `javascript:alert(1)`，使用之前一定要应用 URL 策略。`defaultUrlTransform` 是库的默认策略。如果各分段使用自定义策略，这里也要使用相同的策略。参见 [URL 清洗](../url-sanitization.md#trusting-defurl-from-usedocumentregistry-without-sanitizing)。

<span id="registry-fields-and-methods"></span>
<span id="registry-surface-read-only"></span>
<span id="mutating-registry-returned-objects"></span>
<span id="registry-接口说明只读"></span>
<span id="registry-接口只读"></span>
<span id="原地修改注册表返回的对象"></span>

## 注册表的字段和方法

| 字段或方法                                          | 返回值                           | 用途                                                             |
| --------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------- |
| `chunkOrder`                                        | `readonly symbol[]`              | 已挂载的分段，按文档顺序排列                                     |
| `chunkData`                                         | `ReadonlyMap<symbol, ChunkData>` | 每个分段的引用和定义                                             |
| `labelSet`                                          | `{ footnoteLabels, linkLabels }` | 文档中定义过的全部标签，类型是只读 Set                           |
| `version`                                           | `number`                         | 每次变化都会增加                                                 |
| `subscribe(cb)`                                     | `() => void`                     | 变化后调用 `cb`，返回取消订阅函数                                |
| `subscribeLabel(kind, label, cb)`                   | `() => void`                     | 跟踪一个 `'link'` 或 `'footnote'` 标签，图片使用 `'link'`        |
| `canonicalFootnoteFor(label)`                       | `symbol \| null`                 | 当前采用的脚注定义来自哪个分段                                   |
| `canonicalLinkFor(label)`                           | `symbol \| null`                 | 当前采用的链接定义来自哪个分段                                   |
| `globalNumber(label)`                               | `number \| null`                 | 脚注在整份文档中的编号                                           |
| `resolveLinkDef(label)`                             | `LinkDef \| null`                | `identifier`、未经清洗的 `url` 和可选的 `title`                  |
| `getRefsForLabel(label)`                            | `number`                         | 正文中的脚注引用次数                                             |
| `globalOccurrenceForRef(chunkSym, label, localIdx)` | `number \| null`                 | 某分段中的一处引用在该标签全部引用中的序号，`localIdx` 从 1 开始 |

注册表返回的内容都应视为只读。修改返回的 `LinkDef` 会影响所有读取者。两个框架的包都导出 `Registry`、`ChunkData`、`FootnoteDef`、`LinkDef`、`RefRecord` 和 `RefKind` 类型。

<span id="follow-one-label"></span>
<span id="label-notification-routing"></span>
<span id="标签通知路由分发机制"></span>
<span id="subscribe-to-one-label"></span>
<span id="只跟踪一个标签"></span>

### 订阅单个标签

只显示一个来源的组件适合使用 `subscribeLabel`。

- 链接的监听函数在采用的定义、URL 或标题变化时执行。
- 脚注的监听函数在采用的定义、编号或引用次数变化时执行，前面的分段引起的重新编号也算在内。
- 同一个微任务内互相抵消的变化可能不会通知。

读取脚注正文、`chunkData` 或整份文档时，请使用 `subscribe`。

<span id="whats-not-exposed"></span>
<span id="哪些内容没有被暴露"></span>
<span id="internal-data"></span>
<span id="哪些内容没有公开"></span>

### 未公开的内容

注册表没有公开注册或修改分段的方法，也无法取得当前分段的 symbol。编写框架适配器时，请看[注册契约](core-engine-contracts.md)。
