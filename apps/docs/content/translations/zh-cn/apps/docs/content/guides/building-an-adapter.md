# 开发框架适配器

在 React 和 Vue 以外的框架中，core 和 engine 负责解析和文档协调，适配器负责渲染、生命周期、订阅和 DOM 测量。为 React 设计系统封装组件时，见[开发 React 集成](extending-via-subpackage.md)。

1. [解析并转换一条消息](#begin-with-a-standalone-parse-session)。
2. 各分段需要共享链接或脚注时，[加入分段协调](#add-coordination-at-the-host-lifecycle-boundary)。
3. 框架使用服务端渲染时，[让服务端与水合输出一致](#match-the-server-and-hydration-renders)。

core 不包含样式。如需复用默认排版和可选组件的外观，可导入 [`@ai-markdown/styles`](../../../../packages/styles/README.md) 的样式表。

<span id="begin-with-a-standalone-parse-session"></span>

## 从独立解析会话开始

安装版本号相同的 `@ai-markdown/core` 和 `@ai-markdown/engine`。本示例还使用 `unist-util-visit`，在树的渲染副本上应用最终的 URL 策略。

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex unist-util-visit
```

为每个独立的 Markdown 单元创建一个宿主。下面的函数返回 HAST，交给你的框架转换器；它不发布文档贡献，也不创建 DOM 节点。

```ts
import { cloneHastForRender, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  buildTransform,
  defaultEnginePlugins,
  defaultUrlTransform,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { visit } from 'unist-util-visit';

export function createMarkdownHost(documentId: string, clobberPrefix: string) {
  const session = createPipelineSession();
  const remarkPlugins = buildCoreRemarkPlugins(defaultEnginePlugins);
  const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, clobberPrefix);
  const remarkRehypeOptions = buildCoreRemarkRehypeOptions(true);
  const targetPhantoms = { missingFootnotes: new Set<string>(), missingLinks: new Set<string>() };
  const transform = buildTransform({
    urlTransform: defaultUrlTransform,
    allowedElements: undefined,
    disallowedElements: undefined,
    allowElement: undefined,
    skipHtml: true,
    unwrapDisallowed: undefined,
  });

  return {
    render(source: string, incrementalParse = false) {
      const trees = session.parse({
        content: preprocessAIMDContent(source),
        targetPhantoms,
        remarkPlugins,
        rehypePlugins,
        remarkRehypeOptions,
        preserveForBodyHarvest: false,
        documentId,
        provenance: 'standalone-example',
        incrementalParse,
        defListEnabled: true,
      });
      const tree = cloneHastForRender(trees.hast);
      visit(tree, transform);
      return tree;
    },
    reset() {
      session.reset();
    },
  };
}
```

为文档提供稳定、唯一且可安全用于属性的 clobber 前缀，例如 `answer-1-`。服务端渲染与水合渲染要使用同一个身份。上面固定的 provenance 只适用于这条独立路径：协调适配器需要每个实例各自的凭据，由它的验证器和协调处理器共用。

这个宿主默认做全量解析，适合服务端输出。客户端可以保留宿主，并在之后的增量帧中传入 `true`。它使用无状态的预处理，所以自定义的全字符串变换和预处理开销仍需要做性能分析。更换宿主的解析策略时要重置保留的状态；策略不变时，保持插件数组和 schema 的引用稳定。

检查这一阶段时，先渲染 `Hello`，再把 `incrementalParse` 设为 `true` 渲染 `Hello **world**`，最后换成另一条消息。每次得到的树，都应与新建宿主处理相同文本的结果一致。

<span id="convert-borrowed-trees-safely"></span>

## 安全地转换借来的树

流水线产出的树归会话所有。像上面那样，在渲染阶段修改之前先克隆。结构克隆不会递归复制任意嵌套的插件数据。你的转换器必须把 HAST 映射到框架的元素模型，有意识地转发允许的属性，并正确处理 SVG 命名空间。自定义组件是受信任的应用代码，它们的输出不会自动再清洗一遍。

块规划器是可选的。React 和 Vue 都把规划结果交给 `reuseBlocks`（3.13.2 及更早版本没有这个函数），由它比较引用依赖、位置与输出形状，未变化的块直接返回上一次的值。仅有稳定的块 key 并不能保证缓存有效。`reuseBlocks` 不了解 URL 策略、插件和组件映射：它们变化时，请换用新的 `createBlockCache()`，或像 Vue 那样由每个块自行追踪。

<span id="add-coordination-at-the-host-lifecycle-boundary"></span>

## 在宿主生命周期边界加入协调

| 阶段          | 适配器的职责                                                                         |
| ------------- | ------------------------------------------------------------------------------------ |
| 准备一帧      | 找出本段引用、由其他分段定义的标签，确定协调策略，解析并规划，暂不发布               |
| 挂载          | 注册一次，保存返回的 `sym`，订阅注册表并发布已提交的内容                             |
| 更新          | 复用 `sym` 和发布会话。标签有变化时，在提交阶段先调用 `contributeLabels`，再发布内容 |
| 读取引用      | 用共享解析器清洗后到的地址，调整锚点前缀，再应用引用所在分段的 URL 策略              |
| 渲染脚注      | 保留原树用于发布，只在最后一个已挂载的分段末尾显示汇总列表                           |
| 切换文档/卸载 | 取消订阅，每次注册对应一次 `releaseSymbol(chunkId)`，同时释放平滑输出的队列位置      |

要按页面顺序放置未指定索引的分段，请将返回当前根节点的 getter 作为最后一个参数传给 `registerChunk` 或 `allocateSymbol`。DOM 节点实现了 engine 导出的 `ChunkAnchor` 接口。没有可用锚点时，注册表按注册顺序放置分段。

实现这一阶段之前，请阅读 [core 与 engine 契约](api/core-engine-contracts.md)。其中说明了每个对象归谁所有、何时可以释放。

<span id="try-the-lifecycle-without-a-framework"></span>

### 脱离框架试跑生命周期

将下面的模块保存为 `mount-chunk.ts`。示例在一次调用中完成解析和发布。接入框架后，准备渲染时解析，提交后再发布。

```ts
import {
  buildContributionChain,
  createContributionSession,
  createPipelineSession,
  deriveCoordinationPolicy,
  derivePhantomTargets,
} from '@ai-markdown/core';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  createDefLabelScanner,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
  type RegistryController,
} from '@ai-markdown/engine';

interface ChunkIdentity {
  chunkId: string;
  documentId: string;
  clobberPrefix: string;
}

function createCredential() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function mountChunk(
  registry: RegistryController,
  { chunkId, documentId, clobberPrefix }: ChunkIdentity,
  initialSource: string
) {
  const provenance = createCredential();
  const session = createPipelineSession();
  const publisher = createContributionSession();
  const scanner = createDefLabelScanner({ math: true, definitionList: true });
  const { handlers, preserveForBodyHarvest } = deriveCoordinationPolicy({
    coordinated: true,
    registered: true,
    preserveOrphanReferences: true,
  });
  const policy = {
    remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, clobberPrefix, { provenance }),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
    handlers,
    preserveForBodyHarvest,
    documentId,
    provenance,
  };

  let content = preprocessAIMDContent(initialSource);
  let ownLabels = scanner.scan(content);
  const sym = registry.registerChunk(chunkId, ownLabels.footnoteLabels, ownLabels.linkLabels);

  function commit() {
    const targetPhantoms = derivePhantomTargets({ content, ownLabels, labels: registry.labelSet });
    const pipeline = session.parse({
      ...policy,
      content,
      targetPhantoms,
      incrementalParse: true,
      defListEnabled: true,
      gfmTaskListItems: true,
      mathFlow: true,
    });
    publisher.commit({
      pipeline,
      ownLabels,
      registry,
      targetPhantoms,
      sym,
      clobberPrefix,
      chain: buildContributionChain({ ...policy, clobberPrefix }),
    });
    return pipeline.hast;
  }

  return {
    sym,
    commit,
    update(source: string) {
      content = preprocessAIMDContent(source);
      ownLabels = scanner.scan(content);
      registry.contributeLabels(sym, ownLabels.footnoteLabels, ownLabels.linkLabels);
      return commit();
    },
    unmount() {
      registry.releaseSymbol(chunkId);
    },
  };
}
```

用两个分段测试挂载、更新和卸载。引用先显示为普通文本，再依次指向 `/route-a` 和 `/route-b`。`sources` 卸载后，引用恢复为普通文本。

```ts
import { createRegistry } from '@ai-markdown/engine';
import { mountChunk } from './mount-chunk';

const registry = createRegistry();
const identity = { documentId: 'answer-1', clobberPrefix: 'answer-1-' };

const answer = mountChunk(registry, { ...identity, chunkId: 'answer' }, 'Take [the bus][route].');
answer.commit(); // Plain text: nothing defines `route` yet.

const sources = mountChunk(registry, { ...identity, chunkId: 'sources' }, '[route]: /route-a');
sources.commit();
answer.commit(); // A `cross-chunk-link` placeholder; `route` resolves to /route-a.

answer.update('Take [the bus][route]. It leaves at nine.'); // Append: the placeholder stays.
sources.update('[route]: /route-b'); // Replace: `route` resolves to /route-b.

sources.unmount();
await Promise.resolve(); // Release finishes in a microtask.
registry.resolveLinkDef('route'); // null
answer.commit(); // Plain text again.

const next = mountChunk(registry, { ...identity, chunkId: 'sources' }, 'No sources this time.');
next.commit();
registry.resolveLinkDef('route'); // Still null: the old definition did not return.
next.unmount();
answer.unmount();
```

转换 `cross-chunk-link` 和 `cross-chunk-image` 时调用 `resolveDocumentReference`，让最终地址经过引用所在分段的 URL 策略。示例手动调用 `answer.commit()`。接入框架时，用 `registry.subscribe(scheduleRender)` 安排渲染，卸载时调用它返回的函数取消订阅。

逐步显示文字时，同一文档的所有分段共用一个 `createSmoothCoordinator()`。挂载时注册，卸载时释放，避免已移除的分段阻塞后续内容。

<span id="render-one-footnote-list"></span>

### 只渲染一份脚注列表

注册后用原始 HAST 发布内容，在渲染副本中移除自动生成的局部脚注列表，包括嵌套在未闭合 HTML 元素里的列表。用 `isFootnoteSection` 判断，可以保留作者手写的 `<section data-footnotes>`。

下面的独立示例复用 `mount-chunk.ts`。把各分段的 `sym` 传给 `buildFootnoteMark`，同一脚注的每次引用就有了各自的返回目标。

```ts
import {
  buildAggregateTree,
  buildFootnoteMark,
  cloneHastForRender,
  isFootnoteSection,
  type PipelineTrees,
} from '@ai-markdown/core';
import { createRegistry } from '@ai-markdown/engine';
import { SKIP, visit } from 'unist-util-visit';
import { mountChunk } from './mount-chunk';

const registry = createRegistry();
const identity = { documentId: 'answer-1', clobberPrefix: 'answer-1-' };
const { clobberPrefix } = identity;

function withFootnotes(hast: PipelineTrees['hast'], sym: symbol) {
  const tree = cloneHastForRender(hast);
  visit(tree, 'element', (node, index, parent) => {
    if (!parent || index === undefined) return;
    if (isFootnoteSection(node)) {
      parent.children.splice(index, 1);
      return [SKIP, index];
    }
    if (node.tagName !== 'footnote-sup') return;
    const { label, localNumber, localOccurrence } = node.properties;
    const mark = buildFootnoteMark({
      registry,
      sym,
      clobberPrefix,
      label: String(label),
      localNumber: Number(localNumber),
      localOccurrence: Number(localOccurrence),
    });
    parent.children.splice(index, 1, ...(mark ? [mark] : []));
    return [SKIP, mark ? index + 1 : index];
  });
  if (registry.chunkOrder.at(-1) === sym) {
    const footer = buildAggregateTree(registry, clobberPrefix, true);
    if (footer) tree.children.push(footer);
  }
  return tree;
}

const a = mountChunk(registry, { ...identity, chunkId: 'a' }, 'First[^x].\n\n[^x]: Note.');
const b = mountChunk(registry, { ...identity, chunkId: 'b' }, 'Again[^x].');
const first = a.commit();
const second = b.commit();
const sections = [withFootnotes(first, a.sym), withFootnotes(second, b.sym)];
console.log(JSON.stringify(sections, null, 2));
b.unmount();
a.unmount();
```

两处引用都显示 1。只有第二段有脚注列表，两个返回链接分别指向 `#answer-1-fnref-x` 和 `#answer-1-fnref-x-2`。转换为框架节点前，对渲染副本应用[最终的 URL 策略](#begin-with-a-standalone-parse-session)。

<span id="match-the-server-and-hydration-renders"></span>

## 让服务端与水合输出一致

客户端首次渲染必须得到与服务端相同的输出。在分段挂载之前：

- 服务端用 `incrementalParse: false` 解析，两端使用相同的文档 ID、clobber 前缀和分段 ID；
- 不要读取注册表，因为已挂载的相邻分段可能已经发布了服务端当时没有的定义；
- 多个分段属于同一文档时，用 [`scopeLocalFootnotes`](../../../../packages/core/README.md#footnotes-before-document-registration) 处理每棵树，用返回的 `prefix` 渲染 `tree`。注册前保留各段的局部列表。

挂载后再注册分段，从下一次渲染开始使用共享引用。会话和注册表要按请求创建，不能在不同用户或无关文档之间共享。

<span id="verify-the-adapter-not-only-the-parser"></span>

## 验证适配器，而不只是解析器

在实际的宿主框架中运行下面的操作。每一步之后，用相同输入重新挂载并全量解析，再与当前页面对比。要比较用户看到的 DOM；树相同并不能说明组件已经更新。

| 操作顺序                            | 应当满足的结果                                       |
| ----------------------------------- | ---------------------------------------------------- |
| 挂载，小段追加，完成                | 每个中间帧都一致；增量解析失败时仍显示全量解析的结果 |
| 换成一条无关的回答                  | 不残留上一条回答的任何内容                           |
| 更换插件、清洗规则或 URL 回调       | 源文本没变的块也采用新策略                           |
| 在另一分段中新增、修改、删除定义    | 链接和脚注编号随之变化；删除后引用恢复为文本         |
| 切换 `documentId`，或卸载后重新挂载 | 旧文档不再收到更新，旧定义不会重新出现               |
| 服务端渲染后水合                    | 没有不匹配警告；挂载后才出现共享引用                 |

另外为光标位置和焦点补充浏览器测试，并在 monorepo 之外检查打包产物的公开导入、类型和样式。

仓库自带的检查各有分工：[core 测试](core-testing.md)覆盖共享状态与清理，[soak 测试覆盖](soak-coverage.md)列出了随机对照的范围。它们都不能证明你的转换器、订阅或水合正确。React 和 Vue 适配器是可以参考的完整实现，源文件位置见[内部架构](architecture.md)。
