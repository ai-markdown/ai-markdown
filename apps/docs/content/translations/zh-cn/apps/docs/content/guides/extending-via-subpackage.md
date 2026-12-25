# 开发 React 集成

本指南面向想发布可复用 React 组件的团队，组件自带设计系统的代码块、排版和默认值。Mantine 是参考实现。基础渲染器及其 props、Provider 和 Hook 都来自 `@ai-markdown/react`。

<span id="decide-what-to-build"></span>

## 先决定要做什么

| 你的需要                             | 对应做法                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| 在一个应用里替换几个元素             | 传入 `customComponents`，见 [React 自定义组件](custom-components.md)，不必继续往下读 |
| 更换字体、间距或配色                 | [自定义排版组件](custom-typography.md)或 [CSS 变量](design-tokens.md)                |
| 多个项目共用同一套组件、选项和默认值 | 按下文制作一个封装包                                                                 |
| 支持其他 UI 框架                     | [开发框架适配器](building-an-adapter.md)，或封装 [Vue 包](../reference/vue.md)       |

封装包只接管一小部分行为，其余保持原位：

| 层级                 | 负责的内容                                                              |
| -------------------- | ----------------------------------------------------------------------- |
| 宿主应用             | 内容、流式状态、设计系统 Provider、全局 CSS，以及自选的高亮器或图表引擎 |
| 你的封装层           | 默认元素、排版外壳、自己的选项分组、自己的样式表                        |
| 设计系统组件         | 单个元素的外观与交互，例如复制代码                                      |
| `@ai-markdown/react` | 解析、清洗、引用、流式处理与块复用                                      |

后文从选项分组写到公开入口，逐步完成这样一个包。`Your…` 组件与 `your-design-system` 是需要替换的模板名称，并非已安装的模块。请使用 React 适配器公开的 props、插槽、Provider 和工厂函数。示例还用到 `@ai-markdown/engine` 的一个类型和 `@ai-markdown/core/components` 的一个辅助函数，二者均为公开 API。

<span id="the-extension-points-at-a-glance"></span>

## 核心扩展点一览

| 扩展点名称                                        | 承载的数据与职责                                                                                      | 传输与分发通道                                                        |
| :------------------------------------------------ | :---------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------- |
| 封装层的**行为分组**（如 `codeBlock`）            | 组件层面的可调交互参数——运行时可动态切换，开销仅限于叶子组件局部重渲染                                | 封装层的平铺 prop → `AIMarkdownBehaviorsProvider` → 专属细粒度 Hook   |
| **状态分组（State groups）**                      | 针对集成层的消息生命周期状态（已终止 aborted、思考中 reasoning、工具调用中 tool-call-in-progress 等） | `AIMarkdownStateProvider` → 通过 `useAIMarkdownState()` 读取          |
| `Typography` / `ExtraStyles` / `customComponents` | 设计系统专属的视觉呈现                                                                                | 通过解构赋予默认值，作为普通 props 原样透传给底层                     |
| `enginePlugins`                                   | **仅限于集合编排**——打包默认预设、过滤剔除、语法糖封装                                                | 作为 prop 透传；解析层面的新能力须向上游 engine 及其适配器集成提交 PR |
| engine 负载（`sanitizeSchema`、预处理器等）       | 你的业务特性可能依赖的底层流水线输入                                                                  | 作为 prop 透传；必须为每项负载明确声明注入策略（参见步骤 6）          |

状态分组遵守两项约定：

- **更新频率**：状态分组只在消息生命周期事件发生时变化，例如流开始或结束、用户取消、工具调用开始。逐 token 进度等逐帧数据应使用元数据的稳定容器模式。
- **内置 prop 不可覆盖**：外层 Provider 不能修改内置键（state 的 `streaming`，behaviors 的 `math` / `blockMemo` / `incrementalParse` / `preserveOrphanReferences`）。Provider 的 `value` 类型把内置键标为 `never`，会产生编译错误；React 适配器最内层的合并始终覆盖它们；开发构建发现外层带有内置键时会发出警告。

`enginePlugins` 有意不开放任意插件。增量引擎的边界扫描器必须了解每一种语法，接受未知插件会使已有的验证失去意义。封装层可以挑选插件；流水线由 engine 定义，React 适配器提供固定的插件目录。第三方仍可通过 `contentPreprocessors` 和 `customComponents` 扩展内容。

---

<span id="the-mantine-model"></span>

## Mantine 官方包的架构模型

| 文件                                                 | 内容                                                                                                     |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `createMantineMarkdown.tsx`、`MantineAIMarkdown.tsx` | 封装组件                                                                                                 |
| `independent.tsx`                                    | `createMantineAIMarkdown`：同一个封装，但由调用方选择图表引擎                                            |
| `defs.tsx`                                           | `MantineCodeBlockOptions` 及其默认值，以及 `MantineAIMarkdownMetadata`                                   |
| `define.ts`                                          | `defineMantineBehaviors`：内置的行为字段加上 `codeBlock`                                                 |
| `hooks/`                                             | `useMantineCodeBlockOptions` 是唯一断言该分组类型并填入默认值的地方，另有 `useMantineAIMarkdownMetadata` |

封装组件会把这些值传给 `<AIMarkdown>`：

| prop                   | 值                                                              |
| ---------------------- | --------------------------------------------------------------- |
| `Typography`           | `MantineAIMarkdownTypography`，包装 Mantine 的 `<Typography>`   |
| `ExtraStyles`          | `MantineAIMDefaultExtraStyles`，为基于 em 的变量限定 CSS 作用域 |
| `customComponents.pre` | `MarkdownCodeBlock`：高亮、Mermaid 和格式化的 JSON              |
| `colorScheme`          | Mantine Provider 或系统的配色，除非你自己设置                   |

它自己的 `codeBlock` prop 作为封装层的行为分组，交给 `AIMarkdownBehaviorsProvider`。

每个部分都使用 React 适配器现有的公开 API，没有专供集成使用的私有接口。你的包可以采用同样的结构，把 Mantine 换成自己的设计系统。

---

<span id="step-1-define-your-behavior-group"></span>

## 步骤 1：定义行为选项分组

一个分组由普通接口和一份冻结的默认值组成。它不扩展其他配置对象，也不混入 React 适配器的默认值：

```ts
// packages/your-integration/src/defs.ts
import type { AIMarkdownMetadata } from '@ai-markdown/react';

export interface YourCodeBlockOptions {
  showCopyButton: boolean;
  defaultLanguage: string;
}

/** 随包发布的默认值：只在细粒度 Hook（步骤 3）中应用，别处一律不用。 */
export const defaultYourCodeBlockOptions: Readonly<YourCodeBlockOptions> = Object.freeze({
  showCopyButton: true,
  defaultLanguage: 'plaintext',
});

export interface YourAIMarkdownMetadata extends AIMarkdownMetadata {
  // 扩展点：保持为空，或添加集成专属字段。
}
```

在为分组的 _prop_ 字段命名之前，请查阅 [React props 表](api/react-props.md)，它就是 props 名称注册表：平铺的 props 在 React 适配器与所有封装层之间共享同一个顶层命名空间（参见 [避坑指南](#footguns)）。

---

<span id="step-2-build-the-wrapper-component"></span>

## 步骤 2：构建封装层组件

封装层做四件事：为插槽组件提供默认值，合并 `customComponents`，稳定由自己消费的 props，并通过 Provider 提供自己的分组。结构与 `packages/react-mantine/src/createMantineMarkdown.tsx` 相同：

```tsx
// packages/your-integration/src/YourAIMarkdown.tsx
import { memo, useMemo } from 'react';
import AIMarkdown, {
  type AIMarkdownProps,
  type AIMarkdownCustomComponents,
  type AIMarkdownBehaviorGroups,
  type AIMarkdownStabilityTable,
  AIMarkdownBehaviorsProvider,
  AIMarkdownStabilityPolicy,
  useStableRecord,
  useStableValue,
} from '@ai-markdown/react';

import { omitUndefined } from '@ai-markdown/core/components';

import YourTypography from './components/Typography';
import YourExtraStyles from './components/ExtraStyles';
import YourPreCode from './components/PreCode';
import type { OptionalInput } from '@ai-markdown/engine';
import type { YourAIMarkdownMetadata, YourCodeBlockOptions } from './defs';

export interface YourAIMarkdownProps<
  TMetadata extends YourAIMarkdownMetadata = YourAIMarkdownMetadata,
> extends AIMarkdownProps<TMetadata> {
  /** 你的行为分组。整体原子替换；默认值在细粒度 Hook 内应用。 */
  codeBlock?: OptionalInput<YourCodeBlockOptions> | undefined;
}

/**
 * 未传 prop 时使用的稳定空贡献。刻意不带
 * `codeBlock` 键：若贡献 `codeBlock: {}`，即使你的封装层
 * 没有任何配置，也会遮蔽外层应用级 Provider 提供的
 * 分组（内层优先合并）。
 */
const NO_GROUPS: AIMarkdownBehaviorGroups = Object.freeze({});

/**
 * 你的稳定性防火墙表：只为本封装层“终结”（在自身机制中消费）的
 * 对象 props 列出行。透传的对象 props 原样交给
 * React 适配器的防火墙；派生值（下方合并后的 `customComponents`）
 * 由 React 适配器的防火墙拦住。
 */
const STABILITY_TABLE: AIMarkdownStabilityTable<{
  codeBlock: OptionalInput<YourCodeBlockOptions> | undefined;
}> = {
  codeBlock: AIMarkdownStabilityPolicy.DEEP_EQUAL,
};

const DEFAULT_COMPONENTS: AIMarkdownCustomComponents = {
  pre: YourPreCode,
  // …如果你的集成还覆盖了其他元素，在此继续添加
};

const YourAIMarkdownComponent = <TMetadata extends YourAIMarkdownMetadata = YourAIMarkdownMetadata>({
  Typography = YourTypography,
  ExtraStyles = YourExtraStyles,
  customComponents,
  codeBlock,
  ...rest
}: YourAIMarkdownProps<TMetadata>) => {
  const stableCustomComponents = useStableValue(customComponents);

  // 合并：调用方的覆盖优先于你的默认值。设为 `undefined` 的条目
  // 不算覆盖，不能抹掉默认组件。
  const usedComponents = useMemo(
    () =>
      stableCustomComponents ? { ...DEFAULT_COMPONENTS, ...omitUndefined(stableCustomComponents) } : DEFAULT_COMPONENTS,
    [stableCustomComponents]
  );

  // 你的防火墙：`codeBlock` 在这里终结（它供给下方的 Provider，
  // 而不是 React 的 props 接口）。
  const stable = useStableRecord({ codeBlock }, STABILITY_TABLE);

  // 通过累加式 behaviors Provider 贡献该分组：直接使用防火墙输出，
  // 并对记录对象做记忆化，使 Context 值在无关的重渲染之间
  // 保持稳定。prop 为 `null` 或未传 ≡ 不贡献
  // （而非空分组）：外层应用级 Provider 的分组仍然可见；
  // 传入 prop 时，按内层优先规则以它为准。
  const behaviorGroups = useMemo<AIMarkdownBehaviorGroups>(
    () => (stable.codeBlock != null ? { codeBlock: stable.codeBlock } : NO_GROUPS),
    [stable.codeBlock]
  );

  return (
    <AIMarkdownBehaviorsProvider value={behaviorGroups}>
      <AIMarkdown<TMetadata>
        Typography={Typography}
        ExtraStyles={ExtraStyles}
        customComponents={usedComponents}
        {...rest}
      />
    </AIMarkdownBehaviorsProvider>
  );
};

export const YourAIMarkdown = memo(YourAIMarkdownComponent) as typeof YourAIMarkdownComponent & {
  displayName?: string;
};
YourAIMarkdown.displayName = 'YourAIMarkdown';
export default YourAIMarkdown as typeof YourAIMarkdownComponent;
```

**核心要点**：

- Provider 位于 `<AIMarkdown>` **外层**。React 适配器最内层的 Provider 读取外层 Context，再向下提供 `{ ...outer, ...coreResolved }`。使用方只看到一个 behaviors Context，内置键始终优先。
- 自己的标量 props 通过参数解构设置默认值，再用 rest 解构分离，透传 `{...rest}`。rest 对象本身不需要稳定引用：JSX 展开后，React 会逐个比较 prop。
- `useStableRecord` 的表格**只列出由本层消费的 props**（Mantine 目前只有 `codeBlock`）。透传的 props 不在这里处理，每个 prop 只在使用它的那一层稳定一次。
- 用 `memo` 包裹组件，并按元素合并 `customComponents`。传入 `customComponents={{ table: MyTable }}` 时，只有表格改变，代码块仍使用 `YourPreCode`。传入 `customComponents={{ pre: MyCode }}` 后，`YourPreCode` 连同它提供的选项和复制按钮都不再存在。请在 README 中写明。

---

<span id="step-3-the-narrow-hook--the-single-assertion--defaults-site"></span>
<span id="步骤-3封装细粒度-hook唯一的类型断言与默认值收敛处"></span>

## 步骤 3：编写细粒度 Hook，集中断言与默认值

`useAIMarkdownBehaviors()` 不是泛型函数，它返回内置开关和一个类型未知的扩展记录。类型断言和分组默认值都只在你的细粒度 Hook 中处理一次：

```ts
// packages/your-integration/src/hooks/useYourCodeBlockOptions.ts
import { useMemo } from 'react';
import { useAIMarkdownBehaviors } from '@ai-markdown/react';
import type { OptionalInput } from '@ai-markdown/engine';
import { defaultYourCodeBlockOptions, type YourCodeBlockOptions } from '../defs';

export function useYourCodeBlockOptions(): YourCodeBlockOptions {
  const behaviors = useAIMarkdownBehaviors();
  // 唯一的断言：`codeBlock` 分组键归本包所有，
  // 由 `YourAIMarkdown` 通过其 behaviors Provider 贡献。
  const group = behaviors.codeBlock as OptionalInput<YourCodeBlockOptions> | undefined;
  return useMemo(
    () => ({
      showCopyButton: group?.showCopyButton ?? defaultYourCodeBlockOptions.showCopyButton,
      defaultLanguage: group?.defaultLanguage ?? defaultYourCodeBlockOptions.defaultLanguage,
    }),
    [group]
  );
}
```

这个示例把空值字段视为未传入。请明确制定这项规则：如果只用对象展开，显式的 `undefined` 会抹掉默认值。Mantine 会跳过 undefined 字段，并单独校验数值型的高亮间隔。

传递时，分组的值整体替换；只传部分字段时（`codeBlock={{ showCopyButton: false }}`），省略的字段在这里补上默认值。读取分组时必须使用这个 Hook，不要在各处用 `??` 重复补默认值（见[注意事项](#footguns)）。

元数据 Hook 只需一行：

```ts
// packages/your-integration/src/hooks/useYourMetadata.ts
import { useAIMarkdownMetadata } from '@ai-markdown/react';
import type { YourAIMarkdownMetadata } from '../defs';

export const useYourMetadata = () => useAIMarkdownMetadata<YourAIMarkdownMetadata>();
```

---

<span id="step-4-the-widened-define-factory"></span>
<span id="步骤-4提供宽化的-define-工厂函数"></span>

## 步骤 4：扩展 `define*` 工厂函数

React 适配器的工厂函数只接受内置字段，向 `defineBehaviors` 传入 `codeBlock` 会产生类型错误。因此，你的包要提供扩展了类型的版本（对应 `packages/react-mantine/src/define.ts`）：

```ts
// packages/your-integration/src/define.ts
import type { AIMarkdownBehaviorProps } from '@ai-markdown/react';
import type { OptionalInput } from '@ai-markdown/engine';
import type { YourCodeBlockOptions } from './defs';

export interface YourBehaviorProps extends AIMarkdownBehaviorProps {
  codeBlock?: OptionalInput<YourCodeBlockOptions> | undefined;
}

/** 原样返回 + 你的类型 + 冻结；不含任何逻辑。 */
export function defineYourBehaviors(values: YourBehaviorProps): Readonly<YourBehaviorProps> {
  return Object.freeze(values);
}
```

使用方展开冻结的配置片段，运行时变化的字段放在后面，后写的 props 生效：

```tsx
const BEHAVIORS = defineYourBehaviors({ blockMemo: true, codeBlock: { showCopyButton: false } });

<YourAIMarkdown content={content} {...BEHAVIORS} streaming={!done} />;
```

---

<span id="step-5-design-system-components"></span>

## 步骤 5：实现设计系统专属组件

<span id="typography-wrapper"></span>

### 排版包装器（Typography）

```tsx
// packages/your-integration/src/components/Typography.tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';
import { Box, useTheme } from 'your-design-system';

const YourTypography: AIMarkdownTypographyComponent = ({ children, fontSize, variant, colorScheme, style, ref }) => {
  const theme = useTheme();
  return (
    <Box
      ref={ref}
      data-aimd-variant={variant}
      data-aimd-color-scheme={colorScheme}
      style={{
        fontSize,
        fontFamily: theme.fonts.body,
        ...style, // ← 必须展开 style，--aimd-font-size-root 才能传递到后代元素
      }}
    >
      {children}
    </Box>
  );
};

export default YourTypography;
```

完整的 Typography 契约，以及为什么必须展开 `style`，见[自定义排版](custom-typography.md)。

<span id="extra-styles-wrapper"></span>

### 额外样式包装器（ExtraStyles）

```tsx
// packages/your-integration/src/components/ExtraStyles.tsx
import type { AIMarkdownExtraStylesComponent } from '@ai-markdown/react';

const YourExtraStyles: AIMarkdownExtraStylesComponent = ({ children }) => (
  <div className="your-integration-scope">{children}</div>
);

export default YourExtraStyles;
```

同时提供一份 CSS 文件，在 `.your-integration-scope` 下编写设计系统所需的 em 单位或主题覆盖规则。

<span id="the-precode-component-if-you-override-code-blocks"></span>

### 代码块组件（若接管代码块呈现）

覆盖 `pre` 的组件会收到渲染后的 children 和 hast 节点。替换元素之前先检查节点。Markdown 围栏通常生成一个只含文本的 `<code>` 子元素；手写的原始 HTML 可能有不同的结构，或带有高亮器无法保留的属性。

```tsx
// packages/your-integration/src/components/PreCode.tsx
import type { ComponentProps } from 'react';
import type { Element } from 'hast';
import { useAIMarkdownState } from '@ai-markdown/react';
import { useYourCodeBlockOptions } from '../hooks/useYourCodeBlockOptions';
import YourHighlightedBlock from './HighlightedBlock';
import YourMermaidBlock from './MermaidBlock';
import YourJsonBlock from './JsonBlock';

type PreProps = ComponentProps<'pre'> & {
  // 渲染器总会传入 `node`，但它的值可能是 undefined。
  node?: Element | undefined;
};

function YourPreCode({ node, children, ...props }: PreProps) {
  const { streaming } = useAIMarkdownState();
  const { showCopyButton, defaultLanguage } = useYourCodeBlockOptions();
  const code = node?.children.length === 1 ? node.children[0] : undefined;
  if (
    !node ||
    Object.keys(node.properties).length !== 0 ||
    code?.type !== 'element' ||
    code.tagName !== 'code' ||
    !node.position ||
    !code.position ||
    Object.keys(code.properties).some((key) => key !== 'className') ||
    code.children.some((child) => child.type !== 'text')
  ) {
    return <pre {...props}>{children}</pre>;
  }
  const classes = code.properties.className;
  if (
    classes != null &&
    (!Array.isArray(classes) || classes.some((c) => typeof c !== 'string' || !c.startsWith('language-')))
  )
    return <pre {...props}>{children}</pre>;

  const language = Array.isArray(classes)
    ? classes.find((c): c is string => typeof c === 'string')?.slice('language-'.length)
    : undefined;
  const source = code.children.map((child) => (child.type === 'text' ? child.value : '')).join('');

  if (language === 'mermaid') return <YourMermaidBlock source={source} />;
  if (language === 'json') return <YourJsonBlock source={source} />;
  return (
    <YourHighlightedBlock
      source={source}
      language={language ?? defaultLanguage}
      showCopy={!streaming && showCopyButton}
    />
  );
}

export default YourPreCode;
```

请在开发依赖中声明 `@types/hast`；如果产物的类型声明用到了它，也要让使用方能够获取。`node` prop 是渲染器元数据，不能展开到 DOM 元素上。

三个展示组件都由你的包提供。它们收到的 `source` 是准确的代码文本，包含末尾换行符。如需格式化 JSON 或隐藏末尾空行，请另外生成用于显示的字符串，复制时仍使用原文。不要对唯一的源码副本调用 `trimEnd()`。

两个 Hook 都在结构检查之前无条件执行。state 和 behaviors 使用不同的 Context，因此流式状态变化会唤醒该组件，但不会让只读取 behaviors 的组件跟着更新。复制按钮和工具栏要放在真正的 `<pre>` 之外，避免从 DOM 提取文本时带上按钮文字。

<span id="step-6-payload-policy-declare-it-per-payload"></span>
<span id="步骤-6明确针对-engine-负载的注入策略"></span>

## 步骤 6：说明每项 engine 输入的处理方式

`contentPreprocessors`、`urlTransform`、`sanitizeSchema` 和 `customComponents` 都要从下面两种方式中选一种，并写进包的说明：

- **你的功能依赖它**：始终注入。对于 `contentPreprocessors`，还要固定并说明注入位置，因为前置和后置的结果不同。
- **其他情况**：完全采用用户传入的值，并导出你使用的材料，供用户自行组合。

Mantine 对 schema 采用第二种方式，不会自动注入规则。使用方如果没有借助 `extendSanitizeSchema` 就整体替换 `sanitizeSchema`，依赖默认 schema 的功能会失效，包括跨 chunk 占位符和 KaTeX 类名。请在文档中写明类似的限制。

如果你提供自己的性能开关，它不会自动具备 React 适配器的逐字节等价保证，需要由你验证并说明。

---

<span id="step-7-index--barrel-exports"></span>
<span id="步骤-7规范根模块入口导出index-barrel"></span>

## 步骤 7：公开入口

<span id="keep-optional-engines-out-of-the-default-entry"></span>

### 分开默认引擎与自选引擎

图表引擎或高亮器可能比包内的其他代码更大。先决定由哪个入口加载它：

- **默认入口**无需配置即可使用。如果它的代码块能绘制图表，就按需加载引擎，并把引擎声明为可选对等依赖。
- **独立入口**从不导入引擎。它导出工厂函数，由应用传入加载器或 `false`。

两个入口应由同一个封装工厂生成，行为才会一致。Mantine 把代码组件传给 `createMantineMarkdown`：`@ai-markdown/react-mantine` 使用带默认 Mermaid 加载器的组件，`@ai-markdown/react-mantine/independent` 则导出 `createMantineAIMarkdown`，由调用方选择。组件要在模块作用域创建一次；每次渲染都创建新的组件类型，会让所有代码块重新挂载。两个入口在应用中的用法见 [Mantine 代码块](code-blocks.md?framework=mantine)。

检查时，在没有安装引擎的环境中打包独立入口。构建应当成功，代码高亮也应正常。

<span id="publish-the-entries-and-stylesheet"></span>

### 发布入口与样式表

```ts
// packages/your-integration/src/index.ts
export type { YourAIMarkdownProps } from './YourAIMarkdown';
export { default } from './YourAIMarkdown';
export { default as YourTypography } from './components/Typography';
export { default as YourExtraStyles } from './components/ExtraStyles';
export type { YourAIMarkdownMetadata, YourCodeBlockOptions } from './defs';
export { defaultYourCodeBlockOptions } from './defs';
export { useYourCodeBlockOptions } from './hooks/useYourCodeBlockOptions';
export { useYourMetadata } from './hooks/useYourMetadata';
export { defineYourBehaviors } from './define';
export type { YourBehaviorProps } from './define';
```

导出排版和额外样式组件，方便使用方继续包装或组合。CSS 以 `./styles.css` 这样的具名入口发布，列入 `sideEffects`，由应用导入。如果你的组件用到了 [`@ai-markdown/styles`](../../../../packages/styles/README.md) 的类名，可以像 Mantine 处理图片状态和光标那样把所需规则收进自己的文件，也可以在 README 中写明需要额外导入什么。

---

<span id="step-8-peer-dependencies"></span>

## 步骤 8：配置对等依赖范围

```jsonc
// packages/your-integration/package.json
{
  "peerDependencies": {
    "@ai-markdown/react": "^3.13.2",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "your-design-system": "^1.0.0",
    "mermaid": "^12.4.1",
  },
  "peerDependenciesMeta": {
    "mermaid": { "optional": true },
  },
  "dependencies": {
    // `@ai-markdown/engine` 提供 `OptionalInput` 类型，`@ai-markdown/core` 提供 `omitUndefined`，
    // 版本范围都与上面的 `@ai-markdown/react` 相同。
    // 每个入口都需要的直接依赖
  },
}
```

`@ai-markdown/react` 必须是**对等依赖**，不能是普通依赖。否则应用可能打包两份 React 适配器，两份 Context 互不相通，Hook 会找不到 Provider，而且没有报错。

---

<span id="step-9-use-it"></span>

## 步骤 9：在应用中使用集成包

```tsx
import YourAIMarkdown from '@yourorg/ai-markdown-yourds';
import { YourDesignSystemProvider } from 'your-design-system';

function App() {
  return (
    <YourDesignSystemProvider>
      <YourAIMarkdown content="Hello **world**!" codeBlock={{ showCopyButton: false }} />
    </YourDesignSystemProvider>
  );
}
```

使用方只需安装你的包及其对等依赖，不必自己安装 core 或 engine。

---

<span id="third-level-extension-apps-stacking-their-own-provider"></span>
<span id="第三层扩展应用程序级自由层叠-provider"></span>

## 第三层扩展：应用自己的 Provider

这些 Provider 不只供封装层使用。使用你的封装层或直接使用 React 适配器的应用，也可以在外层添加自己的分组：

```tsx
import { AIMarkdownBehaviorsProvider, AIMarkdownStateProvider } from '@ai-markdown/react';

// 集成时确定的分组：放在模块作用域。
const APP_BEHAVIORS = { chatPanel: { compactQuotes: true } };

function ChatMessage({ content, aborted, toolCallInProgress }: ChatMessageProps) {
  // 运行时状态分组：做记忆化，使 Context 值保持引用不变。
  const lifecycleGroups = useMemo(
    () => ({ lifecycle: { aborted, toolCallInProgress } }),
    [aborted, toolCallInProgress]
  );
  return (
    <AIMarkdownStateProvider value={lifecycleGroups}>
      <AIMarkdownBehaviorsProvider value={APP_BEHAVIORS}>
        <YourAIMarkdown content={content} />
      </AIMarkdownBehaviorsProvider>
    </AIMarkdownStateProvider>
  );
}
```

多层 Provider 会自动合并，分组键重复时内层生效。每一层都遵守同样的规则：内置键不可覆盖，状态分组只随消息生命周期变化，传入的值用 `useMemo` 等方式保持引用稳定，应用通过自己的细粒度 Hook 读取分组。只有 behaviors 和 state 支持叠加。theme 暂不开放；document 不开放，因为其中的值由库推导，伪造 `clobberPrefix` 会破坏锚点；metadata 不需要 Provider，封装层直接在 prop 上合并。

同一个 Context 内的分组不会单独触发更新：任一分组变化，订阅该 Context 的叶子组件都会重新渲染。需要隔离时，可以另建私有 Context，两种方式可以并存。

---

<span id="tips-from-the-mantine-integration"></span>
<span id="来自-mantine-官方实现的工程经验"></span>

## 来自 Mantine 集成的经验

| 做法                                                                         | 原因                                                    |
| ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| 用 `useStableRecord` 处理由本层消费的对象 props，合并前先用 `useStableValue` | 每次渲染都合并出新对象，会清空块缓存                    |
| 未传配色方案时，从设计系统读取                                               | 无需显式传 prop，即可与周围界面一致                     |
| 提供 CSS 文件，在 `ExtraStyles` 内把设计系统的间距和字号改为 em 单位         | Markdown 能随 `fontSize` 缩放，不受设计系统绝对尺寸影响 |
| 提供不需要 Mermaid 的入口时，将 `mermaid` 声明为可选对等依赖                 | 使用默认图表渲染器的应用自行安装兼容版本                |
| 用 `memo` 包裹最外层封装组件                                                 | 避免无关的父组件更新引起渲染                            |

---

<span id="what-to-avoid"></span>
<span id="明确反面模式与开发禁区"></span>

## 应避免的做法

<span id="re-implementing-the-pipeline"></span>
<span id="切勿推倒重写核心流水线"></span>

### 重写处理流水线

不要复制 `MarkdownContent` 或 remark/rehype 插件链。绕过适配器的流水线会失去跨 chunk 协调、块缓存、LaTeX 预处理、清洗和 CJK 处理。请使用公开的扩展点。

<span id="trying-to-inject-engine-plugins"></span>
<span id="严禁强行注入未受控的-engine-插件"></span>

### 注入自定义 engine 插件

`enginePlugins` 只接受 React 适配器导出的插件对象，它们带有外部无法构造的 `unique symbol` 标记。增量引擎的验证只覆盖这组固定语法。你可以提供默认组合、用 `defaultEnginePlugins.filter(...)` 筛选，或封装更方便的写法。如果确实需要新的解析语法，请向 engine 及其适配器集成提交 PR。

<span id="choosing-the-peer-version-of-ai-markdownreact"></span>
<span id="正确配置-ai-markdownreact-的对等依赖版本范围"></span>

### 随意设置 `@ai-markdown/react` 的对等版本

对于稳定版 v3，如果只使用 3.0.0 已有的 API，可以声明 `^3.0.0`。使用后续版本新增的 API 时要提高最低版本，并在使用方测试中验证支持范围。测试预发布版本时，应精确指定候选版本。旧的 `^2.13.2` 无法解析到新的包系列。

<span id="re-exporting-internal-react-adapter-types"></span>
<span id="严禁重新导出内部私有类型"></span>

### 重新导出内部类型

只使用公开文档列出的类型，例如 `AIMarkdownProps`、`AIMarkdownCustomComponents`、`AIMarkdownTypographyComponent` 和 `AIMarkdownStabilityTable`。需要内部类型时，请向上游申请导出，或换一种实现。

<span id="forgetting-to-test-cross-chunk-coordination"></span>
<span id="切勿遗漏跨-chunk-协调机制的测试覆盖"></span>

### 忘记测试跨 chunk 协调

`<AIMarkdownDocuments>` 可以直接作用于 `<YourAIMarkdown>`，但验证这一点的测试应放在你的包里。可以参照 Mantine 的测试编写。

---

<span id="footguns"></span>
<span id="避坑指南"></span>

## 注意事项

<span id="re-applying-group-defaults-at-read-sites"></span>
<span id="在数据读取端重复兜底默认值"></span>

### 在读取处重复补默认值

分组默认值只存在于你的细粒度 Hook 中。如果组件直接读取 `behaviors.codeBlock` 并用 `??` 补值，默认值就有了多份；以后修改时，各处行为会悄悄变得不一致。所有读取都应经过 Hook。

<span id="prop-name-collisions"></span>
<span id="prop-名称命名碰撞"></span>

### prop 名称冲突

React 适配器和所有封装层的平铺 props 共用一个命名空间。添加新 prop 之前，请核对 [React props 表](api/react-props.md)。名称冲突时，TypeScript 会在 `extends` 处报错，纯 JavaScript 则会静默覆盖。Provider 中的分组键同样如此：先查[分组键注册表](api/react-hooks.md#group-key-registry)，再通过 PR 登记你的键。同一 Context 中的键重复时，内层会静默生效。应用自己的分组应使用带应用含义的名称，例如 `chatPanel`，不要用 `panel`。

<span id="wholesale-replacing-sanitizeschema"></span>
<span id="全盘暴力替换-sanitizeschema"></span>

### 整体替换 `sanitizeSchema`

传入手工编写的 `sanitizeSchema` 会整体替换库的 schema，不会自动合并。缺少默认规则时，跨 chunk 占位符和 KaTeX 类名会被移除，且没有提示。请始终用 `extendSanitizeSchema` 构建 schema，它从默认 schema 的副本开始扩展；也请在 README 中说明。

---

<span id="distribution"></span>
<span id="发布与分发规范"></span>

## 发布

在自己的 scope 下发布包，例如 `@yourorg/ai-markdown-yourds`。项目没有集中的集成目录。README 应写明：

- 需要的 Provider、CSS 导入和对等依赖，按安装顺序列出；
- 替换了哪些元素，应用覆盖其中某个元素时会失去什么；
- 哪个入口会加载可选引擎，以及如何关闭；
- 支持的 `@ai-markdown/react` 版本范围，最低版本由所用的最新 API 决定。

<span id="validate-the-published-integration-contract"></span>
<span id="验证发布后的集成包接口契约"></span>

## 验证发布后的集成包

发布前，通过公开入口检查封装组件。确认调用方的组件覆盖优先；没有传入行为分组时，外层 Provider 的分组仍然可见；传入部分分组时，它整体替换外层分组，省略的字段在细粒度 Hook 中只补一次默认值。分别测试显式的 `false`、`undefined`，以及文档中约定的 null 规则。

渲染一份独立文档和两个参与协调的分块，包括后到的引用定义。检查普通代码围栏、带属性的原始 `<pre>`、流式输出中尚未闭合的围栏、最终完整的代码块，以及能保留末尾空白的复制操作。主题变化和流式完成应当更新外观，不需要传入新的 Markdown 字符串。

最后检查打包后的 ESM/CJS 入口、类型声明、样式导出、对等依赖范围和 `sideEffects`。README 应列出所需的 Provider 与 CSS、说明延迟加载的资源、列出每个公开辅助函数，并链接到 React 适配器说明继承的 props。包的默认值和复制规则应写成可以测试的表述。

继承自基础渲染器的行为，请链接到 [React 参考](../reference/react.md)，不必复制。[React + Mantine 参考](../reference/react-mantine.md)展示了一个完整集成如何说明自己的部分，[API 稳定性与约定](api-conventions.md)列出了可以依赖的 React 契约。
