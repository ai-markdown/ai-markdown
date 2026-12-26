# 共享引用

`useDocumentRegistry` 读取[分段文档](../documents-and-references.md)共享的脚注和链接，适合制作来源面板或引用计数。

- **只读**：返回定义、编号和次数，不能修改。
- **挂载后更新**：每个分段挂载后才会登记自己的定义和引用。
- **地址未经清洗**：链接按原样返回，使用前需要应用 URL 规则。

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

在 `AIMarkdownDocuments` 内传入各分段共用的显式 `documentId`。在 `AIMarkdown` 内部，请传入 `useAIMarkdownDocument()` 返回的 `documentId` 和 `documentIdExplicit`，以排除自动生成的 ID。在文档容器外、ID 为空或 `documentIdExplicit` 为 `false` 时，注册表为 `null`。

<span id="subscribe-to-updates"></span>
<span id="reactively-reading-the-registry"></span>
<span id="expecting-registry-to-update-during-a-render"></span>
<span id="subscribe-to-changes"></span>
<span id="响应式读取注册表"></span>
<span id="期望-registry-在渲染期间瞬间更新"></span>
<span id="订阅变化"></span>

## 订阅更新

组件水合时，其他分段可能已经挂载。为了匹配服务端 HTML，`useRegistryValue` 在服务端和水合时都向 `select` 传入 `null`。注册表版本从 `0` 开始，所以示例用 `-1` 标记初始快照。

<!-- framework-tabs -->

**React**

```tsx
// useRegistryValue.ts
import { useSyncExternalStore } from 'react';
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

export function useRegistryValue<T>(documentId: string, select: (registry: Registry | null) => T): T {
  const registry = useDocumentRegistry(documentId);
  const version = useSyncExternalStore(
    (notify) => (registry ? registry.subscribe(notify) : () => {}),
    () => registry?.version ?? 0,
    () => -1
  );
  return select(version === -1 ? null : registry);
}
```

**Vue**

```ts
// useRegistryValue.ts
import { computed, onMounted, shallowRef, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue';
import { useDocumentRegistry, type Registry } from '@ai-markdown/vue';

export function useRegistryValue<T>(
  documentId: MaybeRefOrGetter<string>,
  select: (registry: Registry | null) => T
): ComputedRef<T> {
  const registry = useDocumentRegistry(documentId);
  const version = shallowRef(-1);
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
  return computed(() => select(version.value === -1 ? null : registry.value));
}
```

<!-- /framework-tabs -->

<span id="footnote-numbers-and-counts"></span>
<span id="recipe-per-label-footnote-number-badge"></span>
<span id="recipe-counting-refs-per-label"></span>
<span id="show-a-footnote-number-or-count"></span>
<span id="实战示例按标签显示脚注编号角标"></span>
<span id="实战示例统计单个标签的引用次数"></span>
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

- **脚注**：`getRefsForLabel(label)` 统计正文中的引用次数，不包括其他脚注中的引用。
- **链接和图片**：从 `registry.resolveLinkDef(label)?.identifier` 取得规范化的标签。遍历 `registry.chunkData.values()` 中各分段的 `refs`，统计 `ref.label` 匹配且 `ref.kind` 为 `'link'` 或 `'image'` 的条目。脚注内的链接和图片引用不会记录。

<span id="link-source-list"></span>
<span id="recipe-backlink-panel-via-resolvelinkdef"></span>
<span id="list-the-link-sources"></span>
<span id="实战示例基于-resolvelinkdef-构建引用面板"></span>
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
      const href = source && defaultUrlTransform(source.url, 'href', link);
      return { label, title: source?.title, href: href?.startsWith('#') ? undefined : href };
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
      const href = source && defaultUrlTransform(source.url, 'href', link);
      return { label, title: source?.title, href: href?.startsWith('#') ? undefined : href };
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

`resolveLinkDef(label)` 返回链接定义，找不到时返回 `null`。定义中的 `url` 未经清洗，渲染链接前请先交给 `defaultUrlTransform` 或自己的 [`urlTransform`](../url-sanitization.md#urls-in-the-document-registry) 处理。

对于 `#part` 这样的页内链接，面板只显示标签文字。要跳转到目标元素，请使用它渲染后的 `id`，其中包含文档的 [`clobberPrefix`](../documents-and-references.md#long-ids)。

<span id="registry-fields-and-methods"></span>
<span id="registry-surface-read-only"></span>
<span id="mutating-registry-returned-objects"></span>
<span id="registry-接口说明只读"></span>
<span id="registry-接口只读"></span>
<span id="原地修改注册表返回的对象"></span>

## 注册表的字段和方法

| 字段或方法                                          | 返回值                           | 说明                                                         |
| --------------------------------------------------- | -------------------------------- | ------------------------------------------------------------ |
| `chunkOrder`                                        | `readonly symbol[]`              | 已挂载的分段，按文档顺序排列                                 |
| `chunkData`                                         | `ReadonlyMap<symbol, ChunkData>` | 每个分段的引用和定义                                         |
| `labelSet`                                          | `{ footnoteLabels, linkLabels }` | 文档中定义的全部标签，只读集合                               |
| `version`                                           | `number`                         | 每次变化时递增                                               |
| `subscribe(cb)`                                     | `() => void`                     | 变化后调用 `cb`，返回取消订阅函数                            |
| `subscribeLabel(kind, label, cb)`                   | `() => void`                     | 跟踪一个 `'link'` 或 `'footnote'` 标签，图片使用 `'link'`    |
| `canonicalFootnoteFor(label)`                       | `symbol \| null`                 | 提供当前脚注定义的分段                                       |
| `canonicalLinkFor(label)`                           | `symbol \| null`                 | 提供当前链接定义的分段                                       |
| `globalNumber(label)`                               | `number \| null`                 | 脚注在文档中的编号                                           |
| `resolveLinkDef(label)`                             | `LinkDef \| null`                | `identifier`、未经清洗的 `url` 和可选的 `title`              |
| `getRefsForLabel(label)`                            | `number`                         | 正文中的脚注引用次数                                         |
| `globalOccurrenceForRef(chunkSym, label, localIdx)` | `number \| null`                 | 某个分段的引用在该标签全部引用中的次序，`localIdx` 从 1 开始 |

不要修改返回的对象，它们由所有读取者共用。两个框架包都导出 `Registry`、`ChunkData`、`FootnoteDef`、`LinkDef`、`RefRecord` 和 `RefKind` 类型。

<span id="subscribe-to-one-label"></span>
<span id="label-notification-routing"></span>
<span id="follow-one-label"></span>
<span id="标签通知路由分发机制"></span>
<span id="只跟踪一个标签"></span>

### 订阅单个标签

`subscribeLabel` 适合只显示一个来源的组件。

| 类型         | 触发条件                                                                 |
| ------------ | ------------------------------------------------------------------------ |
| `'link'`     | 提供定义的分段、URL 或标题发生变化                                       |
| `'footnote'` | 提供定义的分段、脚注编号、引用次数或某个分段内引用的全局序号范围发生变化 |

同一批变化相互抵消时，标签订阅可能不会触发。读取脚注正文和 `chunkData` 时请使用 `subscribe`。

<span id="internal-data"></span>
<span id="whats-not-exposed"></span>
<span id="哪些内容没有被暴露"></span>
<span id="哪些内容没有公开"></span>

### 未公开的内容

没有用于注册或修改分段的公开方法。框架适配器请使用[注册契约](core-engine-contracts.md)。
