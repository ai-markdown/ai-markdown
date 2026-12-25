# @ai-markdown/engine

[文档](https://ai-markdown.github.io/docs/engine/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/engine stable](https://img.shields.io/npm/v/@ai-markdown/engine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine?activeTab=versions)
[![@ai-markdown/engine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/engine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/engine)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

> **自 3.0.0 起：** React 与 Vue 适配器共享公开的 `@ai-markdown/core` 与 `@ai-markdown/engine` 包。详见[迁移指南](https://ai-markdown.github.io/docs/guides/framework-transition/)。

`@ai-markdown/engine` 包含 ai-markdown 所使用的字符串与语法树处理逻辑：LaTeX 预处理、unified 插件链、增量解析以及共享引用管理。它不依赖 React。框架适配器提供组件生命周期、DOM 渲染、Context 订阅以及语法高亮等展示功能。

**这是面向适配器开发者的算法层。** 共享 core、React 与 Vue 均以完全相同的统一版本号使用它。公共根目录导出解析、预处理、注册表与策略契约；测试夹具与私有注册表容器被排除在外。公开契约自 3.0.0 起遵循语义化版本规范；破坏性变更需要升级主版本。应用程序应安装 `@ai-markdown/react` 或 `@ai-markdown/vue`；详见[快速开始](https://ai-markdown.github.io/docs/guides/getting-started/)。

以下示例演示了各个独立的入口。它们并不组装一个完整的框架适配器：URL 转换、协调占位符渲染、Effect 时机以及 CSS 仍由适配器负责处理。

<span id="choose-an-entry"></span>

## 选择入口

| 导入路径                      | 提供什么                                             | 是否加载 KaTeX |
| ----------------------------- | ---------------------------------------------------- | -------------- |
| `@ai-markdown/engine`         | 预处理器、处理流水线、增量解析、文档注册表和安全策略 | 是             |
| `@ai-markdown/engine/plugins` | 五个插件描述对象和默认插件集合                       | 否             |

只做一件事时，可以直接看对应的示例：[选择插件](#example-select-plugins)、[预处理 LaTeX](#example-the-latex-preprocessor-on-its-own)、[解析不断增长的文本](#example-driving-the-incremental-parser)。源文本被替换或流水线发生变化时，请看[管理增量状态](#owning-incremental-state)。要把结果变成界面，请看[适配器职责](#adapter-responsibilities)。

<span id="whats-inside"></span>

## 包含内容

根入口导出这些模块的公开部分，按层次划分：

| 层次          | 包含模块                                                                                                                                                         | 核心亮点                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 预处理器      | `preprocessors/latex`、`preprocessors/remend`、`preprocessAIMDContent`                                                                                           | `preprocessLaTeX(text)`（货币 `$`、`\[…\]` / `\(…\)` 规范化、代码围栏与行内代码保护）、用于纯追加流的 `createIncrementalLatexPreprocessor()`、用于未闭合标记修复的 `remend`                                                                                                                                                                                                                                               |
| 增量解析      | `incrementalParse/*`                                                                                                                                             | `advanceIncrementalParse(state, content, options)` —— 前缀冻结引擎：行扫描器判定经过验证的安全冻结边界，仅对尾部重新解析，并将两棵语法树拼接；每一帧都与全量解析深层等价（由仲裁测试套件强制保证）或安全回退到全量解析                                                                                                                                                                                                    |
| 流水线组装    | `markdown/*`、`pluginChain`、`plugins/catalog`、`customMdastHandlers`、`remarkInjectPhantomDefs`、`rehypeRebaseHashLinks`、`rehypeFooterAdorn`、`rehypeRawGuard` | `buildCoreRemarkPlugins` / `buildCoreRehypePlugins` / `buildCoreRemarkRehypeOptions` —— React 与 Vue 渲染器共享的插件链；密封的 engine 插件目录（`highlight`、`definitionList`、`removeComments`、`smartypants`、`pangu`、`defaultEnginePlugins`）；`EngineRawHtmlDepthError`，当元素嵌套深度超过 `RAW_HTML_MAX_DEPTH`（256；见下文）或步骤自身遍历耗尽调用栈时，由插件链受保护的原生 HTML 步骤抛出（守卫本身为内部逻辑） |
| 跨 chunk 协调 | `documentRegistry`、`collectDefLabels`、`extractContributions`、`extractDefBodiesFromHast`、`crossChunkUrlSanitize`                                              | `createRegistry()` —— 负责单文档内跨 chunk 脚注编号与链接定义解析的存储中心；`resolveCrossChunkReference()` 对已解析的跨 chunk 链接或图片应用 schema、hash 重定基和 URL 转换，与独立渲染流水线的关卡一致；`sanitizeCrossChunkUrl()` 已弃用：它只对裸 URL 执行协议关卡和 URL 转换（不重定基 hash，不处理 `title`/`alt`），不在适配器的渲染路径上，3.x 内保留导出——请改用 `resolveCrossChunkReference()`                    |
| 安全清洗      | `sanitizeSchema`、`extendSanitizeSchema`、`markdown/urlTransform`                                                                                                | 库默认的 `rehype-sanitize` schema（只读单例 —— 使用 `extendSanitizeSchema` 克隆）、`defaultUrlTransform`                                                                                                                                                                                                                                                                                                                  |
| 流式控制      | `smoothStream/controller`                                                                                                                                        | `createSmoothStreamController()` —— `<AIMarkdownSmoothStream>` 底层与框架无关的打字机节奏状态机，配套提供 `SMOOTH_STREAM_PACING_PRESETS`                                                                                                                                                                                                                                                                                  |
| 叶子工具      | `hastPredicates`、`normalizeId`、`shortenDocumentId`、`devStageTimings`                                                                                          | 小型纯函数辅助工具；共享测试语料保持仅限源码使用，不对外导出                                                                                                                                                                                                                                                                                                                                                              |

如果渲染流水线包含 `remark-math`，定义标签扫描应使用 `collectDefLabels(source, { math: true })` 或 `createDefLabelScanner({ math: true })`，React 和 Vue 适配器默认采用这一配置。不传选项时，保留原有的不含数学解析的 CommonMark + GFM 语法。扫描与渲染使用相同的语法，才能正确区分显示公式内部的文本和真正的链接、脚注定义。

<span id="install"></span>

## 安装

```bash
npm install @ai-markdown/engine katex
```

根入口会在应用的 KaTeX 实例上注册 mhchem。

ESM 与 CJS 均提供类型声明，打包时只保留 `remark-math` 所需的数学语法代码。CJS 构建还会打包那些仅提供 ESM、需要适配默认导出的插件。`@ai-markdown/rehype-katex` 通过宿主的 KaTeX 渲染公式。第三方许可证见 `dist/THIRD_PARTY_LICENSES.txt`。KaTeX 是必需的对等依赖。请在应用中直接安装 `katex`，仅在展示数学公式时引入它的样式表。

<span id="example-select-plugins"></span>

## 示例：选择插件

```ts
import { defaultEnginePlugins, pangu } from '@ai-markdown/engine/plugins';

export const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

enginePlugins.map((plugin) => plugin.name);
// → ['highlight', 'definitionList', 'removeComments', 'smartypants']
```

把这个列表传给根入口的 `buildCoreRemarkPlugins(enginePlugins)`，用法见[增量解析示例](#example-driving-the-incremental-parser)。列表中去掉 `definitionList` 时，还要调用 `buildCoreRemarkRehypeOptions(false)`，并设置 `defListEnabled: false`。

这些描述对象用来选择本流水线的功能，不是 unified 插件，`unified().use(highlight)` 无法运行。要在自己的 unified 流水线中支持 `==mark==`，请使用 [`@ai-markdown/remark-mark-highlight`](../remark-mark-highlight/README.md)。React 和 Vue 应用可从 `@ai-markdown/react/plugins` 或 `@ai-markdown/vue/plugins` 导入同一组对象，再传给 `enginePlugins`。每个插件的作用见 [Markdown 语法](../../apps/docs/content/guides/markdown-features.md#selectable-engine-plugins)。

<span id="example-the-latex-preprocessor-on-its-own"></span>

## 示例：单独使用 LaTeX 预处理器

```ts
import { preprocessLaTeX } from '@ai-markdown/engine';

preprocessLaTeX('Price is $100, and \\(x^2\\) is inline math.');
// → 'Price is \\$100, and $$x^2$$ is inline math.'
// （货币符号 `$` 被转义；`\\(…\\)` 规范化为 remark-math 行内规则接受的 `$$…$$` 形式）
```

React 和 Vue 使用 `createIncrementalLatexPreprocessor({ enginePlugins })` 在纯追加的帧之间复用计算结果。直接调用 `preprocessLaTeX(text, { enginePlugins })` 时，请传入与渲染器相同的插件列表。默认启用定义列表。传入 `enginePlugins: []` 后，定义后的缩进段落可能被解析为代码，其中的公式定界符会原样保留。更换插件列表时请重新创建增量预处理器。

<span id="example-driving-the-incremental-parser"></span>

## 示例：驱动增量解析器

```ts
import {
  advanceIncrementalParse,
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  defaultEnginePlugins,
  sanitizeSchema,
  type IncrementalParseState,
  type AdvanceOptions,
} from '@ai-markdown/engine';

const remarkPlugins = buildCoreRemarkPlugins(defaultEnginePlugins);
const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, 'example-user-content-');
const remarkRehypeOptions = buildCoreRemarkRehypeOptions(true);
const options: AdvanceOptions = {
  remarkPlugins,
  rehypePlugins,
  remarkRehypeOptions,
  // 在流水线输入变化之前，保持此 key 稳定。
  depsKey: [remarkPlugins, rehypePlugins, remarkRehypeOptions],
  defListEnabled: true, // defaultEnginePlugins 已包含 definitionList。
};

let state: IncrementalParseState | null = null;
for (const frame of ['# Hello', '# Hello\n\nworld', '# Hello\n\nworld and more']) {
  const result = advanceIncrementalParse(state, frame, options);
  state = result.nextState;
  // result.hast —— 该帧的整篇文档 hast
  // result.usedIncremental / result.boundary —— 该帧是否经过拼接，以及拼接位置
}
```

`AdvanceOptions` 详细记录在 `incrementalParse/advanceIncrementalParse.ts` 中；React 渲染器的 `MarkdownContent` 是参考使用实现。

<span id="accessible-names"></span>

## 无障碍名称

用 `AIMarkdownAccessibilityLabels` 定制生成控件的名称。只读导出 `defaultAccessibilityLabels` 提供英文默认值。例如，`defaultAccessibilityLabels.footnoteBackref(2, 3)` 返回 `Back to reference 2-3`，指向脚注 2 的第 3 次引用。两个序号都从 1 开始。

React、Vue 和 Mantine 应用可直接传入 [`accessibilityLabels`](../../apps/docs/content/guides/documents-and-references.md#accessible-names)。省略的字段沿用默认值。只有在文字和图片替代文本都无法提供任务名称时，才会使用 `task`。

<span id="verification"></span>

## 验证

增量引擎配有五层等价性验证技术栈（固定测试夹具、模糊仲裁器、方向测试集、穷尽普查、仲裁敏感度元测试套件）以及发布门禁 soak 测试中的 engine 部分（`scripts/soak/soak.sh`，带有完整的发布配置与全新的随机种子基准）；完整记录位于 `src/experiments/prefixFreeze/README.md` 中。迄今为止发现的每一个可触达的差异均已固定为确定性的测试用例。

<span id="runtime-support"></span>

## 运行时支持

纯粹针对字符串与语法树的计算：无 DOM 访问、无 Node 专用 API、无未受保护的环境变量读取。可在浏览器、Node、Web Worker 以及嵌入式 JS 运行时（如 Hermes/JavaScriptCore）中运行。

<span id="nesting-depth-bound"></span>

### 嵌套深度边界

原生 HTML 步骤之后的每个遍历器在每个嵌套层级都会递归一次，因此包含数百至数千个嵌套标签的数据帧会在 HTML 重新解析与适配器渲染之间的某处耗尽调用栈，具体位置取决于引擎。因此，原生 HTML 步骤在语法树重新解析完成后立即使用迭代遍历测量元素嵌套深度，并在深度超过 `RAW_HTML_MAX_DEPTH`（256）时抛出 `EngineRawHtmlDepthError`。使用 `scripts/measure-raw-depth.mjs` 测得的嵌套 `<div>` 首次失败深度（2026-09-11，Playwright，默认调用栈；近似值，栈限制随 JIT 状态波动）：

| 浏览器   | 原生步骤（`hast-util-from-parse5`） | Vue 适配器 | React 适配器                     |
| -------- | ----------------------------------- | ---------- | -------------------------------- |
| Chromium | ~1920                               | ~1024      | 高于原生步骤（原生步骤优先失败） |
| Firefox  | ~8193                               | ~2048      | ~4864                            |
| WebKit   | ~8193                               | ~4096      | 高于原生步骤（原生步骤优先失败） |

该上限约为上述最浅溢出深度的四分之一，远高于正常内容（64 层嵌套列表即为 128 层深度）。`@ai-markdown/core` 中 `createPipelineSession` 的使用者会将此类数据帧渲染为纯文本；手动组装的流水线会接收到该错误。当渲染器或浏览器发生变化时，请重新运行该脚本。

<span id="versioning"></span>

## 版本策略

与 `@ai-markdown/react` 严格保持统一版本发布，后者**严格**锁定本包版本 —— engine 与共享 core 暴露了遵循 3.0.0 起语义化版本规范的显式适配器契约（见上文状态说明）。发布更新记录详见[版本更新亮点](https://ai-markdown.github.io/docs/guides/release-highlights/)。

<span id="package-family"></span>

<span id="相关包家族"></span>

## 包家族

| 包                                                                                                         | 职责角色                                                                                                 | 版本策略                                     |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| [`@ai-markdown/core`](https://www.npmjs.com/package/@ai-markdown/core)                                     | 与框架无关的会话、块规划、贡献与平滑协调                                                                 | 统一版本发布；精确依赖 engine                |
| [`@ai-markdown/react`](https://www.npmjs.com/package/@ai-markdown/react)                                   | React 渲染器 —— `<AIMarkdown>`、`<AIMarkdownSmoothStream>`、`<AIMarkdownDocuments>`、Hook、Provider      | 统一版本发布                                 |
| [`@ai-markdown/vue`](https://www.npmjs.com/package/@ai-markdown/vue)                                       | Vue 3.5 渲染器 —— 组件、作用域插槽、SSR/水合与平滑组合式函数                                             | 统一版本发布；精确依赖 core 与 engine        |
| [`@ai-markdown/react-mantine`](https://www.npmjs.com/package/@ai-markdown/react-mantine)                   | Mantine UI 绑定 —— 主题排版、代码高亮选项卡、Mermaid、配色方案串联                                       | 统一版本发布；同版本 React 对等依赖          |
| [`@ai-markdown/engine`](https://www.npmjs.com/package/@ai-markdown/engine)                                 | 框架中立引擎 —— 增量解析、LaTeX 预处理、插件流水线、跨 chunk 注册表                                      | 统一版本发布；由共享 core 与各适配器严格固定 |
| [`@ai-markdown/styles`](https://www.npmjs.com/package/@ai-markdown/styles)                                 | 框架无关的样式表——设计变量、默认排版、富组件外观；由导入它们的应用自行安装                               | 统一版本发布                                 |
| [`@ai-markdown/rehype-katex`](https://www.npmjs.com/package/@ai-markdown/rehype-katex)                     | 使用应用安装的 KaTeX 渲染公式的 rehype 插件                                                              | 独立语义化版本发布                           |
| [`@ai-markdown/remark-mark-highlight`](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight)   | 支持 `==mark==` 高亮语法的 remark 插件                                                                   | 独立语义化版本发布                           |
| [`@ai-markdown/code-language-detector`](https://www.npmjs.com/package/@ai-markdown/code-language-detector) | 为未标注语言的代码块做启发式语言检测，并把围栏上的语言名映射为 Shiki 或 highlight.js 的写法；core 的依赖 | 独立语义化版本发布                           |

<span id="owning-incremental-state"></span>

## 管理增量状态

每个逻辑输入流保留一个解析状态。将当前完整的源文本传给 `advanceIncrementalParse`，并仅保留其返回的 `nextState` 用于下一帧计算。文本替换或安全关卡未通过可能选择全量解析；`usedIncremental: false` 属于预期内的正常结果，本身不是错误。返回的 HAST 依然代表当前整篇文档。

状态内部的扫描检查点会在下一帧续用它时被原地推进。每个状态只能交给恰好一个后继帧：把同一个状态用于两个不同的后续内容，检查点描述的仍是第一个后续内容，第二个后续内容就可能冻结一段全新扫描本不会冻结的前缀。React 与 Vue 适配器为每个 chunk 保留一个线性状态，并在某一帧抛出异常时将其清空。

成功的拼接处理既取决于源文本的连续性，也取决于流水线的兼容性。如果所选插件、schema、命名空间或转换选项发生改变，请同步更新依赖项 key。原地修改插件数组同时保留其引用同一性可能会导致手动构建的适配器在错误的假设下复用旧状态。示例中仅创建一次流水线，并在解析选项与插件选择中一致地启用定义列表处理。

有两个选项用来声明边界扫描器无法从插件数组中看出的语法能力。`gfmTaskListItems: true` 表示插件链会解析 GFM 任务列表项，这样已被证实的复选框就可以脱离引用污染；插件链不含 remark-gfm 时不要传它。`mathFlow` 有三种状态。`true` 声明启用了 remark-math：`$$` 区域是原样保留的数学内容，其内部不做任何扫描。`false` 声明未启用：`$$` 所在的行是普通段落文本。省略表示未知，此时扫描器取两种语法的并集——该区域在闭合符出现之前仍会扣住所有冻结候选，同时其中各行也会作为文本扫描引用、html 与围栏。无论插件链采用哪种语法，省略都是正确的，不清楚时就应该省略；但它在 `$$` 附近冻结得更少，也绝不会在那里放行任务复选框，所以清楚实际情况时请声明真实取值。三种状态中的每一种都是保留状态的一部分，在任意两种之间切换都会像依赖项 key 变更一样丢弃保留的语法树。React 与 Vue 传入 `gfmTaskListItems: true`，并把 `mathFlow` 设为与 `buildCoreRemarkPlugins` 和定义扫描器一致的 `math` 值。

`advanceIncrementalParse` 不会自动隐式应用 core 所暴露的每一项预处理便利功能。当需要 core 的 LaTeX 行为时，请先规范化原始输入；若使用有状态形式，每个流需保留独立的增量 LaTeX 预处理器。用户自定义转换在 core 中针对规范化字符串运行；单纯复现解析调用并不等同于复现 React 适配器的完整输入流水线。

<span id="adapter-responsibilities"></span>

## 适配器职责

HAST 语法树是中间表示，不是最终的 HTML 或 React 输出。Rehype 安全清洗器在插件链中运行，而 URL 转换属于后续的渲染关注点。直接使用方必须对保留下来的 URL 属性应用对应的 URL 策略，并且在重新访问保留语法树时必须保持收敛性。

跨 chunk 协调不仅需要创建注册表。框架适配器使用 core 在提交后注册 chunk 并贡献处理后的数据。适配器订阅文档与标签变动，按消费方 chunk 的策略渲染占位符，并输出统一的聚合页脚。engine 构建的私有占位符标签在发布的流水线中同样使用溯源边界。缺少匹配凭据生命周期的手工组装流水线无法直接作为开箱即用的协调渲染器使用。

在构建其他宿主时，可将 React 适配器作为源码级参考，并为该宿主建立独立的生命周期与等价性测试。[架构设计全景](https://ai-markdown.github.io/docs/guides/architecture/)梳理了阶段执行顺序，而 [soak 测试覆盖](https://ai-markdown.github.io/docs/guides/soak-coverage/)区分了成功的 oracle（判定基准）比对与优化路径确实得到执行的测试证据。

<span id="repository-commands"></span>

## 代码仓库命令

安装工作区依赖后，使用 `pnpm --filter @ai-markdown/engine build` 进行构建，使用 `pnpm --filter @ai-markdown/engine typecheck` 进行类型检查。该包的 `fuzz:splice` 命令用于运行拼接属性测试套件；`soak:coverage` 用于验证覆盖映射表。开发环境的 soak 测试使用 smoke 配置，复用的诊断随机种子标记为 replay 运行。只有完整的发布测试证据才能判定发布合格（PASS）。

实验性 README 记录了最初的 L0–L4 研究与后续的验证历史。其历史测试数量与层级分类不能替代当前的生产扫描器、覆盖映射表或发布运行器配置。

<span id="license"></span>

## 开源协议

MIT
