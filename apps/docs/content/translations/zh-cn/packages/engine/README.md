# @ai-markdown/engine

[文档](https://ai-markdown.github.io/docs/engine/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/engine stable](https://img.shields.io/npm/v/@ai-markdown/engine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine?activeTab=versions)
[![@ai-markdown/engine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/engine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/engine)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

Engine 可在 Node.js、Worker 和浏览器中将 Markdown 解析成语法树，无需 DOM。它会统一 LaTeX 分隔符，并在消息增长时复用之前的解析结果。

- **单篇文档** · [读取语法树](https://ai-markdown.github.io/docs/guides/engine-and-core/#parse-markdown)或[生成 HTML](https://ai-markdown.github.io/docs/guides/engine-and-core/#generate-html)。
- **流式文本** · [自行保留解析状态](#usage)，也可以交给 [Core](https://ai-markdown.github.io/docs/core/#usage) 管理状态并规划渲染块。

React 和 Vue 已经包含 Engine。在脚本或[框架适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/)中直接导入 Engine 时，请单独安装它。

<span id="install"></span>

## 安装

```bash
pnpm add @ai-markdown/engine katex
```

- KaTeX 是必需的对等依赖，只在显示公式时才需要导入它的样式表。
- 根入口会在应用的 KaTeX 上注册 mhchem 扩展。
- 从 2.x 升级参见[迁移](https://ai-markdown.github.io/docs/guides/framework-transition/)。

<span id="usage"></span>
<span id="example-driving-the-incremental-parser"></span>
<span id="示例驱动增量解析器"></span>

## 用法

将下面的代码保存为 `stream.mjs`，用 Node.js 22.12 或更高版本运行 `node stream.mjs`。每次更新都传入目前收到的全文，并打印顶层 HTML 元素的标签名。

```js
import {
  advanceIncrementalParse,
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  createIncrementalLatexPreprocessor,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';

const remarkPlugins = buildCoreRemarkPlugins(defaultEnginePlugins);
const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, 'example-user-content-');
const remarkRehypeOptions = buildCoreRemarkRehypeOptions(true);
const options = {
  remarkPlugins,
  rehypePlugins,
  remarkRehypeOptions,
  // Keep this key stable until a pipeline input changes.
  depsKey: [remarkPlugins, rehypePlugins, remarkRehypeOptions],
  defListEnabled: true, // defaultEnginePlugins includes definitionList.
  gfmTaskListItems: true,
  mathFlow: true,
};

const latex = createIncrementalLatexPreprocessor();
let state = null;
for (const frame of ['# Hello', '# Hello\n\nworld', '# Hello\n\nworld and more']) {
  const content = preprocessAIMDContent(frame, [], latex);
  const result = advanceIncrementalParse(state, content, options);
  state = result.nextState;
  const elements = result.hast.children.filter((node) => node.type === 'element');
  console.log(elements.map((node) => node.tagName).join(', '));
}
```

```text
h1
h1, p
h1, p
```

最后一次更新只延长了已有段落。每次返回的 `result.hast` 都包含清洗后的完整语法树。渲染前还要应用 [URL 策略](#adapter-responsibilities)。

将 `nextState` 留给同一条消息的下一次更新。在 TypeScript 中，`state` 的类型是 `IncrementalParseState | null`，`options` 的类型是 `AdvanceOptions`。何时需要重置，参见[解析状态与选项](#incremental-parsing)。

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

- 每段文本保存一个状态。更新时可能原地修改扫描状态，因此同一个 `nextState` 只能用于下一次更新。
- 更新抛出异常时，丢弃状态。
- `usedIncremental: false` 是正常结果，表示进行了完整解析。
- 插件、schema、前缀或选项变化时，更改 `depsKey`。不要原地修改插件数组。

<span id="options"></span>

### 选项

| 选项                                                    | 类型                     | 说明                                                                              |
| ------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------- |
| `remarkPlugins`、`rehypePlugins`、`remarkRehypeOptions` | -                        | 处理流水线                                                                        |
| `depsKey`                                               | `readonly unknown[]`     | 变化后会使状态失效的值                                                            |
| `defListEnabled`                                        | `boolean`                | 是否启用 `definitionList`                                                         |
| `gfmTaskListItems`                                      | `boolean`                | 流水线包含 remark-gfm 时设为 `true`，默认为 `false`                               |
| `mathFlow`                                              | `boolean`                | 流水线是否包含 remark-math，不确定时省略                                          |
| `optimisticReferences`                                  | `boolean`                | 遇到尚无定义的 `[1]` 等引用时继续复用后面的文本，更新后再核对定义。默认为 `false` |
| `phantomSuffix`                                         | `string`                 | 来自其他分段的定义                                                                |
| `measure`                                               | `(stage, run) => result` | 可选的计时函数。调用 `run()` 并返回其结果                                         |

`mathFlow` 决定如何读取 `$$`：

- `true`：`$$` 之间的行是公式，不做扫描。
- `false`：`$$` 是普通文本。
- 省略：对两种情况都正确，但 `$$` 附近复用的文本较少。

React 和 Vue 设置 `gfmTaskListItems: true`，并让 `mathFlow` 与 `math` 设置保持一致。

内置流水线支持 `optimisticReferences: true`，对应 core 的 `incrementalParse: true`。engine 的默认值对应 core 的 `'conservative'` 模式。如果自定义 rehype 转换依赖其他块或 remark 写入 `file.data` 的数据，或者 remark 转换会增删链接或脚注定义，请保持关闭。

<span id="definition-labels"></span>

### 定义标签

`collectDefLabels(source, { math, definitionList })` 列出文本中的链接和脚注定义。`createDefLabelScanner({ math, definitionList })` 用于持续增长的文本。

扫描器的语法需要与流水线一致。使用 remark-math 时，设置 `math: true` 以忽略公式中的定义，启用定义列表插件时设置 `definitionList: true`。两个选项默认都是 `false`。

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
| 清洗                   | `sanitizeSchema`、`extendSanitizeSchema`、`defaultUrlTransform`、`buildTransform`                                                   |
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

- 3.13.2 及更早版本没有导出 `visitTree`、`SKIP` 和 `EXIT`。
- `sanitizeSchema` 是只读的，使用 `extendSanitizeSchema` 修改副本。
- `sanitizeCrossChunkUrl` 已弃用，在 3.x 中仍可使用。请改用 `resolveCrossChunkReference`，它还会处理锚点链接、`title` 和 `alt`。
- 生命周期参见 [core 与 engine 契约](https://ai-markdown.github.io/docs/guides/api/core-engine-contracts/)。

<span id="adapter-responsibilities"></span>

## 适配器职责

rehype 清洗在流水线中进行，其余工作由渲染器完成：

- 使用 `buildTransform`，对保留下来的属性应用 URL 策略。
- 把语法树转换为组件，并加载 CSS。
- 共享文档中，每个分段挂载时注册并订阅一次。用 [`@ai-markdown/core`](https://ai-markdown.github.io/docs/core/#shared-documents) 解析占位元素，生成一个共享脚注区。卸载时取消订阅并释放注册。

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

与 styles、core、react、vue 和 react-mantine 统一发布，版本号相同。公开导出自 3.0.0 起遵循语义化版本。参见[版本更新](https://ai-markdown.github.io/docs/guides/release-highlights/)。

<span id="package-family"></span>
<span id="相关包家族"></span>
<span id="包家族"></span>

## 相关包

其他包参见[包概览](https://ai-markdown.github.io/docs/guides/getting-started/)。

<span id="development"></span>
<span id="verification"></span>
<span id="repository-commands"></span>
<span id="验证"></span>
<span id="代码仓库命令"></span>

## 开发

在仓库根目录执行 `pnpm --filter @ai-markdown/engine fuzz:splice` 可单独检查增量拼接。执行 `pnpm soak plan` 可预览发布所需的验证范围。引擎、core 和两个适配器的验证方法见 [soak 测试指南](https://ai-markdown.github.io/docs/guides/soak-coverage/)。

参见[开发命令](https://ai-markdown.github.io/docs/guides/development-commands/)。

<span id="license"></span>
<span id="开源协议"></span>

## 许可证

MIT
