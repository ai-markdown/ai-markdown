# 开发框架适配器

要在 React 和 Vue 以外的框架中渲染 AI Markdown，请看本指南。core 与 engine 提供解析和文档协调，宿主渲染、生命周期、订阅和 DOM 测量由你的适配器负责。如果你是为某个设计系统封装 React 包，请改看[开发 React 集成](extending-via-subpackage.md)。

开发分三个阶段，满足需要即可停下：

1. [解析并转换一条消息](#begin-with-a-standalone-parse-session)。各条消息互不共享引用时，做到这里就够了。
2. [协调多个分块](#add-coordination-at-the-host-lifecycle-boundary)。一条回答拆成几段，并共享链接与脚注时需要。
3. [让服务端与水合输出一致](#match-the-server-and-hydration-renders)。框架支持服务端渲染时需要。

core 不包含样式。如需复用默认排版和富组件外观，可导入 [`@ai-markdown/styles`](../../../../packages/styles/README.md) 的样式表。

<span id="begin-with-a-standalone-parse-session"></span>

## 从独立解析会话开始

安装统一版本号相同的 `@ai-markdown/core` 和 `@ai-markdown/engine`。本示例还使用 `unist-util-visit`，对归渲染方所有的树应用最终的 URL 策略。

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

| 阶段          | 适配器的职责                                                              |
| ------------- | ------------------------------------------------------------------------- |
| 准备一帧      | 推导幻影目标和协调策略；解析并规划，但不发布                              |
| 提交/挂载     | 把当前 chunk 注册到它当前的文档注册表，订阅，并且只发布已提交的贡献       |
| 读取引用      | 使用共享解析器，让晚到的目的地址得到清洗、重定基准和最终的逐属性 URL 策略 |
| 渲染脚注      | 让最后一个符合条件的 chunk 渲染汇总树；不要修改归注册表所有的正文         |
| 切换文档/卸载 | 取消订阅，每一次注册都要有配对的释放；平滑协调器的成员身份也要释放        |

要按页面顺序放置未指定索引的分块，请将返回当前根节点的 getter 作为最后一个参数传给 `registerChunk` 或 `allocateSymbol`。DOM 节点实现了 engine 导出的 `ChunkAnchor` 接口。没有可用锚点时，注册表按注册顺序放置分块。

实现这一阶段之前，请阅读 [core 与 engine 契约](api/core-engine-contracts.md)。其中说明了每个对象归谁所有、何时可以释放。

<span id="try-the-lifecycle-without-a-framework"></span>

### 脱离框架试跑生命周期

下面的模块不依赖任何宿主框架，运行一个参与协调的分块。将它保存为 `mount-chunk.ts`。为了简短，它在一次调用里完成解析和发布；在你的适配器中，应在准备帧时解析，等宿主提交后才发布。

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

用两个分块依次执行挂载、追加、替换和卸载：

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
```

代码注释标出了每一步的预期：`route` 有定义之前，引用显示为普通文本；`sources` 挂载后解析到 `/route-a`，替换后解析到 `/route-b`；`sources` 卸载后恢复为普通文本，重新挂载不带定义的分块也不会让旧定义重新出现。

返回的树中，`cross-chunk-link` 是占位符。转换时调用 `resolveDocumentReference`，让最终 URL 经过使用方分块自己的策略。`footnote-sup` 占位符使用 `buildFootnoteMark`，最后一个分块下方的脚注使用 `buildAggregateTree`。

这段代码在其他分块变化后手动调用 `answer.commit()`。真实的适配器要订阅注册表，并自行安排这次渲染。如果 `sources` 卸载后 `route` 仍能解析，请检查是否有注册没有对应的释放。

如果适配器会逐步显示文字，让同一文档的分块共用一个 `createSmoothCoordinator()`。分块挂载时注册，卸载时释放，这样已移除的分块不会挡住后面的内容。

<span id="match-the-server-and-hydration-renders"></span>

## 让服务端与水合输出一致

客户端首次渲染必须得到与服务端相同的输出。在分块挂载之前：

- 服务端用 `incrementalParse: false` 解析，两端使用相同的文档 ID、clobber 前缀和分块 ID；
- 不要读取注册表，因为已挂载的相邻分块可能已经发布了服务端当时没有的定义；
- 多个分块属于同一文档时，用 [`scopeLocalFootnotes`](../../../../packages/core/README.md#footnotes-before-document-registration) 处理每棵树，避免各自的脚注 ID 冲突。

挂载后再注册分块，从下一次渲染开始使用共享引用。会话和注册表要按请求创建，不能在不同用户或无关文档之间共享。

<span id="verify-the-adapter-not-only-the-parser"></span>

## 验证适配器，而不只是解析器

在实际的宿主框架中运行下面的操作。每一步之后，用相同输入重新挂载并全量解析，再与当前页面对比。要比较用户看到的 DOM；树相同并不能说明组件已经更新。

| 操作顺序                            | 应当满足的结果                                       |
| ----------------------------------- | ---------------------------------------------------- |
| 挂载，小段追加，完成                | 每个中间帧都一致；增量解析失败时仍显示全量解析的结果 |
| 换成一条无关的回答                  | 不残留上一条回答的任何内容                           |
| 更换插件、清洗规则或 URL 回调       | 源文本没变的块也采用新策略                           |
| 在另一分块中新增、修改、删除定义    | 链接和脚注编号随之变化；删除后引用恢复为文本         |
| 切换 `documentId`，或卸载后重新挂载 | 旧文档不再收到更新，旧定义不会重新出现               |
| 服务端渲染后水合                    | 没有不匹配警告；挂载后才出现共享引用                 |

另外为光标位置和焦点补充浏览器测试，并在 monorepo 之外检查打包产物的公开导入、类型和样式。

仓库自带的检查各有分工：[core 测试](core-testing.md)覆盖共享状态与清理，[soak 测试覆盖](soak-coverage.md)列出了随机对照的范围。它们都不能证明你的转换器、订阅或水合正确。React 和 Vue 适配器是可以参考的完整实现，源文件位置见[内部架构](architecture.md)。
