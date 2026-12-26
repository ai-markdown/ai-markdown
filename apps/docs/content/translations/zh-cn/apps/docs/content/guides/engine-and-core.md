# 在无框架项目中独立使用 Engine 和 Core

在 Node.js 或 Worker 中，可以用 `@ai-markdown/engine` 把 Markdown 解析成语法树，再生成 HTML，也可以用 `@ai-markdown/core` 规划渲染块或把表格数据导出为 CSV。Core 还能在多次更新之间保留解析状态，并提供代码块处理工具。两者都不需要 React、Vue 或 DOM。

| 任务                                  | 直接安装的包                                             |
| ------------------------------------- | -------------------------------------------------------- |
| [读取语法树](#parse-markdown)         | Engine、KaTeX                                            |
| [生成 HTML](#generate-html)           | Engine、KaTeX、`unist-util-visit`、`hast-util-to-html`   |
| [把表格数据导出为 CSV](#export-csv)   | Core、KaTeX                                              |
| [生成渲染计划](#plan-blocks)          | 已有语法树时用 Core、KaTeX。运行 `parse.mjs` 还需 Engine |
| [流式更新渲染计划](#stream-a-message) | Engine、Core、KaTeX                                      |

在空目录中使用 Node.js 22.12 或更高版本运行示例。即使内容没有公式，也需要安装对等依赖 KaTeX。只有在页面上显示公式时才需要加载它的样式表。

<span id="parse-markdown"></span>

## 解析 Markdown

```bash
pnpm add @ai-markdown/engine katex
```

保存为 `parse.mjs`，执行 `node parse.mjs`。

```js
// parse.mjs
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  defaultEnginePlugins,
  parseStage,
  preprocessAIMDContent,
  sanitizeSchema,
  transformStage,
} from '@ai-markdown/engine';

const source = '# Menu\n\n[Tea](/tea) costs **$3**.';
const content = preprocessAIMDContent(source);
const parsed = parseStage({
  children: content,
  remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'menu-'),
});

console.log(parsed.mdast.children.map((node) => node.type).join(', '));
const tree = transformStage(parsed);
console.log(
  tree.children
    .filter((node) => node.type === 'element')
    .map((node) => node.tagName)
    .join(', ')
);
```

```text
heading, paragraph
h1, p
```

- **MDAST**：`parseStage` 解析预处理后的 Markdown。要读取转换前的 Markdown 节点，在调用 `transformStage` 之前读取 `parsed.mdast`，因为插件可能修改这些节点。
- **HAST**：`transformStage` 运行插件，返回由 HTML 元素和文本等节点组成的树。第二行只列出顶层元素。
- **连续更新**：需要自己管理解析状态时，参见 [Engine 增量解析示例](../../../../packages/engine/README.md#usage)。

`buildCoreRemarkRehypeOptions(true)` 中的 `true` 启用定义列表的转换，与[默认插件](../../../../packages/engine/README.md#select-plugins)一致。`'menu-'` 是 HTML 清洗时加在 `id` 等属性值前的前缀。同一页面显示多条消息时，为每条消息选一个固定且唯一的前缀，避免脚注链接跳到别处。

<span id="generate-html"></span>

## 生成 HTML

先复制[解析 Markdown](#parse-markdown) 中的 `parse.mjs`。完整示例需要 Engine、遍历语法树的工具和 HTML 序列化工具。

```bash
pnpm add @ai-markdown/engine katex unist-util-visit hast-util-to-html
```

把下面的代码追加到文件末尾，执行 `node parse.mjs`。`visit` 遍历语法树，对链接和图片等应用 URL 策略，再由 `toHtml` 生成 HTML。

```js
import { buildTransform, defaultUrlTransform } from '@ai-markdown/engine';
import { toHtml } from 'hast-util-to-html';
import { visit } from 'unist-util-visit';

const transform = buildTransform({
  urlTransform: defaultUrlTransform,
  skipHtml: true,
  allowedElements: undefined,
  disallowedElements: undefined,
  allowElement: undefined,
  unwrapDisallowed: undefined,
});

visit(tree, transform);
console.log(toHtml(tree));
```

最后两行是生成的 HTML。

```html
<h1>Menu</h1>
<p><a href="/tea">Tea</a> costs <strong>$3</strong>.</p>
```

- **HTML**：本例中的 `transformStage` 已经解析并清洗了 HTML。`skipHtml: true` 只移除剩余的 `raw` 节点，允许的元素（如 `<em>Tea</em>`）仍会保留。
- **Core 会话**：遍历会直接修改树。先用 `cloneHastForRender` [复制会话中的树](building-an-adapter.md#convert-borrowed-trees-safely)，再遍历副本。

<span id="export-csv"></span>

## 导出 CSV

如果表格数据已经是二维字符串数组，从 Core 的组件工具入口导入 `serializeTable` 即可。安装 Core 时会一并安装 Engine。只有代码直接导入 Engine 时，才需要单独安装它。

```bash
pnpm add @ai-markdown/core katex
```

保存为 `csv.mjs`，执行 `node csv.mjs`。

```js
// csv.mjs
import { serializeTable } from '@ai-markdown/core/components';

const rows = [
  ['Name', 'Balance'],
  ['Lee, Dana', '3'],
  ['@alice', '-3.25'],
];
console.log(serializeTable(rows));
```

```text
Name,Balance
"Lee, Dana",3
'@alice,-3.25
```

- **单元格内容**：双引号让 `Lee, Dana` 保留在同一格。`serializeTable` 会在 `@alice`、`+86` 等值前加单引号，让电子表格按文本处理。`-3.25` 这样的负数保持原样。
- **分隔符**：第二个参数传入 `'\t'` 可改用制表符分隔。
- **HAST 表格**：先调用 [`projectTable(table)`](../../../../packages/core/README.md#component-helpers)。有 `rows` 时传给 `serializeTable`，否则查看 `reason`。例如，合并单元格会返回 `'mergedCells'`。

同一入口还提供提取代码、识别语言和渲染图表的工具，参见[组件开发工具](component-toolkit.md#build-a-renderer-or-an-adapter)。

<span id="plan-blocks"></span>

## 生成渲染计划

已有 MDAST 和 HAST 时，执行 `pnpm add @ai-markdown/core katex` 即可。调用 [`buildBlocks(mdast, hast, content)`](../../../../packages/core/README.md#parsing-and-blocks)，返回的 `plan` 按渲染顺序列出节点。

从空目录运行下面的示例时，先复制[解析 Markdown](#parse-markdown) 中的 `parse.mjs`。这个文件还直接导入了 Engine，请在同一目录安装以下三个包。

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

把下面的代码追加到 `parse.mjs`，执行 `node parse.mjs`。

```js
import { buildBlocks } from '@ai-markdown/core';

const { plan } = buildBlocks(parsed.mdast, tree, content);
console.log(plan.map((item) => item.kind).join(', '));
```

最后一行列出渲染顺序。两个 `block` 分别是标题和段落，中间的 `inline` 是换行文本节点。

```text
block, inline, block
```

- **源码位置**：Core 按源码偏移量匹配节点。`content` 要用解析时传入的文本，两棵树顶层节点的 `position` 都要保留。
- **位置缺失**：HAST 元素缺少起始偏移量时，通常会归为 `inline`。如果有偏移量却找不到对应的 MDAST 节点，开发版本会抛错。

<span id="stream-a-message"></span>

## 流式处理一条消息

消息持续增长时，用 `createPipelineSession` 保留解析状态，用 `createBlockPlanner` 在更新时复用已有的规划结果。Core 和 Engine 的版本要一致。

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

保存为 `stream.mjs`，执行 `node stream.mjs`。每次调用 `update` 都传入目前收到的全文。

```js
// stream.mjs
import { createBlockPlanner, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  createIncrementalLatexPreprocessor,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';

function createMessage(id) {
  const session = createPipelineSession();
  const planBlocks = createBlockPlanner();
  const latex = createIncrementalLatexPreprocessor();
  const options = {
    documentId: id,
    provenance: 'standalone',
    targetPhantoms: { missingLinks: new Set(), missingFootnotes: new Set() },
    preserveForBodyHarvest: false,
    remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, id + '-'),
    defListEnabled: true,
    gfmTaskListItems: true,
    mathFlow: true,
    incrementalParse: true,
  };

  return (text) => {
    const content = preprocessAIMDContent(text, [], latex);
    const { mdast, hast } = session.parse({ ...options, content });
    return planBlocks(mdast, hast, content).plan;
  };
}

const update = createMessage('area');
let text = '';
for (const piece of ['# Area[^1]', '\n\n$$\nx^2\n$$', '\n\n[^1]: A square with side length x.']) {
  text += piece;
  const plan = update(text);
  const labels = plan.map(({ kind, el }) => {
    const name = el.type === 'element' ? el.tagName : el.type;
    return kind + ':' + name;
  });
  console.log(labels.join(', '));
}
```

```text
block:h1
block:h1, inline:text, inline:span
block:h1, inline:text, inline:span, inline:text, synthetic:section
```

- **输入**：循环里收到的是增量，所以先追加。如果数据源发送的是[全文快照](streaming-input.md#tell-deltas-from-snapshots)，直接调用 `update(snapshot)`。
- **输出**：按顺序渲染每一项的 `el`。本例中 `inline:span` 包含整段公式。最后一次更新会生成脚注区（`synthetic:section`），标题中的 `[^1]` 也会变成链接。
- **键**：用 `item.key` 区分同级节点。脚注链接出现时，标题的内容变了，键仍然相同。
- **生命周期**：每条独立消息用不同的 ID 调用一次 `createMessage`，例如 `area-2`。后续更新复用返回的函数。切换消息或更换插件配置时重新创建。

本例直接根据解析结果生成渲染计划。像 `$\frac{a+b` 这样未闭合的行内公式仍显示为文本。React 和 Vue 另用 `preprocessAIMDFrame` 和 `createMathPreviewSession` 实现[公式预览](architecture.md#stage-a-content-preprocessing)。

独立消息可以使用固定的 `provenance`，并将 `targetPhantoms` 的两个集合留空。多个分段共享链接或脚注时，每个分段需要独立的 `provenance`，参见[分段协调](building-an-adapter.md#add-coordination-at-the-host-lifecycle-boundary)。参数详见 [Core](../../../../packages/core/README.md#parse-options) 和 [Engine](../../../../packages/engine/README.md#incremental-parsing)。
