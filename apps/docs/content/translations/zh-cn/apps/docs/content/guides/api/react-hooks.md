# React Hooks

用于自定义组件和封装组件的 Hook，从 `@ai-markdown/react` 导出。Vue 请使用[组合式函数](../../reference/vue.md#composable-reference)。

<span id="choose-a-hook"></span>

## 选择 Hook

| Hook                                                           | 返回内容                 | 调用位置                     |
| -------------------------------------------------------------- | ------------------------ | ---------------------------- |
| [`useAIMarkdownState()`](#useaimarkdownstate)                  | 内容是否仍在到达         | `<AIMarkdown>` 内部          |
| [`useAIMarkdownTheme()`](#useaimarkdowntheme)                  | 字号、样式变体和配色     | `<AIMarkdown>` 内部          |
| [`useAIMarkdownMetadata()`](#useaimarkdownmetadatatmetadata)   | `metadata` prop          | `<AIMarkdown>` 内部          |
| [`useAIMarkdownDocument()`](#useaimarkdowndocument)            | 文档 ID 和锚点前缀       | `<AIMarkdown>` 内部          |
| [`useAIMarkdownBehaviors()`](#useaimarkdownbehaviors)          | 渲染选项和封装组件的分组 | `<AIMarkdown>` 内部          |
| [`useSmoothStream()`](#usesmoothstreamoptions)                 | 匀速出现的内容           | 任意组件                     |
| [`useDocumentSmoothStream()`](#usedocumentsmoothstreamoptions) | 各分段依次匀速出现的内容 | `<AIMarkdownDocuments>` 内部 |
| [`useDocumentRegistry()`](document-registry.md)                | 分段之间共享的引用       | `<AIMarkdownDocuments>` 内部 |
| [`useStableValue()`](#usestablevaluetvalue-t)                  | 值相等时返回之前的引用   | 任意组件                     |

“`<AIMarkdown>` 内部”指由它渲染的组件，例如 `customComponents` 的条目、`Typography` 或光标。在其他位置调用会抛出错误。

<span id="context-hooks"></span>
<span id="the-five-narrow-hooks"></span>
<span id="hooks"></span>
<span id="五个窄订阅-hook"></span>

## 按 Context 订阅的 Hook

每个 Hook 只在自己的值变化时更新组件。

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

| 字段        | 类型      | 说明             |
| ----------- | --------- | ---------------- |
| `streaming` | `boolean` | 内容是否仍在到达 |

返回值也包含 [`AIMarkdownStateProvider`](#additive-providers) 添加的分组。

### `useAIMarkdownTheme()`

```tsx
function Chart() {
  const { colorScheme } = useAIMarkdownTheme();
  return <div className={colorScheme === 'dark' ? 'chart-dark' : 'chart'} />;
}
```

| 字段          | 类型                    | 说明             |
| ------------- | ----------------------- | ---------------- |
| `fontSize`    | `string`                | 带单位的基准字号 |
| `variant`     | `AIMarkdownVariant`     | 样式变体         |
| `colorScheme` | `AIMarkdownColorScheme` | 配色             |

### `useAIMarkdownMetadata<TMetadata>()`

```tsx
function Source() {
  const meta = useAIMarkdownMetadata<{ sourceName: string }>();
  return meta ? <cite>{meta.sourceName}</cite> : null;
}
```

返回最近的 `<AIMarkdown>` 的 `metadata`，未设置时返回 `undefined`。类型参数不会在运行时检查。参见[元数据](../metadata-context.md)和 [React 类型](../typescript-generics.md#typed-hook)。

### `useAIMarkdownDocument()`

```tsx
function Heading({ id, children }: { id: string; children: React.ReactNode }) {
  const { clobberPrefix } = useAIMarkdownDocument();
  return <h2 id={`${clobberPrefix}${id}`}>{children}</h2>;
}
```

| 字段                 | 类型      | 说明                                                                  |
| -------------------- | --------- | --------------------------------------------------------------------- |
| `documentId`         | `string`  | 传入的 ID 或自动生成的 ID                                             |
| `documentIdExplicit` | `boolean` | 是否传入了 ID。自动生成的 ID 不会共享引用                             |
| `clobberPrefix`      | `string`  | 文档中所有 ID 和 `#` 链接的前缀。格式可能变化，不要自行拼接           |
| `scope`              | `object`  | 文档的身份标识，例如用作 `WeakMap` 的键。共享引用的分段使用同一个对象 |

### `useAIMarkdownBehaviors()`

```tsx
function FormulaHint() {
  const { math } = useAIMarkdownBehaviors();
  return math ? <p>Formulas are supported.</p> : null;
}
```

| 字段                       | 类型                        | 说明                                                                         |
| -------------------------- | --------------------------- | ---------------------------------------------------------------------------- |
| `math`                     | `boolean`                   | 生效的 [`math`](react-props.md#math)                                         |
| `blockMemo`                | `boolean`                   | 生效的 [`blockMemo`](react-props.md#blockmemo)                               |
| `incrementalParse`         | `boolean \| 'conservative'` | 生效的 [`incrementalParse`](react-props.md#incrementalparse)                 |
| `preserveOrphanReferences` | `boolean`                   | 生效的 [`preserveOrphanReferences`](react-props.md#preserveorphanreferences) |

返回值也包含 [`AIMarkdownBehaviorsProvider`](#additive-providers) 添加的分组。

<span id="useaimarkdown--the-aggregate"></span>

### `useAIMarkdown()` — 聚合 Hook

一次返回以上五项：

```tsx
const { document, metadata, state, theme, behaviors } = useAIMarkdown();
```

任何一项变化都会更新组件。出现次数较多的组件请使用单独的 Hook。

<span id="smooth-output-hooks"></span>
<span id="pacing-hooks"></span>
<span id="节奏控制-hooks"></span>

## 平滑输出 Hook

由自己的组件渲染 Markdown 时使用。其他情况请使用 [`<AIMarkdownSmoothStream>`](../smooth-streaming.md)。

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

| 选项        | 类型                                     | 默认值       | 说明                       |
| ----------- | ---------------------------------------- | ------------ | -------------------------- |
| `content`   | `string`                                 | 必填         | 目前收到的全文             |
| `streaming` | `boolean`                                | `false`      | 内容是否仍在到达           |
| `pacing`    | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | 节奏预设                   |
| `onDrained` | `() => void`                             | 无           | 未显示的文字全部出现后执行 |
| `now`       | `() => number`                           | 系统时钟     | 测试用的时钟               |
| `schedule`  | `(callback) => () => void`               | 动画帧       | 测试用的帧调度器           |

返回 `{ content, streaming, flush }`：可见的文字、文字是否仍在出现，以及立即显示剩余文字的函数。参见[平滑输出](../smooth-streaming.md#api-reference)。

### `useDocumentSmoothStream(options)`

让同一文档的分段依次显示。Hook 和渲染器要传入相同的 `documentId`：

```tsx
function PacedSection({ id, text, producing }: { id: string; text: string; producing: boolean }) {
  const { flush, ...smooth } = useDocumentSmoothStream({ documentId: id, content: text, streaming: producing });
  return <AIMarkdown {...smooth} documentId={id} />;
}
```

除以上选项外，还接受：

| 选项         | 类型      | 默认值  | 说明                               |
| ------------ | --------- | ------- | ---------------------------------- |
| `documentId` | `string`  | 无      | 共享的文档。未设置时，分段独立显示 |
| `waiting`    | `boolean` | `false` | 为空分段保留队列位置               |

<span id="stability-helpers"></span>

## 引用稳定性工具

### `useStableValue<T>(value: T)`

新值与之前的值深度相等时，返回之前的引用：

```tsx
import { useStableValue } from '@ai-markdown/react';

export function useStableConfig(config: { compact: boolean }) {
  return useStableValue(config);
}
```

每次渲染都会比较，不适合较大的对象。不要修改返回的对象。

### `useStableRecord(record, table)`

对一组 props 逐个应用策略：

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

| 策略           | 行为                                       | 适用于       |
| -------------- | ------------------------------------------ | ------------ |
| `DEEP_EQUAL`   | 值深度相等时保留之前的引用                 | 普通数据     |
| `WARN_ONLY`    | 直接传递，引用反复变化时在开发环境给出警告 | 函数和组件   |
| `PASS_THROUGH` | 直接传递                                   | 不透明的数据 |

策略表要在渲染之外定义，不在表中的键会被丢弃。`<AIMarkdown>` 已经对自己的 props 做了这项处理。

<span id="additive-providers"></span>

## 附加 Provider

`AIMarkdownBehaviorsProvider` 和 `AIMarkdownStateProvider` 可以向 `useAIMarkdownBehaviors()` 和 `useAIMarkdownState()` 添加分组，适合传递封装组件的选项或自定义的消息状态。把它们放在 `<AIMarkdown>` 外层：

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

- `streaming` 和四个行为 props 是保留名称。传入它们会产生类型错误，运行时不起作用。
- 两个 Provider 使用相同的键时，内层生效。
- `value` 要保持稳定。新对象会更新所有读取该 Context 的组件。
- 不要传递随每个 token 变化的数据，请使用[元数据](../metadata-context.md#frequently-changing-values)。
- 通过[一个带类型的 Hook](../typescript-generics.md#behavior-groups) 读取分组，并在其中填入默认值。

<span id="group-key-registration"></span>
<span id="group-key-registry"></span>
<span id="组键注册表"></span>

### 分组键注册

分组键共用一个命名空间，重名时会被直接覆盖，没有警告。发布的封装包通过 PR 在这里登记自己的键。应用请使用 `chatPanel` 这类具体的名称。

| 分组键      | Context   | 所有者                       |
| ----------- | --------- | ---------------------------- |
| `codeBlock` | behaviors | `@ai-markdown/react-mantine` |

已登记的键在同一主版本内不会成为内置键。
