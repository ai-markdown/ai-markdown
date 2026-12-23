# 开发框架适配器

core 与 engine 提供不依赖 React 或 Vue 的解析和文档协调。宿主渲染、生命周期、样式、订阅和 DOM 测量由你的适配器负责。core 不包含样式；如需复用默认排版和富组件外观，可导入 [`@ai-markdown/styles`](../../../../packages/styles/README.md) 的样式表。如果你是为某个设计系统封装 React，请改看[构建 React 集成包](extending-via-subpackage.md)。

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

<span id="convert-borrowed-trees-safely"></span>

## 安全地转换借来的树

流水线产出的树归会话所有。像上面那样，在渲染阶段修改之前先克隆。结构克隆不会递归复制任意嵌套的插件数据。你的转换器必须把 HAST 映射到框架的元素模型，有意识地转发允许的属性，并正确处理 SVG 命名空间。自定义组件是受信任的应用代码，它们的输出不会自动再清洗一遍。

块规划器是可选的。React 和 Vue 都把规划结果交给 `reuseBlocks`，由它比较引用依赖、位置与输出形状，未变化的块直接返回上一次的值。仅有稳定的块 key 并不能保证缓存有效。`reuseBlocks` 不了解 URL 策略、插件和组件映射：它们变化时，请换用新的 `createBlockCache()`，或像 Vue 那样由每个块自行追踪。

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

在已挂载的贡献可读之前，SSR 和水合的结果必须一致。不要在互不相关的使用方或服务端请求之间共享可变的会话或注册表。实现这一阶段之前请阅读 [core 与 engine 契约](api/core-engine-contracts.md)；独立示例有意不实现协调。

<span id="verify-the-adapter-not-only-the-parser"></span>

## 验证适配器，而不只是解析器

在实际的宿主框架中测试源文本替换、配置变化、晚到的定义、文档切换和卸载清理。针对框架的生命周期和光标几何位置，补充服务端/水合测试和浏览器测试。打包后的使用方应当能在 monorepo 之外解析公开的导入、类型和样式。

共享的 engine 等价性测试不能证明你的转换器、订阅清理或水合行为是正确的。请把[core 测试](core-testing.md)、[soak 测试覆盖](soak-coverage.md)和现有的 React/Vue 集成当作各自独立的证据来源。
