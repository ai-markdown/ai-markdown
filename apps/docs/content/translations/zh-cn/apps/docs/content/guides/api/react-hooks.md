# React Hooks

用于自定义组件和封装组件的 Hook，从 `@ai-markdown/react` 导出。Vue 请使用[组合式函数](../../reference/vue.md#composable-reference)。

<span id="choose-a-hook"></span>

## 选择 Hook

| Hook                                                           | 返回内容                 | 调用位置                     |
| -------------------------------------------------------------- | ------------------------ | ---------------------------- |
| [`useAIMarkdownState()`](#useaimarkdownstate)                  | 渲染器的流式状态         | `<AIMarkdown>` 内部          |
| [`useAIMarkdownTheme()`](#useaimarkdowntheme)                  | 字号、样式变体和配色     | `<AIMarkdown>` 内部          |
| [`useAIMarkdownMetadata()`](#useaimarkdownmetadatatmetadata)   | `metadata` prop          | `<AIMarkdown>` 内部          |
| [`useAIMarkdownDocument()`](#useaimarkdowndocument)            | 文档 ID 和锚点前缀       | `<AIMarkdown>` 内部          |
| [`useAIMarkdownBehaviors()`](#useaimarkdownbehaviors)          | 渲染选项和封装组件的分组 | `<AIMarkdown>` 内部          |
| [`useAIMarkdown()`](#useaimarkdown--the-aggregate)             | 以上五个 Context         | `<AIMarkdown>` 内部          |
| [`useSmoothStream()`](#usesmoothstreamoptions)                 | 匀速出现的内容           | 任意组件                     |
| [`useDocumentSmoothStream()`](#usedocumentsmoothstreamoptions) | 各分段依次匀速出现的内容 | `<AIMarkdownDocuments>` 内部 |
| [`useDocumentRegistry()`](document-registry.md)                | 分段之间共享的引用       | `<AIMarkdownDocuments>` 内部 |
| [`useStableValue()`](#usestablevaluetvalue-t)                  | 值相等时返回之前的引用   | 任意组件                     |
| [`useStableRecord()`](#usestablerecordrecord-table)            | 按字段保持引用稳定的对象 | 任意组件                     |

“`<AIMarkdown>` 内部”指由它渲染的组件，例如 `customComponents` 的条目、`Typography` 或光标。在其他位置调用会抛出错误。

<span id="context-hooks"></span>
<span id="the-five-narrow-hooks"></span>
<span id="hooks"></span>
<span id="五个窄订阅-hook"></span>

## 按 Context 订阅的 Hook

以下五个 Hook 各自订阅一个 Context。父组件重新渲染时，子组件仍可能更新。下面的自定义 `pre` 组件同时读取流式状态和主题。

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

| 字段        | 类型      | 说明                        |
| ----------- | --------- | --------------------------- |
| `streaming` | `boolean` | 渲染器收到的 `streaming` 值 |

使用[平滑输出](../smooth-streaming.md#completion-state)时，显示剩余文字期间 `streaming` 仍为 `true`，分段排队时则为 `false`。返回值也包含 [`AIMarkdownStateProvider`](#additive-providers) 添加的分组。

### `useAIMarkdownTheme()`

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

最近的 `<AIMarkdown>` 未传入 `metadata` 时返回 `undefined`，在 `<AIMarkdown>` 外调用会抛出错误。运行时不检查类型参数。参见[元数据](../metadata-context.md)和 [React 类型](../typescript-generics.md#typed-hook)。

### `useAIMarkdownDocument()`

Markdown 标题默认没有 `id`。在自定义组件中添加标题时，传入文档内唯一的名称，例如 `<Heading name="summary">Summary</Heading>`。

```tsx
function Heading({ name, children }: { name: string; children: React.ReactNode }) {
  const { clobberPrefix } = useAIMarkdownDocument();
  return <h2 id={`${clobberPrefix}${name}`}>{children}</h2>;
}
```

| 字段                 | 类型      | 说明                                                                  |
| -------------------- | --------- | --------------------------------------------------------------------- |
| `documentId`         | `string`  | 传入的 ID 或自动生成的 ID                                             |
| `documentIdExplicit` | `boolean` | 是否传入了 ID。自动生成的 ID 不会共享引用                             |
| `clobberPrefix`      | `string`  | 自定义锚点和对应 `#` 链接的前缀。格式可能变化，请从此 Hook 读取       |
| `scope`              | `object`  | 文档的身份标识，例如用作 `WeakMap` 的键。共享引用的分段使用同一个对象 |

### `useAIMarkdownBehaviors()`

返回当前分段的行为选项，未传入的选项会补上默认值。

```tsx
function FormulaHint() {
  const { math } = useAIMarkdownBehaviors();
  return math ? <p>Formulas are supported.</p> : null;
}
```

| 字段                       | 类型                        | 说明                                                                                     |
| -------------------------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| `math`                     | `boolean`                   | [公式渲染](react-props.md#math)                                                          |
| `blockMemo`                | `boolean`                   | [块复用](react-props.md#blockmemo)                                                       |
| `incrementalParse`         | `boolean \| 'conservative'` | [增量解析](react-props.md#incrementalparse)。服务端渲染或关闭 `blockMemo` 时始终完整解析 |
| `preserveOrphanReferences` | `boolean`                   | [保留未引用的脚注](react-props.md#preserveorphanreferences)。渲染时以文档容器的设置为准  |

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

| 选项        | 类型                                     | 默认值       | 说明                                                |
| ----------- | ---------------------------------------- | ------------ | --------------------------------------------------- |
| `content`   | `string`                                 | 必填         | 目前收到的全文                                      |
| `streaming` | `boolean`                                | `false`      | 内容是否仍在到达                                    |
| `pacing`    | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | 节奏预设                                            |
| `onDrained` | `() => void`                             | 无           | 有剩余文字需要显示时，在最后几个字写入 DOM 之前调用 |
| `now`       | `() => number`                           | 系统时钟     | 测试用的时钟                                        |
| `schedule`  | `(callback: () => void) => () => void`   | 动画帧       | 测试用的帧调度器                                    |

把返回的 `content` 和 `streaming` 传给渲染器。流式输入尚未结束时，`flush()` 立即显示已确认的文字，最后一个字仍会暂时保留。参见[停止、立即显示与替换](../smooth-streaming.md#stop-show-now-or-replace)。

### `useDocumentSmoothStream(options)`

在 `<AIMarkdownDocuments>` 内，各分段以空 `content` 挂载即可让[分段内容依次显示](../smooth-streaming.md#reveal-sections-in-order)。Hook 和渲染器要传入相同的 `documentId`。

```tsx
function PacedSection({ id, text, producing }: { id: string; text: string; producing: boolean }) {
  const { content, streaming } = useDocumentSmoothStream({ documentId: id, content: text, streaming: producing });
  return <AIMarkdown content={content} streaming={streaming} documentId={id} />;
}
```

除以上选项外，还接受：

| 选项         | 类型      | 默认值  | 说明                                                   |
| ------------ | --------- | ------- | ------------------------------------------------------ |
| `documentId` | `string`  | 无      | 共享的文档。未设置时，分段独立显示                     |
| `waiting`    | `boolean` | `false` | 保留队列位置。开始输入或结果为空且已结束时设为 `false` |

- 没有文档容器或设置了 `smoothTurnTaking={false}` 时，行为与 `useSmoothStream` 相同。
- 挂载期间保持 `documentId` 不变。切换消息时，把消息 ID 放进 `PacedSection` 的 `key`，让组件重新挂载。
- 排队时 `content` 为 `''`，`streaming` 为 `false`，`flush()` 不起作用。排队期间替换过内容的分段，轮到它显示最终版本时仍可能触发 `onDrained`。

<span id="stability-helpers"></span>

## 引用稳定性工具

### `useStableValue<T>(value: T)`

新值与上次提交的值深度相等时，返回上次的引用。被放弃的渲染不会更新这个引用。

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

只传入封装组件自己处理的字段，在渲染之外为每个键定义策略。Hook 可能返回原对象，需要过滤字段时请在调用前处理。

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
  // Omit the group to keep an outer provider's panel settings.
  const groups = useMemo<AIMarkdownBehaviorGroups>(() => (panel != null ? { panel } : NO_GROUPS), [panel]);
  return (
    <AIMarkdownBehaviorsProvider value={groups}>
      <AIMarkdown {...rest} />
    </AIMarkdownBehaviorsProvider>
  );
}
```

- 状态 Provider 保留 `streaming`，行为 Provider 保留 `math`、`blockMemo`、`incrementalParse` 和 `preserveOrphanReferences`。
- 传入保留名称会产生类型错误。运行时这些值由 `<AIMarkdown>` 提供。
- `value` 要保持稳定。新对象会更新所有读取该 Context 的组件。
- 不要传递随每个 token 变化的数据，请使用[元数据](../metadata-context.md#frequently-changing-values)。
- 通过[一个带类型的 Hook](../typescript-generics.md#behavior-groups) 读取分组，并在其中填入默认值。

<span id="group-key-registration"></span>
<span id="group-key-registry"></span>
<span id="组键注册表"></span>

### 分组键注册

分组键按 Context 区分，只有同一 Context 内重名时，内层 Provider 才会覆盖整个同名分组，且不会发出警告。发布的封装包通过 PR 在这里登记自己的键。应用请使用 `chatPanel` 这类具体的名称。

| 分组键      | Context   | 所有者                       |
| ----------- | --------- | ---------------------------- |
| `codeBlock` | behaviors | `@ai-markdown/react-mantine` |

已登记的键在同一主版本内不会成为内置键。
