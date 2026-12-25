# React Hooks 与 Provider

在自定义组件中读取渲染器状态、控制文字显示的节奏，或向下传递封装层自己的选项。本页的 Hooks 都从 `@ai-markdown/react` 导出。组件 props 见 [React props](react-props.md)，Vue 有自己的[组合式函数](../../reference/vue.md#composable-reference)。

<span id="choose-a-hook"></span>

## 选择 Hook

| 需要什么                       | 使用                                                                              | 调用位置                     |
| ------------------------------ | --------------------------------------------------------------------------------- | ---------------------------- |
| 回答是否仍在接收               | [`useAIMarkdownState()`](#the-five-narrow-hooks)                                  | `<AIMarkdown>` 内部          |
| 字号、变体或配色               | [`useAIMarkdownTheme()`](#the-five-narrow-hooks)                                  | `<AIMarkdown>` 内部          |
| 消息 ID、回调等应用数据        | [`useAIMarkdownMetadata()`](#useaimarkdownmetadatatmetadata)                      | `<AIMarkdown>` 内部          |
| 文档 ID 或锚点前缀             | [`useAIMarkdownDocument()`](#the-five-narrow-hooks)                               | `<AIMarkdown>` 内部          |
| 渲染开关或封装层的选项         | [`useAIMarkdownBehaviors()`](#the-five-narrow-hooks)                              | `<AIMarkdown>` 内部          |
| 在自己的渲染组件中平稳显示文字 | [`useSmoothStream()`](#pacing-hooks)                                              | 渲染 Markdown 的组件         |
| 同上，并让多个 chunk 轮流显示  | [`useDocumentSmoothStream()`](#pacing-hooks)                                      | `<AIMarkdownDocuments>` 内部 |
| chunk 之间共享的定义和脚注编号 | [`useDocumentRegistry()`](../../reference/react.md#usedocumentregistrydocumentid) | `<AIMarkdownDocuments>` 内部 |
| 值相等时保持同一引用           | [`useStableValue()`](#usestablevaluetvalue-t)                                     | 任意组件                     |

“`<AIMarkdown>` 内部”指由它渲染的组件，包括 `customComponents` 的条目、`Typography`、`ExtraStyles`、光标，以及它们的子组件。与 `<AIMarkdown>` 并列的组件不能使用这些 Hooks，调用时会抛出错误。

## Hooks

<span id="the-five-narrow-hooks"></span>

### 五个窄订阅 Hook

每个 Hook 只订阅一个 Context，其他 Context 变化时不会收到通知。不过，父组件渲染时仍可能带动你的组件重新渲染。

| Hook                                 | 返回内容                                                                           |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `useAIMarkdownState()`               | `{ streaming, …extension state groups }`                                           |
| `useAIMarkdownTheme()`               | `{ fontSize, variant, colorScheme }`                                               |
| `useAIMarkdownDocument()`            | `{ documentId, documentIdExplicit, clobberPrefix, scope }`                         |
| `useAIMarkdownBehaviors()`           | `{ math, blockMemo, incrementalParse, preserveOrphanReferences, …wrapper groups }` |
| `useAIMarkdownMetadata<TMetadata>()` | `TMetadata \| undefined`                                                           |

下面的引用块从主题取得类名，从消息取得来源。改变 `dark` 会通知主题 Hook，传入新的 `meta` 对象会通知元数据 Hook，两者都不会重新解析文字。

```tsx
import AIMarkdown, {
  useAIMarkdownMetadata,
  useAIMarkdownTheme,
  type AIMarkdownCustomComponents,
} from '@ai-markdown/react';

interface MessageMeta {
  source: string;
}

const Quote: NonNullable<AIMarkdownCustomComponents['blockquote']> = ({ node, children, ...props }) => {
  const { colorScheme } = useAIMarkdownTheme();
  const message = useAIMarkdownMetadata<MessageMeta>();
  return (
    <blockquote {...props} className={`quote-${colorScheme}`}>
      {children}
      {message && <footer>Source: {message.source}</footer>}
    </blockquote>
  );
};

const COMPONENTS = { blockquote: Quote } satisfies AIMarkdownCustomComponents;

export function Answer({ text, dark, meta }: { text: string; dark: boolean; meta: MessageMeta }) {
  return (
    <AIMarkdown content={text} colorScheme={dark ? 'dark' : 'light'} metadata={meta} customComponents={COMPONENTS} />
  );
}
```

依赖生成进度的组件以同样方式读取状态 Hook：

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

字段说明：

| 字段                                            | 来源 Hook                  | 类型                        | 说明                                                                                                                                                               |
| ----------------------------------------------- | -------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `streaming`                                     | `useAIMarkdownState()`     | `boolean`                   | 内容是否仍在到达，取自传给渲染器的值。                                                                                                                             |
| `fontSize`                                      | `useAIMarkdownTheme()`     | `string`                    | 解析后的 CSS 长度，数字 prop 已转换为像素。                                                                                                                        |
| `variant`                                       | `useAIMarkdownTheme()`     | `AIMarkdownVariant`         | 当前排版变体。                                                                                                                                                     |
| `colorScheme`                                   | `useAIMarkdownTheme()`     | `AIMarkdownColorScheme`     | 当前配色方案。                                                                                                                                                     |
| `documentId`                                    | `useAIMarkdownDocument()`  | `string`                    | 你传入的 ID，或由 `useId()` 生成的 ID。                                                                                                                            |
| `documentIdExplicit`                            | `useAIMarkdownDocument()`  | `boolean`                   | ID 是否由你传入。自动生成的 ID 不会加入共享文档。                                                                                                                  |
| `clobberPrefix`                                 | `useAIMarkdownDocument()`  | `string`                    | 本文档中 id 与 `#` 链接的前缀。组件要创建锚点时请使用它。具体形式可能随版本变化，不要自行拼接。                                                                    |
| `scope`                                         | `useAIMarkdownDocument()`  | `object`                    | 用于保存整个文档共有状态的身份对象，例如作为 `WeakMap` 的键。在 `<AIMarkdownDocuments>` 内共用显式 `documentId` 的渲染器共享同一个对象，其他渲染器各有自己的对象。 |
| `math`、`blockMemo`、`preserveOrphanReferences` | `useAIMarkdownBehaviors()` | `boolean`                   | 应用默认值之后实际生效的值，名称与 props 相同。                                                                                                                    |
| `incrementalParse`                              | `useAIMarkdownBehaviors()` | `boolean \| 'conservative'` | 应用默认值之后实际生效的值。                                                                                                                                       |

<span id="useaimarkdown--the-aggregate"></span>

### `useAIMarkdown()` — 聚合 Hook

一次返回全部五项：

```tsx
const { document, metadata, state, theme, behaviors } = useAIMarkdown();
```

它会订阅**全部五个 Context**，任何一个变化都会重新渲染，包括每次 `streaming` 变化。对于出现次数多或渲染开销大的组件，请使用窄订阅 Hook。

### `useAIMarkdownMetadata<TMetadata>()`

返回最近的 `<AIMarkdown>` 收到的 `metadata`，没有传入时返回 `undefined`。类型参数是你的断言，运行时不会检查。

这个值会原样传递。内容不变时请复用同一个对象，内容变化时传入新对象。就地修改 ref 或对象不会通知 React。包含回调、两条消息和实时 Store 的完整示例见 [React 元数据](../metadata-context.md)。

<span id="pacing-hooks"></span>

## 节奏控制 Hooks

需要由自己的组件渲染 Markdown 时使用。其他情况下，[`<AIMarkdownSmoothStream>`](../../reference/react.md#aimarkdownsmoothstream) 用更少的代码就能做到。不要对同一段文字同时使用两者。

`useSmoothStream` 返回当前可见的文字、在显示追上之前一直为 `true` 的 `streaming`，以及 `flush()`：

```tsx
import AIMarkdown, { useSmoothStream } from '@ai-markdown/react';

interface AnswerProps {
  source: string;
  receiving: boolean;
  onShown: () => void;
}

export function Answer({ source, receiving, onShown }: AnswerProps) {
  const { content, streaming, flush } = useSmoothStream({
    content: source,
    streaming: receiving,
    onDrained: onShown,
  });
  return (
    <>
      <AIMarkdown content={content} streaming={streaming} />
      {streaming && (
        <button type="button" onClick={flush}>
          Show received text
        </button>
      )}
    </>
  );
}
```

渲染时始终使用返回的 `content` 和 `streaming`，不要用源数据的值。`flush()` 会立即显示已收到的文字。它不会停止请求，最后一个字符也可能要等到数据源结束才显示。

**`onDrained` 何时触发**：每一轮触发一次，时间是 `streaming` 设为 `false`，且剩余文字全部显示之后。数据源结束后，用 `flush()` 显示剩余文字也算。下列情况不会触发：

- 挂载时就有的文字，或空回答；
- 数据源仍在输出时，显示暂时追上；
- 可见文字被替换，例如点击“重新生成”。

保存回答或报告错误应以请求结果为准，不要依赖这个回调。

`useDocumentSmoothStream` 另外接受 `documentId` 和 `waiting`。在 `<AIMarkdownDocuments>` 中，ID 相同的 chunk 按挂载顺序依次显示，因此某个 chunk 的 `onDrained` 可能在它自己的数据源结束很久之后才触发。Hook 和渲染器要使用同一个 `documentId`。请求尚未开始的空 chunk 应设置 `waiting`。

每个选项、默认值和数值控制见[平滑输出 API](../smooth-streaming.md#api-reference)。

<span id="stability-helpers"></span>

## 引用稳定性工具

以下 Hooks 可用于任意 React 组件，主要在编写封装层时用到。

### `useStableValue<T>(value: T)`

把新值与上次提交的值做深比较，相等时返回旧引用，这样就能放进 `useMemo` 和 `useEffect` 的依赖。每次渲染都会比较，因此不要用于大型对象，也不要修改返回的对象。

```tsx
import { useStableValue } from '@ai-markdown/react';

export function useStableConfig(config: { compact: boolean }) {
  return useStableValue(config);
}
```

### `useStableRecord(record, table)`

为一组 props 中的每个键指定处理方式：

- `DEEP_EQUAL`：深比较相等时返回之前的引用，用于纯数据。
- `WARN_ONLY`：原样传递，引用反复变化时在开发环境给出警告，用于函数和组件。
- `PASS_THROUGH`：不做处理，`metadata` 就采用这种方式。

表中没有列出的键不会出现在结果里。策略表应定义在模块作用域，并且只包含封装层自己处理的 props。转发给 `<AIMarkdown>` 的 props 已由它处理。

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

<span id="additive-providers"></span>

## 附加 Provider

`AIMarkdownBehaviorsProvider` 和 `AIMarkdownStateProvider` 会把你自己的分组加入 `useAIMarkdownBehaviors()` 和 `useAIMarkdownState()` 的返回值。前者用于封装层组件的选项，后者用于“已中止”“推理中”等消息阶段。Provider 要放在 `<AIMarkdown>` **外层**：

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
  // 未传该 prop → 不提供任何分组（外层应用级 Provider 的
  // `panel` 分组因此仍然可见）；传入的 prop 按内层优先规则生效。
  const groups = useMemo<AIMarkdownBehaviorGroups>(() => (panel != null ? { panel } : NO_GROUPS), [panel]);
  return (
    <AIMarkdownBehaviorsProvider value={groups}>
      <AIMarkdown {...rest} />
    </AIMarkdownBehaviorsProvider>
  );
}
```

- **内置键已保留。** `streaming` 和四个行为 props 只能由 `<AIMarkdown>` 提供。把它们传给 Provider 会产生类型错误，运行时也不起作用。
- **以内层 Provider 为准**，前提是两层使用了相同的分组键。
- **保持 `value` 稳定**，如上例的 `useMemo`。新对象会通知这个 Context 的所有读取者。
- **不要用 Provider 传递逐 token 变化的数据**，否则每个 token 都会让所有读取者重新渲染。请使用[元数据中的 Store](../metadata-context.md#stable-containers-and-live-subscriptions)。
- **只在一处应用默认值。** 用自己的 Hook 读取分组并补上默认值，`useMantineCodeBlockOptions()` 就是这样做的。参见[为行为分组声明类型](../typescript-generics.md#behavior-groups)。

<span id="group-key-registry"></span>

### 组键注册表

在每个 Context 中，所有封装层和应用共用一个命名空间，重复的键会被**静默**覆盖。封装包发布前，请通过 PR 在这里登记自己的键。应用应使用自己的名称，例如用 `chatPanel` 而不是 `panel`。

| 组键        | 所属 Context | 维护方                       |
| ----------- | ------------ | ---------------------------- |
| `codeBlock` | behaviors    | `@ai-markdown/react-mantine` |

**预留策略**：在同一个稳定主版本内，已登记的键不会变成内置键，否则会破坏使用它的封装层。预发布阶段的 API 仍可能变化。
