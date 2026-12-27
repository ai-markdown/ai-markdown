# core 与 engine 公开 API 接口契约

本页写给框架适配器的作者，说明每个会话、语法树和注册表归谁所有，以及何时可以读取、发布和释放。应用通常直接使用 React 或 Vue 包，不需要这些接口。

想先看可运行的例子，请从[开发框架适配器](../building-an-adapter.md)开始。函数签名与安装说明见 [core](../../../../../packages/core/README.md) 和 [engine](../../../../../packages/engine/README.md) 参考。本文记录的公开 API 从 3.0.0 起遵循语义化版本，含有不兼容变更的次版本见[稳定性策略](../api-conventions.md#stability-policy)。

<span id="layers-and-consumers"></span>

## 架构分层与使用方

engine 提供语法、树转换、增量算法、引用注册表和流式控制器。core 提供可复用的会话、块规划、贡献的准备与发布、汇总脚注，以及轮流显示的协调。React 和 Vue 适配器显式依赖 core 与 engine，UI 集成则依赖对应的框架适配器。

core 不会重新导出 engine 的全部 API，也不接受 ReactNode、VNode、DOM 元素或框架生命周期。适配器负责把树转换为组件，并处理订阅与卸载时机、SSR 水合、插槽或 Context，以及光标测量。具体实现与用法见 [Vue 参考文档](../../reference/vue.md)。

<span id="one-frame-from-preparation-to-release"></span>

## 从准备一帧到释放

```text
准备    扫描自身标签 → 推导缺失目标与策略 → 解析 → 规划块
        可以重复执行。不触碰共享状态，因此被放弃的渲染无需清理。

提交    registerChunk → 订阅 → 提交贡献
        只处理宿主确实已挂载的帧。

通知    注册表版本变化 → 受影响的分块重新准备
        通知可能合并，应读取当前快照。

撤销    更新标签，并提交不含该定义的一帧
        引用改用文档中的下一个定义；没有时恢复为普通文本。

释放    取消订阅 → releaseSymbol → 微任务清理 → onEmpty
        在微任务之前用相同 ID 重新注册，会保留原来的位置。
```

| 对象                       | 归属         | 规则                                                           |
| -------------------------- | ------------ | -------------------------------------------------------------- |
| 解析会话、规划器与贡献会话 | 单个分块     | 不能在分块之间或服务端请求之间共享                             |
| 解析得到的树               | 解析会话     | 只读；修改前先克隆                                             |
| 注册表                     | 一份逻辑文档 | 通过 `Registry` 读取，通过成对的 `RegistryController` 方法写入 |
| 汇总脚注与脚注标记         | 调用方       | 每次调用都返回新的树                                           |
| 框架节点、订阅与 DOM 测量  | 适配器       | 不属于 core 和 engine                                          |

没有从包入口导出的内容都是实现细节，即使它出现在仓库源码或[内部架构](../architecture.md)指南中。例如，`RegistryInternal` 不属于公开契约。

<span id="core-factories-and-lifecycles"></span>

## core 工厂函数与生命周期

| 能力项                               | 输入与输出                                                      | 状态所有权与生命周期释放                                                                                 |
| :----------------------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `createPipelineSession`              | `PipelineFrameOptions → PipelineTrees`；同步解析                | 每个 chunk 持有一个会话；调用 reset 丢弃已保留的中间状态；丢弃宿主引用即可直接释放，无需定时器或全局注册 |
| `createBlockPlanner`                 | 完整 MDAST/HAST、预处理源文本、幻影提示 → 块规划                | 保留单个使用方的上一帧规划状态；替换规划器会重置其内部缓存；被保留的语法树绝不可被篡改                   |
| `derivePhantomTargets`               | 自身定义、注册表全局标签、源文本 → 缺失的目标集合               | 纯函数式准备逻辑；传入 previous 仅作为当前使用方的快照引用一致性提示                                     |
| `deriveCoordinationPolicy`           | 协调状态、注册状态、孤立引用保留策略 → 处理器/采集策略          | 既不执行全局注册，也不发布任何状态                                                                       |
| `buildContributionChain`             | 流水线配置与前缀 → 策略身份元组                                 | 覆盖解析策略配置；仅凭源文本相等无法断定贡献数据的有效性                                                 |
| `createContributionSession().commit` | 最终提交的树、标签、Symbol 凭据、写入能力、策略身份元组         | 仅在宿主组件提交（commit）挂载后调用；宿主负责生命周期的注册与释放                                       |
| `buildAggregateTree`                 | 注册表、前缀、孤立引用策略 → 页脚脚注 HAST 树或 null            | 仅为排在最后且符合条件的 chunk 渲染；切勿将结果写回共享的定义主体中                                      |
| `buildFootnoteMark`                  | 局部编号、可选注册表、分块标识及前缀 → `sup` 或 null            | 返回新的 HAST，按普通元素流程渲染标记。                                                                  |
| `resolveDocumentReference`           | 链接或图片占位符、定义及使用方策略 → 元素、字面文本、子内容或空 | 复用已渲染的链接子内容。返回元素的 URL 已完成转换。                                                      |
| `cloneHastForRender`                 | HAST 节点 → 结构性克隆副本                                      | 克隆节点、children、properties、data 以及 originalUrls；其余嵌套的插件自定义数据保持共享                 |
| `createSmoothCoordinator`            | 可选的 onEmpty 回调 → `SmoothCoordinator` 实例                  | register 与 release 必须成对调用；清理操作延迟到微任务中执行；done 完成状态在注册生命周期内具有粘性      |
| `deriveTailSignal`                   | MDAST 与预处理后的真实源文本长度 → 源码尾部状态事实             | 不读取物理 DOM；由具体的适配器自主决定测量与视觉呈现方式                                                 |

`@ai-markdown/core/components` 的 `cursorPlacement(character, wrapper, layout)` 只处理数值和方向。前两个参数是末字和容器相对视口的矩形，`layout` 提供 `offsetWidth`、`clientWidth` 和 `rtl`。它会换算等比缩放、限制水平偏移，返回局部坐标和尺寸 `{ x, y, width, height }`。字符高度无效时返回 `null`。

代码组件可从 `@ai-markdown/core/components` 导入 `resolveCodeBlockPolicy` 和 `resolveDiagramOptions`。先选最近的行为组，再解析各字段。图表被禁用时，跳过图表渲染器。启用时，将工厂选项、行为组和可选的默认引擎传给 `resolveDiagramOptions`，即可得到加载器、回退引擎、间隔、主题和外观。独立入口省略默认加载器，需显式提供引擎。

请把解析和准备阶段的结果视为借来的只读数据，即使底层 HAST 类型包含可变数组。修改树或属性之前先克隆。共享层不会深度冻结每个节点，也不保证每个对象都是新引用；适配器不能通过修改快照来传递状态。

增量路径失败时，会话会清空保留的解析状态，再用全量解析重试。全量流水线的大多数错误会同步抛出，包括应用插件或处理器抛出的错误。唯一的例外是原始 HTML 嵌套过深时报告的 `EngineRawHtmlDepthError`：会话把该帧渲染为转义后的纯文本，清空保留状态，并在下一帧尝试正常解析。普通的 `RangeError` 不会触发这一回退。`incrementalParse=false` 同样会清空保留状态，适合一次性的 SSR。服务端无需检测浏览器环境即可作出选择。

块的 key 对应逻辑位置，不保证缓存有效。URL 策略、注册表、组件或树的引用发生变化时，仍可能需要重新转换。部分扫描和规划的开销仍是 O(blocks) 或 O(document)，更新成本不保证只与新追加的字符数成正比。

<span id="definition-label-scanning"></span>

## 定义标签扫描

定义扫描器需要与渲染流水线使用相同的语法。React 和 Vue 调用 `createDefLabelScanner({ math, definitionList })`，传入当前的数学开关，以及是否启用定义列表插件。`math: true` 对应内置 `remark-math` 的 `singleDollarTextMath: false` 配置，既能识别显示公式后紧接的链接定义，也不会把公式内部形似定义的文本当成真实定义。

自定义适配器可以用 `collectDefLabels(source, { math, definitionList })` 执行相同语法的全量扫描。两个选项默认都是 `false`，即保留 CommonMark + GFM 语法。每个 chunk 应持有自己的扫描器；语法改变时需要新建扫描器。原有的 `createDefLabelScanner(parse)` 回调形式仍受支持，自定义解析函数需要与扫描器选择的语法一致。

<span id="engine-registry-readwrite-boundaries"></span>

## engine 注册表读写边界

`createRegistry()` 返回 `RegistryController`。它的读取面 `Registry` 提供版本号、只读索引快照、全局与按标签的订阅，以及引用解析选择器。写入面提供成对的注册与释放，以及贡献方法。内部的引用计数、订阅者容器和通知函数不会出现在公开返回类型中。

`registerChunk` 和 `allocateSymbol` 均在 `documentIndex` 之后接受可选的 `anchor: () => ChunkAnchor | null | undefined`。engine 导出的 `ChunkAnchor` 接口要求实现 `isConnected` 和 `compareDocumentPosition(other)`。注册表在放置分块时读取 getter。显式索引优先，未指定索引的分块按已连接锚点的页面位置排列；没有可用锚点时则按注册顺序放置。

每次 `registerChunk(chunkId, ...)` 都需要对应一次 `releaseSymbol(chunkId)`。分块可以在延迟清理之前再次注册，但仍须成对调用。`onEmpty` 在最后一次释放的微任务中执行。外层 Map 删除注册表之前，必须确认当前条目仍指向这个注册表，以免误删较新的实例。

依赖接收者的方法要以 `registry.method()` 的形式调用；作为回调传递时，请包一层函数或绑定。卸载时必须取消订阅。没有净变化的通知可能被合并，因此使用方应读取当前快照，不能根据回调次数推断含义。只订阅 URL 选择器，无法观察到汇总脚注正文的所有变化。

`ContributionRegistry` 只提供 `contributeChunkData`，共享发布器因此无法接管宿主的生命周期。AST、注册表和协调器应放在 Vue 的浅层引用中。深层响应式代理的引用与 engine 的原始节点引用不同。

<span id="urls-placeholders-and-extensions"></span>

## URL、占位符与扩展机制

适配器为每个会话创建一个 provenance 值，同时传给 rehype 校验和跨 chunk 处理器。Markdown 中伪造的 engine 标签不能直接当作内部框架组件。

转换为框架组件之前，先对普通 HAST 应用 `buildTransform` 的最终 URL 策略。跨 chunk 引用较晚才得到目标地址，必须经过 `resolveCrossChunkReference`，完成清洗、哈希链接重定基准和逐属性的 urlTransform。直接使用注册表中的原始 URL 是不够的。`keepChildren` 用来区分清洗器只移除外层标签，还是连同子节点一起移除。

`sanitizeSchema` 是共享的只读默认值，`extendSanitizeSchema` 会创建独立草稿。适配器通过新的对象或函数引用识别配置变化，不支持就地修改正在使用的 schema。自定义框架组件属于应用代码，Markdown 清洗器不会再次检查它们的输出。

`extendSanitizeSchema` 会合并 `attributes.img` 中多条 `dataStatus` 规则的允许值。追加裸字符串 `'dataStatus'` 会允许任何值。整体替换图片白名单时，只采用替换后保留的规则。

在图片地址尚不完整的帧上，流水线会输出一个 `img`，其 `data-status` 设为 `GENERATING_IMAGE_STATUS`（由 engine 导出，值为 `'generating'`），且不带 `src` 或 `srcset`。适配器读取该标记，渲染状态提示而不是图片；`@ai-markdown/core/components` 中的 `isGeneratingImage` 负责这项比较。

<span id="smooth-controllers"></span>

## 平滑流式控制器

engine 控制器管理单个来源的可见前缀，core 协调器决定何时轮到某个分块显示。

- 初始帧和来源替换会立即显示；已确认的追加内容按字素逐步显示。
- Finish 会确认最后一个字素并显示完积压内容；之后的更新可以恢复流式显示。
- 流仍在进行时，Flush 依然保留尚未确认的末尾字素。
- 控制器的选项对象是实时配置。适配器更新节奏时应保留对象引用。
- 调度器必须异步执行回调，并返回取消函数。同步执行回调违反契约。
- Dispose 会取消帧并清空订阅，但之后的调用仍能重新激活控制器。真正卸载后不要再调用它。
- 协调器的完成状态会一直保持。后续消息需要重新排队时，请使用新的注册身份。

<span id="declaration-and-consumer-guards"></span>

## 类型声明与使用方防护门禁

构建后运行 `pnpm check:public-api`。脚本去除注释，将完整类型声明与 [engine](../../../../../tooling/api-reports/engine.api.txt)、[core](../../../../../tooling/api-reports/core.api.txt)、[React](../../../../../tooling/api-reports/react.api.txt)、[React plugins](../../../../../tooling/api-reports/react-plugins.api.txt)、[Mantine](../../../../../tooling/api-reports/react-mantine.api.txt) 和 [Vue](../../../../../tooling/api-reports/vue.api.txt) 的快照对比。它会拒绝私有的注册表与协调器类型、本地 node_modules 路径，以及共享层中的框架依赖，并检查根入口没有星号导出。先审查签名变化，再运行 `node scripts/check-public-api.mjs --update`。

快照不能证明语义正确。单元测试覆盖生命周期与不可变性契约，真实浏览器测试覆盖 Vue 的三条完整适配器路径。打包使用端在工作区外安装 tarball，分别检查 ESM/CJS、开发与生产环境、SSR 和 TypeScript。影响 engine 的发布需要经过验证的本地 soak 证据与人工批准，影响判定和证据复用规则见 [soak 测试覆盖](../soak-coverage.md)。engine 的测试分支不覆盖 core 或适配器的生命周期，它们有各自的分支和测试。

<span id="api-differences-from-beta1"></span>

## 相比 beta.1 的 API 差异

本节是历史记录，供仍在使用 `3.0.0-beta.1` 的代码升级时查阅。其他读者读完上文的契约即可。

| 接口表面                                                                   | 架构决策                                                   | 演进原因                                                                   |
| :------------------------------------------------------------------------- | :--------------------------------------------------------- | :------------------------------------------------------------------------- |
| engine 根模块 `export *`                                                   | 彻底移除所有通配星号导出，改为显式命名导出                 | 避免内部辅助函数的添加在无形中导致支持的公开 API 范围发生意外扩散          |
| `PipelineSession` / `PipelineTrees`                                        | 增加显式命名的公共类型；工厂函数明确返回 `PipelineSession` | 规范化 parse/reset 核心契约，避免类型声明随内部实现对象的变动而膨胀        |
| `ContributionSession`                                                      | 增加显式命名的状态发布接口                                 | 确保外部使用方仅能获取到 commit 提交能力                                   |
| `BlockPlanner`                                                             | 增加显式命名的函数类型                                     | 清晰区分有状态的工厂函数与其逐帧执行的规划调用函数                         |
| `isEnginePlugin`                                                           | 增加公开的配置类型保护函数（Type guard）                   | 允许 React/Vue 适配器在无需窥探内部阶段实现细节的前提下合法校验插件合法性  |
| `getEnginePluginInternals` / `EnginePluginInternals` / `EnginePluginStage` | 从根模块导出中彻底移除；收敛为内部实现专用                 | 流水线阶段属于内部实现细节；替换方案直接对外暴露更安全的布尔决策函数       |
| `codePointSnapshots`                                                       | 从根模块导出中移除；开发环境 Story 直接从源码引入          | 测试/演示专用的中间帧生成逻辑并不属于生产级适配器的公共契约                |
| `attributeHastChildren`                                                    | 从根模块导出中移除；收敛保留在增量算法内部                 | HAST 节点的归属关联由增量解析引擎内部全权把控                              |
| `SENTINEL_FN_CONTENT` / `SENTINEL_LINK_URL`                                | 从根模块导出中彻底移除                                     | 适配器层不应当直接手动拼接或硬编码比对内部的幻影协议常量                   |
| `preprocessAIMDContent` 中的额外预处理器数组                               | 接受只读数组（ReadonlyArray）                              | 底层实现仅需对输入进行迭代遍历，无需强制要求调用方提供可变数组             |
| 块级摘要（Digest）与指纹（Fingerprint）辅助函数                            | 作为高级 API 继续予以保留                                  | React 内部缓存机制依赖这些计算；其有效性仍严格取决于语法树与引用上下文策略 |
| `computeFreezeBoundary` 与阶段耗时统计函数                                 | 作为高级诊断工具继续予以保留                               | 供开发者分析工具使用；并不承诺对外提供绝对固定的性能指标或格式化日志输出   |

上述变化已包含在 3.0.0 稳定版 API 中。从 beta.1 升级时，请使用文档列出的公开入口，不要引用私有 dist 路径。React 组件、Hook、插件和 CSS 的公开路径保持不变。插件对象内部的品牌字符串也没有修改，因此组织更名本身不会改变已部署配置的语义。
