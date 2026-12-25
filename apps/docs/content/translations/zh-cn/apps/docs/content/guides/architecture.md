# 内部架构

本指南写给修改这个仓库的人。它从一条输入出发，说明内容如何经过各个包，以及每一步由哪些源文件负责。应用开发不需要阅读本页；要使用公开接口，请看 [core 与 engine 契约](api/core-engine-contracts.md)。

| 问题                             | 前往                                                          |
| -------------------------------- | ------------------------------------------------------------- |
| 某个行为由哪个包负责？           | [一条脚注经过的各层](#one-footnote-through-every-layer)       |
| 从新文本到页面，中间发生了什么？ | [渲染流水线](#the-render-pipeline)                            |
| React 和 Vue 有什么不同？        | [共享 core 与框架适配器](#shared-core-and-framework-adapters) |
| 某个块为什么被复用，或没有复用？ | [块缓存的约束](#block-memoization-invariants)                 |
| 输出有误，先看哪个文件和测试？   | [定位缺陷](#where-to-investigate-a-defect)                    |

仓库把 Markdown 计算与 React、Vue 渲染分开。`@ai-markdown/engine` 负责规范化、解析、树转换、增量状态和文档注册表。共享的 `@ai-markdown/core` 提供解析会话、块规划、贡献发布、汇总脚注 HAST 和平滑显示协调。`@ai-markdown/react` 是 React 适配器，使用这些结果并提供 Context、插槽和渲染缓存。`@ai-markdown/react-mantine` 组合 React 适配器的公开 API，提供 Mantine 排版以及代码和图表界面。

请区分四件事：输入变化、语法树重新计算、块规划重建，以及 React 使用方渲染。它们各有不同的依赖。Context 更新不一定需要重新解析 Markdown；增量解析成功，也不代表剩余工作都只与最新 token 成正比。

<span id="one-footnote-through-every-layer"></span>

## 一条脚注经过的各层

一条回答分成同一文档的两个分块。分块 A 的内容是 `It costs 20[^cost].`，分块 B 稍后到达，内容是 `[^cost]: Price list, May.`

| 步骤       | 发生了什么                                                                      | 源文件                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 只有 A     | 没有分块定义 `cost`，解析器把 `[^cost]` 保留为文本                              | engine：`pluginChain.ts`、`incrementalParse/`                                                                                           |
| 扫描 B     | 标签扫描器在 B 自己的文本中找到 `cost`                                          | engine：`collectDefLabels.ts`                                                                                                           |
| B 提交     | B 的适配器注册分块及其标签，再发布定义正文，并通知订阅者                        | 适配器生命周期：`useRegistryContribution.ts`（React）、`useMarkdownChunk.ts`（Vue）。共享部分：`contribution.ts`、`documentRegistry.ts` |
| A 重新准备 | `cost` 成为缺失目标。幻影定义让解析器识别这个引用，并产生 `footnote-sup` 占位符 | core：`coordinationPreparation.ts`、`pipelineSession.ts`。engine：`customMdastHandlers.ts`                                              |
| A 渲染标记 | 占位符从注册表读取编号                                                          | core：`documentRendering.ts`。适配器：`crossChunkPlaceholders.tsx`、`MarkdownReference.ts`                                              |
| 显示脚注区 | 文档的最后一个分块渲染汇总后的全部脚注                                          | core：`aggregateFootnotes.ts`                                                                                                           |
| B 卸载     | 微任务移除它的定义。A 恢复为普通文本，脚注区消失                                | 适配器的清理代码与 `documentRegistry.ts`                                                                                                |

A 的源文本始终没有变化，但它的树变了。因此，即使某个分块没有收到新内容，其他分块的定义也可能让它重新解析。

<span id="shared-core-and-framework-adapters"></span>

## 共享 core 与框架适配器

旧版 v2.14.1 拆分出了私有运行时。从 3.0.0 起，这部分成为公开的 `@ai-markdown/core`，React 实现则是 `@ai-markdown/react`。core 依赖 engine；适配器把 core 和 engine 声明为版本完全相同的外部依赖。Mantine 以对等依赖的方式建立在 React 之上。导入路径和样式表的变化见[迁移指南](framework-transition.md)。

共享 core 负责计算会话，不管理 React 生命周期。`MarkdownContent` 为每个实例保留一个解析会话和规划器，渲染策略失效时重置保留状态，并委托 core 解析；注册不会发生在渲染阶段。`useRegistryContribution` 只在提交后调用共享发布器。React 仍负责节点缓存、Context 订阅、SSR 与水合，以及光标的 DOM 测量。水合渲染不读取注册表状态，因此 Suspense 边界晚于相邻分块水合时，仍能与服务端输出一致。这一层的源文件索引见 [core 模块表](../../../../packages/core/README.md#responsibility-and-dependency-direction)。

<span id="vue-adapter"></span>

## Vue 适配器

React 和 Vue 共用流水线会话、分块贡献准备和文档渲染规则。Core 的 `buildFootnoteMark` 生成新的 `sup` 和链接。`resolveDocumentReference` 应用当前分块的 URL 策略，选择元素或回退结果。适配器直接复用这个结果，每次渲染只对每个已解析的 URL 转换一次。后续定义变化可能触发新一轮渲染。

两个适配器都用 `hast-util-to-jsx-runtime` 处理属性名、样式、表格对齐和兄弟节点的键。Vue 的 JSX 工厂创建 VNode，并把子内容包装成组件的默认插槽函数。`markdownComponents.ts` 负责代码块、图片的默认行为以及内部文档占位符。元素插槽优先于映射组件，未指定覆盖时保留默认实现。

两个适配器都会规划块，并由 core 的 `reuseBlocks` 判断哪些块可以保留。React 缓存渲染后的节点。Vue 为每个块保留一条记录，由 `MarkdownBlock` 组件负责转换，因此每个块有自己的响应式依赖。Vue 的语法树和注册表不进入深层响应式代理。其他分块的变更只有在影响本块依赖的定义或引用时，才会触发相应更新。渲染器在挂载后发布贡献。SSR 期间在文档容器中直接读取 `useDocumentRegistry` 可以获得空注册表。

Vue 后代组件可以直接读取文档、元数据、状态、主题和行为组，无需导入文档容器。这样，单独使用富组件时就不会引入解析器。参见[共享配置](../reference/vue.md#application-state-and-shared-configuration)和 [Core API 契约](api/core-engine-contracts.md)。

<span id="the-react-component-tree"></span>
<span id="react-组件树分层架构"></span>

## React 组件树

```text
<AIMarkdown>
  <AIMarkdownMetadataProvider>          ← 承载不透明用户元数据的 Context
    <AIMarkdownProvider>                ← 按系统划分的四个 Context：document / state / theme / behaviors
      <Typography>                      ← 可配置的包装器（default | Mantine | custom）
        <ExtraStyles?>                  ← 可选的 CSS 作用域包装器
          <AIMarkdownContent>           ← 实际的 Markdown 渲染器
            ↳ react-markdown (vendored) with remark/rehype pipeline
            ↳ block-level memoization
            ↳ cross-chunk placeholder resolution
        </ExtraStyles?>
      </Typography>
    </AIMarkdownProvider>
  </AIMarkdownMetadataProvider>
</AIMarkdown>
```

各层职责如下：

| 架构分层                       | 核心职责                                                                                                                                      |
| :----------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `<AIMarkdown>`                 | 统一解析平铺 props 与默认值，调度内容预处理，稳定 props 引用                                                                                  |
| `<AIMarkdownMetadataProvider>` | 把用户数据与渲染用的 Context 分开                                                                                                             |
| `<AIMarkdownProvider>`         | 保存解析后的 document、state、theme、behaviors（四个 Context；state 与 behaviors 会合并外层 Provider 的分组）                                 |
| `<Typography>`                 | 默认的 `div.aimd-typography-root` 设置 `data-aimd-variant`、`data-aimd-color-scheme`，并以行内样式设置 `font-size` 和 `--aimd-font-size-root` |
| `<ExtraStyles>`                | 可选的 CSS 作用域容器（Mantine 集成用它覆盖基于 em 的变量）                                                                                   |
| `<AIMarkdownContent>`          | 内置的 react-markdown 分叉、块缓存与跨 chunk 引用解析                                                                                         |

---

<span id="why-five-contexts"></span>

## 为什么拆分为五个 Context？

解析后的值分为五个 Context：document、metadata、state、theme、behaviors。每个都有对应的细粒度 Hook：`useAIMarkdownDocument()`、`useAIMarkdownMetadata()`、`useAIMarkdownState()`、`useAIMarkdownTheme()`、`useAIMarkdownBehaviors()`。`useAIMarkdown()` 则会订阅全部五个。

划分依据是更新频率。**metadata**（用户回调、ID、应用数据）往往每次渲染都会重建，`metadata={{ onCopy, messageId }}` 是常见的 React 写法，因此它单独存放，Markdown 正文不订阅它。**`streaming`** 是库中变化最频繁的字段，放在 state Context 中，变化时只唤醒 `useAIMarkdownState()` 的订阅者。主题、行为开关和文档身份很少变化，不受前两者影响。

如果像 v1.x 那样只用一个 Context，metadata 或 `streaming` 的每次变化都会让所有使用方重新渲染。拆分后，组件只在自己订阅的部分变化时更新，块缓存才能持续有效。

使用方需要注意的事项见[元数据 Context](metadata-context.md)。

---

<span id="the-render-pipeline"></span>
<span id="核心渲染流水线render-pipeline"></span>

## 渲染流水线

流水线分为渲染阶段和提交阶段。解析与规划计算当前输出；Effect 把已提交的贡献发布到跨 chunk 注册表，新定义可用后可能引起下一次渲染。

1. **预处理**：先运行内置的 LaTeX 规范化，它能识别只在末尾追加的文本。然后按顺序运行你的字符串预处理器。
2. **查询共享标签**：协调模式下，扫描本 chunk 的定义标签，读取目前已注册的标签，确定要附加的幻影定义。
3. **解析与转换**：处理全文，或者复用已验证的前缀、只解析尾部。顺序为 remark 解析、remark 转换、remark-rehype、展开原始 HTML、检查引擎标签来源、清洗、脚注区处理、调整页内链接、拆出图片、KaTeX。结果是整份文档的 mdast 和 hast。
4. **规划块**：尽可能复用保留前缀的规划。
5. **渲染**：已缓存的块原样返回，其余转换为 React 元素，`urlTransform` 在转换过程中执行。随后输出本地或汇总的脚注，以及源码尾部信号。
6. **提交**：Effect 注册本 chunk，发布有变化的引用和定义。注册表通知受影响的使用方，它们会再次渲染。

<span id="stage-a-content-preprocessing"></span>
<span id="阶段-a内容预处理content-preprocessing"></span>

### 阶段 A：内容预处理

开启 `math` 后，React 和 Vue 为每个渲染器维护独立的增量 LaTeX 预处理器。`preprocessAIMDFrame` 返回正式正文，流式期间还可附带活动公式的信息。Core 的 `createMathPreviewSession` 同步保护金额和解析器自动闭合的围栏，挂载后在显示副本中渐进排版。块规划器和共享引用注册表仅接收正式语法树。关闭 `math` 会跳过公式规范化、语法解析和 KaTeX，并同步更新扫描器的语法。

调用方的预处理器按顺序接收规范化后的完整字符串。它们可能改变源码位置，也可能改变前后两次解析输入之间的追加关系。如果预处理器改写了前面的文字，或移除了自己补上的结束标记，即使源文本只是追加，解析器收到的输入也不再是单纯追加。详见[内容预处理器](content-preprocessors.md)。

<span id="stage-b-parse-and-transform"></span>
<span id="阶段-b语法解析与转换parse-and-transform"></span>

### 阶段 B：解析与转换

`buildCoreRemarkPlugins` 决定插件顺序：先是 GFM 与数学；然后是选用的高亮和定义列表语法；接着是换行、emoji、段落空白压缩和两个 CJK 解析扩展；最后是选用的注释移除、SmartyPants 和 pangu。SmartyPants 之前会先运行 engine 的 CJK 引号配对，使紧邻中文的直引号朝向正确。`enginePlugins` 只决定启用哪些插件，不决定顺序。

`remark-rehype` 把 Markdown 节点转换为 HTML 节点。自定义处理器按需保留孤立脚注的正文，并在有注册表时输出协调引用的占位符。幻影定义让解析器识别由其他分块提供定义的引用。它们只是辅助输入，不是作者写的内容。

rehype 链依次展开原始 HTML、检查 engine 占位符的来源、清洗、规范化脚注、为哈希链接重定基准、移除只含图片的段落外壳，再渲染 KaTeX。清洗在 KaTeX 之前进行：schema 保留 KaTeX 需要的数学标记类名，并不放行生成后的全部公式标记。

启用增量解析时，由 `advanceIncrementalParse` 同时负责解析和转换。它可能保留经过验证的前缀，只对尾部运行上述阶段。检查不通过或遇到不支持的衔接位置时，返回全量解析结果。输出契约包含节点位置，因为后续的缓存键和自定义组件会读取它们。

<span id="stage-c-cross-chunk-contributions"></span>
<span id="阶段-c跨-chunk-贡献管理cross-chunk-contributions"></span>

### 阶段 C：跨 chunk 贡献

定义扫描只在协调模式下运行，并能利用文本追加的特点。注册和发布都在 Effect 中进行，不在计算语法树时进行。注册 Effect 分配分块的 Symbol，记录顺序和自身标签。之后提交的渲染才能在该 Symbol 下发布引用和定义正文。

`useRegistryContribution` 通过贡献会话提交。会话比较引用、定义、标签和幻影目标的指纹，以及解析策略的依赖元组；相同的贡献不会重复发布。脚注正文取自完整流水线之后的 HAST，因此公式、原始 HTML 和定义列表格式在汇总时得以保留。链接目标以原始形式存入注册表，由使用它的渲染器应用自己的策略。

<span id="stage-d-block-planning"></span>
<span id="阶段-d块级规划block-planning"></span>

### 阶段 D：块规划

`buildBlocks` 根据顶层 HAST 和 MDAST 的对应关系生成渲染项，记录源文本、位置、重复序号、引用依赖，以及特殊的脚注区和行内输出。没有源位置的生成节点不能直接丢弃；原始 HTML 还可能让一个源码块对应多个 HTML 兄弟节点，或吞掉后面的内容。

`createBlockPlanner` 只在保留的 mdast 和 hast 节点引用能证明前缀兼容时复用规划。含引用的前缀可以复用，但规划尾部时要提供全文的引用上下文，编号和出现次数才会正确。原始 HTML 和定义区域使用保守的完整规划。顶层遍历仍与块数成正比。引用上下文来自规划器跨帧保留的逐节点列表，因此每帧只遍历新的顶层节点；这部分成本取决于块数和引用节点数，与文档长度无关。

<span id="stage-e-per-block-render--memoization"></span>
<span id="阶段-e逐块渲染与块级缓存per-block-render--memoization"></span>

### 阶段 E：逐块渲染与缓存

每个实例的缓存按源码、位置和相关上下文索引渲染后的子树。渲染器一边查询上一份缓存，一边建立新的缓存，因此新规划中已删除的块不会一直保留。输出策略变化时，会在读取缓存之前同步清空；如果等到 Effect，就会提交一帧过期内容。

命中时直接返回先前的 React 节点，省去未变化块的 JSX 转换。其后代仍是普通的 React 组件，自身状态、Context 或外部 store 的变化仍会让它们渲染。块缓存只省去转换工作，不会冻结子树的后续行为。

<span id="stage-f-per-attribute-url-transform"></span>
<span id="阶段-f逐属性-url-转换per-attribute-url-transform"></span>

### 阶段 F：逐属性转换 URL

缓存未命中时，URL 回调在转换遍历中执行，早于对应的 React 元素渲染，并不是整篇文档渲染后的另一次遍历。第一道检查由 `rehype-sanitize` 过滤整棵树；第二道检查接收保留下来的 URL 属性，并可以改写它。

协调模式下的链接和图片占位符在主树的 rehype 阶段之后才解析，因此最终的 `a` 或 `img` 会在解析时再次执行等价的 schema 和 URL 检查，包括标签、属性、祖先约束和哈希重定基准。注册表共享的是数据，不是权限；每个分块使用自己的 props 检查。

<span id="documentid-and-clobber-prefix"></span>
<span id="documentid-与-dom-污染隔离前缀clobber-prefix"></span>

## `documentId` 与 clobber 前缀

Markdown 脚注和哈希链接会生成带自动 ID 的 `<li id="…">` 与 `<a href="#…">`。如果没有命名空间，同一页面上的两个 `<AIMarkdown>` 会互相冲突：

```html
<!-- 消息 1 -->
<a href="#user-content-fn-1">[1]</a>
<li id="user-content-fn-1">…definition A…</li>

<!-- 消息 2 -->
<a href="#user-content-fn-1">[1]</a>
<!-- ← 会跳到消息 1 的脚注！ -->
<li id="user-content-fn-1">…definition B…</li>
```

因此，每个可能冲突的属性都会加上文档前缀。`<AIMarkdown>` 接收 `documentId`，未传时由 `useId()` 生成，再得出 `clobberPrefix`：

```ts
clobberPrefix = `${encodeURIComponent(shortenDocumentId(documentId))}-user-content-`;
```

超过 16 个字符的 ID 会先经 MurmurHash3 哈希并转为 Base62，使传入 UUID 或 nanoid 时的 HTML 保持简短。缩短只影响渲染用的前缀；`useAIMarkdownDocument().documentId` 仍是原值，注册表也以原值为键。含未配对代理项的 UTF-16 ID（例如上游在 emoji 中间截断）无论长短都会哈希：以原始 UTF-16 码元和独立的种子计算，既不会抛出 `URIError`，不同的损坏 ID 也能得到不同前缀，冲突上限与长 ID 同为 2^32。开发构建会输出警告，提示上游数据已损坏。

**同一逻辑文档的分块使用相同的 `documentId`**，因此前缀一致。[`<AIMarkdownDocuments>`](documents-and-references.md) 的跨 chunk 锚点跳转就依赖这一点。

---

<span id="the-cross-chunk-registry"></span>
<span id="跨-chunk-注册表架构机制"></span>

## 跨 chunk 注册表

实现位于 `packages/engine/src/components/documentRegistry.ts`，与框架无关；React 只重新导出它的只读类型。主要约束如下：

1. **按 `documentId` 分开**。包装组件持有 `Map<documentId, Registry>`，每个 ID 对应一个注册表。
2. **以 Symbol 标识贡献**。每个分块挂载时分配 `Symbol(reactId)`，并在该 Symbol 下提交贡献。在注册表的生命周期内，它就是分块的身份。
3. **引用计数与微任务清理**。`releaseSymbol` 减少引用计数，并用 `queueMicrotask` 安排删除。React 19 Strict Mode 在同一帧内挂载、卸载、再挂载时，分块身份不会丢失。
4. **版本号只增不减**。需要通知的修改会增加 `version`，全局订阅者由合并后的微任务唤醒。按标签订阅的使用方比较索引快照，只在相关标签受影响时唤醒。
5. **推导 labelSet**。`labelSet.{footnoteLabels, linkLabels}` 是所有存活分块自身定义的并集。阶段 B 用它判断哪些引用需要幻影定义。
6. **最后一个分块离开时回收**。注册表清空后触发 `onEmpty`，包装组件从 Map 中移除它；下次用相同 ID 挂载会得到新的注册表。注册表与平滑协调器的缓存使用弱引用，因此放弃的渲染不会长期占用内存。已挂载的使用方保留有效作用域，终结器清理键之前会核对身份。

`useDocumentRegistry` 等应用 Hook 返回只读的 `Registry` 接口。写入方法（`registerChunk`、`allocateSymbol`、`releaseSymbol`、`contributeLabels`、`contributeChunkData`）属于 `RegistryController`，由 engine 的 `createRegistry()` 返回给适配器作者。引用计数和订阅者容器位于 `RegistryInternal`，没有任何包导出它。详见[注册表契约](api/core-engine-contracts.md#engine-registry-readwrite-boundaries)。

---

<span id="block-memoization-invariants"></span>
<span id="块级缓存核心不变性规范"></span>

## 块缓存的约束

共享的块规划与特征指纹位于 `packages/core/src/blockPlan.ts` 与 `blockPlanner.ts`，复用判断位于 `blockReuse.ts`，由 `packages/react/src/components/blockMemo.ts` 和 `packages/vue/src/useMarkdownBlocks.ts` 调用。规划项使用与框架无关的 `key`。约束如下：

1. **规划以 HAST 为准，用 MDAST 确定归属**： 只有真正输出的 HTML 才会成为渲染项。位置、范围、生成节点和原始 HTML 的归属决定输出对应哪段源码；不要假定每个 mdast 子节点恰好产生一个元素。
2. **两级偏移查找**： 位置信息（`startOffset`、`startLine`）属于缓存键，因此不同位置的相同内容不会误用缓存。
3. **替换后丢弃**： 每次渲染都重建规划，按键查询上一份缓存，再丢弃已移除的块。
4. **同步失效**： 主 G3 检查比较 12 项渲染策略依赖，另一项孤立引用策略检查也会清空受影响的缓存。关键是时机：必须在本次渲染读取缓存之前失效。
5. **`globalCtx` 是所有引用和定义的并集**： 受影响的块把它纳入缓存键，但有两种范围更小的键：协调渲染使用块的注册表指纹；单独渲染时，只依赖引用的块（不含定义或原始 HTML）使用其所引用链接定义的 url 与 title；若块中有脚注引用，再加上它之前的全部脚注引用与脚注定义（`referenceCtx`）。因此参考文献流式写出时，只有引用了正在写出的那条定义的块会重新渲染；脚注定义正文的变化只会让脚注区重新渲染。
6. **每个块还按其输出形状键控**： parse5 和 mdast 对一个块的处理结果不只取决于它的源码，还取决于前面的原始 HTML、parse5 跨块复制的格式化元素、以文本形式折入的生成内容，以及由方括号标签展平而来的图片 alt 文本。`foreignCtx`（`hastShape`）记录块的 hast，去掉节点 `data`，URL 取渲染器 URL 转换之前的原值，并在所有模式下参与比较。规划器在首次读取时计算并缓存每个元素的形状。复用同一条不可变的块记录时，React 可以跳过形状比较。交给规划器的树此后不得被原地修改（URL 转换除外）。

这些约束由测试检查。`byteEquivalence.test.tsx` 对每种插件组合，比较开启和关闭 `blockMemo` 时的输出是否逐字节相同。

修改规划或渲染之前，请阅读 [core 共享契约](../../../../packages/core/README.md#planning-and-rendering-contracts)，其中说明了缓存身份、归属和提交时机。

---

<span id="sanitization-architecture"></span>
<span id="安全清洗架构设计"></span>

## 清洗

默认 schema 在 `rehype-sanitize` 的 `defaultSchema` 上深克隆、扩展并冻结。新增的规则包括：

- 用于 `==highlight==` 的 `<mark>` 标签。
- `<code>` 上的 `math-inline` 与 `math-display` 类名，它们由 `remark-math` 输出，供 `@ai-markdown/rehype-katex` 使用。KaTeX 自己输出的类名（`katex`、`katex-html` 等）不在白名单中；它们得以保留，是因为 `@ai-markdown/rehype-katex` 在 `rehype-sanitize` 之后运行。
- 跨 chunk 协调标签：`cross-chunk-link`、`cross-chunk-image`、`footnote-sup`。

用 `{ ...defaultSchema, … }` 手写 schema 会悄悄丢掉这些规则。`extendSanitizeSchema` 始终在**本库**默认值（不是 `rehype-sanitize` 的默认值）的深克隆上工作，因此新增规则会保留。

`@ai-markdown/react` **不导出**默认 schema 的值，只导出辅助函数，这样使用方就没有可供浅拷贝的常量。`@ai-markdown/engine` 导出这个单例，供适配器构建流水线；它已深度冻结，需要可修改的副本时请使用扩展函数。

两道检查的说明见 [URL 清洗与自定义协议](url-sanitization.md)。

---

<span id="the-mantine-integration"></span>
<span id="mantine-官方扩展包的集成架构"></span>

## Mantine 集成

`@ai-markdown/react-mantine` 是一个较薄的封装层：

1. 提供 `codeBlock` 行为分组（`defaultExpanded`、`autoDetectUnknownLanguage`、`languageFormat`、`formatJson`、`expandNestedJson`、`highlightIntervalMs`、`mermaidIntervalMs`、`mermaidTheme`、`mermaidLook`），通过 `AIMarkdownBehaviorsProvider` 传入，由 `useMantineCodeBlockOptions()` 读取。
2. 提供 `MantineAIMarkdownTypography`，内部使用 Mantine 的 `<Typography>`。
3. 提供 `MantineAIMDefaultExtraStyles`，为基于 em 的 Mantine 变量覆盖限定作用域。
4. 用自己的 `MarkdownCodeBlock` 覆盖 `customComponents.pre`。它通过 `MantineAIMPreCode` 渲染（CodeHighlight、Mermaid 与 JSON 美化）；开启 `autoDetectUnknownLanguage` 时，借助 `@ai-markdown/code-language-detector` 识别未标注语言的代码块。
5. 从 Mantine 的 Provider（`useMantineColorScheme`）读取配色方案；为 `auto` 时用 `useSyncExternalStore` 读取系统设置，使客户端首帧的配色正确。

默认入口按需加载 Mermaid。`@ai-markdown/react-mantine/independent` 通过 `createMantineMarkdown.tsx` 构建同样的封装层，但由调用方选择图表引擎。两者都使用 React 适配器的公开扩展点，模板见[开发 React 集成](extending-via-subpackage.md)。

---

<span id="react-19-specifics"></span>
<span id="react-19-专属适配细节"></span>

## React 19 相关行为

- `useId()` 生成默认的 `documentId`，支持 SSR，重新渲染时保持稳定，不同组件实例互不相同。
- `documentRegistry` 的微任务清理用于处理 Strict Mode 的重复挂载：先 releaseSymbol，在微任务中核对身份，再决定是否删除。
- React 19 是声明的对等依赖要求。实现中也用 `useSyncExternalStore` 订阅注册表和控制器；代码里有较早版本的 Hook，不表示支持更早的 React 主版本。

---

<span id="why-a-vendored-react-markdown"></span>
<span id="为什么采用内置分叉vendored的-react-markdown"></span>

## 为什么内置 `react-markdown` 的分叉？

本库把 `react-markdown` 作为内部模块，并按 engine 边界拆成两部分。纯流水线部分（processor、transform、解析与转换阶段）位于 `packages/engine/src/components/markdown/`，React 部分（`renderHastSubtree`、`<Markdown>` 组件）位于 `packages/react/src/components/markdown/`。源码按本库需要修改后一起打包，并保留署名：

- 块缓存需要控制 `toJsxRuntime` 转换阶段，而上游组件把它封装在内部。
- 流水线需要分成解析、规划、渲染**三个独立阶段**，块缓存才能在中间介入。
- 跨 chunk 占位元素需要自定义 mdast → hast 处理器，上游组件不支持。

分叉的范围很小。使用方不需要自行安装 `react-markdown`。

---

<span id="interactive-architecture-snapshots"></span>

## 交互式架构快照

以下两张图于 2026 年 9 月 21 日使用 [Birdview](https://github.com/Qiuner/birdview) 0.2.1 生成，地图由 agent 整理，并依据源码提交 `b3473a473236ac643e26656897e0a12e5badb6e6` 核对。它们记录当时的模块划分，不是实时依赖分析。

- [产品运行时架构](../../public/architecture/birdview/runtime.html)：七个产品模块及运行时依赖。
- [开发与交付](../../public/architecture/birdview/development.html)：示例、文档、基准、语料和发布工具，产品包仅作为一个引用节点。

两张图均支持中文和英文，可离线打开；使用图中的语言选择器即可切换图表内容。HTML 旁边保留了[源数据和生成说明](../../public/architecture/birdview/README.md)；查看图或构建文档不需要安装 Birdview。快照过时时，以源码和下方持续维护的架构说明为准。

<span id="module-layout"></span>
<span id="代码库模块目录物理拓扑"></span>

## 模块目录

### `packages/engine/src`

| 文件                                                                                                                  | 作用                                                                                      |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `index.ts`                                                                                                            | 面向 core 和适配器的显式公开算法导出                                                      |
| `plugins/catalog.ts`                                                                                                  | 五个密封的 engine 插件 + defaultEnginePlugins                                             |
| `plugins/defs.ts`                                                                                                     | AIMarkdownEnginePlugin 类型 + 密封标记                                                    |
| `preprocessors/index.ts`                                                                                              | 预处理流水线编排器                                                                        |
| `preprocessors/defs.ts`                                                                                               | AIMDContentPreprocessor 类型                                                              |
| `preprocessors/latex.ts`                                                                                              | 内置 LaTeX 规范化器                                                                       |
| `preprocessors/remend.ts`                                                                                             | remend 流式修补预处理器                                                                   |
| `fixtures/`                                                                                                           | 共享的流式载荷测试夹具（测试 + stories）                                                  |
| `experiments/prefixFreeze/`                                                                                           | 冻结边界测量研究                                                                          |
| `components/incrementalParse/`                                                                                        | 拼接引擎 + 仲裁测试工具 + 模糊测试集                                                      |
| `components/incrementalParse/computeFreezeBoundary.ts`                                                                | 恢复编排与边界选择                                                                        |
| `components/incrementalParse/freezeScanState.ts`, `freezeLineSyntax.ts`, `freezeLineTransition.ts`                    | 为冻结边界逐行扫描                                                                        |
| `components/incrementalParse/spliceParse.ts`                                                                          | 拼接编排与回退顺序                                                                        |
| `components/incrementalParse/prefixInjection.ts`, `spliceCoordinates.ts`, `spliceHtmlGuards.ts`, `prefixAlignment.ts` | 带入尾部的定义、位置换算和拼接保护                                                        |
| `components/markdown/`                                                                                                | 内置分叉 react-markdown 中纯流水线的一半 （processor、transform、parse/transform 各阶段） |
| `components/smoothStream/controller.ts`                                                                               | 框架无关的节奏控制器                                                                      |
| `components/pluginChain.ts`                                                                                           | remark/rehype 插件链组装                                                                  |
| `components/collectDefLabels.ts`                                                                                      | 定义标签扫描器                                                                            |
| `components/extractDefBodiesFromHast.ts`, `extractContributions.ts`                                                   | 一个 chunk 向文档贡献的内容                                                               |
| `components/documentRegistry.ts`                                                                                      | 跨 chunk 共享状态（纯数据结构）                                                           |
| `components/sanitizeSchema.ts`                                                                                        | 本库默认 schema                                                                           |
| `components/extendSanitizeSchema.ts`                                                                                  | 公开的 schema 扩展辅助函数                                                                |
| `components/crossChunkUrlSanitize.ts`                                                                                 | 跨 chunk URL 清洗                                                                         |
| `components/customMdastHandlers.ts`                                                                                   | mdast → hast 处理器（幻影定义、脚注 sup 等）                                              |
| `components/rehypeRebaseHashLinks.ts`, `rehypeFooterAdorn.ts`                                                         | 页内链接和脚注区                                                                          |
| `components/remarkInjectPhantomDefs.ts`                                                                               | 加入其他 chunk 提供的定义                                                                 |
| `components/hastPredicates.ts`                                                                                        | 共享的 hast 检测辅助函数                                                                  |
| `components/normalizeId.ts`, `shortenDocumentId.ts`, `devStageTimings.ts`                                             | ID 处理，以及开发构建的阶段计时                                                           |

### `packages/core/src`

| 文件                              | 作用                                           |
| --------------------------------- | ---------------------------------------------- |
| `index.ts`                        | 显式的公开编排导出                             |
| `coordinationPreparation.ts`      | 幻影目标与共享策略决策                         |
| `pipelineSession.ts`              | 单个使用方的解析会话                           |
| `blockPlan.ts`, `blockPlanner.ts` | 框架中立的规划与保留规划的复用                 |
| `contribution.ts`                 | 提交后发布                                     |
| `aggregateFootnotes.ts`           | 汇总脚注区 HAST                                |
| `blockReuse.ts`                   | 判断相邻两帧间可复用的块                       |
| `documentRendering.ts`            | 脚注标记和引用解析结果                         |
| `cloneHastForRender.ts`           | 渲染专用的结构克隆                             |
| `smoothCoordinator.ts`            | 文档呈现队列                                   |
| `cursorAnchor.ts`                 | 流式光标的位置查找                             |
| `mathPreview.ts`                  | 尚未闭合公式的预览                             |
| `tailSignal.ts`                   | 源文本尾部分类                                 |
| `components/`                     | 富组件中与框架无关的部分（`/components` 入口） |

### `packages/vue/src`

| 文件                    | 作用                             |
| ----------------------- | -------------------------------- |
| `index.ts`              | 组件、组合式函数与共享辅助函数   |
| `AIMarkdown.ts`         | props 与 Vue 生命周期            |
| `useMarkdownChunk.ts`   | 分块解析与注册表贡献             |
| `documents.ts`          | Provider 与文档作用域            |
| `useMarkdownBlocks.ts`  | 块规划与复用                     |
| `MarkdownBlock.ts`      | 转换单个块                       |
| `MarkdownReference.ts`  | 跟随注册表中的单个标签           |
| `render.ts`             | HAST 转 VNode、组件与插槽        |
| `markdownComponents.ts` | 默认元素和文档占位符             |
| `smooth.ts`             | 平滑组件与组合式函数             |
| `context.ts`            | 文档、元数据、状态、主题和行为组 |
| `define.ts`             | 配置工厂                         |
| `plugins/`              | 插件目录入口                     |
| `typography.ts`         | DefaultTypography 外壳           |
| `cursor.ts`             | DOM 光标与观察器生命周期         |
| `rich/`                 | 可选富组件（`components` 入口）  |
| `types.ts`              | 公开 props 与元素上下文          |

### `packages/react/src`

| 文件                                    | 作用                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `index.tsx`                             | `<AIMarkdown>` + 公开 API 重新导出                                        |
| `defs.ts`                               | props 载荷类型、变体/配色方案类型                                         |
| `resolveFlatProps.ts`                   | 对照内置默认值的单点平铺 props 解析                                       |
| `context.tsx`                           | 五个 Context + 窄粒度 Hook + 累加式 Provider                              |
| `define.ts`                             | defineTheme / defineBehaviors / definePipeline 工厂函数                   |
| `plugins/index.ts`                      | /plugins 子路径（重新导出 engine 插件目录）                               |
| `hooks/useStableRecord.ts`              | 稳定性防火墙（表驱动，每个 prop 一条策略）                                |
| `hooks/useStableValue.ts`               | 基于深度相等的引用稳定器                                                  |
| `hooks/useReferenceFlipWarning.ts`      | 仅开发环境的引用翻转检测器                                                |
| `components/MarkdownContent.tsx`        | 实际的 Markdown 渲染器                                                    |
| `components/markdown/`                  | 内置分叉 react-markdown 中 React 的一半 (renderHastSubtree, `<Markdown>`) |
| `components/typography/`                | DefaultTypography 外壳                                                    |
| `components/blockMemo.ts`               | 块级缓存                                                                  |
| `components/AIMarkdownDocuments.tsx`    | 跨 chunk 容器（注册表外层的 React 外壳）                                  |
| `components/crossChunkPlaceholders.tsx` | 占位符元素渲染器                                                          |
| `components/streamingCursor/`           | 流式光标功能                                                              |
| `components/smoothStream/`              | useSmoothStream / useDocumentSmoothStream / 协调器                        |
| `rich/`                                 | 可选富组件（`components` 系列入口）                                       |
| `typings/`                              | 全局类型垫片                                                              |

### `packages/react-mantine/src`

| 文件                                          | 作用                                           |
| --------------------------------------------- | ---------------------------------------------- |
| `index.tsx`                                   | 汇总导出入口                                   |
| `defs.tsx`                                    | codeBlock 分组类型 + 内置默认值、metadata 类型 |
| `define.ts`                                   | defineMantineBehaviors（放宽类型的工厂函数）   |
| `createMantineMarkdown.tsx`                   | 封装层工厂（稳定 props + behaviors Provider）  |
| `MantineAIMarkdown.tsx`                       | 默认组件，带 Mermaid 加载器                    |
| `independent.tsx`                             | `/independent` 入口，由调用方选择引擎          |
| `components.tsx`                              | `/components` 入口                             |
| `rich/`                                       | 代码块与图片组件及其工厂                       |
| `components/typography/MantineTypography.tsx` | 基于 Mantine 的排版外壳                        |
| `components/extra-styles/DefaultExtraStyles/` | 基于 em 的变量所用的样式作用域                 |
| `components/customized/PreCode.tsx`           | CodeHighlight + JSON                           |
| `components/customized/MermaidCode/`          | 图表视图与控件                                 |
| `hooks/useMantineCodeBlockOptions.ts`         | 读取代码块选项并填入默认值                     |
| `hooks/useMantineAIMarkdownMetadata.ts`       | 带类型的元数据读取                             |

上面的包与 `packages/styles` 统一版本发布。应用直接从这个纯 CSS 包中导入样式表。`@ai-markdown/react/plugins` 是 React 适配器的导出子路径。

以下各包独立管理版本。

- `packages/rehype-katex` 在 engine 的 rehype 流水线中使用应用安装的 KaTeX 渲染公式。
- `packages/remark-mark-highlight` 为 engine 的 remark 流水线提供 `==mark==` 语法。
- `packages/code-language-detector` 为 core、React、Vue 和 Mantine 的代码组件提供零依赖的语言检测和高亮器语言名称映射。

Storybook 应用位于 `apps/storybook-{hub,react,vue}`，共享工具位于 `tooling/storybook-kit`。这些工作区，以及语料库、基准测试和归档原型，都是私有的。按包构建和测试的命令见[开发命令](development-commands.md)。

<span id="package-boundary-and-verification-ownership"></span>
<span id="包边界隔离与验证归属"></span>

## 包边界与验证归属

engine 与 core 公开适配器契约，自 3.0.0 起遵循语义化版本；core 依赖同一统一版本的 engine。React 设计系统封装层应使用 React 适配器的稳定 props、Hook 和辅助函数。直接使用 engine 开发其他适配器的人，需要自行组装并验证流水线。

各层验证回答不同的问题：

| 验证                 | 回答的问题                                                        |
| -------------------- | ----------------------------------------------------------------- |
| React 逐字节等价测试 | 独立渲染时，使用块缓存与不用块缓存的输出是否相同？                |
| engine 拼接等价测试  | 增量得到的 mdast/hast（包括位置）是否与重新全量解析一致？         |
| 边界方向与语法一致性 | 已接受的前缀会不会因后续危险内容而改变？                          |
| 敏感度与防空转检查   | 植入的错误能否被发现？优化是否真的运行了？                        |
| 浏览器 Stories       | Context、光标位置、队列和 DOM 输出在真实的 React 提交中是否正常？ |
| 浏览器基准测试       | 特定负载的开销和响应速度如何？                                    |

性能测量不能证明输出等价，等价测试通过也不能说明延迟上限。当前的发布验证见 [soak 测试覆盖](soak-coverage.md)；历史实验只适用于当时的测量条件。

<span id="where-to-investigate-a-defect"></span>
<span id="常见缺陷的排查定位路径"></span>

## 定位缺陷

先找出第一个输出错误的阶段，后面的阶段只是沿用了这个错误。

| 现象                               | 对比或检查                                   | 先看这些测试                                                                                         |
| ---------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 字符缺失或改变                     | 预处理后的文本与源文本                       | `packages/engine/src/preprocessors/*.test.ts`                                                        |
| 流式期间元素结构错误               | 框架转换之前，增量与全量解析的输出           | `packages/engine/src/components/incrementalParse/spliceEquivalence.test.ts`                          |
| 策略或定义变化后，某个块仍是旧内容 | 块的上下文键、同步失效、贡献指纹             | `packages/core/src/blockReuse.test.ts`、`packages/core/src/contribution.test.ts`                     |
| 其他分块中的引用或脚注错误         | 注册表标签、分块顺序，以及注册与释放是否成对 | `packages/engine/src/components/documentRegistry.test.ts`、两个适配器的 `documents*.dom.test.*` 文件 |
| 树正确，页面不正确                 | 自定义组件，以及它读取的 Context 或插槽      | `packages/react/src/components/updateScope.dom.test.tsx`、`packages/vue/src/updateScope.dom.test.ts` |
| 输出正确，但页面更新范围过大       | 哪些块没有变化却被重绘                       | 同样是 `updateScope` 测试                                                                            |

[core 测试](core-testing.md#locate-a-failure)用一个失败的操作序列演示了定位过程。修复后运行哪些检查，见[开发命令](development-commands.md#start-from-your-change)。

报告流式缺陷时，请保留原始的累积帧序列。最终文本相同的两个流，中间边界可能不同，只有最终文档未必能复现衔接错误。请附上插件选择、schema、预处理器、`documentId`、分块顺序，以及设置 `incrementalParse={false}` 后问题是否仍然存在。检查协调输出是否等价时，不要关闭 `blockMemo`，因为这会改变协调路径本身。
