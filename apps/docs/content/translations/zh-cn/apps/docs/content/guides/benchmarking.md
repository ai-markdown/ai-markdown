# 运行性能测试

这一页介绍怎样用仓库工具检查对 AI Markdown 的改动是否影响渲染开销。请针对准备修改的集成和工作负载测量。

如果要测的是使用 AI Markdown 的应用，请看[测量应用的渲染开销](rendering-and-performance.md)。已有结果及其局限见[验证与实测](verification.md)。[2026 年 7 月的基准测试记录](benchmark.md)属于历史证据，不能作为当前版本的延迟承诺。

<span id="choose-the-measuring-tool"></span>

## 选择测量工具

| 工具                                           | 适用场景                                            | 局限性                                                                     |
| ---------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------- |
| `pnpm bench:unit`                              | 独立的 LaTeX 预处理微基准测试                       | 不测量渲染、布局或文档协调                                                 |
| Storybook 对比用例                             | 分析解析阶段与 React 提交计算工作归属               | 开发模式下的测量数据不能作为生产环境延迟指标                               |
| `pnpm bench:web`                               | 生产环境浏览器集成、帧间隔、长任务以及 DOM/视口行为 | 当前应用覆盖 React、Mantine 以及 React 文本控件；不能直接推导 Vue 性能表现 |
| `pnpm bench:sentinel`                          | 将 React 或 Vue 与同一适配器的旧构建对照            | 只能发现四种固定工作负载中的明显变慢；不包含网络节奏、平滑输出或输入延迟   |
| `node scripts/test-math-preview.mjs --measure` | React、Vue 和 Mantine 的流式公式预览，包括打包体积  | 预览计时只使用候选构建；本地结果受机器影响                                 |

<span id="run-a-focused-production-scenario"></span>

## 运行专项生产场景

在运行浏览器测试工具之前，先构建工作区包：

```bash
pnpm build
pnpm bench:web:selftest
pnpm bench:web --app react-core --scenario code-dense --repeats 5
```

自检步骤用于验证测量工具本身能够对注入的工作负载做出响应，它并非代码库的执行速度阈值。测试结果输出到被 Git 忽略的 `benchmarks/results/` 目录下。有关测试场景选择、对比命令、超时时间及调度默认值，请参阅[浏览器测试工具指南](../../../../benchmarks/README.md)。

切勿根据仅提供均匀节奏源数据更新的场景来推断平滑展现的性能表现。必须核验该场景实际执行了哪个控制器、哪条协调路径以及哪些展现功能特性。

<span id="compare-two-builds-of-the-same-adapter"></span>

## 比较同一适配器的两份构建

把旧版本检出到单独的目录，在那里安装依赖并构建，再构建当前版本。然后把旧版本的目录传给下面任一命令：

```bash
pnpm bench:sentinel --baseline /path/to/built/baseline
node scripts/test-math-preview.mjs --measure /path/to/built/baseline
```

超出限制或无法得出结论时，两个命令都会以错误状态退出。请在空闲的机器上运行。限制和报告的说明见[渲染器对照](../../../../benchmarks/sentinel/README.md)与[公式检查](../../../../benchmarks/runner/math-preview.md)。

<span id="re-measure-a-current-change"></span>

## 重新测量当前改动

首先明确需要验证的核心问题。对于增量解析器的改动，应在完全相同的插件选择和输入快照下，对比 parse 和 transform 阶段的耗时。对于自定义渲染器或代码高亮相关的改动，应使用生产构建的浏览器应用，并包含与真实应用完全相同的 CSS 和 Provider。对于跨 chunk 协调引用，测试应包含多个挂载的 chunk 以及定义变更；独立渲染器的测试数值无法用于估算注册表的状态广播开销。

在记录测试结果时，请一并记录对应的 Git 提交、包版本、浏览器、设备、构建模式、测试载荷、投递调度策略以及重复运行次数。在计时的同时，必须保留正确性验证。仅在等价性测试工具确实需要时才对生成的文档前缀进行规范化；切勿仅仅为了让对比测试通过而抹去有意义的 href、缺失的页脚或重新排序的节点。

针对每个场景，对比改动前后的自身数据。报告中位数值或带有离散度区间的多次运行结果，明确指出出现的超时情况，并将预热启动阶段与稳态流式输出区分开来。当语法高亮或浏览器布局成为主要开销时，解析器的大幅相对节省可能会与较小的端到端整体改善并存；这是非常有价值的归因分析结论，而不是矛盾现象。
