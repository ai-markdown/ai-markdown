# 渲染与性能

增量解析减少的是文档增长过程中重复的解析工作，并不会让所有渲染工作都只与最新一次传输的增量成正比。请分别测量解析、框架渲染和应用自身的工作。

<span id="what-the-adapters-share"></span>

## 适配器共享的部分

React 和 Vue 使用同一个引擎和同样的 core 流水线会话。客户端适配器默认开启 `incrementalParse`。已验证的前缀可以保留，未完成的尾部则重新解析；配置变化或源文本替换可能使保留的状态失效。服务端渲染使用完整流水线。

内置预处理有感知追加的路径，但自定义内容预处理器收到的是完整字符串。即使解析可以复用前缀，针对整个字符串的正则表达式仍要扫描不断增长的文档。

<span id="where-the-frameworks-differ"></span>

## 框架之间的差异

| 阶段           | React                                                    | Vue                                                        |
| -------------- | -------------------------------------------------------- | ---------------------------------------------------------- |
| 解析与贡献准备 | 共享的 engine/core 会话                                  | 共享的 engine/core 会话                                    |
| 块规划         | 使用 core 的块规划器                                     | 不运行块规划器                                             |
| 框架转换       | 开启 `blockMemo`（默认 `true`）时可以复用缓存的 React 块 | 把这一帧的 HAST 转换为 VNode，由 Vue 的 patch 机制比较结果 |
| 展示           | React 排版和自定义组件；可选的 Mantine 集成              | Vue 组件、插槽和应用 CSS                                   |

在 React 中，`incrementalParse` 只有在 `blockMemo` 开启时才生效；关闭 `blockMemo` 也会关闭跨 chunk 协调。使用协调文档时请保持它开启。React 的 `blockMemo` prop 和性能分析方法不适用于 Vue。两个适配器都不以 `streaming` 作为增量解析的开关。

<span id="keep-update-costs-visible"></span>

## 让更新成本可见

1. 从每条消息一个累积字符串开始。额外的渲染器会带来协调和框架层面的工作；用不用它们是布局上的决定，不是自动的优化。
2. 插件数组、schema 和回调在含义变化之前保持稳定。把共享的策略对象当作不可变对象。
3. 针对实际的文档形态做性能分析。持续增长的表格或未完成的结构可能留下很大的尾部需要处理。
4. 把自定义组件、语法高亮、图表和布局都纳入测量。只看解析时间不能说明用户的体验。
5. 除了耗时，也要比较最终输出。只有保持所要求的结果，优化才有意义。

<span id="continue-with-measured-guidance"></span>

## 继续阅读有测量依据的指南

- [React 流式输出与性能](streaming-and-performance.md)：缓存失效、稳定的 props 和性能分析。
- [Mantine 流式代码](../reference/react-mantine.md#streaming-code-source-display-and-asynchronous-work)：源码、显示的代码和异步的展示工作。
- [基准测试记录](benchmark.md)：其中记录的特定历史版本和工作负载的测量数据；它们不是对当前版本性能的承诺。
- [soak 测试覆盖](soak-coverage.md)：贡献者如何检查等价性并检验有状态的优化。
