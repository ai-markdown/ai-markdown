# @ai-markdown/core

[文档](https://ai-markdown.github.io/docs/core/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/core stable](https://img.shields.io/npm/v/@ai-markdown/core?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/core?activeTab=versions)
[![@ai-markdown/core monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/core?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/core)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/core)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

Core 在多次更新之间保留解析状态，把语法树整理成按渲染顺序排列的块列表。可以用它[开发框架适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/)，也能让[同一条消息的多个分段](#shared-documents)共享脚注和链接。

React 和 Vue 已经包含 Core。只需要语法树或 HTML 时，从 [Engine](https://ai-markdown.github.io/docs/guides/engine-and-core/#parse-markdown) 开始。

<span id="install"></span>
<span id="install-and-choose-an-entry"></span>
<span id="安装与选择入口"></span>

## 安装

运行下面的流式示例需要 Node.js 22.12 或更高版本。Core 和 Engine 的版本要一致。

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

- 如果只用 [CSV 导出](https://ai-markdown.github.io/docs/guides/engine-and-core/#export-csv)等[组件工具](#component-helpers)，执行 `pnpm add @ai-markdown/core katex` 即可。Core 会自动安装 Engine。
- KaTeX 是必需的对等依赖，只在显示公式时才需要导入它的样式表。
- `@ai-react-markdown/core` 是另一个旧包，由 `@ai-markdown/react` 取代。参见[迁移](https://ai-markdown.github.io/docs/guides/framework-transition/)。

<span id="usage"></span>
<span id="a-pipeline-session-is-local-to-one-consumer"></span>
<span id="每个渲染的-chunk-独立持有解析会话"></span>

## 用法

将下面的代码保存为 `plan.mjs`，运行 `node plan.mjs`。第一次更新只有标题，第二次在标题后加上一段正文。

```js
import { createBlockPlanner, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';

const pipeline = createPipelineSession();
const planBlocks = createBlockPlanner();
const options = {
  remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'example-'),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
  targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
  preserveForBodyHarvest: false,
  documentId: 'example',
  provenance: 'standalone-example',
  incrementalParse: true,
  defListEnabled: true,
  gfmTaskListItems: true,
  mathFlow: true,
};

function update(text) {
  const content = preprocessAIMDContent(text);
  const trees = pipeline.parse({ ...options, content });
  const blocks = planBlocks(trees.mdast, trees.hast, content);
  console.log(blocks.plan.map((item) => item.kind).join(', '));
  return { trees, blocks };
}

update('# Menu');
const { trees, blocks } = update('# Menu\n\n**Tea**');
```

```text
block
block, inline, block
```

两个 `block` 分别是标题和段落，`inline` 是它们之间的换行符。按顺序渲染每个 `item.el`，用 `item.key` 标识同级节点。[复用已渲染的块](#reuse-rendered-blocks)演示如何将这份规划转换成 HTML。

- 每次更新都传入目前收到的全文。同一分段始终使用同一个会话和规划器。
- 共享文档中，每个分段要有自己的 `provenance` 值，并把同一个值传给 engine 的标签校验插件和处理函数。
- 会话返回的语法树只供读取。需要修改 HAST 时，先用 `cloneHastForRender` 复制。
- 语法树保持不变时，`createBlockPlanner` 可复用已有规划。如果要原地修改自己持有的树，每次更新都调用 `buildBlocks`。
- 不要在分段或服务端请求之间共享会话或规划器。

<span id="import-paths"></span>

## 导入路径

| 导入路径                       | 内容                               |
| ------------------------------ | ---------------------------------- |
| `@ai-markdown/core`            | 会话、块规划和协调                 |
| `@ai-markdown/core/components` | 代码块、表格、图片和图表组件的逻辑 |

<span id="parse-options"></span>

## `parse` 选项

| 选项                                                    | 类型                                                           | 说明                                                                                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `content`                                               | `string`                                                       | 预处理后的完整文本                                                                                                           |
| `targetPhantoms`                                        | `{ missingFootnotes: Set<string>; missingLinks: Set<string> }` | 本段可能用到、仅在其他分段中定义的标签                                                                                       |
| `remarkPlugins`、`rehypePlugins`、`remarkRehypeOptions` | -                                                              | 处理流水线，各次更新之间保持同一对象                                                                                         |
| `handlers`                                              | -                                                              | 跨分段引用的处理函数                                                                                                         |
| `preserveForBodyHarvest`                                | `boolean`                                                      | 保留脚注定义，以便发布                                                                                                       |
| `documentId`                                            | `string`                                                       | 文档 ID                                                                                                                      |
| `provenance`                                            | `string`                                                       | 标记由此会话创建的占位元素                                                                                                   |
| `incrementalParse`                                      | `boolean \| 'conservative'`                                    | 遇到尚无定义的引用时，`true` 可继续复用后面的文本，`'conservative'` 只复用到该引用之前。`false` 每次完整解析，适合一次性 SSR |
| `defListEnabled`                                        | `boolean`                                                      | 是否启用定义列表插件                                                                                                         |
| `gfmTaskListItems`、`mathFlow`                          | `boolean`                                                      | 流水线支持的语法，参见 [engine 选项](https://ai-markdown.github.io/docs/engine/#owning-incremental-state)                    |
| `measure`                                               | `(stage, run) => result`                                       | 可选的计时函数。调用 `run()` 并返回其结果                                                                                    |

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

`reuseBlocks` 复用未变化的 `block` 项。空白等 `inline` 项每次更新都会渲染，本地脚注区（`synthetic`）单独缓存。

接着[用法](#usage)中的示例，把渲染结果转换为 HTML。

```bash
pnpm add hast-util-to-html
```

3.13.2 及更早版本没有 `createBlockCache` 和 `reuseBlocks`。这些版本只需导入下例中的 `toHtml`，用 `blocks.plan.map(({ key, el }) => ({ key, node: toHtml(el) }))` 逐项渲染，不使用缓存。

```js
import { createBlockCache, reuseBlocks } from '@ai-markdown/core';
import { toHtml } from 'hast-util-to-html';

let cache = createBlockCache();

const result = reuseBlocks(cache, blocks, null, (node) => toHtml(node));
cache = result.cache;
console.log(result.rendered.map(({ node }) => node).join(''));
// <h1>Menu</h1>
// <p><strong>Tea</strong></p>
```

- 共享文档挂载后，第三个参数传 `{ registry, sym, clobberPrefix }`。独立渲染、SSR 和首次水合时传 `null`。
- 用返回的缓存替换原来的缓存，以便释放已移除的块。
- 插件、注册表、分段的 symbol、孤立引用策略或 URL 策略等渲染选项变化时，改用新的缓存。
- key 只用于区分同级节点，key 相同不代表输出相同。
- 内容含有 URL 时，先[在副本上应用 `buildTransform`](https://ai-markdown.github.io/docs/guides/building-an-adapter/#begin-with-a-standalone-parse-session)，再转换为 HTML。

原始 HTML 和定义会重新完整规划，因此单次更新的开销仍可能随文档增长。参见[增量渲染](https://ai-markdown.github.io/docs/guides/incremental-rendering/#what-invalidates-a-block)。

<span id="shared-documents"></span>
<span id="preparation-and-commit-have-different-effects"></span>
<span id="准备阶段与提交阶段具有不同的作用"></span>

## 共享文档

每次渲染时，预处理文本，确定缺少的标签和策略，然后解析、规划并转换为框架节点。这些操作不改变共享状态。服务端渲染或宿主放弃本次渲染时，到此结束。

1. **挂载**：调用一次 `registerChunk`，保存返回的 `sym`，订阅注册表，再用 `createContributionSession()` 创建发布会话 `publisher`。
2. **提交**：每次提交渲染结果时，用同一个 `sym` 调用 `publisher.commit`。如果标签有变化，先调用 `registry.contributeLabels`。
3. **卸载或切换文档**：取消订阅，调用 `releaseSymbol(chunkId)`，并释放占用的队列位置。

完整示例参见[开发框架适配器](https://ai-markdown.github.io/docs/guides/building-an-adapter/#add-coordination-at-the-host-lifecycle-boundary)。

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

`@ai-markdown/core/components` 处理 HAST 节点和普通值。下面的表格转 CSV 示例用到了 HAST 的 `Element` 类型。

```bash
pnpm add -D @types/hast
```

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

更多示例参见[组件开发工具](https://ai-markdown.github.io/docs/guides/component-toolkit/#build-a-renderer-or-an-adapter)。

<span id="public-api-and-write-capabilities"></span>
<span id="公开-api-与写入能力"></span>

## API

3.13.2 及更早版本没有导出 `createBlockCache`、`reuseBlocks`、`displayPlan`、`scopedFormalTree` 和 `detectAnchorTextNode`。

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

参见[开发命令](https://ai-markdown.github.io/docs/guides/development-commands/)。

<span id="license"></span>

## 许可证

MIT
