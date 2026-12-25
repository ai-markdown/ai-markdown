# React TypeScript 类型

`AIMarkdown` 只有一个类型参数 `TMetadata`，即 `metadata` prop 的类型，`AIMarkdownSmoothStream` 也是如此。其他 props 的类型都是固定的。Vue 的写法见[上下文与类型](../reference/vue.md)。

```ts
function AIMarkdown<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(
  props: AIMarkdownProps<TMetadata>
): ReactElement;
```

<span id="derive-metadata-from-a-message-type"></span>
<span id="metadata-types"></span>
<span id="从消息类型推导元数据"></span>

## 元数据类型

<span id="extending-metadata"></span>
<span id="扩展元数据"></span>

从应用已有的消息类型出发，挑出自定义组件需要的字段：

```tsx
import AIMarkdown, { useAIMarkdownMetadata } from '@ai-markdown/react';

interface Message {
  id: string;
  text: string;
  sourceName: string;
}

// 复用消息的字段类型，再加上回调。
type AnswerMeta = Pick<Message, 'id' | 'sourceName'> & {
  onOpenSource: (id: string) => void;
};

export const useAnswerMeta = () => useAIMarkdownMetadata<AnswerMeta>();

export function Answer({ message, onOpenSource }: { message: Message; onOpenSource: (id: string) => void }) {
  // 编译通过：AnswerMeta 的字段齐全。
  return (
    <AIMarkdown<AnswerMeta>
      content={message.text}
      metadata={{ id: message.id, sourceName: message.sourceName, onOpenSource }}
    />
  );
}

export function BrokenAnswer({ message }: { message: Message }) {
  return (
    <AIMarkdown<AnswerMeta>
      content={message.text}
      // @ts-expect-error 缺少 onOpenSource。
      metadata={{ id: message.id, sourceName: message.sourceName }}
    />
  );
}
```

请写出 `<AIMarkdown<AnswerMeta>` 中的类型参数。省略时，TypeScript 会根据传入的对象推导类型，缺少字段也不会报错。

元数据使用普通的 `type` 或 `interface` 即可，不要继承 `AIMarkdownMetadata`。它是 `Record<string, any>`，继承之后，拼错的字段会被当作 `any` 而通过编译。

<span id="read-it-through-one-hook"></span>
<span id="typed-hook"></span>
<span id="通过一个-hook-读取"></span>

## 封装 Hook

<span id="the-assertion-problem-and-where-it-lives-now"></span>
<span id="asserting-a-wider-tmetadata-than-the-provider-supplies"></span>
<span id="断言问题及其当前的归属位置"></span>
<span id="断言的-tmetadata-范围大于-provider-提供的实际数据"></span>

```tsx
function SourceLabel() {
  const meta = useAnswerMeta(); // AnswerMeta | undefined
  if (!meta) return null;
  return <cite>{meta.sourceName}</cite>; // 此处的 sourceName 是 string
}
```

`useAIMarkdownMetadata` 的类型参数是一种断言。TypeScript 不知道组件最终位于哪个 `<AIMarkdown>` 中，所以即使渲染器漏传了 `onOpenSource`，读取它仍能通过编译，运行时得到的却是 `undefined`。请像上面的 `useAnswerMeta` 那样，在传入数据的组件旁导出一个 Hook，两边不一致时就容易发现。

即便如此也要处理 `undefined`，因为渲染器可能根本没有收到元数据。作用域和更新见 [消息数据](metadata-context.md)。

<span id="preserve-inference-in-wrappers"></span>
<span id="generic-wrapper-components"></span>
<span id="在封装层中保留类型推导"></span>

## 泛型封装组件

把类型参数继续传下去。`memo` 会丢掉它，因此导出组件时要恢复签名：

```tsx
import { memo } from 'react';
import AIMarkdown, { type AIMarkdownMetadata, type AIMarkdownProps } from '@ai-markdown/react';

interface MessageMarkdownProps<T extends AIMarkdownMetadata> extends AIMarkdownProps<T> {
  compact?: boolean;
}

function MessageMarkdownImpl<T extends AIMarkdownMetadata = AIMarkdownMetadata>({
  compact,
  ...props
}: MessageMarkdownProps<T>) {
  return (
    <div data-compact={compact || undefined}>
      <AIMarkdown<T> {...props} />
    </div>
  );
}

export const MessageMarkdown = memo(MessageMarkdownImpl) as typeof MessageMarkdownImpl;
```

这样 `<MessageMarkdown<AnswerMeta> … />` 就会像原组件一样检查 `metadata`。这里的断言只恢复签名，运行时不做任何检查。

<span id="behavior-groups"></span>
<span id="为行为分组声明类型"></span>

## 行为分组类型

封装层自己的选项通过 [`AIMarkdownBehaviorsProvider`](api/react-hooks.md#additive-providers) 传递。`useAIMarkdownBehaviors()` 没有类型参数，返回的分组类型是 `object | undefined`。请在一个 Hook 中完成类型断言并应用默认值：

```ts
import { useMemo } from 'react';
import { useAIMarkdownBehaviors } from '@ai-markdown/react';

interface PanelGroup {
  compact?: boolean | undefined;
  title?: string | undefined;
}

interface ResolvedPanelGroup {
  compact: boolean;
  title: string | undefined;
}

export function usePanelGroup(): ResolvedPanelGroup {
  // 该分组唯一的一次断言。
  const group = useAIMarkdownBehaviors().panel as PanelGroup | undefined;
  return useMemo(() => ({ compact: group?.compact ?? false, title: group?.title }), [group]);
}
```

<span id="scattering-as-assertions-at-read-sites"></span>
<span id="在读取处到处分散-as-断言"></span>

读取这个分组时只使用这个 Hook。如果多个文件里都出现 `behaviors.panel as PanelGroup`，各处的默认值迟早会不一致。

请像上面那样自己列出结果的字段。在 `exactOptionalPropertyTypes` 下，`Required<PanelGroup>` 仍会保留 `undefined`；`{ ...defaults, ...group }` 则会让显式的 `undefined` 覆盖默认值。完整的封装过程见[开发 React 集成](extending-via-subpackage.md)。

<span id="available-type-imports"></span>

## 可用的类型导入

<span id="other-typed-streaming-surfaces"></span>
<span id="其他带类型的流式-api-层面"></span>

以下类型从 `@ai-markdown/react` 导入：

| 要标注的内容                                              | 类型                                                                                                                        |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 被封装组件的 props                                        | `AIMarkdownProps<T>`、`AIMarkdownSmoothStreamProps<T>`、`AIMarkdownDocumentsProps`                                          |
| `defineTheme`、`defineBehaviors`、`definePipeline` 的配置 | `AIMarkdownThemeProps`、`AIMarkdownBehaviorProps`、`AIMarkdownPipelineProps`                                                |
| 元素组件映射表                                            | `AIMarkdownCustomComponents`                                                                                                |
| 排版组件或额外样式组件                                    | `AIMarkdownTypographyComponent`、`AIMarkdownExtraStylesComponent`                                                           |
| 自定义光标指示器                                          | `AIMarkdownStreamingIndicatorComponent`、`AIMarkdownStreamingIndicatorProps`                                                |
| 预处理器                                                  | `AIMDContentPreprocessor`                                                                                                   |
| URL 或 HTML 策略                                          | `UrlTransform`、`SanitizeSchema`                                                                                            |
| 插件对象及其保存的名称                                    | `AIMarkdownEnginePlugin`、`AIMarkdownEnginePluginName`                                                                      |
| 脚注和任务框文案                                          | `AIMarkdownAccessibilityLabels`                                                                                             |
| Context Hooks 的返回值                                    | `AIMarkdownThemeInfo`、`AIMarkdownDocumentInfo`、`AIMarkdownStateCore`、`AIMarkdownBehaviorsCore`、`AIMarkdownAggregate<T>` |
| 附加 Provider 的分组                                      | `AIMarkdownBehaviorGroups`、`AIMarkdownStateGroups`                                                                         |
| 节奏控制 Hooks 的选项和结果                               | `UseSmoothStreamOptions`、`UseDocumentSmoothStreamOptions`、`UseSmoothStreamResult`                                         |

完整名单见[导出的 API](../reference/react.md#types)。代码、表格、图片和图表组件的类型从[各自的入口](../reference/react.md#the-nine-import-paths)导入。

Mantine 包有自己的 props 和选项类型，[列在它的参考中](../reference/react-mantine.md)：

```ts
import type { MantineAIMarkdownProps, MantineCodeBlockOptions } from '@ai-markdown/react-mantine';
```

<span id="optional-inputs-and-exactoptionalpropertytypes"></span>

## 可选输入与 `exactOptionalPropertyTypes`

对于 props 和选项，`undefined` 与不传的含义相同，类型也允许这样写。即使开启了 `exactOptionalPropertyTypes`，封装层也可以直接转发可能缺失的值：

```tsx
function Message({ text, documentId }: { text: string; documentId?: string | undefined }) {
  return <AIMarkdown content={text} documentId={documentId} />;
}
```

映射表内部也是如此。`customComponents={{ pre: enabled ? MyPre : undefined }}` 会保留默认的 `pre`，设为 `undefined` 的文案会保留默认文字。对于代码块的 `renderers`，`undefined` 保留内置渲染器，`false` 则关闭它。

由于类型中包含 `undefined`，请按值收窄：

- `if (props.documentId !== undefined)` 能证明值存在，`if ('documentId' in props)` 不能。
- 开启 `exactOptionalPropertyTypes` 时，`Required<Pick<AIMarkdownProps, 'variant'>>` 仍包含 `undefined`。请改用 `{ [K in 'variant']-?: Exclude<AIMarkdownProps[K], undefined> }`。
- 从 `renderers` 映射表中读回的条目可能是 `undefined`，使用前请先判断。

库返回给你的值，例如 `useMantineCodeBlockOptions()` 的结果，其中保证存在的成员不带 `undefined`。

<span id="check-fragments-without-widening-away-useful-types"></span>
<span id="在不放宽有用类型的前提下检查配置片段"></span>

## 使用 `satisfies` 检查配置

`satisfies` 会检查组件映射表中的元素名和 props，同时保留它的精确类型。请用 `UrlTransform` 标注 URL 回调，这样 `node` 的类型才符合 `defaultUrlTransform` 的要求：

```tsx
import {
  defaultUrlTransform,
  definePipeline,
  type AIMarkdownCustomComponents,
  type UrlTransform,
} from '@ai-markdown/react';

const components = {
  img: ({ src, alt }) => <img src={src} alt={alt} loading="lazy" />,
} satisfies AIMarkdownCustomComponents;

const urlTransform: UrlTransform = (url, key, node) =>
  key === 'src' && url.startsWith('http:') ? '' : defaultUrlTransform(url, key, node);

export const pipeline = definePipeline({ customComponents: components, urlTransform });
// 用法：<AIMarkdown content={text} {...pipeline} />。
```

`defineTheme`、`defineBehaviors` 和 `definePipeline` 会检查字段并冻结对象，但不冻结其中嵌套的对象。它们不会合并默认值，也不会校验 JSON。请自行校验保存的设置，并把保存的插件名称映射回导出的插件对象。

<span id="api-stability-of-urltransform-and-sanitizeschema"></span>

## `UrlTransform` 与 `SanitizeSchema` 的 API 稳定性

`UrlTransform` 跟随 `react-markdown`，`SanitizeSchema` 跟随 `rehype-sanitize` 默认 schema 的类型。这些包发布新的主版本时，类型可能变化。请用 [`extendSanitizeSchema`](url-sanitization.md#sanitizeschema-gate-1-via-extendsanitizeschema) 构建 schema，不要手写，这样多数变化不会影响你的代码。

<span id="footguns"></span>
<span id="passing-v1x-style-generic-arguments"></span>
<span id="upgrade-from-two-type-arguments"></span>
<span id="避坑指南"></span>
<span id="传入-1x-风格的泛型参数"></span>
<span id="migrate-from-two-type-arguments"></span>
<span id="从两个类型参数升级"></span>

## 从旧版类型参数迁移

1.x 的第一个类型参数是配置类型，请删除它：

```tsx
<AIMarkdown<MyConfig, ChatMeta> … /> // ✗ v2 起编译报错——只接受一个参数
<AIMarkdown<ChatMeta> … />           // ✓
```

`AIMarkdownProps` 和 `MantineAIMarkdownProps` 也是如此。全部签名的对应关系见[迁移指南](migrating-to-v2.md#generic-signature-mapping-ts-users)。

导出的名称定义在 [`react/src/index.tsx`](../../../../packages/react/src/index.tsx)，Context 类型定义在 [`context.tsx`](../../../../packages/react/src/context.tsx)。
