# 从 1.x 迁移到 2.0

**归档**　本页说明 `@ai-react-markdown` 包中 React 1.x → 2.x 的 API 变化。使用了 `config` 或 `defaultConfig` prop、[已移除的名称](#removed-symbols-complete-list)，或给组件或 props 类型显式传入了[配置类型参数](#generic-signature-mapping-ts-users)时，按下文迁移。

要升级到当前版本，请分两次修改：

1. 按本页修改，先让应用在 `@ai-react-markdown/core@2.14.1` 上正常运行。这是旧包名下的最后一个版本。使用 Mantine 时，把 `@ai-react-markdown/mantine` 升级到相同版本。
2. [更换包名](framework-transition.md)，再阅读到目标版本为止的[升级说明](release-highlights.md#check-before-you-upgrade)。旧版 React core 包现已更名为 `@ai-markdown/react`，而 `@ai-markdown/core` 是与框架无关的独立包。

| 1.x 代码中的写法                      | 查看                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------ |
| 组件上的 `config`                     | [字段映射](#field-mapping-exhaustive)                                                |
| `extraSyntaxSupported` 或其他枚举选项 | [引擎插件](#enums--sealed-engine-plugins)                                            |
| `useAIMarkdownRenderState`            | [Hook 替代方案](#hook-replacement-useaimarkdownrenderstate-is-deleted)               |
| 自定义封装中的 `defaultConfig`        | [封装的默认值](#integrator-channel-defaultconfig--destructuring-defaults--factories) |
| 两个类型参数 `<MyConfig, MyMetadata>` | [泛型签名](#generic-signature-mapping-ts-users)                                      |
| 其他已移除的名称                      | [完整清单](#removed-symbols-complete-list)                                           |

2.0 版本的迁移将原有的 `config` 和 `defaultConfig` 替换为组件平铺 props（flat props）、密封的引擎插件选择机制，以及分别用于文档标识、元数据、状态、主题与行为的独立 Context。原有的配置类型与渲染状态 Hook 已被彻底移除；升级过程需要更新导入路径与调用处代码，无法通过简单的兼容性开关过渡。

请使用下方的映射表格保留你的配置项，然后迁移自定义渲染器与封装层默认值。变更前的代码片段故意使用了已移除的 1.x API；变更后的代码片段针对 2.x 设计。代码片段中的 `content`、`MY_SCHEMA` 以及应用封装层类型等模板变量代表你项目中的实际代码。

最初的 2.0 变更旨在为相同配置保留 1.8.x 的渲染流水线行为。该历史兼容性论述并不保证后续所有 2.x 版本都能输出完全相同的 HTML：后续版本包含了针对解析器、安全清洗、协调机制与渲染逻辑的多项缺陷修复。若直接升级到当前版本，请阅读后续的[版本更新亮点](release-highlights.md)，并从语义层面对自定义输出进行验证。

<span id="why-the-break"></span>

## 产生破坏性变更的原因

1.x 的 `config` 配置对象存在四个结构性缺陷：

1. **快照老化（Snapshot rot）**：自定义的 `defaultConfig` 是一个完全冻结的快照；core 后续新增的任何可选字段都会在该快照中静默缺失。这曾经导致过一个实际缺陷：手动编写且省略了 `incrementalParseEnabled` 的 `defaultConfig` 会静默关闭增量解析功能。
2. **调用方断言的泛型**：`useAIMarkdownRenderState<TConfig>()` 本质上是一个 TypeScript 无法校验的 `as` 类型断言。
3. **一个对象承担两种变更契约**：流水线层级的字段与组件偏好字段混合在同一个对象中，二者的重渲染开销有着天壤之别。
4. **合并语义的认知负担**：深度合并、数组全量替换以及不进行向后回填这三条规则分散在三处不同的逻辑中。

v2 使用平铺 props 替代了复杂的配置对象（对照官方默认值仅解析一次），引入了密封的引擎插件清单，并将状态拆分到五个按系统划分的 Context 中。

<span id="field-mapping-exhaustive"></span>

## 字段映射（详尽对照）

| v1.x                                                         | v2.0.0                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `config.blockMemoEnabled` / `defaultConfig.blockMemoEnabled` | `blockMemo` prop                                                          |
| `config.incrementalParseEnabled`                             | `incrementalParse` prop                                                   |
| `config.preserveOrphanReferences`                            | `preserveOrphanReferences` prop                                           |
| `config.extraSyntaxSupported`                                | `enginePlugins` prop（插件对象 `highlight`、`definitionList`）            |
| `config.displayOptimizeAbilities`                            | `enginePlugins` prop（插件对象 `removeComments`、`smartypants`、`pangu`） |
| `config.codeBlock.*`（mantine）                              | `MantineAIMarkdown` 上的 `codeBlock` prop                                 |
| `defaultConfig`（集成商渠道）                                | 封装层解构默认值 + 扩展的 `define*` 工厂函数                              |

对于 core 解析的平铺字段，v2 中的优先级包含两个层级：显式传入的 prop（`v != null`）将覆盖官方默认值；未传入的 prop 使用官方默认值。传入 `null` 等同于未传入——这可以防止序列化边界（如 RSC、持久化存储）将“未传入”具象化为 `null` 时破坏默认值行为。封装层插槽默认值与扩展组内部的字段拥有各自的策略：JavaScript 解构默认值作用于 undefined，分组默认值归封装层 Hook 所有。切勿将 core 的 null 处理机制推论到每个嵌套字段上。

<span id="behavior-switches"></span>

### 行为开关

```tsx
// v1.x
<AIMarkdown
  content={content}
  config={{ blockMemoEnabled: false, incrementalParseEnabled: false }}
/>

// v2.0.0
<AIMarkdown content={content} blockMemo={false} incrementalParse={false} />
```

<span id="absence-semantics-flip-incrementalparse"></span>

<span id="️-absence-semantics-flip-incrementalparse"></span>

### ⚠️ 缺省语义反转：`incrementalParse`

v1.x 将自定义 `defaultConfig` 中省略的 `incrementalParseEnabled` 视为**关闭**（快照老化陷阱）。v2.0.0 将缺省视为官方默认值，即**开启**。

```tsx
// v1.x——这个自定义 defaultConfig 会静默关闭增量解析，
// 因为快照中缺少这个可选字段：
<AIMarkdown content={content} defaultConfig={myCompleteConfigWithoutIncrementalField} />

// v2.0.0——缺省即采用内置默认值（开启）。要保持旧的
// 行为，请显式关闭：
<AIMarkdown content={content} incrementalParse={false} />
```

如果你的 1.x 应用此前依赖该陷阱（从未显式设置该字段，引擎保持关闭状态），你现在**必须**显式传入 `incrementalParse={false}` 才能保持原有行为。

<span id="enums--sealed-engine-plugins"></span>

### 枚举类型 → 封闭的引擎插件

原有的两个枚举类型被替换为一个接受 core 导出的密封插件对象的 prop。请注意，单一 prop 现在同时覆盖了原有的两个枚举字段——传入数组将全量替换整个插件选项。

```tsx
// v1.x
import AIMarkdown, {
  AIMarkdownRenderExtraSyntax,
  AIMarkdownRenderDisplayOptimizeAbility,
} from '@ai-react-markdown/core';

<AIMarkdown
  content={content}
  config={{
    extraSyntaxSupported: [AIMarkdownRenderExtraSyntax.HIGHLIGHT],
    displayOptimizeAbilities: [AIMarkdownRenderDisplayOptimizeAbility.PANGU],
  }}
/>;

// v2.0.0
import AIMarkdown from '@ai-react-markdown/core';
import { highlight, pangu } from '@ai-react-markdown/core/plugins';

const PLUGINS = [highlight, pangu]; // 模块作用域——引用稳定

<AIMarkdown content={content} enginePlugins={PLUGINS} />;
```

推荐的“仅关闭某一个”写法：

```tsx
import { defaultEnginePlugins, pangu } from '@ai-react-markdown/core/plugins';

const PLUGINS = defaultEnginePlugins.filter((p) => p !== pangu);
```

需要了解的关键规则：

- 省略 `enginePlugins` 表示采用 `defaultEnginePlugins`（全部五个插件——与 1.x 官方默认配置等价）。
- 每个插件在生成的插件链中的位置取决于其内部阶段元数据；数组中元素的顺序并不影响执行顺序。重复项会被去重并在开发模式下给出警告。
- 插件集合是**密封的**：只有 core 能构建插件（增量引擎的边界扫描器必须明确知晓每项语法的规则；开放注入会破坏其验证记录）。第三方内容扩展依然通过 `contentPreprocessors` + `customComponents` 保持开放。
- 插件对象不可序列化。对于远程配置场景，请在数据中存储 `plugin.name` 字符串，并在应用边界处映射回导出的单例对象。

### Mantine `codeBlock`

```tsx
// v1.x
<MantineAIMarkdown content={content} config={{ codeBlock: { defaultExpanded: false } }} />

// v2.0.0——分组值整体原子替换；省略的字段回退到默认值
<MantineAIMarkdown content={content} codeBlock={{ defaultExpanded: false }} />
```

<span id="hook-replacement-useaimarkdownrenderstate-is-deleted"></span>

## Hook 替代方案：`useAIMarkdownRenderState` 已移除

不提供垫片兼容层。旧渲染状态中的每个字段都有明确对应的窄粒度 Hook；窄粒度 Hook 仅在所属系统发生变化时才触发重渲染（`streaming` 的切换不再唤醒所有使用组件）：

| v1.x 读取方式                                                                         | v2.0.0 对应 Hook                                         |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `.config.blockMemoEnabled` / `.incrementalParseEnabled` / `.preserveOrphanReferences` | `useAIMarkdownBehaviors()`（名称与平铺 props 一致）      |
| `.config.<wrapperField>`（例如 Mantine 的 `codeBlock`）                               | 封装层的窄粒度 Hook，例如 `useMantineCodeBlockOptions()` |
| `.streaming`                                                                          | `useAIMarkdownState().streaming`                         |
| `.fontSize` / `.variant` / `.colorScheme`                                             | `useAIMarkdownTheme()`                                   |
| `.documentId` / `.documentIdExplicit` / `.clobberPrefix`                              | `useAIMarkdownDocument()`                                |

```tsx
// v1.x
import { useAIMarkdownRenderState } from '@ai-react-markdown/core';

function MyCodeBlock() {
  const { streaming, fontSize, config } = useAIMarkdownRenderState();
  return <pre data-streaming={streaming} style={{ fontSize }} data-memo={config.blockMemoEnabled} />;
}

// v2.0.0
import { useAIMarkdownState, useAIMarkdownTheme, useAIMarkdownBehaviors } from '@ai-react-markdown/core';

function MyCodeBlock() {
  const { streaming } = useAIMarkdownState();
  const { fontSize } = useAIMarkdownTheme();
  const { blockMemo } = useAIMarkdownBehaviors();
  return <pre data-streaming={streaming} style={{ fontSize }} data-memo={blockMemo} />;
}
```

对于教学演示代码与低频变动的组件，提供了聚合 Hook：

```tsx
const { document, metadata, state, theme, behaviors } = useAIMarkdown();
```

它同时订阅全部五个 Context，并在**任何**变更时触发重渲染（包括每一次 `streaming` 翻转）——对性能敏感的组件应使用窄粒度 Hook。

`useMantineAIMarkdownRenderState` 同样被移除；请使用上述窄粒度 Hook 组合加上针对 `codeBlock` 分组的 `useMantineCodeBlockOptions()` 进行替代。

<span id="integrator-channel-defaultconfig--destructuring-defaults--factories"></span>

## 集成商渠道：`defaultConfig` → 解构默认值 + 工厂函数

过去提供扩展 `defaultConfig` 的 1.x 封装层，现在应：

1. 通过参数解构为自身的标量 props 提供默认值；
2. 通过 `AIMarkdownBehaviorsProvider`（嵌套在 `<AIMarkdown>` 外层）传递组件参数分组，并通过自己的窄粒度 Hook 读取它们——这是类型断言与分组默认值唯一共存的地方；
3. 为其扩展字段重新导出扩展后的 `define*` 工厂函数。

```tsx
// v1.x 封装层写法（已删除）
export const myDefaultConfig: MyConfig = { ...defaultAIMarkdownRenderConfig, panel: { compact: false } };
export const useMyRenderState = () => useAIMarkdownRenderState<MyConfig>();

// v2.0.0 封装层写法
import { useMemo } from 'react';
import AIMarkdown, {
  AIMarkdownBehaviorsProvider,
  useAIMarkdownBehaviors,
  useStableRecord,
  AIMarkdownStabilityPolicy,
  type AIMarkdownProps,
  type AIMarkdownBehaviorGroups,
  type AIMarkdownStabilityTable,
} from '@ai-react-markdown/core';

interface PanelOptions {
  compact: boolean;
}
const PANEL_DEFAULTS: Readonly<PanelOptions> = Object.freeze({ compact: false });

interface MyMarkdownProps extends AIMarkdownProps {
  panel?: Partial<PanelOptions>;
}

const TABLE: AIMarkdownStabilityTable<{ panel: Partial<PanelOptions> | undefined }> = {
  panel: AIMarkdownStabilityPolicy.DEEP_EQUAL,
};

const NO_GROUPS: AIMarkdownBehaviorGroups = Object.freeze({});

export function MyMarkdown({ panel, ...rest }: MyMarkdownProps) {
  const stable = useStableRecord({ panel }, TABLE);
  // 未传 prop → 不贡献分组，因此外层应用级 Provider 的
  // `panel` 分组仍然可见；传入的 prop 按内层优先规则生效。
  const groups = useMemo<AIMarkdownBehaviorGroups>(
    () => (stable.panel != null ? { panel: stable.panel } : NO_GROUPS),
    [stable.panel]
  );
  return (
    <AIMarkdownBehaviorsProvider value={groups}>
      <AIMarkdown {...rest} />
    </AIMarkdownBehaviorsProvider>
  );
}

// 唯一的断言位置——分组默认值在 Hook 内部应用：
export function usePanelOptions(): PanelOptions {
  const behaviors = useAIMarkdownBehaviors();
  const group = behaviors.panel as Partial<PanelOptions> | undefined;
  return useMemo(() => ({ compact: group?.compact ?? PANEL_DEFAULTS.compact }), [group]);
}
```

过去的三级扩展模式（应用程序通过封装层传递自定义 `defaultConfig`）现在演变为：直接传递封装层的分组 props（或解构扩展后的 `define*` 片段）；应用也可以自行堆叠 `AIMarkdownBehaviorsProvider` / `AIMarkdownStateProvider` 来注入应用层级的分组。core 关键字（`blockMemo`、`incrementalParse`、`preserveOrphanReferences`；`streaming`）已被锁定——在类型层面禁止传入，在最内层合并时会被覆盖，并在开发模式下给出警告。

<span id="define-factories-new-optional"></span>

## `define*` 工厂函数（新增，可选）

集成时的静态配置可以打包为冻结的、引用稳定的片段，并在组件上展开传入。运行时动态变动的字段应放在展开的 props **之后**（后传入的 props 生效）：

```tsx
import { defineTheme, defineBehaviors, definePipeline } from '@ai-react-markdown/core';

const THEME = defineTheme({ fontSize: 15, variant: 'default' });
const BEHAVIORS = defineBehaviors({ blockMemo: false });
const PIPELINE = definePipeline({ sanitizeSchema: MY_SCHEMA });

<AIMarkdown content={content} {...THEME} {...BEHAVIORS} {...PIPELINE} colorScheme={userScheme} />;
```

工厂函数会返回带有类型的输入对象并执行浅层 `Object.freeze`；它们不会递归冻结嵌套分组，也不会解析默认值——直接传入裸平铺 props 始终完全合法。core 工厂函数仅接受 core 字段；封装层会重新导出扩展后的版本（例如增加了 `codeBlock` 的 `defineMantineBehaviors`）。

<span id="generic-signature-mapping-ts-users"></span>

## 泛型签名映射（TypeScript 用户）

显式类型参数的位置发生了调整：

```tsx
// v1.x
AIMarkdownProps<MyConfig, MyMetadata>;
MantineAIMarkdownProps<MyMantineConfig, MyMetadata>;

// v2.0.0——TConfig 已移除；metadata 移到第一个位置
AIMarkdownProps<MyMetadata>;
MantineAIMarkdownProps<MyMetadata>;
```

显式传入 `<MyConfig, MyMeta>` 参数将无法通过编译——请移除 config 参数。`PartialDeep` 类型导出已被移除且不提供替代项（v2 的类型体系中不再存在深度可选）。

`useAIMarkdownMetadata<TMetadata>()` 保持不变。

<span id="removed-symbols-complete-list"></span>

## 移除标识符完整清单

| 移除的标识符                                                            | 替代去向                                                    |
| ----------------------------------------------------------------------- | ----------------------------------------------------------- |
| `config` / `defaultConfig` props                                        | 平铺 props（见上文对照表）                                  |
| `AIMarkdownRenderConfig`、`defaultAIMarkdownRenderConfig`               | —（官方默认值内置于解析器中）                               |
| `AIMarkdownRenderExtraSyntax`、`AIMarkdownRenderDisplayOptimizeAbility` | `@ai-react-markdown/core/plugins`                           |
| `AIMarkdownRenderState`、`useAIMarkdownRenderState`                     | 五个窄粒度 Hook + `useAIMarkdown()`                         |
| `PartialDeep` 类型导出                                                  | —                                                           |
| `MantineAIMarkdownRenderConfig`、`defaultMantineAIMarkdownRenderConfig` | `MantineCodeBlockOptions`、`defaultMantineCodeBlockOptions` |
| `useMantineAIMarkdownRenderState`                                       | 窄粒度 Hook + `useMantineCodeBlockOptions()`                |

<span id="unchanged-contracts-stated-for-clarity"></span>

## 保持不变的契约（明确说明）

- `<AIMarkdownDocuments preserveOrphanReferences>`：省略该 prop 始终等同于显式传入 `true`，且容器仍会无条件覆盖其下方所有 chunk 的单 chunk 配置。v2 中保持不变。
- 旧版渲染器（`blockMemo: false`）仍不参与跨 chunk 协调。
- `metadata` 依然故意不被库内部进行引用稳定化——这一豁免在稳定性防火墙表中被明确声明为 `PASS_THROUGH` 规则，而不再是未记录的缺席。

<span id="footguns"></span>

## 避坑指南

- **切勿在读取处重复应用分组默认值。** 封装层分组仅在封装层的窄粒度 Hook 内部应用一次默认值；在多处读取位置随意使用 `??` 回退会导致逻辑发散。
- **`enginePlugins` 数组应置于模块作用域。** 该 prop 配置了深层比较稳定化作为兜底，但内联数组在每次渲染时仍需要进行一次比较计算（开发构建在频繁恢复时会发出警告）。
- **全量替换 `sanitizeSchema` 时未重新包含库的基础规则**会静默禁用依赖这些规则的功能特性（如跨 chunk 占位符、KaTeX 类名）。请使用 `extendSanitizeSchema` 构建 schema——与 1.x 保持一致。
- **平铺 props 在 core 与封装层之间共享同一命名空间。** 封装层作者在新增字段之前必须查阅 prop 名称注册表（即 [React props 表](api/react-props.md)）；命名冲突对于 TypeScript 用户会导致编译错误，但对于纯 JavaScript 用户可能会造成静默覆盖。

<span id="a-practical-migration-sequence"></span>

## 实用迁移步骤建议

1. 将 core 与 Mantine 集成一同升级，满足其 React 与 UI 库的对等依赖，并重新生成 lockfile。不要在 React 应用中添加独立的 engine 版本；core 会自动安装与其匹配的版本。
2. 在源码和封装层包中全局搜索 `defaultConfig`、`config=`、已移除的枚举名称以及旧版的两个渲染状态 Hook。搜索范围应包含导出的 prop 别名与显式组件类型参数，而不仅限于 JSX 模板。
3. 将两个旧的插件选项整合为一个完整的 `enginePlugins` 数组。仅传入高亮插件会同时移除其他可选插件；当仅需禁用某一个功能时，请从 `defaultEnginePlugins` 开始过滤。
4. 将生命周期、主题与行为属性的读取逻辑迁移至对应的窄粒度 Hook。保留 metadata 作为独立的泛型参数。在自定义渲染器中保持所有 Hook 的无条件调用。
5. 使用 prop 默认值与类型化行为分组替换封装层的配置快照。验证未传入的分组能够继承外层 Provider，已传入的分组能够进行原子化替换。在单一 Hook 内部应用分组默认值，并对显式的 undefined 字段声明明确的策略。
6. 检查独立与协调模式下的渲染输出、自定义 URL 协议、数学公式、代码复制以及流式完成状态。对比语义结构与功能表现；自动生成的命名空间与后续的正确性修复可能会导致字面 HTML 产生变化。

<span id="check-the-2x-version-before-you-continue"></span>

### 继续升级前检查 2.x 版本

搜索旧名称。除了与本库无关的 `config=` 和 `defaultConfig`，下面的命令不应有其他输出：

```sh
grep -rnE 'defaultConfig|useAIMarkdownRenderState|useMantineAIMarkdownRenderState|extraSyntaxSupported|displayOptimizeAbilities|blockMemoEnabled|incrementalParseEnabled|AIMarkdownRender|PartialDeep|config=' src
```

如果应用自己也使用了 `defaultConfig` 这个名称，可以忽略相应结果。接着运行类型检查，用一条包含表格、代码、公式和自定义链接的长回答，对比升级前后的显示。提交这个版本后，再单独[更换包名](framework-transition.md)。

如果编译通过但性能发生变化，首先检查 `incrementalParse`：省略字段的行为已从 1.x 的可能关闭转变为 2.x 的默认开启。随后检查 `urlTransform`、预处理器和插槽的函数引用稳定性。工厂函数是可选的；稳定的模块常量或正确记忆化的动态值表达的是完全相同的配置意图。

对于全新编写的封装层，请使用当前的[子包扩展指南](extending-via-subpackage.md)作为实现模板。本页面完整保留了新旧映射关系，以便在无需重建已移除 API 的情况下对迁移过程进行审查核对。
