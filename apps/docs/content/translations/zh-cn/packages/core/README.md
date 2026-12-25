# @ai-markdown/core

[文档](https://ai-markdown.github.io/docs/core/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/core stable](https://img.shields.io/npm/v/@ai-markdown/core?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/core?activeTab=versions)
[![@ai-markdown/core monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/core?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/core)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/core)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

ai-markdown 适配器共用的渲染逻辑，不依赖具体框架。

- **会话**：解析持续增长的文本，保存单个分段的状态。
- **块规划**：提供稳定的 key，复用没有变化的块。
- **分段内容**：多个分段共享脚注和引用，并按顺序显示。
- **组件逻辑**：不依赖框架的代码块、表格、图片和图表逻辑。

应用安装 `@ai-markdown/react` 或 `@ai-markdown/vue` 即可，两者已包含本包。只有[开发框架适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/)时才需要直接安装。如果处理 Markdown 时不需要会话，使用 [`@ai-markdown/engine`](https://ai-markdown.github.io/docs/engine/) 就够了。

<span id="install"></span>
<span id="install-and-choose-an-entry"></span>
<span id="安装与选择入口"></span>

## 安装

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

- core 与 engine 的版本必须相同。
- KaTeX 是必需的对等依赖，只在显示公式时才需要导入它的样式表。
- `@ai-react-markdown/core` 是另一个旧包，由 `@ai-markdown/react` 取代。参见[迁移指南](https://ai-markdown.github.io/docs/guides/framework-transition/)。

<span id="usage"></span>
<span id="a-pipeline-session-is-local-to-one-consumer"></span>
<span id="每个渲染的-chunk-独立持有解析会话"></span>

## 用法

每个分段创建一个会话和一个规划器。每次更新都传入到目前为止的完整文本：

```ts
import { createBlockPlanner, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  sanitizeSchema,
} from '@ai-markdown/engine';

const pipeline = createPipelineSession();
const planBlocks = createBlockPlanner();
const remarkPlugins = buildCoreRemarkPlugins([]);
const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, 'example-');
const remarkRehypeOptions = buildCoreRemarkRehypeOptions(false);
const targetPhantoms = { missingFootnotes: new Set<string>(), missingLinks: new Set<string>() };
const content = 'A **framework-neutral** frame.';

const trees = pipeline.parse({
  content,
  targetPhantoms,
  remarkPlugins,
  rehypePlugins,
  remarkRehypeOptions,
  preserveForBodyHarvest: false,
  documentId: 'example',
  provenance: 'standalone-example',
  incrementalParse: false,
  defListEnabled: false,
});
const blocks = planBlocks(trees.mdast, trees.hast, content);
// blocks.plan lists the blocks to render. Use item.key as the sibling key.
```

结果包含 MDAST、HAST 和块规划，不包含框架节点。

- 共享文档中，每个分段要有自己的 `provenance` 值，并把同一个值传给 engine 的标签校验插件和处理函数。
- 不要修改返回的语法树。需要修改时，先调用 `cloneHastForRender`。
- 不要在分段或服务端请求之间共享会话或规划器。

<span id="import-paths"></span>

## 导入路径

| 导入路径                       | 内容                               |
| ------------------------------ | ---------------------------------- |
| `@ai-markdown/core`            | 会话、块规划和协调                 |
| `@ai-markdown/core/components` | 代码块、表格、图片和图表组件的逻辑 |

<span id="parse-options"></span>

## `parse` 选项

| 选项                                                    | 类型                                                           | 说明                                                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `content`                                               | `string`                                                       | 预处理后的完整文本                                                                                        |
| `targetPhantoms`                                        | `{ missingFootnotes: Set<string>; missingLinks: Set<string> }` | 在其他分段中定义的标签                                                                                    |
| `remarkPlugins`、`rehypePlugins`、`remarkRehypeOptions` | -                                                              | 处理流水线，各次更新之间保持同一对象                                                                      |
| `handlers`                                              | -                                                              | 跨分段引用的处理函数                                                                                      |
| `preserveForBodyHarvest`                                | `boolean`                                                      | 保留脚注定义，以便发布                                                                                    |
| `documentId`                                            | `string`                                                       | 文档 ID                                                                                                   |
| `provenance`                                            | `string`                                                       | 标记由此会话创建的占位元素                                                                                |
| `incrementalParse`                                      | `boolean \| 'conservative'`                                    | 复用上一次解析。一次性的服务端渲染使用 `false`                                                            |
| `defListEnabled`                                        | `boolean`                                                      | 是否启用定义列表插件                                                                                      |
| `gfmTaskListItems`、`mathFlow`                          | `boolean`                                                      | 流水线支持的语法，参见 [engine 选项](https://ai-markdown.github.io/docs/engine/#owning-incremental-state) |
| `measure`                                               | -                                                              | 阶段计时回调                                                                                              |

<span id="reset-and-errors"></span>

### 重置与错误

插件或其他渲染设置变化时，调用 `pipeline.reset()`。

- **增量解析失败**：会话清空状态，重新解析完整文本。
- **原始 HTML 嵌套过深**：本次更新显示为一个纯文本段落，下一次更新恢复正常解析。
- **其他错误**：向调用方抛出，包括自定义插件的错误。

<span id="reuse-rendered-blocks"></span>
<span id="planning-and-rendering-contracts"></span>
<span id="块规划与渲染契约"></span>

## 复用已渲染的块

`reuseBlocks` 只为有变化的块调用 `render`。接着上面的示例：

```ts
import { createBlockCache, reuseBlocks } from '@ai-markdown/core';
import { toHtml } from 'hast-util-to-html';

let cache = createBlockCache<string>();

const result = reuseBlocks(cache, blocks, null, (node) => toHtml(node));
cache = result.cache;
// result.rendered → [{ key, node: '<p>A <strong>framework-neutral</strong> frame.</p>' }]
```

- 第三个参数是共享文档，独立渲染时传 `null`。
- 用返回的缓存替换原来的缓存，以便释放已移除的块。
- 插件、注册表或分段的 symbol 变化时，改用新的缓存。
- key 只用于区分同级节点，key 相同不代表输出相同。

原始 HTML 和定义会重新完整规划，因此单次更新的开销仍可能随文档增长。参见[增量渲染](https://ai-markdown.github.io/docs/guides/incremental-rendering/#what-invalidates-a-block)。

<span id="shared-documents"></span>
<span id="preparation-and-commit-have-different-effects"></span>
<span id="准备阶段与提交阶段具有不同的作用"></span>

## 共享文档

分段的每次更新按以下步骤进行：

1. **准备**：预处理文本，得出缺少的标签和策略，然后解析并规划。
2. **渲染**：把规划转换为框架节点。
3. **提交**：渲染结果挂载后，注册分段并调用 `createContributionSession().commit()`。
4. **释放**：卸载时释放注册和显示顺序中的位置。

前两步不改变共享状态，放弃的渲染不需要清理。服务端只执行前两步。完整示例参见[开发框架适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/#add-coordination-at-the-host-lifecycle-boundary)。

<span id="preparation"></span>
<span id="shared-preparation-decisions"></span>
<span id="共享的准备决策"></span>

### 准备阶段

| 函数                         | 结果                                                        |
| ---------------------------- | ----------------------------------------------------------- |
| `derivePhantomTargets()`     | 本段文本可能用到、由其他分段定义的标签                      |
| `deriveCoordinationPolicy()` | `coordinated`、`orphan` 或 `standalone`，以及对应的处理函数 |
| `buildContributionChain()`   | 决定已发布数据是否仍然有效的设置                            |

- 这些函数不会注册或发布任何内容。
- 前两个函数的第二个参数接受同一分段的上一次结果。结果不变时返回同一对象。

<span id="footnotes-before-registration"></span>
<span id="footnotes-before-document-registration"></span>
<span id="文档注册前的脚注"></span>

### 注册前的脚注

服务端渲染和首次水合时，每个分段各自显示脚注区。需要为每个分段设置独立的脚注 ID：

```ts
import { scopeLocalFootnotes } from '@ai-markdown/core';

const { tree, prefix } = scopeLocalFootnotes(trees.hast, 'example-', 'chunk-1');
```

- 用 `prefix` 渲染 `tree`，并保留原来的语法树用于注册。
- 分段 ID 必须唯一，且在服务端和浏览器中一致。
- 可选的第四个参数用于设置[无障碍名称](https://ai-markdown.github.io/docs/guides/interface-text/#accessible-names)。

<span id="component-helpers"></span>
<span id="组件辅助函数"></span>

## 组件工具

`@ai-markdown/core/components` 处理 HAST 节点和普通值。下面的函数把表格转换为 CSV：

```ts
import type { Element } from 'hast';
import { projectTable, serializeTable } from '@ai-markdown/core/components';

export function tableToCsv(table: Element): string | undefined {
  const { rows } = projectTable(table);
  return rows && serializeTable(rows);
}
```

- 遇到无法表示的表格（例如含有合并单元格）时，`projectTable` 返回 `reason`，不返回 `rows`。
- 电子表格会当作公式执行的文本，`serializeTable` 会在前面加上单引号。

全部导出和更多示例参见[组件工具包](https://ai-markdown.github.io/docs/guides/component-toolkit/#build-a-renderer-or-an-adapter)。

<span id="public-api-and-write-capabilities"></span>
<span id="公开-api-与写入能力"></span>

## API

<span id="parsing-and-blocks"></span>

### 解析与块

| 导出                                                                                                                 | 说明                                     |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `createPipelineSession`                                                                                              | 解析单个分段的文本并保存状态             |
| `createMathPreviewSession`                                                                                           | 显示尚未写完的公式，不改变解析出的语法树 |
| `createBlockPlanner`                                                                                                 | 规划块，并复用上一次的规划               |
| `buildBlocks`                                                                                                        | 单次规划，不保存状态                     |
| `createBlockCache`、`reuseBlocks`                                                                                    | 保留未变化的块的渲染结果                 |
| `displayPlan`、`scopedFormalTree`                                                                                    | 把规划与公式预览、独立脚注 ID 结合       |
| `cloneHastForRender`                                                                                                 | 修改 HAST 节点前先复制                   |
| `computeBlockFingerprint`、`referenceCtx`、`hastShape`、`computeHtmlBlockDigest`、`computeHtmlBlockDigestWithExtent` | 供自定义块缓存使用的缓存键               |
| `hasMdastSource`、`isFootnoteSection`                                                                                | 节点判断                                 |

<span id="documents"></span>

### 文档

| 导出                                                                         | 说明                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------- |
| `derivePhantomTargets`、`deriveCoordinationPolicy`、`buildContributionChain` | [准备阶段](#preparation)                          |
| `createContributionSession`                                                  | 发布已挂载分段中的定义                            |
| `buildAggregateTree`                                                         | 生成共享的脚注区                                  |
| `buildFootnoteMark`                                                          | 生成单个脚注引用                                  |
| `resolveDocumentReference`                                                   | 解析链接或图片引用                                |
| `scopeLocalFootnotes`                                                        | [注册前的脚注 ID](#footnotes-before-registration) |

<span id="streaming"></span>

### 流式输出

| 导出                      | 说明                               |
| ------------------------- | ---------------------------------- |
| `createSmoothCoordinator` | 让分段依次显示                     |
| `evaluateGateWarn`        | 检测阻塞后续内容的分段             |
| `deriveTailSignal`        | 判断文本是否在脚注或链接定义中结束 |
| `detectAnchorTextNode`    | 查找光标跟随的文本节点             |

- 注册表由 `@ai-markdown/engine` 的 `createRegistry()` 创建。每次注册都要对应一次释放。
- 不支持使用以 `_` 开头的字段，也不支持修改返回的对象。
- 每个对象的归属和生命周期参见 [core 与 engine 契约](https://ai-markdown.github.io/docs/guides/api/core-engine-contracts/)。

<span id="compatibility"></span>

## 兼容性

- ESM 和 CommonJS，附带 TypeScript 声明
- 不依赖 React、Vue 或 DOM
- 与 engine、styles、react、vue 和 react-mantine 版本相同
- 公开导出自 3.0.0 起遵循语义化版本

<span id="development"></span>
<span id="build-and-validation"></span>
<span id="responsibility-and-dependency-direction"></span>
<span id="职责与依赖方向"></span>
<span id="构建与验证"></span>

## 开发

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm --filter @ai-markdown/core typecheck
pnpm --filter @ai-markdown/core test
pnpm test:core-contracts
```

测试前要先构建，因为发布产物的测试会加载构建后的文件。

| 源文件                                                             | 职责                           |
| ------------------------------------------------------------------ | ------------------------------ |
| `pipelineSession.ts`                                               | 完整解析、增量解析和纯文本后备 |
| `coordinationPreparation.ts`                                       | 缺少的标签和策略               |
| `blockPlan.ts`、`blockPlanner.ts`、`blockReuse.ts`                 | 块规划和缓存                   |
| `contribution.ts`、`aggregateFootnotes.ts`、`documentRendering.ts` | 共享的定义、脚注和引用         |
| `smoothCoordinator.ts`、`tailSignal.ts`、`cursorAnchor.ts`         | 显示顺序和光标                 |

- **依赖方向**：core 依赖 engine 和 code-language-detector，适配器依赖 core 和 engine，由 `assert-boundary.mjs` 检查。
- **适配器负责**：创建组件、生命周期、订阅、水合和 DOM 测量。
- **已发布的数据**：只在定义、引用、标签或解析设置变化时重新发布。链接 URL 由显示它的分段负责清理。
- **显示顺序**：分段完成后，在注销之前一直视为已完成。移除操作延迟到微任务，立即重新注册可保留原位置。
- **测试**：参见 [core 测试](https://ai-markdown.github.io/docs/guides/core-testing/)。

<span id="license"></span>

## 许可证

MIT
