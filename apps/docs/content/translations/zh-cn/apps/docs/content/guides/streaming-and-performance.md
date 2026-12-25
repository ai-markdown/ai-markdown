# React 流式输出与性能优化

React 与 Vue 默认都开启 `blockMemo`。两者按同一套规则判断哪些块可以复用。下文的 Hook 与性能分析示例适用于 React。参见 [Vue 指南](../reference/vue.md#component-props) 与 [安装配置](getting-started.md)。

流式输出的本质是在数据持续到达的过程中，高频重复渲染不断增长的 Markdown 文档。engine 提供了感知末尾追加的预处理与经过验证的增量解析机制；React 适配器则调用共享 core 的块规划器并缓存已渲染的 React 节点。

<span id="find-the-expensive-stage"></span>

## 找出最耗时的阶段

先录制一次较慢的更新，再从符合的一行开始：

| 看到的现象                            | 可能的原因                       | 查看                                                       |
| ------------------------------------- | -------------------------------- | ---------------------------------------------------------- |
| 每次更新都会重新渲染已完成的段落      | 某个 prop 每次渲染都是新的引用   | [引用稳定性](#reference-stability-across-props)            |
| `parse` 和 `transform` 随整条消息变长 | 更新不是纯追加，或者没有安全边界 | [自动回退](#automatic-fallback-when-the-flag-does-nothing) |
| 只有长表格或没有空行的长段落变慢      | 同一个块在变长，每次都要重新解析 | [单个超大块](#building-a-giant-single-block-document)      |
| Markdown 各阶段都很短，页面仍然卡顿   | 代码高亮、图表、自定义组件或布局 | [测量整个页面](rendering-and-performance.md)               |
| 只有 Mantine 代码块滞后               | 显示间隔或高亮器                 | [Mantine 代码展示节奏](#mantine-code-display-cadence)      |

[阶段耗时](#built-in-stage-timing-dev-builds-only)说明了怎样查看 `parse`、`transform` 等阶段。有三个 prop 容易混淆：`streaming` 表示回答还在生成，`incrementalParse` 复用已解析的文本，`blockMemo` 复用已渲染的块。后两项默认开启，与是否打开 `streaming` 无关。

<span id="the-streaming-flag"></span>

## `streaming` 状态标记

```tsx
<AIMarkdown content={chunk} streaming={!done} />
```

`streaming` 是一个纯布尔值，通过 `useAIMarkdownState()` 细粒度 Hook 对外暴露。React 适配器利用该标记来挂载光标插槽、暴露源码尾部标记信号、排版未写完的公式，并在启用[尾部修复](content-preprocessors.md#streaming-images)时为未完成的图片显示“Generating…”状态；自定义组件同样可以读取该状态。Mantine 利用它来调度代码块高亮展示节奏并控制图表渲染与语言自动检测。解析器的性能优化关卡则是完全独立的系统。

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

它**不会切换**底层语法解析流水线。输出上唯一的区别是预览：该标记为 true 时，未写完的公式会先行排版；启用[尾部修复](content-preprocessors.md#streaming-images)时，未完成的图片会显示占位。相同的 remark/rehype 插件链依然运行，安全清洗规则完全一致。无论是否 `streaming === true`，块级缓存均处于激活状态。它不会切换为不同的 Markdown 语法集。受生命周期驱动的 UI（包括光标呈现以及 Mantine 代码块调度）在该标记变动时会相应更新。

---

<span id="block-level-memoization"></span>

## 块级缓存（Block-level memoization）

当 `blockMemo` 为 `true`（默认值）时，渲染流水线执行以下步骤：

1. 在单次遍历中将 Markdown 源码统一解析为 **mdast**（Markdown 抽象语法树）与 **hast**（HTML 抽象语法树）。
2. 将 hast 拆分为逐块渲染单元——每个顶层子元素与 mdast 块级节点（段落、标题、代码块、列表、表格等）一一对应，外加可选的合成脚注区域。
3. 记忆化缓存每个块对应的 React 子树，缓存 key 由以下维度组合而成：
   - `raw`（该块对应的源码文本）
   - `occurrence` 出现序号（针对文本完全相同的块——例如多个连续的 `---` 分割线）
   - `ctx` 上下文特征摘要（针对依赖跨块语法的块，如脚注引用与链接定义）
   - `startOffset` 与 `startLine`（源码起始偏移量与行号，防止处于不同位置的相同内容发生错误缓存）

缓存命中时会直接返回已存在的 `ReactNode`，完全跳过从 hast 到 JSX 的转换计算。未变动元素的引用一致性大幅减轻了 React 的 DOM Reconciliation 比对工作，而子组件依然可以通过本地 state、订阅的 Context 或外部 Store 正常更新。独立渲染时，输出应与关闭该优化的路径等价。在 `AIMarkdownDocuments` 内，跨 chunk 解析要求 `blockMemo` 保持开启；关闭它会让该 chunk 按独立文档渲染。

<span id="what-invalidates-a-block"></span>

### 导致块级缓存失效的因素

| 变更类型                                                   | 影响范围                                              |
| :--------------------------------------------------------- | :---------------------------------------------------- |
| 该块的原始文本发生变动                                     | 仅该块自身失效                                        |
| 该块的位置发生变动（由于前文插入内容导致行号或偏移量位移） | 所有产生位移的后续块（位置信息属于缓存 key 的一部分） |
| `customComponents` 引用发生变动                            | 整篇文档的所有块                                      |
| `urlTransform` 引用发生变动                                | 整篇文档的所有块                                      |
| `sanitizeSchema` 发生深层内容变动                          | 整篇文档的所有块                                      |
| 文档内任何位置新增或删除了脚注/链接/图片定义或引用         | 包含引用/定义的所有块（通过 `ctx` 特征摘要感知）      |
| 普通正文段落块（不含任何引用/定义）                        | 完全不受文档其他位置引用/定义变动的影响               |

最后一项是最核心的性能收益：在一篇末尾带有脚注的长对话中，正文输入**不会**导致末尾脚注块的缓存失效；而在末尾追加新脚注也**不会**导致前文未引用该脚注的纯文本段落缓存失效。

<span id="disabling-block-memoization"></span>

### 关闭块级缓存

显式传入 `blockMemo={false}` 即可关闭：

```tsx
<AIMarkdown content={c} blockMemo={false} />
```

在单文档独立使用场景下，其输出在**结构上完全不变**。但性能会大幅退化为每一帧均全量重跑整条流水线。关闭该特性的适用场景：

- 调试排查——若怀疑自定义组件与块规划抽象层存在罕见冲突，可关闭此项进行验证。
- 不希望在内存中使用基于 `useRef` 缓存的特殊运行环境。
- 对比评估性能开销基准。

关闭后不要只对比耗时。独立使用时，最终 HTML 应该相同，但每次更新都会渲染所有块中的自定义组件。在[下文的对比](#compare-stable-and-inline-component-maps)中，每次追加会渲染 100 次 `Link`，而开启时是 0 次。在 `AIMarkdownDocuments` 中，指向其他段落的引用也不再解析。诊断结束后，请把 `blockMemo` 改回 `true`，再检查一次这些引用。

在生产环境中处理流式输出时：**请保持默认开启**。

> ⚠️ **跨 chunk 协调必须保持 `blockMemo` 为 `true`。** 当该标记为 `false` 时，渲染器会走旧版路径，该路径**根本没有挂载 `Registry` 跨 chunk 注册表**。把 `<AIMarkdown>` 包在 `<AIMarkdownDocuments>` 内却保持 `blockMemo={false}` 会导致特性静默失效——跨 chunk 引用会按独立文档语义保持未解析，且不会生成整篇文档的汇总页脚。若需要跨 chunk 协调，请保持块级缓存处于开启状态（默认开启）。

---

<span id="incremental-parse-prefix-freeze"></span>

## 增量解析（前缀冻结机制 Prefix-freeze）

> `incrementalParse` prop（v1.x：`config.incrementalParseEnabled`）自 v1.8.0 起默认为 `true`（在此之前为实验性可选特性）。该 prop 仅在 `blockMemo` 为 `true` 时生效。

块级缓存虽然消除了组件树重复转换的开销，但 `unified.parse` 在流式输出的每一帧中依然会对**整篇文档**执行全量解析——对于长文档，语法解析与树转换阶段将占据单 Token 耗时的绝大部分（参见下文性能分析）。增量解析正是针对这一瓶颈而设计的：当内容以末尾追加形式增长时（常规的流式形态），渲染器在经过严格安全性验证的边界处将文档的**稳定前缀冻结**，仅对新增的末尾部分进行局部解析，随后将上一帧保留的前缀语法树与新解析出的末尾语法树进行快速拼接。

```tsx
// 默认开启，仅在需要应急关闭时传入 `false`：
<AIMarkdown content={content} streaming={!done} incrementalParse={false} />
```

<span id="the-freeze-boundary"></span>

### 冻结安全边界的判定规则

安全边界通常取自围栏代码块外部的**最后一行已确认闭合的空行**（必须包含终止换行符——处于文本末尾未换行的半截空行可能仍会接收字符），同时会受到以下语法的防御性拦截阻断：

- **未闭合的原始 HTML 或未闭合的 `<!--` 注释**——未闭合的标签会导致 rehype-raw 将后续的所有兄弟元素错误地认作其子元素（即 v1.5.1 的“吞没”类问题），因此前缀文本的稳定并不代表前缀输出的稳定。
- **未闭合的 `$$` 块级数学公式**——remark-math 在遇到闭合定界符之前会持续吞没其间出现的所有空行。
- **列表 / 脚注定义 / 定义列表的延续上下文**——CommonMark 列表不会被单空行甚至双空行切断；后方缩进的代码或文本会追溯性扩展前序列表项。在开启 `definitionList` 插件时，`: description` 行还能够**跨越一个空行**将其上方的段落吸收为术语，因此单个空行候选点只有在下一行被确认无法构成 `: ` 语法时才会最终稳定。
- **引用**——micromark 解析器在语法解析阶段即完成引用关联：后方出现的 `[label]:`（或 `[^label]:`）定义会使前文原本被当作纯文本的 `[text]` 重新变为超链接。core 的流水线会话默认采用**乐观**处理：没有定义的引用（例如模型输出却从不定义的 `[1]` 引注）不会阻挡冻结边界。引擎在每次拼接后从解析得到的语法树读取文档实际生效的定义——每个标签首个定义的 URL 与标题，以及哪些脚注标签已有定义；冻结前缀中的引用是按上一帧的定义解析的，定义变化必须反映到它们身上。只有 URL 或标题变化时（例如参考列表正在流式写出），引擎只依据语法树重新渲染引用了变化标签的冻结块，其他块保持原样。每个重新渲染的块都要与它上一帧的渲染结果核对：除变化的引用外必须处处一致，脚注引用保留全文的编号。正是这一核对让原始 HTML 和脚注也能参与修补——两者都可能让块的输出依赖文档其余部分。有定义新出现或消失、被引用的块含定义或脚注定义，或者核对不通过时，该帧改走全量解析。引擎自身的默认值，以及适配器和会话上的 `incrementalParse: 'conservative'`，保留原有规则（L4）：前缀中出现的每一个类似引用的语法结构（链接、图片、脚注），必须在已稳定的定义（其后已跟随空行）中找到匹配归宿，边界停在第一个不满足的引用之前。标签比对采用 micromark 自身的 Unicode 大小写折叠规范；链接与脚注使用相互独立的命名空间。两种规则的输出完全一致。

语法树拼接流程使用相同的插件链处理末尾片段，并将末尾片段的坐标重新映射回整篇文档的全局坐标系。前缀中已存在的链接/图片定义会被注入到末尾片段前侧，以确保末尾片段中的引用能够正常解析，随后在最终输出中将这些辅助定义安全剔除。**脚注同样支持增量拼接**（v2）：脚注的编号、页脚的成员与顺序以及反向链接 ID 在 mdast-util-to-hast 内部属于全文档级全局状态，因此引擎会在末尾片段处理前，按文档顺序重放前缀中的脚注**事件序列**（按出现次数记录的定义与引用）——末尾片段的处理器由此精确还原全局状态并重新生成完整的全文档页脚，随后将页脚中的节点坐标重写回全局坐标系（注入定义对应的片段逐段映射，末尾自身的片段按常规偏移处理）。被安全清洗剔除的前缀节点（HTML 注释、`<?…?>`、`<script>`）由分隔符对齐模型处理，而不是回退。这里的契约不是假定出来的，而是由专门的证伪测试套件（`spliceEquivalence.test.ts`）强制保证：拼接后的 `{mdast, hast}` 与对同一内容做一次全量解析的结果**深度相等，位置信息也包括在内**。块级缓存的缓存 key 依赖节点位置，因此这两项优化能够配合使用：冻结块在下游继续命中缓存。

**跨 chunk 模式**（`<AIMarkdownDocuments>`）同样支持增量解析（v2）：每个 chunk 由注册表驱动生成的幻影定义后缀会被作为始终位于末尾的输入提供给引擎——追加关卡与边界扫描仅关注 chunk 自身的源码，因此幻影定义的动态波动（兄弟 chunk 流式输出时标签的动态到达与离开）仅会触发末尾的局部重新解析。在 L4 规则下，由幻影定义解析的引用不会被冻结到前缀中（其定义从未出现在当前 chunk 文本内，引用污染标记会将其始终保留在末尾），这从设计原理上保证了幻影后缀波动的安全性。在默认的乐观规则下这类引用可以被冻结，因此幻影定义与上一帧不同的帧改走全量解析。

<span id="automatic-fallback-when-the-flag-does-nothing"></span>

### 自动回退（开关不起作用的情形）

每一帧渲染均会重新校验关卡链；任何一项关卡未通过，该帧都会静默平滑回退为标准的全量解析——无论走哪条路径，最终输出完全等价：

| 触发条件                                                                                                              | 为什么必须回退                                                                                                                                             |
| :-------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 内容变动不属于纯末尾追加                                                                                              | 包括阶段 A 的预处理器在流式末尾改写了前文（例如截断未闭合的 `$$`，或启用的末尾修补预处理器闭合了 `**bold`——参见 [内容预处理器](content-preprocessors.md)） |
| 当前尚未形成安全冻结边界                                                                                              | 例如整篇文档是一个超大段落、从开头起就存在未闭合的围栏代码块或容器、或（仅 L4 规则）存在未配对的孤立引用导致前缀持续被污染                                 |
| 有定义新出现或消失、幻影定义变化，或引用了 URL/标题变化标签的块含定义、或单独渲染的结果与原渲染不一致（乐观引用规则） | 冻结前缀中的引用是按上一帧的定义解析的                                                                                                                     |
| 跨越前缀边界的容器内嵌套了定义（`> [a]: /url`、`> [^x]: …`）                                                          | 无法在保持列坐标精度的前提下原样注入该定义的源码——该帧全量解析（`uninjectable`）                                                                           |
| 前缀与末尾的 HAST 布局超出了分隔符对齐模型的表达范围                                                                  | 防御性安全兜底；仲裁器确保模型覆盖的集合名副其实                                                                                                           |
| 插件数组、处理器或 `documentId` 引用发生了改变                                                                        | 引擎底层的依赖项发生变动——这比块级缓存清空的触发范围更广                                                                                                   |

服务端渲染（SSR）始终走全量解析路径（每次请求的上下文状态均从零开始），因此该优化开关不会改变服务端输出。

<span id="measured-effect"></span>

### 实际性能度量收益

在 Storybook 基准测试载荷下，冻结边界能覆盖真实 LLM 流式内容的约 73%–87%，把解析与转换阶段的开销压缩到大致只剩末尾所占的份额。在真实浏览器中的实测结果（完整表格与方法见[基准测试](benchmark.md)）：**在 2026 年 7 月的历史测试中，流水线阶段耗时降低 83%–94%**——自 v2 起也包括带脚注的载荷（末尾带定义时为 84%，与普通载荷相同）——两项开关同时开启时，16× 载荷的 p50 提交耗时由 32.4 ms 降至 7.5 ms。跨 chunk 协调文档的降幅较小（1× 时为 26%——各 chunk 文档较短，且跨 chunk 引用按设计被固定在末尾），但随载荷增长的变化趋势相同。可以用 `IncrementalParseCompare` / `BoostCompare` / `CrossChunkIncrementalCompare` 这几个 story 测量你自己的载荷。

<span id="footguns"></span>

### 避坑指南

- **冻结边界推进在设计上滞后一帧。** 拼接边界取值为 `min(current, previous frame's)`——上一帧边界才是等价性性质对上一帧语法树能够确实担保的稳定范围。不要移除该 `min` 判定：上一帧中原本按纯文本渲染的未匹配引用，不能在其定义刚刚到达的瞬间就被错误冻结。
- **在 L4 规则下，未解析的孤立引用会限制边界。** 任何未找到已稳定定义的 `[text]` 或 `[^note]` 会把边界卡在它之前——在它稳定之前，其后方所有内容在每一帧均需重新解析。在跨 chunk 模式下，指向外部其他 chunk 的引用会持续保持在末尾未冻结区（因为其定义不会出现在当前 chunk 自身文本中）。默认的乐观规则消除了这项开销：对开头带 `[1]` 且没有定义的 5/20/80 KB 回答逐块追加，最后一帧耗时在生产构建上由 4.5/18/74 ms 降至 1 ms 以下（Node 26，2026-11；`scripts/review/optimistic-reference-evidence.mjs`）。
- **在末尾写出的定义开销很小，出现和消失的那一帧除外。** 在乐观规则下，逐字写出的定义每一帧都会改变其 URL；引擎只重新渲染引用它的冻结块。对参考列表在末尾流式写出的 20/80 KB 回答，这类帧由 22/78 ms（全量解析）降至 3.3/7.0 ms；回答中另含表格内的 `<br>`、行内 HTML 或脚注时（引用修复会核对这些块，而不是改走全量解析）也只需 3.0–3.6 / 7.1–8.5 ms（Node 26，2026-11；`scripts/review/reference-url-experiment.mjs`）。定义首次成立的那一帧，以及在定义同一行逐字写出标题的各帧（闭合引号出现前该定义不成立），仍是全量解析，与 L4 相同。跨 chunk 模式下，兄弟 chunk 新增或移除了本 chunk 引用的标签时，幻影定义随之改变，该帧是全量解析，而 L4 在这些帧只重新解析末尾。本 chunk 末尾处于未闭合的围栏代码块或 `$$` 块时，后缀前面带有闭合符；闭合符随每行结束而变化，但只影响末尾，不参与比较。
- 末尾局部解析的时间复杂度仍与末尾长度成正比；如果一份文档完全不产生空行，系统会自动安全降级为全量解析。
- **超长 GFM 表格的解析开销呈二次方增长，而流式表格是单个块。** 上游的表格分词器（`micromark-extension-gfm-table` 2.1.1，由 `remark-gfm` 引入）每处理一行都会重建事件列表，因此解析时间随行数的平方增长。在本仓库中仅用 `remark-parse` + `remark-gfm` 实测（Node 24，不涉及任何 ai-markdown 代码）：500 行 69 ms，1000 行 151 ms，2000 行 533 ms，4000 行 2.1 s。冻结边界无法切开表格，因此表格仍在流式输出时，每追加一行都会重新解析整张表格。实际感受到的开销取决于行数、追加节奏和设备：在 500 行时，桌面 CPU 上每流入一行就要重新解析约 70 ms。如果模型可能输出长表格，请把它们拆分到不同的消息或文档中（`<AIMarkdownDocuments>` 的各个 chunk 只解析自己的表格），或在应用侧分页。引擎不会绕过这一上游行为。

---

<span id="reference-stability-across-props"></span>

## props 层面的引用稳定性规范

块级缓存将若干关键 props 视为缓存的核心依赖项。任何一个依赖项发生全新引用变更，都会导致整篇文档的缓存被全量清空：

| prop 名称              | 稳定性防火墙策略                      | 最佳实践建议                                    |
| :--------------------- | :------------------------------------ | :---------------------------------------------- |
| `content`              | 不在表中——字符串按值比对              | 普通字符串，无需特殊稳定化                      |
| `customComponents`     | `DEEP_EQUAL` 兜底保护                 | 声明在模块顶层作用域或使用 `useMemo` 实现零开销 |
| `contentPreprocessors` | `WARN_ONLY`——函数数组无法进行深度比对 | 声明在模块顶层作用域或提供完备依赖项缓存        |
| `urlTransform`         | `WARN_ONLY`——函数无法进行深度比对     | 声明在模块顶层作用域或提供完备依赖项缓存        |
| `sanitizeSchema`       | `DEEP_EQUAL` 兜底保护                 | **建议**声明在模块顶层作用域                    |
| `enginePlugins`        | `DEEP_EQUAL`（数组元素为模块单例）    | 声明在模块顶层作用域                            |
| `metadata`             | `PASS_THROUGH`——刻意豁免检查          | 完全不影响块级缓存（位于独立隔离的 Context 中） |

（这些策略来自 React 适配器的 `useStableRecord` 表——它是唯一的稳定化边界；封装层如何复用它，参见[通过子包扩展](extending-via-subpackage.md)。）

<span id="the-function-valued-exception-urltransform-contentpreprocessors"></span>

### 函数值例外规范（`urlTransform`、`contentPreprocessors`）

标记为 `WARN_ONLY` 的 props **不存在自动深度比对的安全兜底**。由于闭包函数的内存引用无法通过深度比对判断等价性，在 JSX 中直接书写行内函数 `urlTransform={(url) => …}` 会导致父组件的每一次重渲染都彻底清空整个缓存——而且与做深度比对的 props 不同，这里无从挽回。

```tsx
// ⚠️ 实际上等于对整篇文档关闭了块级缓存。
function MyApp() {
  return <AIMarkdown content={c} urlTransform={(url) => (/^myapp:/.test(url) ? url : '')} />;
}

// ✅ 模块作用域：引用稳定，缓存保持有效。
const URL_TRANSFORM: UrlTransform = (url, key, node) =>
  key === 'href' && /^myapp:/i.test(url) ? url : defaultUrlTransform(url, key, node);
function MyApp() {
  return <AIMarkdown content={c} urlTransform={URL_TRANSFORM} />;
}
```

在开发构建中，若检测到 `WARN_ONLY` prop 频繁发生 3 次以上的引用切换，控制台会输出带有频次限制的 `console.warn` 告警（`DEEP_EQUAL` prop 发生 3 次以上深度相等的引用*恢复*时同样会告警——这说明调用方在行内创建对象，每一帧都要为此付出一次比对）。生产构建中该告警逻辑会被作为无用代码彻底剥除。

<span id="compare-stable-and-inline-component-maps"></span>

### 对比稳定和行内的组件映射

下面的组件渲染 100 个段落，每段有一个链接，并统计 `Link` 的渲染次数：

```tsx
import { useEffect, useState } from 'react';
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

let linkRenders = 0;

function Link({ href, children }: { href?: string; children?: React.ReactNode }) {
  linkRenders += 1;
  return <a href={href}>{children}</a>;
}

const STABLE: AIMarkdownCustomComponents = { a: Link };
const LONG_MESSAGE = Array.from({ length: 100 }, (_, i) => `Paragraph ${i} has a [link](/page/${i}).`).join('\n\n');

export function CompareComponentMaps({ inline }: { inline: boolean }) {
  const [content, setContent] = useState(LONG_MESSAGE);
  const components: AIMarkdownCustomComponents = inline ? { a: (props) => <Link {...props} /> } : STABLE;

  useEffect(() => {
    console.log(inline ? 'inline' : 'stable', linkRenders);
    linkRenders = 0;
  });

  return (
    <>
      <button type="button" onClick={() => setContent((text) => text + '\n\nOne more paragraph.')}>
        Append
      </button>
      <AIMarkdown content={content} streaming customComponents={components} />
    </>
  );
}
```

在严格模式之外，分别用 `inline={false}` 和 `inline` 渲染它，再点击几次 Append。两种写法的首次渲染都会输出 100，之后每次追加的结果如下：

| 组件映射              | 每次追加时 `Link` 的渲染次数 | 原有的链接元素 |
| --------------------- | ---------------------------- | -------------- |
| 模块作用域的 `STABLE` | 0                            | 保留           |
| 每次渲染时新建        | 100                          | 被替换         |

两种写法生成的 HTML 相同，只对比输出看不出多做的工作。行内组件每次都是新的组件类型，React 会重新挂载所有链接，其中的本地状态和焦点也会丢失。如果行内映射中使用的是模块作用域的 `Link`，例如 `{ a: Link }`，已完成的块仍会保留，但每次渲染要多做一次比较。

检查自己的页面时，可以用同样的方法统计最常用的自定义组件。修复前后还要对比最终的文字和链接。

---

<span id="the-usestablevalue-hook"></span>

## `useStableValue` 辅助 Hook

```ts
function useStableValue<T>(value: T): T;
```

通过与上一帧渲染的值进行深度内容比对（基于 lodash `isEqual`），返回 `value` 的一个引用保持稳定的版本。若内容相等则复用旧引用；仅在内容确实改变时才更新引用。

当无法在父组件层面上缓存复杂对象 prop、又希望阻断下游不必要的重复渲染时，可以使用该 Hook：

```tsx
import { useStableValue } from '@ai-markdown/react';

function MyChat({ rawMeta }: { rawMeta: ChatMeta }) {
  const stableMeta = useStableValue(rawMeta);
  // 只要 rawMeta 深度相等，stableMeta 在多次渲染间就保持同一引用。
  return <AIMarkdown content={c} metadata={stableMeta} />;
}
```

开销说明：每次渲染均会执行一次 `isEqual`。对小型对象开销极低；对超大状态树开销较大。切勿盲目滥用——若上游引用本身已经保持稳定，直接使用即可。

---

<span id="streaming-patterns"></span>

## 流式架构模式选型

<span id="approach-a--single-aimarkdown-with-growing-content"></span>
<span id="approach-b--chunked-with-aimarkdowndocuments"></span>
<span id="方案-a单实例-aimarkdown-承载递增内容"></span>
<span id="方案-b多-chunk-配合-aimarkdowndocuments"></span>

每条消息使用一个 `<AIMarkdown>`，传入不断增长的全文。这种方式只有一份缓存，不需要容器，通常也更快。完整组件见 [React 聊天示例](streaming-chat-example.md#approach-a-single-aimarkdown-with-growing-content)。

只有当各段可以独立解析，并且需要各自的元数据、控件或虚拟滚动时，才拆分消息。拆分后每段有自己的块级缓存，段与段之间的引用由 [`<AIMarkdownDocuments>`](documents-and-references.md) 协调。见[分段示例](streaming-chat-example.md#approach-b-chunked-rendering-with-aimarkdowndocuments)。

<span id="variant-streaming-cursor"></span>

### 衍生方案：流式打字机光标

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';

function StreamingMessage({ content, done }: { content: string; done: boolean }) {
  return <AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />;
}
```

`streamingCursor` 插槽允许在 `streaming === true` 期间在内容末尾渲染指定的光标组件，并在流式结束时安全卸载。内置的 `AIMarkdownStreamingCursor` 完全在 DOM 层把指示器定位在**最后一个已渲染字符**之后——Markdown 源码、解析流水线以及块级缓存均不受任何触碰，因此增量解析能够维持其末尾追加关卡，光标的闪烁不会导致任何块级缓存失效。

**完整文档：[流式光标](streaming-cursor.md)**——隐藏条件、自定义指示器契约、停顿时的行为、RTL/SSR/多 chunk 模式的细节、已知边界以及避坑指南。对*本*文档而言最重要的是性能契约：光标插槽组件基于引用进行比对（请像 `Typography` 一样在模块顶层作用域定义），且光标为解析/缓存流水线带来的额外计算开销为零。

> ⚠️ **严禁在 `content` 字符串末尾手动拼接光标字符**（如历史旧文档中曾提及的 `content + '▍'` 模式）。这会在每一帧中彻底破坏增量解析——`c1 + '▍'` 变成 `c1 + delta + '▍'` 永远不再构成严格的末尾追加，导致引擎每一帧均被迫回退为昂贵的全量解析——且该字符极易掉落进尚未闭合的数学公式或 mermaid 围栏内部，破坏它们的源码。

---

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

在开发环境下，块级缓存渲染路径在每次内容更新时均会针对流水线的各个阶段输出 [`performance.measure`](https://developer.mozilla.org/docs/Web/API/Performance/measure) 指标：

| 指标名称                      | 覆盖的工作                                                   |
| ----------------------------- | ------------------------------------------------------------ |
| `ai-markdown:stage:scan`      | 增量解析边界探测，仅当 `incrementalParse` 经由引擎处理时出现 |
| `ai-markdown:stage:parse`     | `unified.parse`：整篇文档；本帧增量拼接成功时仅解析末尾      |
| `ai-markdown:stage:transform` | remark/rehype 转换器运行，同样区分整篇和末尾                 |
| `ai-markdown:stage:build`     | 构建块规划                                                   |
| `ai-markdown:stage:render`    | 逐块渲染并查询缓存                                           |

这样无需猜测就能回答“哪个阶段吃掉了预算”——这些数字与上文的（1）/（2）/（3）划分一一对应。两种受支持的查看方式：

- **浏览器开发者工具 Performance 面板**：录制性能分析；指标会清晰展示在 User Timing 泳道中。无需任何额外代码配置——开发环境下始终输出，这是有意的取舍，代价是每个 Token 多几次 `performance.*` 调用。
- **通过代码创建 `PerformanceObserver` 监听**：过滤监听 `entryTypes: ['measure']`，并按 `ai-markdown:stage:` 前缀过滤（内置 Storybook 基准测试的“Pipeline stages”面板就是这样做的）。

需要注意的传递语义：每个度量条目在输出后会**立即从全局 User Timing 缓冲区中清理移除**，确保缓冲区体积不会因高频渲染而无限膨胀。已经注册的监听器依然能收到每一个条目（投递在条目创建时就已排队），但在控制台中执行 `performance.getEntriesByType('measure')`，以及事后才挂载的 `buffered: true` 监听器，都看不到任何记录——请在流式开始前先行挂载监听器。生产构建中完全不输出该度量，仅保留单次极轻量的布尔检查。

<span id="validating-output-equivalence"></span>

### 验证输出的严格等价性

若怀疑开启 `blockMemo` 导致渲染输出与未开启时产生差异，可运行代码库内置的 `byteEquivalence.test.tsx` 测试套件，该套件针对每一种插件排列组合严格断言生成的 HTML 逐字节一致。任何不一致均属于需要修复的 Bug。

---

<span id="footguns-1"></span>

## 避坑指南

<span id="per-render-closure-as-prop"></span>

### 在渲染函数内临时创建闭包并作为 prop 传递

前文已在 `urlTransform` 章节重点阐述。该反面模式对任何携带引用身份的 prop 均完全适用：

```tsx
import AIMarkdown, { type AIMarkdownCustomComponents, type AIMDContentPreprocessor } from '@ai-markdown/react';
import { highlight, pangu } from '@ai-markdown/react/plugins';

// ⚠️ 以下每一项在每次渲染时都是新的对象或函数。
function Bad({ content }: { content: string }) {
  return (
    <AIMarkdown
      content={content}
      customComponents={{
        a: ({ href, children }) => (
          <a href={href} className="link">
            {children}
          </a>
        ),
      }}
      contentPreprocessors={[(c) => c.trim()]}
      enginePlugins={[highlight, pangu]}
    />
  );
}

// ✅ 提升：在模块作用域只定义一次。
const Link = ({ href, children }: { href?: string; children?: React.ReactNode }) => (
  <a href={href} className="link">
    {children}
  </a>
);
const trim: AIMDContentPreprocessor = (c) => c.trim();

const COMPONENTS: AIMarkdownCustomComponents = { a: Link };
const PREPROCESSORS: AIMDContentPreprocessor[] = [trim];
const PLUGINS = [highlight, pangu];

function Good({ content }: { content: string }) {
  return (
    <AIMarkdown
      content={content}
      customComponents={COMPONENTS}
      contentPreprocessors={PREPROCESSORS}
      enginePlugins={PLUGINS}
    />
  );
}
```

虽然 `useStableValue` 深度比对能为 `customComponents` 等 props 提供兜底保护——但深度比对本身同样消耗时间，且 `urlTransform` 完全不具备此类兜底。

<span id="disabling-block-memo-as-a-perf-fix"></span>

### 误以为关闭 block-memo 能“修复性能”

当页面卡顿时，部分开发者的直觉反应是关闭 block-memo 试试看。事实证明：

- 对于流式输出内容，关闭它只会让渲染**变得更慢**，不会变快。
- 真正的性能元凶通常是某个不稳定的 prop 引用（见上文）。
- 仅在排查正确性问题时才关闭 `blockMemo`。

<span id="building-a-giant-single-block-document"></span>

### 构造没有空行的单块长篇文档

块级缓存的收益来自于将整篇文档细分为若干个细小局部的独立缓存。如果文本是一篇完全没有空行的巨型单一长段落（在 CommonMark 规范中仅算作单个块），系统将无从进行分块，记忆化机制将无法发挥作用。尽管真实大模型输出几乎必定包含多段落结构，但在病态输入下，单帧开销将完全被解析阶段主导。

<span id="mistaking-streaming-for-an-in-progress-signal-that-pauses-rendering"></span>

### 误将 `streaming` 当作推迟渲染的暂停信号

`streaming === true` 并不会推迟或暂停渲染。内容在到达时会立刻呈现。该标记仅用于同步生命周期状态并控制关联的辅助 UI。若需要缓冲批量投递，请在上游使用带有最大等待阈值的批量刷新队列，并在流结束时立即排空；切勿在持续输入下使用无上限的防抖（Debounce），那会导致渲染被无限期推迟。如需视觉层面的平滑匀速打字机呈现，请使用 [平滑流式输出](smooth-streaming.md)，它将数据源完成与视觉呈现完成清晰解耦。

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

<span id="a-repeatable-investigation"></span>

## 性能排查步骤

1. 完整记录各依赖包版本以及累积文本切片的精确序列。保留替换与结束事件。
2. 在组件与配置引用均保持稳定的基准下，度量默认的单文档渲染耗时。
3. 仅关闭 `incrementalParse`，在保留块级缓存与协调机制的前提下，单独观测增量解析带来的收益。
4. 针对单文档独立输出，单独对比 `blockMemo={false}`。切勿将该对比误当成跨 chunk 协调模式下的通用性能开关。
5. 利用内置的阶段耗时度量工具分析解析/转换/规划/JSX 转换各阶段的耗时分布，随后在真实的生产构建中审查浏览器布局与交互响应表现。
6. 使用完全相同的帧序列复测渲染结果的正确性。以丢失内容为代价换取的渲染提速属于严重的缺陷故障。

[历史基准测试速查表](benchmark.md) 记录的是特定开发构建下的对比实验。[浏览器测试工具](../../../../benchmarks/README.md) 测量的是生产构建产物，且包含明确的节流节奏与测量约束。两者均不代表通用的绝对帧率保证，也不证明所有开销均严格与最新到达的单个 Token 成正比。

<span id="context-and-cache-boundaries"></span>

## Context 与缓存的作用域边界

全新的元数据引用仅会唤醒元数据使用方，不会导致解析与块级缓存失效。全新的 `urlTransform` 函数引用会导致整篇文档的渲染缓存失效，即便函数体看似完全一样。全新的预处理器数组引用会触发预处理链重跑，但若最终产出的原始字符串值未变，下游的记忆化缓存依然能安全存留。更换插槽组件类型可能导致整棵子树重新挂载，而非仅是单个块级缓存失效。

请使用 `useStableRecord` 理解这些策略规范，而非试图用它掩盖真实的业务状态变动。`DEEP_EQUAL` 仅在内容确实深度相等时复用先前的引用；它无法挽救每次重新创建的组件函数。`WARN_ONLY` 仅用于诊断引用的频繁切换，不会修改引用。`PASS_THROUGH` 则让不透明的元数据直接透传。请确保自定义渲染器内部的高开销计算均按其实际输入做了记忆化，并让组件的 Context 订阅范围尽可能保持最小化。
