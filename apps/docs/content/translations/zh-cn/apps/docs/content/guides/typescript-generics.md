# React 类型

`AIMarkdown` 和 `AIMarkdownSmoothStream` 只有一个类型参数 `TMetadata`，即 `metadata` prop 的类型。其他 props 的类型是固定的。Vue 请查看 [Vue 参考](../reference/vue.md)。

```ts
function AIMarkdown<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(
  props: AIMarkdownProps<TMetadata>
): ReactElement;
```

<span id="metadata-types"></span>
<span id="derive-metadata-from-a-message-type"></span>
<span id="extending-metadata"></span>
<span id="从消息类型推导元数据"></span>
<span id="扩展元数据"></span>

## 元数据类型

从自己的消息类型中选取自定义组件需要的字段：

```tsx
import AIMarkdown, { useAIMarkdownMetadata } from '@ai-markdown/react';

interface Message {
  id: string;
  text: string;
  sourceName: string;
}

// Reuse the field types of the message, then add the callback.
type MessageMeta = Pick<Message, 'id' | 'sourceName'> & {
  onOpenSource: (id: string) => void;
};

export const useMessageMeta = () => useAIMarkdownMetadata<MessageMeta>();

export function ChatMessage({ message, onOpenSource }: { message: Message; onOpenSource: (id: string) => void }) {
  // Compiles: every field of MessageMeta is present.
  return (
    <AIMarkdown<MessageMeta>
      content={message.text}
      metadata={{ id: message.id, sourceName: message.sourceName, onOpenSource }}
    />
  );
}

export function BrokenMessage({ message }: { message: Message }) {
  return (
    <AIMarkdown<MessageMeta>
      content={message.text}
      // @ts-expect-error onOpenSource is missing.
      metadata={{ id: message.id, sourceName: message.sourceName }}
    />
  );
}
```

- 写成带类型参数的 `<AIMarkdown<MessageMeta>`。省略时，类型由传入的对象推导，缺少字段不会报错。
- 使用普通的 `type` 或 `interface`。`AIMarkdownMetadata` 是 `Record<string, any>`，继承它的类型不会检查拼写错误的字段。

<span id="typed-hook"></span>
<span id="read-it-through-one-hook"></span>
<span id="the-assertion-problem-and-where-it-lives-now"></span>
<span id="asserting-a-wider-tmetadata-than-the-provider-supplies"></span>
<span id="通过一个-hook-读取"></span>
<span id="断言问题及其当前的归属位置"></span>
<span id="断言的-tmetadata-范围大于-provider-提供的实际数据"></span>

## 封装 Hook

通过上面导出的 Hook 读取数据：

```tsx
function SourceLabel() {
  const meta = useMessageMeta(); // MessageMeta | undefined
  if (!meta) return null;
  return <cite>{meta.sourceName}</cite>; // sourceName is a string here
}
```

- `useAIMarkdownMetadata` 的类型参数是断言。TypeScript 不知道组件位于哪个 `<AIMarkdown>` 中。
- 把断言集中在一个 Hook 里，并与传入数据的组件放在一起。
- 需要处理 `undefined`，渲染器可能没有收到元数据。

作用域和更新规则参见[元数据](metadata-context.md)。

<span id="type-of-one-element-component"></span>

## 单个元素组件的类型

用标签名从组件映射表中取出类型，元素的 props 和 `node` 就都有类型：

```tsx
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

export const ExternalLink: NonNullable<AIMarkdownCustomComponents['a']> = ({ node, ...props }) => {
  const newTab = /^https?:\/\//i.test(props.href ?? '');
  return <a {...props} {...(newTab && { target: '_blank', rel: 'noopener noreferrer' })} />;
};
```

映射表的每个条目都允许 `undefined`，`NonNullable` 用于去掉它。参见[自定义组件](custom-components.md)。

<span id="generic-wrapper-components"></span>
<span id="preserve-inference-in-wrappers"></span>
<span id="在封装层中保留类型推导"></span>

## 泛型封装组件

向下传递类型参数。`memo` 会丢掉它，因此要在导出时恢复：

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

`<MessageMarkdown<MessageMeta> … />` 会像原组件一样检查 `metadata`。

<span id="behavior-groups"></span>
<span id="scattering-as-assertions-at-read-sites"></span>
<span id="为行为分组声明类型"></span>
<span id="在读取处到处分散-as-断言"></span>

## 行为分组类型

`useAIMarkdownBehaviors()` 返回的[附加 Provider](api/react-hooks.md#additive-providers) 分组，类型为 `object | undefined`。请在一个 Hook 中断言类型并填入默认值：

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
  // The only assertion for this group.
  const group = useAIMarkdownBehaviors().panel as PanelGroup | undefined;
  return useMemo(() => ({ compact: group?.compact ?? false, title: group?.title }), [group]);
}
```

- 像上面那样逐个列出结果字段。`{ ...defaults, ...group }` 会让显式的 `undefined` 覆盖默认值。
- 完整的封装示例参见[开发 React 集成](extending-via-subpackage.md)。

<span id="available-type-imports"></span>
<span id="other-typed-streaming-surfaces"></span>
<span id="其他带类型的流式-api-层面"></span>

## 可用的类型导入

从 `@ai-markdown/react` 导入：

| 用途                                               | 类型                                                                                                                        |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 组件 props                                         | `AIMarkdownProps<T>`、`AIMarkdownSmoothStreamProps<T>`、`AIMarkdownDocumentsProps`                                          |
| `defineTheme`、`defineBehaviors`、`definePipeline` | `AIMarkdownThemeProps`、`AIMarkdownBehaviorProps`、`AIMarkdownPipelineProps`                                                |
| 组件映射表                                         | `AIMarkdownCustomComponents`                                                                                                |
| 排版与附加样式                                     | `AIMarkdownTypographyComponent`、`AIMarkdownExtraStylesComponent`                                                           |
| 光标指示符                                         | `AIMarkdownStreamingIndicatorComponent`、`AIMarkdownStreamingIndicatorProps`                                                |
| 预处理器                                           | `AIMDContentPreprocessor`                                                                                                   |
| URL 与 HTML 规则                                   | `UrlTransform`、`SanitizeSchema`                                                                                            |
| 插件                                               | `AIMarkdownEnginePlugin`、`AIMarkdownEnginePluginName`                                                                      |
| 无障碍名称                                         | `AIMarkdownAccessibilityLabels`                                                                                             |
| Context Hook                                       | `AIMarkdownThemeInfo`、`AIMarkdownDocumentInfo`、`AIMarkdownStateCore`、`AIMarkdownBehaviorsCore`、`AIMarkdownAggregate<T>` |
| 附加 Provider                                      | `AIMarkdownBehaviorGroups`、`AIMarkdownStateGroups`                                                                         |
| 平滑输出 Hook                                      | `UseSmoothStreamOptions`、`UseDocumentSmoothStreamOptions`、`UseSmoothStreamResult`                                         |

完整列表见[导出的 API](../reference/react.md#types)。代码、表格、图片和图表的类型从[各自的入口](../reference/react.md#the-nine-import-paths)导入。Mantine 有自己的 [props 和选项类型](../reference/react-mantine.md)：

```ts
import type { MantineAIMarkdownProps, MantineCodeBlockOptions } from '@ai-markdown/react-mantine';
```

<span id="optional-inputs-and-exactoptionalpropertytypes"></span>

## 可选输入与 `exactOptionalPropertyTypes`

`undefined` 与省略 prop 的含义相同，类型也允许传入：

```tsx
function Message({ text, documentId }: { text: string; documentId?: string | undefined }) {
  return <AIMarkdown content={text} documentId={documentId} />;
}
```

映射表中同样如此。下面的写法在 `enabled` 为 `false` 时保留默认的 `pre`：

```tsx
<AIMarkdown content={content} customComponents={{ pre: enabled ? MyPre : undefined }} />
```

- 对于代码块的 `renderers`，`undefined` 保留内置渲染器，`false` 表示关闭。
- 按值收窄类型：`props.documentId !== undefined`。`'documentId' in props` 不能说明有值。
- `Required<Pick<AIMarkdownProps, 'variant'>>` 仍包含 `undefined`，请使用 `{ [K in 'variant']-?: Exclude<AIMarkdownProps[K], undefined> }`。

<span id="check-configuration-with-satisfies"></span>
<span id="check-fragments-without-widening-away-useful-types"></span>
<span id="在不放宽有用类型的前提下检查配置片段"></span>

## 使用 `satisfies` 检查配置

组件映射表使用 `satisfies`，URL 回调标注为 `UrlTransform`：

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
// Use it as <AIMarkdown content={text} {...pipeline} />.
```

每个 define 函数只接受一组 props，传入其他组的 prop 会产生类型错误：

| 函数              | Props                                                                                                                |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `defineTheme`     | `fontSize`、`variant`、`colorScheme`、`Typography`、`ExtraStyles`                                                    |
| `defineBehaviors` | `math`、`blockMemo`、`incrementalParse`、`preserveOrphanReferences`                                                  |
| `definePipeline`  | `contentPreprocessors`、`accessibilityLabels`、`urlTransform`、`sanitizeSchema`、`customComponents`、`enginePlugins` |

这些函数检查名称并冻结对象，不会合并默认值，也不会校验 JSON。

<span id="api-stability-of-urltransform-and-sanitizeschema"></span>

## `UrlTransform` 与 `SanitizeSchema` 的 API 稳定性

`UrlTransform` 跟随 `react-markdown`，`SanitizeSchema` 跟随 `rehype-sanitize`。这些包的主版本更新可能改变它们。用 [`extendSanitizeSchema`](url-sanitization.md#extend-the-html-allowlist) 创建规则，可以避开大部分变化。

<span id="migrate-from-two-type-arguments"></span>
<span id="footguns"></span>
<span id="passing-v1x-style-generic-arguments"></span>
<span id="upgrade-from-two-type-arguments"></span>
<span id="避坑指南"></span>
<span id="传入-1x-风格的泛型参数"></span>
<span id="从两个类型参数升级"></span>

## 从旧版类型参数迁移

1.x 的第一个类型参数是配置类型，请删除它：

```tsx
<AIMarkdown<MyConfig, ChatMeta> … /> // ✗ compile error since v2 — one parameter only
<AIMarkdown<ChatMeta> … />           // ✓
```

`AIMarkdownProps` 和 `MantineAIMarkdownProps` 同样如此。参见[从 1.x 升级](migrating-to-v2.md#generic-signature-mapping-ts-users)。
