# @ai-markdown/engine

[文档](https://ai-markdown.github.io/docs/engine/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/engine stable](https://img.shields.io/npm/v/@ai-markdown/engine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine?activeTab=versions)
[![@ai-markdown/engine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/engine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/engine)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

ai-markdown 的字符串与语法树处理：预处理、unified 流水线和增量解析。

- **增量解析**：文本增长时复用已有结果，输出与完整解析一致。
- **LaTeX 预处理**：区分货币符号和公式，并统一分隔符。
- **共享引用**：脚注和链接可以跨多个分段。
- **可移植**：支持浏览器、Node.js、Worker 和嵌入式运行时，不访问 DOM。

应用安装 `@ai-markdown/react` 或 `@ai-markdown/vue` 即可，两者已包含本包，参见[开始使用](https://ai-markdown.github.io/docs/guides/getting-started/)。自行处理 Markdown 或[开发框架适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/)时才需要直接安装。

<span id="install"></span>

## 安装

```bash
pnpm add @ai-markdown/engine katex
```

- KaTeX 是必需的对等依赖，只在显示公式时才需要导入它的样式表。
- 根入口会在应用的 KaTeX 上注册 mhchem 扩展。
- 从 2.x 升级参见[迁移指南](https://ai-markdown.github.io/docs/guides/framework-transition/)。

<span id="usage"></span>
<span id="example-driving-the-incremental-parser"></span>
<span id="示例驱动增量解析器"></span>

## 用法

解析持续增长的文本。每次传入完整文本，并保存返回的状态：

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
  // Keep this key stable until a pipeline input changes.
  depsKey: [remarkPlugins, rehypePlugins, remarkRehypeOptions],
  defListEnabled: true, // defaultEnginePlugins includes definitionList.
};

let state: IncrementalParseState | null = null;
for (const frame of ['# Hello', '# Hello\n\nworld', '# Hello\n\nworld and more']) {
  const result = advanceIncrementalParse(state, frame, options);
  state = result.nextState;
  // result.hast is the tree of the whole text.
  // result.usedIncremental tells whether earlier work was reused.
}
```

结果是经过安全清理的 HAST 语法树，不是 HTML 或组件。渲染之前，请先查看[适配器职责](#adapter-responsibilities)。

<span id="import-paths"></span>
<span id="choose-an-entry"></span>
<span id="选择入口"></span>

## 导入路径

| 导入路径                      | 内容                                 | 是否加载 KaTeX |
| ----------------------------- | ------------------------------------ | -------------- |
| `@ai-markdown/engine`         | 预处理、流水线、增量解析和文档注册表 | 是             |
| `@ai-markdown/engine/plugins` | 五个插件对象和默认集合               | 否             |

<span id="select-plugins"></span>
<span id="example-select-plugins"></span>
<span id="示例选择插件"></span>

## 选择插件

从默认集合中移除一个插件：

```ts
import { defaultEnginePlugins, pangu } from '@ai-markdown/engine/plugins';

export const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

enginePlugins.map((plugin) => plugin.name);
// → ['highlight', 'definitionList', 'removeComments', 'smartypants']
```

把这个列表传给 `buildCoreRemarkPlugins(enginePlugins)`。

- 不使用 `definitionList` 时，还要使用 `buildCoreRemarkRehypeOptions(false)` 和 `defListEnabled: false`。
- React 和 Vue 应用从 `@ai-markdown/react/plugins` 或 `@ai-markdown/vue/plugins` 导入相同的对象，传给 [`enginePlugins`](https://ai-markdown.github.io/docs/guides/markdown-features/#selectable-engine-plugins)。
- 这些对象不是 unified 插件。在自己的流水线中支持 `==mark==`，请使用 [`@ai-markdown/remark-mark-highlight`](https://ai-markdown.github.io/docs/plugins/highlight/)。

<span id="preprocess-latex"></span>
<span id="example-the-latex-preprocessor-on-its-own"></span>
<span id="示例单独使用-latex-预处理器"></span>

## 预处理 LaTeX

转义货币符号，并统一公式分隔符：

```ts
import { preprocessLaTeX } from '@ai-markdown/engine';

preprocessLaTeX('Price is $100, and \\(x^2\\) is inline math.');
// → 'Price is \\$100, and $$x^2$$ is inline math.'
```

- 没有使用默认插件时，传入 `{ enginePlugins }`，因为定义列表会影响哪些文本属于代码。
- 对持续增长的文本，使用 `createIncrementalLatexPreprocessor({ enginePlugins })`。每段文本创建一个，插件变化时重新创建。
- `advanceIncrementalParse` 不做预处理，需要先处理文本。

<span id="incremental-parsing"></span>
<span id="owning-incremental-state"></span>
<span id="管理增量状态"></span>

## 增量解析

<span id="state"></span>

### 状态

- 每段文本保存一个状态，每个状态只用于紧接着的一次更新。
- 更新抛出异常时，丢弃状态。
- `usedIncremental: false` 是正常结果，表示进行了完整解析。
- 插件、schema、前缀或选项变化时，更改 `depsKey`。不要原地修改插件数组。

<span id="options"></span>

### 选项

| 选项                                                    | 类型                 | 说明                                                |
| ------------------------------------------------------- | -------------------- | --------------------------------------------------- |
| `remarkPlugins`、`rehypePlugins`、`remarkRehypeOptions` | -                    | 处理流水线                                          |
| `depsKey`                                               | `readonly unknown[]` | 变化后会使状态失效的值                              |
| `defListEnabled`                                        | `boolean`            | 是否启用 `definitionList`                           |
| `gfmTaskListItems`                                      | `boolean`            | 流水线包含 remark-gfm 时设为 `true`，默认为 `false` |
| `mathFlow`                                              | `boolean`            | 流水线是否包含 remark-math，不确定时省略            |
| `phantomSuffix`                                         | `string`             | 来自其他分段的定义                                  |

`mathFlow` 决定如何读取 `$$`：

- `true`：`$$` 之间的行是公式，不做扫描。
- `false`：`$$` 是普通文本。
- 省略：对两种情况都正确，但 `$$` 附近复用的文本较少。

React 和 Vue 设置 `gfmTaskListItems: true`，并让 `mathFlow` 与 `math` 设置保持一致。

<span id="definition-labels"></span>

### 定义标签

`collectDefLabels(source, { math, definitionList })` 列出文本中的链接和脚注定义。`createDefLabelScanner({ math, definitionList })` 用于持续增长的文本。

流水线包含 remark-math 时，设置 `math: true`，以忽略公式中的定义。两个选项默认都是 `false`。

<span id="accessible-names"></span>

## 无障碍名称

`defaultAccessibilityLabels` 包含自动生成的控件的英文名称：

```ts
import { defaultAccessibilityLabels } from '@ai-markdown/engine';

defaultAccessibilityLabels.footnoteBackref(2, 3); // 'Back to reference 2-3'
```

- 两个参数都从 1 开始。
- 用 `AIMarkdownAccessibilityLabels` 对象覆盖个别名称。React、Vue 和 Mantine 通过 [`accessibilityLabels`](https://ai-markdown.github.io/docs/guides/interface-text/#accessible-names) 接收它。
- 只有文字和图片替代文本都无法提供任务名称时，才使用 `task`。

<span id="whats-inside"></span>
<span id="包含内容"></span>

## API

| 用途                   | 导出                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 预处理                 | `preprocessLaTeX`、`createIncrementalLatexPreprocessor`、`createRemendPreprocessor`、`preprocessAIMDContent`、`preprocessAIMDFrame` |
| 构建流水线             | `buildCoreRemarkPlugins`、`buildCoreRehypePlugins`、`buildCoreRemarkRehypeOptions`                                                  |
| 选择插件               | `highlight`、`definitionList`、`removeComments`、`smartypants`、`pangu`、`defaultEnginePlugins`、`isEnginePlugin`                   |
| 单次解析               | `createProcessor`、`parseStage`、`transformStage`                                                                                   |
| 解析持续增长的文本     | `advanceIncrementalParse`、`computeFreezeBoundary`                                                                                  |
| 安全清理               | `sanitizeSchema`、`extendSanitizeSchema`、`defaultUrlTransform`、`buildTransform`                                                   |
| 协调分段               | `createRegistry`、`extractContributions`、`extractDefBodiesFromHast`、`resolveCrossChunkReference`、`buildCrossChunkHandlers`       |
| 查找定义               | `collectDefLabels`、`createDefLabelScanner`                                                                                         |
| 补全来自其他分段的引用 | `buildPhantomSuffix`、`phantomSuffixCloser`、`createPhantomSuffixCloser`                                                            |
| 校验占位元素           | `rehypeVerifyEngineTags`、`ENGINE_PLACEHOLDER_TAGS`、`ENGINE_PROVENANCE_PROPERTY`                                                   |
| 调整脚注和链接         | `rehypeRebaseHashLinks`、`rehypeFooterAdorn`、`isFootnoteSection`、`footnoteSafeId`、`sourceIdFromFootnoteLiId`                     |
| 平滑显示文本           | `createSmoothStreamController`、`SMOOTH_STREAM_PACING_PRESETS`                                                                      |
| 公式和图片预览         | `renderMathPreview`、`GENERATING_IMAGE_STATUS`                                                                                      |
| 遍历语法树             | `visitTree`、`SKIP`、`EXIT`、`lastMeaningfulIdx`                                                                                    |
| 规范化 ID              | `normalizeId`、`normalizeForMatch`、`shortenDocumentId`、`hasLoneSurrogate`                                                         |
| 阶段计时               | `measureStage`、`subscribeStageTimings`、`PIPELINE_STAGES`、`STAGE_MEASURE_PREFIX`                                                  |
| 无障碍名称             | `defaultAccessibilityLabels`                                                                                                        |
| 错误处理               | `EngineRawHtmlDepthError`                                                                                                           |

- `sanitizeSchema` 是只读的，使用 `extendSanitizeSchema` 修改副本。
- `sanitizeCrossChunkUrl` 已弃用，在 3.x 中仍可使用。请改用 `resolveCrossChunkReference`，它还会处理锚点链接、`title` 和 `alt`。
- 生命周期参见 [core 与 engine 契约](https://ai-markdown.github.io/docs/guides/api/core-engine-contracts/)。

<span id="adapter-responsibilities"></span>

## 适配器职责

rehype 安全清理在流水线中进行，其余工作由渲染器完成：

- 使用 `buildTransform`，对保留下来的属性应用 URL 策略。
- 把语法树转换为组件，并加载 CSS。
- 对于共享文档，在挂载后注册分段、订阅变化、解析占位元素，并渲染一个脚注区。这些功能由 [`@ai-markdown/core`](https://ai-markdown.github.io/docs/core/) 提供。

<span id="compatibility"></span>
<span id="runtime-support"></span>
<span id="运行时支持"></span>

## 兼容性

- ESM 和 CommonJS，附带 TypeScript 声明
- 不使用 DOM 或 Node.js 专有 API
- 内置 `remark-math` 语法。CommonJS 版本还内置了仅提供 ESM 的插件，许可证见 `dist/THIRD_PARTY_LICENSES.txt`。

<span id="nesting-depth-limit"></span>
<span id="nesting-depth-bound"></span>
<span id="嵌套深度边界"></span>

### 嵌套深度限制

原始 HTML 的嵌套超过 256 层时，抛出 `EngineRawHtmlDepthError`。普通内容远低于这个限制：64 层嵌套列表相当于 128 层。

- React、Vue 和 `@ai-markdown/core` 的 `createPipelineSession` 会把该次更新显示为纯文本。
- 自行组装的流水线需要捕获这个错误。

这个限制用于防止调用栈溢出。没有限制时，各部分失败的 `<div>` 嵌套深度大致如下：

| 浏览器   | HTML 解析器 | Vue  | React      |
| -------- | ----------- | ---- | ---------- |
| Chromium | 1920        | 1024 | 高于解析器 |
| Firefox  | 8193        | 2048 | 4864       |
| WebKit   | 8193        | 4096 | 高于解析器 |

数据于 2026-09-11 使用 `scripts/measure-raw-depth.mjs` 测得。渲染器或浏览器变化时，请重新运行。

<span id="versioning"></span>
<span id="版本策略"></span>

## 版本

与 styles、core、react、vue 和 react-mantine 统一发布，版本号相同。公开导出自 3.0.0 起遵循语义化版本。参见[版本更新亮点](https://ai-markdown.github.io/docs/guides/release-highlights/)。

<span id="package-family"></span>
<span id="相关包家族"></span>
<span id="包家族"></span>

## 相关包

| 包                                                                                                         | 说明                           | 版本 |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------ | ---- |
| [`@ai-markdown/react`](https://www.npmjs.com/package/@ai-markdown/react)                                   | React 组件和 Hook              | 统一 |
| [`@ai-markdown/vue`](https://www.npmjs.com/package/@ai-markdown/vue)                                       | Vue 3.5 组件和组合式函数       | 统一 |
| [`@ai-markdown/react-mantine`](https://www.npmjs.com/package/@ai-markdown/react-mantine)                   | Mantine 排版、代码块和 Mermaid | 统一 |
| [`@ai-markdown/styles`](https://www.npmjs.com/package/@ai-markdown/styles)                                 | 默认排版和组件样式             | 统一 |
| [`@ai-markdown/core`](https://www.npmjs.com/package/@ai-markdown/core)                                     | 会话、块规划和协调             | 统一 |
| [`@ai-markdown/engine`](https://www.npmjs.com/package/@ai-markdown/engine)                                 | 预处理、流水线和增量解析       | 统一 |
| [`@ai-markdown/rehype-katex`](https://www.npmjs.com/package/@ai-markdown/rehype-katex)                     | rehype 的 KaTeX 插件           | 独立 |
| [`@ai-markdown/remark-mark-highlight`](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight)   | remark 的 `==mark==` 插件      | 独立 |
| [`@ai-markdown/code-language-detector`](https://www.npmjs.com/package/@ai-markdown/code-language-detector) | 代码块语言检测                 | 独立 |

<span id="development"></span>
<span id="verification"></span>
<span id="repository-commands"></span>
<span id="验证"></span>
<span id="代码仓库命令"></span>

## 开发

```bash
pnpm --filter @ai-markdown/engine build
pnpm --filter @ai-markdown/engine typecheck
pnpm --filter @ai-markdown/engine fuzz:splice
pnpm --filter @ai-markdown/engine soak:coverage
```

- `fuzz:splice` 对比增量解析与完整解析的结果，`soak:coverage` 检查覆盖映射表。
- 每个已知的与完整解析不一致的情况，都保留为固定测试。
- 只有完整的发布测试才算发布依据，smoke 和 replay 运行不算。参见 [soak 测试覆盖](https://ai-markdown.github.io/docs/guides/soak-coverage/)。
- `src/experiments/prefixFreeze/README.md` 记录了最初的研究，其中的数字不代表当前的扫描器。
- 各阶段的顺序参见[架构](https://ai-markdown.github.io/docs/guides/architecture/)。

<span id="license"></span>
<span id="开源协议"></span>

## 许可证

MIT
