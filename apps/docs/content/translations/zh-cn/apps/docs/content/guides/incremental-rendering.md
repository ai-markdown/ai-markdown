# 增量渲染

React 和 Vue 默认复用已完成的块和语法树中稳定的部分。应用调优见[性能](rendering-and-performance.md)。下文的 Hook 和性能分析示例使用 React。

<span id="where-the-frameworks-differ"></span>

## 框架之间的差异

| 阶段           | React                                                    | Vue                                             |
| -------------- | -------------------------------------------------------- | ----------------------------------------------- |
| 解析与贡献准备 | 共享的 engine/core 会话                                  | 共享的 engine/core 会话                         |
| 块规划         | 开启 `blockMemo` 时使用 core 的块规划器                  | 开启 `blockMemo` 时使用 core 的块规划器         |
| 框架转换       | 开启 `blockMemo`（默认 `true`）时可以复用缓存的 React 块 | 开启 `blockMemo`（默认 `true`）时跳过未变化的块 |
| 展示           | React 排版和自定义组件；可选的 Mantine 集成              | Vue 组件、插槽和应用 CSS                        |

关闭 `blockMemo` 后，两个适配器都会忽略 `incrementalParse`，分段之间也无法共享引用和脚注。`streaming` 不控制增量解析。

<span id="block-level-memoization"></span>

## 块级缓存（Block-level memoization）

React 适配器开启 `blockMemo` 后按以下步骤渲染。

1. 在单次遍历中将 Markdown 源码统一解析为 **mdast**（Markdown 抽象语法树）与 **hast**（HTML 抽象语法树）。
2. 将 hast 拆分为逐块渲染单元——每个顶层子元素与 mdast 块级节点（段落、标题、代码块、列表、表格等）一一对应，外加可选的合成脚注区域。
3. 记忆化缓存每个块对应的 React 子树，缓存 key 由以下维度组合而成：
   - `raw`（该块对应的源码文本）
   - `occurrence` 出现序号（针对文本完全相同的块——例如多个连续的 `---` 分割线）
   - `ctx` 上下文特征摘要（针对依赖跨块语法的块，如脚注引用与链接定义）
   - `startOffset` 与 `startLine`（源码起始偏移量与行号，防止处于不同位置的相同内容发生错误缓存）

命中缓存时，React 复用已有的 `ReactNode`，跳过从 hast 到 JSX 的转换。子组件仍可通过本地状态、Context 或外部订阅更新。

<span id="what-invalidates-a-block"></span>

### 导致块级缓存失效的因素

| 变更类型                                                   | 影响范围                                              |
| :--------------------------------------------------------- | :---------------------------------------------------- |
| 该块的原始文本发生变动                                     | 仅该块自身失效                                        |
| 该块的位置发生变动（由于前文插入内容导致行号或偏移量位移） | 所有产生位移的后续块（位置信息属于缓存 key 的一部分） |
| `customComponents` 中的组件发生变化，例如换了组件函数      | 所有块                                                |
| `urlTransform` 引用发生变动                                | 整篇文档的所有块                                      |
| `sanitizeSchema` 的内容改变                                | 所有块                                                |
| 脚注、链接或图片的定义或引用发生变化                       | 引用依赖、脚注编号或输出发生变化的块                  |
| 普通正文段落块（不含任何引用/定义）                        | 完全不受文档其他位置引用/定义变动的影响               |

在末尾添加脚注不会影响前面的普通段落。在已有块之前插入文字，可能因位置改变而使该块的缓存失效。

<span id="disabling-block-memoization"></span>

### 关闭块级缓存

显式传入 `blockMemo={false}` 即可关闭：

```tsx
<AIMarkdown content={c} blockMemo={false} />
```

可临时关闭块复用来排查独立渲染的性能问题。每次输入变化都要完整解析。在 [React 对比示例](rendering-and-performance.md#compare-stable-and-inline-component-maps)中，从 `stable` 改为 `noMemo`，组件映射表不变，每次追加时 `Link` 的渲染次数从 0 增至 100。

- **独立渲染**：消息完成后的 Markdown 显示效果应相同。流式输出定义时，关闭 `blockMemo` 还会移除用于定位光标的隐藏标记。
- **分段渲染**：关闭后，这个分段在 `AIMarkdownDocuments` 内也会独立渲染。共享引用和汇总脚注需要保留 `blockMemo`。要单独测量解析耗时，只关闭 `incrementalParse`。

<span id="incremental-parse-prefix-freeze"></span>

## 增量解析（前缀冻结机制 Prefix-freeze）

> `incrementalParse` prop（v1.x：`config.incrementalParseEnabled`）自 v1.8.0 起默认为 `true`（在此之前为实验性可选特性）。该 prop 仅在 `blockMemo` 为 `true` 时生效。

只开启块复用时，内容一变，`unified.parse` 就要解析全文。增量解析可以保留稳定前缀的语法树，重新解析剩余部分，再把两部分拼接起来。

```tsx
// Disable only incremental parsing for comparison.
<AIMarkdown content={content} streaming={!done} incrementalParse={false} />
```

<span id="the-freeze-boundary"></span>

### 冻结安全边界的判定规则

安全边界通常取自围栏代码块外部的**最后一行已确认闭合的空行**（必须包含终止换行符——处于文本末尾未换行的半截空行可能仍会接收字符），同时会受到以下语法的防御性拦截阻断：

- **未闭合的原始 HTML 或未闭合的 `<!--` 注释**——未闭合的标签会导致 rehype-raw 将后续的所有兄弟元素错误地认作其子元素（即 v1.5.1 的“吞没”类问题），因此前缀文本的稳定并不代表前缀输出的稳定。
- **未闭合的 `$$` 块级数学公式**——remark-math 在遇到闭合定界符之前会持续吞没其间出现的所有空行。
- **列表 / 脚注定义 / 定义列表的延续上下文**——CommonMark 列表不会被单空行甚至双空行切断；后方缩进的代码或文本会追溯性扩展前序列表项。在开启 `definitionList` 插件时，`: description` 行还能够**跨越一个空行**将其上方的段落吸收为术语，因此单个空行候选点只有在下一行被确认无法构成 `: ` 语法时才会最终稳定。
- **引用**：后续的 `[label]:` 或 `[^label]:` 定义可能把前面的文字变成链接或脚注。链接与脚注的标签各自匹配，大小写按 micromark 的 Unicode 规则处理。

React、Vue 和 core 会话默认采用乐观规则。尚无定义的 `[1]` 也能进入冻结前缀。每次拼接后，引擎把每个标签的首个有效定义与上一帧比较。

- 追加内容只改变了 URL 或标题时，引擎可以只重新渲染引用该标签的冻结块。引擎会检查其他内容是否保持原样，包括脚注编号。
- 定义新增或消失、引用所在的块含有定义，或检查未通过时，重新解析全文。
- 使用 `incrementalParse: 'conservative'`（L4 规则）时，遇到首个尚无稳定定义的引用，冻结边界就停在它之前。定义后有空行才算稳定。直接调用引擎时默认使用这条规则，设置 `optimisticReferences: true` 则与适配器一致。

语法树拼接流程使用相同的插件链处理末尾片段，并将末尾片段的坐标重新映射回整篇文档的全局坐标系。前缀中已存在的链接/图片定义会被注入到末尾片段前侧，以确保末尾片段中的引用能够正常解析，随后在最终输出中将这些辅助定义安全剔除。**脚注同样支持增量拼接**（v2）：脚注的编号、页脚的成员与顺序以及反向链接 ID 在 mdast-util-to-hast 内部属于全文档级全局状态，因此引擎会在末尾片段处理前，按文档顺序重放前缀中的脚注**事件序列**（按出现次数记录的定义与引用）——末尾片段的处理器由此精确还原全局状态并重新生成完整的全文档页脚，随后将页脚中的节点坐标重写回全局坐标系（注入定义对应的片段逐段映射，末尾自身的片段按常规偏移处理）。被安全清洗剔除的前缀节点（HTML 注释、`<?…?>`、`<script>`）由分隔符对齐模型处理，而不是回退。这里的契约不是假定出来的，而是由专门的证伪测试套件（`spliceEquivalence.test.ts`）强制保证：拼接后的 `{mdast, hast}` 与对同一内容做一次全量解析的结果**深度相等，位置信息也包括在内**。冻结块的位置、依赖和输出结构不变时，仍可复用渲染结果。

**分段渲染**（`AIMarkdownDocuments`）会在本段末尾为其他分段提供的标签补上占位定义。扫描冻结边界时只读取本段的文字。

- 默认规则下，增删占位定义会触发本段的完整解析。其他分段只修改同一标签的 URL 时，占位定义保持不变。
- L4 规则下，对其他分段的引用始终留在需要重复解析的末尾。

<span id="automatic-fallback-when-the-flag-does-nothing"></span>

### 自动回退（开关不起作用的情形）

每一帧渲染均会重新校验关卡链；任何一项关卡未通过，该帧都会静默平滑回退为标准的全量解析——无论走哪条路径，最终输出完全等价：

| 触发条件                                                                                                              | 为什么必须回退                                                                                                             |
| :-------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| 前文发生变化，包括[预处理器](content-preprocessors.md)对已有文字的改写                                                | 通常需要完整解析。若 `$$` 公式开始时预处理器只移除了末尾的空行，独立渲染的消息仍可复用前缀                                 |
| 当前尚未形成安全冻结边界                                                                                              | 例如整篇文档是一个超大段落、从开头起就存在未闭合的围栏代码块或容器、或（仅 L4 规则）存在未配对的孤立引用导致前缀持续被污染 |
| 有定义新出现或消失、幻影定义变化，或引用了 URL/标题变化标签的块含定义、或单独渲染的结果与原渲染不一致（乐观引用规则） | 冻结前缀中的引用是按上一帧的定义解析的                                                                                     |
| 跨越前缀边界的容器内嵌套了定义（`> [a]: /url`、`> [^x]: …`）                                                          | 无法在保持列坐标精度的前提下原样注入该定义的源码——该帧全量解析（`uninjectable`）                                           |
| 前缀与末尾的 HAST 布局超出了分隔符对齐模型的表达范围                                                                  | 防御性安全兜底；仲裁器确保模型覆盖的集合名副其实                                                                           |
| 插件数组、处理器或 `documentId` 引用发生了改变                                                                        | 引擎底层的依赖项发生变动——这比块级缓存清空的触发范围更广                                                                   |

服务端渲染（SSR）始终走全量解析路径（每次请求的上下文状态均从零开始），因此该优化开关不会改变服务端输出。

<span id="measured-effect"></span>

### 实际性能度量收益

2026 年 7 月的 L4 实验按帧统计了冻结前缀占全文的比例。`llm-typical` 系列样本的平均值为 73%–87%，`cjk-mixed` 样本为 64%。

在 [React 适配器 1.x 开发构建的基准测试](benchmark.md)中，增量解析使扫描、解析与转换的总耗时在独立渲染时降低 83%–94%（带脚注的样本降低 84%），在一条分段渲染的短消息中降低 26%。同时开启两项优化后，16× 样本的 React 提交耗时中位数由 32.4 毫秒降至 7.5 毫秒。较新的 React 和 Vue 数据见[块复用与增量解析](verification.md#block-reuse)。

<span id="footguns"></span>

### 避坑指南

- **冻结边界推进在设计上滞后一帧。** 拼接边界取值为 `min(current, previous frame's)`——上一帧边界才是等价性性质对上一帧语法树能够确实担保的稳定范围。不要移除该 `min` 判定：上一帧中原本按纯文本渲染的未匹配引用，不能在其定义刚刚到达的瞬间就被错误冻结。
- **在 L4 规则下，未解析的孤立引用会限制边界。** 任何未找到已稳定定义的 `[text]` 或 `[^note]` 会把边界卡在它之前——在它稳定之前，其后方所有内容在每一帧均需重新解析。在跨 chunk 模式下，指向外部其他 chunk 的引用会持续保持在末尾未冻结区（因为其定义不会出现在当前 chunk 自身文本中）。默认的乐观规则消除了这项开销：对开头带 `[1]` 且没有定义的 5/20/80 KB 回答逐块追加，最后一帧耗时在生产构建上由 4.5/18/74 ms 降至 1 ms 以下（Node 26，2026-11；`scripts/review/optimistic-reference-evidence.mjs`）。
- **在末尾写出的定义开销很小，出现和消失的那一帧除外。** 在乐观规则下，逐字写出的定义每一帧都会改变其 URL；引擎只重新渲染引用它的冻结块。对参考列表在末尾流式写出的 20/80 KB 回答，这类帧由 22/78 ms（全量解析）降至 3.3/7.0 ms；回答中另含表格内的 `<br>`、行内 HTML 或脚注时（引用修复会核对这些块，而不是改走全量解析）也只需 3.0–3.6 / 7.1–8.5 ms（Node 26，2026-11；`scripts/review/reference-url-experiment.mjs`）。定义首次成立的那一帧，以及在定义同一行逐字写出标题的各帧（闭合引号出现前该定义不成立），仍是全量解析，与 L4 相同。跨 chunk 模式下，兄弟 chunk 新增或移除了本 chunk 引用的标签时，幻影定义随之改变，该帧是全量解析，而 L4 在这些帧只重新解析末尾。本 chunk 末尾处于未闭合的围栏代码块或 `$$` 块时，后缀前面带有闭合符；闭合符随每行结束而变化，但只影响末尾，不参与比较。
- 每次更新都要重新解析末尾。没有空行时，可能需要重新解析整条消息。
- **超长 GFM 表格的解析开销呈二次方增长，而流式表格是单个块。** 上游的表格分词器（`micromark-extension-gfm-table` 2.1.1，由 `remark-gfm` 引入）每处理一行都会重建事件列表，因此解析时间随行数的平方增长。在本仓库中仅用 `remark-parse` + `remark-gfm` 实测（Node 24，不涉及任何 ai-markdown 代码）：500 行 69 ms，1000 行 151 ms，2000 行 533 ms，4000 行 2.1 s。冻结边界无法切开表格，因此表格仍在流式输出时，每追加一行都会重新解析整张表格。实际感受到的开销取决于行数、追加节奏和设备：在 500 行时，桌面 CPU 上每流入一行就要重新解析约 70 ms。如果模型可能输出长表格，请把它们拆分到不同的消息或文档中（`<AIMarkdownDocuments>` 的各个 chunk 只解析自己的表格），或在应用侧分页。引擎不会绕过这一上游行为。

<span id="reference-stability-across-props"></span>

## props 层面的引用稳定性规范

React 先按下表处理 props，再检查缓存依赖。新对象与原对象内容相同时，可以复用原来的引用。

| prop 名称              | 稳定性防火墙策略                      | 最佳实践建议                                    |
| :--------------------- | :------------------------------------ | :---------------------------------------------- |
| `content`              | 不在表中——字符串按值比对              | 普通字符串，无需特殊稳定化                      |
| `customComponents`     | `DEEP_EQUAL`                          | 复用组件，保持映射表稳定                        |
| `contentPreprocessors` | `WARN_ONLY`——函数数组无法进行深度比对 | 声明在模块顶层作用域或提供完备依赖项缓存        |
| `urlTransform`         | `WARN_ONLY`——函数无法进行深度比对     | 声明在模块顶层作用域或提供完备依赖项缓存        |
| `sanitizeSchema`       | `DEEP_EQUAL` 兜底保护                 | **建议**声明在模块顶层作用域                    |
| `enginePlugins`        | `DEEP_EQUAL`（数组元素为模块单例）    | 声明在模块顶层作用域                            |
| `metadata`             | `PASS_THROUGH`——刻意豁免检查          | 完全不影响块级缓存（位于独立隔离的 Context 中） |

（这些策略来自 React 适配器的 `useStableRecord` 表——它是唯一的稳定化边界；封装层如何复用它，参见[通过子包扩展](extending-via-subpackage.md)。）

<span id="the-function-valued-exception-urltransform-contentpreprocessors"></span>

### 函数值例外规范（`urlTransform`、`contentPreprocessors`）

React 原样传递 `WARN_ONLY` 的值。新的 `urlTransform` 函数会使所有块的渲染缓存失效。新的 `contentPreprocessors` 数组会让预处理器重新执行，结果相同时仍可复用后续缓存。示例见[保持选项稳定](rendering-and-performance.md#keep-options-stable)。

在开发构建中，若检测到 `WARN_ONLY` prop 频繁发生 3 次以上的引用切换，控制台会输出带有频次限制的 `console.warn` 告警（`DEEP_EQUAL` prop 发生 3 次以上深度相等的引用*恢复*时同样会告警——这说明调用方在行内创建对象，每一帧都要为此付出一次比对）。生产构建中该告警逻辑会被作为无用代码彻底剥除。

<span id="the-usestablevalue-hook"></span>

## `useStableValue` 辅助 Hook

```ts
function useStableValue<T>(value: T): T;
```

通过与上一帧渲染的值进行深度内容比对（基于 lodash `isEqual`），返回 `value` 的一个引用保持稳定的版本。若内容相等则复用旧引用；仅在内容确实改变时才更新引用。

当无法在父组件层面上缓存复杂对象 prop、又希望阻断下游不必要的重复渲染时，可以使用该 Hook：

```tsx
import AIMarkdown, { useStableValue } from '@ai-markdown/react';

function MyChat({ content, rawMeta }: { content: string; rawMeta: { id: string } }) {
  const stableMeta = useStableValue(rawMeta);
  return <AIMarkdown content={content} metadata={stableMeta} />;
}
```

开销说明：每次渲染均会执行一次 `isEqual`。对小型对象开销极低；对超大状态树开销较大。切勿盲目滥用——若上游引用本身已经保持稳定，直接使用即可。

<span id="profiling"></span>

## 性能分析与性能度量

在对页面进行性能分析时，请区分以下几个阶段；它们的开销取决于哪些路径符合条件：

1. 语法解析与树转换——全量解析回退时针对全文本，增量拼接命中时仅针对未冻结的活跃尾部。
2. 遍历 mdast/hast 构建块规划——开销与块的数量成正比。
3. 缓存未命中的块转换为 React 元素，随后触发 React 更新与浏览器布局。很小的源码增量也可能改变一个很大的块或引用上下文。

这是全量解析基准模型，而非当前的全部开销模型。增量解析能将（1）压缩至活跃尾部，保留前缀规划能减少（2）中的重复工作。顶层遍历、预处理、注册表通知、React 框架层开销以及浏览器布局依然存在。若文档中存在一个持续增长的单一超大段落，大部分文本仍会停留在活跃尾部中。

若性能分析显示 `<AIMarkdown>` 成为耗时瓶颈：

1. 首先排查 `customComponents`、`urlTransform`、`sanitizeSchema`、`enginePlugins`、`contentPreprocessors` 是否均已声明在模块顶层或保持引用稳定。行内匿名对象/函数是性能退化最常见的原因。
2. 在保持块级缓存开启的前提下，优先对比关闭 `incrementalParse={false}` 时的表现。仅将 `blockMemo={false}` 作为独立的诊断手段：因为关闭它会连带关闭增量解析与协调机制，同时改变了多个变量。
3. 使用 React DevTools Profiler 进行录制——若组件树中绝大多数块显示为“Did not render（未重新渲染）”，说明缓存机制运作良好。

<span id="built-in-stage-timing-dev-builds-only"></span>

### 内置阶段耗时度量（仅限开发构建）

React 开发构建开启 `blockMemo` 且浏览器支持 User Timing 时，每个实际执行的阶段都会留下 [`performance.measure`](https://developer.mozilla.org/docs/Web/API/Performance/measure) 记录。生产构建不记录。

| 指标名称                      | 覆盖的工作                                                   |
| ----------------------------- | ------------------------------------------------------------ |
| `ai-markdown:stage:scan`      | 增量解析边界探测，仅当 `incrementalParse` 经由引擎处理时出现 |
| `ai-markdown:stage:parse`     | `unified.parse`：整篇文档；本帧增量拼接成功时仅解析末尾      |
| `ai-markdown:stage:transform` | remark/rehype 转换器运行，同样区分整篇和末尾                 |
| `ai-markdown:stage:build`     | 构建块规划                                                   |
| `ai-markdown:stage:render`    | 逐块渲染并查询缓存                                           |

在 DevTools 的 Performance 面板查看 User Timing，或用 `PerformanceObserver` 筛选名称以 `ai-markdown:stage:` 开头的 `measure` 记录。`render` 只计块转换和缓存查询，React 提交、布局和绘制需另外查看。

引擎会保留这些记录，可在控制台用 `performance.getEntriesByType('measure')` 读取。Storybook 的性能面板直接订阅各阶段的计时，重置时会清空记录。

<span id="validating-output-equivalence"></span>

### 验证输出的严格等价性

`byteEquivalence.test.tsx` 逐字节比较部分 React 用例独立渲染的 HTML。切换 `blockMemo` 的测试覆盖基础和默认两种插件配置。连续更新和共享引用的验证见[输出一致性](verification.md#output-consistency)。

<span id="the-streaming-flag"></span>

## `streaming` 状态标记

```tsx
<AIMarkdown content={chunk} streaming={!done} />
```

`streaming` 是一个纯布尔值，通过 `useAIMarkdownState()` 细粒度 Hook 对外暴露。React 适配器利用该标记来挂载光标插槽、暴露源码尾部标记信号、排版未写完的公式，并在启用[尾部修复](incomplete-markdown.md#images)时为未完成的图片显示“Generating…”状态；自定义组件同样可以读取该状态。Mantine 利用它来调度代码块高亮展示节奏并控制图表渲染与语言自动检测。解析器的性能优化关卡则是完全独立的系统。

自 v2 版本拆分 Context 以来，`streaming` 的状态翻转**仅会唤醒 `useAIMarkdownState()` 的订阅者**——读取其他细粒度 Hook（`useAIMarkdownTheme()`、`useAIMarkdownBehaviors()` 等）的组件在流式开始或结束时不会发生重渲染。聚合型的 `useAIMarkdown()` 由于同时订阅了全部五个 Context，在每次翻转时均会触发重渲染；请避免在细粒度的逐块组件中调用它。

<span id="common-uses"></span>

### 常见应用场景

```tsx
import { useAIMarkdownState } from '@ai-markdown/react';

function CodeWithCopy({ children, onCopy }: { children?: React.ReactNode; onCopy: () => void }) {
  const { streaming } = useAIMarkdownState();
  return (
    <div>
      {!streaming && (
        <button type="button" onClick={onCopy}>
          Copy
        </button>
      )}
      <pre>{children}</pre>
    </div>
  );
}
```

- **在流式输出期间隐藏交互控件**——如复制按钮、编辑按钮、展开折叠按钮。流式输出途中的半截代码通常不具备可操作性。
- **展示打字机流式光标**——在部分到达的内容末尾展示光标。导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css` 即可显示闪烁圆点和停顿时的旋转圆环。光标在 `streaming === false` 时自动卸载。
- **流式期间节流高开销渲染、暂缓报错**——例如 Mantine 的 Mermaid 代码块在源码持续追加时最多每隔 `codeBlock.mermaidIntervalMs` 渲染一次；首次渲染成功前显示源码；被截断的源码解析失败时保留上一张成功的图；流式结束后再做一次最终渲染，只有这次失败才显示解析错误。
- **推迟高开销副作用**——产生外部副作用的组件（如埋点上报、路由预加载）可在文本频繁变动时先行跳过。

<span id="what-streaming-does-not-do"></span>

### `streaming` 明确不负责的事情

`streaming` 不改变 Markdown 语法、插件和清洗规则。块复用和增量解析由各自的选项控制。光标、公式预览、[未完成图片](incomplete-markdown.md#images)的占位和 Mantine 的代码展示会随流式状态变化。

<span id="mantine-code-display-cadence"></span>

## Mantine 代码块的高亮展示节奏

常规的流式代码块会通过 `codeBlock.highlightIntervalMs`（默认 50 ms）对追加内容的高亮更新进行节流合并。首帧到达、静态固定文本、流结束、整段替换以及语言变更均会立刻绕过等待瞬时呈现。进行中的定时器不会因后续持续追加而被无限后推，因此持续的数据输入依然能稳定推进呈现。将该间隔设置为 0 可在每次更新时立即高亮；非有限值或负值会回退至默认值。Mermaid 代码块使用单独且更长的间隔 `codeBlock.mermaidIntervalMs`（默认 300 毫秒），因为每次尝试都是一次同步的图表布局；流结束后，除非屏幕上的图正是由最终源码画出的，否则会用最终源码再渲染一次。主线程繁忙或标签页处于后台时定时器触发可能会有所延迟，因此该间隔属于调度目标，而非绝对的物理硬延迟承诺。

复制代码控件读取的是最新的未经格式化的原始源码，独立于屏幕上展示的高亮快照。每个代码块仅保留其最新的一次高亮结果，按代码文本、语言、配色方案以及高亮器函数引用进行缓存；外层适配器 Provider 的重渲染因此不会触发重复的高亮计算。适配器或主题变动依然会导致该缓存失效。Mermaid 图表则保持其专有的串行渲染队列。

包含引用的保留前缀块可以复用其块规划。当包含引用时，末尾规划会使用全文档级的引用上下文，确保全局编号与引用序号准确无误。原始 HTML 与定义依然采用保守的全量规划。这有效减少了逐块规划的重复开销。引用上下文取自规划器跨帧保留的逐节点列表，每帧只遍历新出现的顶层节点；顶层数组遍历依然存在。

<span id="separate-performance-from-delivery-semantics"></span>

## 理清性能优化与数据投递语义的界限

请始终将完整累积的源文本作为 `content` 传入。若网络端依次接收到三段切片 `"Hel"`、`"lo"` 和 `" world"`，渲染器应当依次接收到 `"Hel"`、`"Hello"` 和 `"Hello world"`。如果每次仅传入最新的一小段增量切片，这在语义上属于整体替换，而非末尾追加流。同理，动态变动的 React key 会导致组件实例彻底卸载并清空全部缓存，即便传入的文本是严格追加的也无济于事。

当数据更新频率超过有效的绘制节奏时，在应用层进行批量节流合并是一种合理的优化策略。它以实时性换取更少的更新次数；块级缓存并不能替代这一上游考量。建议同时度量端到端延迟与流水线耗时，并在网络传输结束时立刻投递最终的完整累积内容。面对持续活跃的数据流，切勿使用无边界的防抖。

平滑流式呈现有意在网络数据到达之间插入额外的视觉渲染步骤。其前缀通常符合增量解析条件，但依然需要具备安全的冻结边界。超长的未闭合代码块、较早出现的未解析引用（L4 规则下）、正在写出的定义、或改写文本的预处理器可能会使渲染帧持续走全量路径。“纯末尾追加”仅是第一道关卡，并不保证整帧渲染必定在常数时间内完成。

<span id="context-and-cache-boundaries"></span>

## Context 与缓存的作用域边界

单独更换 `metadata` 不会重新解析 Markdown。React 中读取它的组件会更新。Vue 插槽读取它时，使用该插槽的块也会重新渲染。

请使用 `useStableRecord` 理解这些策略规范，而非试图用它掩盖真实的业务状态变动。`DEEP_EQUAL` 仅在内容确实深度相等时复用先前的引用；它无法挽救每次重新创建的组件函数。`WARN_ONLY` 仅用于诊断引用的频繁切换，不会修改引用。`PASS_THROUGH` 则让不透明的元数据直接透传。请确保自定义渲染器内部的高开销计算均按其实际输入做了记忆化，并让组件的 Context 订阅范围尽可能保持最小化。

<span id="a-repeatable-investigation"></span>

## 性能排查步骤

1. 完整记录各依赖包版本以及累积文本切片的精确序列。保留替换与结束事件。
2. 在组件与配置引用均保持稳定的基准下，度量默认的单文档渲染耗时。
3. 仅关闭 `incrementalParse`，在保留块级缓存与协调机制的前提下，单独观测增量解析带来的收益。
4. 针对单文档独立输出，单独对比 `blockMemo={false}`。切勿将该对比误当成跨 chunk 协调模式下的通用性能开关。
5. 利用内置的阶段耗时度量工具分析解析/转换/规划/JSX 转换各阶段的耗时分布，随后在真实的生产构建中审查浏览器布局与交互响应表现。
6. 使用完全相同的帧序列复测渲染结果的正确性。以丢失内容为代价换取的渲染提速属于严重的缺陷故障。

[历史基准测试速查表](benchmark.md) 记录的是特定开发构建下的对比实验。[浏览器测试工具](../../../../benchmarks/README.md) 测量的是生产构建产物，且包含明确的节流节奏与测量约束。两者均不代表通用的绝对帧率保证，也不证明所有开销均严格与最新到达的单个 Token 成正比。
