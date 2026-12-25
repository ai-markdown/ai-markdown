# 测量应用的渲染开销

想知道长回答为什么卡顿，或者升级有没有改善，可以在固定条件下重放一条真实消息，记录最终输出、首次可见结果和后续更新。这一页讲怎样测量自己的应用。项目已有的结果见[验证与实测](verification.md)，仓库测试工具的用法见[运行性能测试](benchmarking.md)。

<span id="measure-your-app"></span>
<span id="measure-one-real-message"></span>

## 测量一条真实消息

<span id="1-replay-the-same-input"></span>

### 1. 重放相同的输入

从一条真实回答中保存每次更新时的累积文本和到达时间，再按原来的节奏重放。节奏一变，浏览器要处理的更新次数也会变，节奏不同的两次运行不能互相比较。

```ts
export interface Frame {
  at: number; // milliseconds since the first update
  content: string; // everything received so far, not the latest piece
}

export async function replay(frames: Frame[], show: (content: string) => void) {
  const start = performance.now();
  for (const [index, { at, content }] of frames.entries()) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, start + at - performance.now())));
    performance.mark(`answer-update-${index}`);
    show(content);
  }
}
```

在 `show` 里更新传给 `content` 的状态。重放期间保持 `streaming` 开启，等 `replay` 完成后再关闭，与应用的实际流程一致。如果使用平滑输出，还要等文字全部显示完。

<span id="2-keep-everything-else-fixed"></span>

### 2. 固定其他条件

使用生产构建，保持设备、浏览器和开启的功能不变，并带上实际的 CSS、自定义组件、高亮器和 Provider。每次只改一项，例如适配器版本。舍弃一次预热运行，再重复多次。

<span id="3-find-where-the-time-goes"></span>

### 3. 找出时间花在哪里

用浏览器的 Performance 面板录制重放过程。`answer-update-*` 标记指出每次更新的起点，面板会分开显示脚本执行、布局和绘制。然后每次改变一个因素再重放：

| 想回答的问题             | 只改这一项                         | 差值说明什么                                           |
| ------------------------ | ---------------------------------- | ------------------------------------------------------ |
| 复用之前的解析有帮助吗？ | 把 `incrementalParse` 设为 `false` | 每次更新都解析整条消息的开销                           |
| 是高亮慢吗？             | 去掉高亮器                         | 高亮计算，以及它额外生成的元素                         |
| 是图表慢吗？             | 重放去掉图表围栏的同一条消息       | 图表的加载、绘制和布局                                 |
| 是自定义组件慢吗？       | 去掉 `customComponents`            | 组件自身的开销，以及每次渲染都传入新映射造成的重复工作 |

不要一开始就关闭 `blockMemo`。它会同时关闭增量解析和共享引用，等于一次改变了好几项。React 开发构建的[阶段计时](streaming-and-performance.md#built-in-stage-timing-dev-builds-only)能区分解析、规划和渲染，适合定位开销，不能当作生产环境的耗时。

<span id="4-check-the-output-then-record-the-times"></span>

### 4. 先核对输出，再记录耗时

先确认最终的文本、链接、脚注和代码都相同。如果不同，说明两次运行做的工作不一样，耗时也就无法比较。

| 记录项                   | 改动前 | 改动后 |
| ------------------------ | ------ | ------ |
| 适配器版本和开启的功能   |        |        |
| 设备、浏览器和构建方式   |        |        |
| 最终输出是否符合预期     |        |        |
| 首次可见结果             |        |        |
| 后续更新的中位数和 P95   |        |        |
| 最长的阻塞任务           |        |        |
| 运行次数和各次之间的波动 |        |        |

如果差异小于重复运行之间的波动，就先不下结论，再多跑几次。

<span id="what-incremental-parsing-saves"></span>

## 增量解析节省了什么

增量解析减少的是文档增长过程中重复的解析工作，并不会让所有渲染工作都只与最新一次传输的增量成正比。请分别测量解析、框架渲染和应用自身的工作。

<span id="what-the-adapters-share"></span>

## 适配器共享的部分

React 和 Vue 使用同一个引擎和同样的 core 流水线会话。客户端适配器默认开启 `incrementalParse`。已验证的前缀可以保留，未完成的尾部则重新解析；配置变化或源文本替换可能使保留的状态失效。服务端渲染使用完整流水线。

内置预处理有感知追加的路径，但自定义内容预处理器收到的是完整字符串。即使解析可以复用前缀，针对整个字符串的正则表达式仍要扫描不断增长的文档。

<span id="where-the-frameworks-differ"></span>

## 框架之间的差异

| 阶段           | React                                                    | Vue                                             |
| -------------- | -------------------------------------------------------- | ----------------------------------------------- |
| 解析与贡献准备 | 共享的 engine/core 会话                                  | 共享的 engine/core 会话                         |
| 块规划         | 使用 core 的块规划器                                     | 开启 `blockMemo` 时使用 core 的块规划器         |
| 框架转换       | 开启 `blockMemo`（默认 `true`）时可以复用缓存的 React 块 | 开启 `blockMemo`（默认 `true`）时跳过未变化的块 |
| 展示           | React 排版和自定义组件；可选的 Mantine 集成              | Vue 组件、插槽和应用 CSS                        |

React 和 Vue 在 `blockMemo` 为 `false` 时都会忽略 `incrementalParse`。关闭 `blockMemo` 也会关闭跨分块的引用与脚注协调。增量解析独立于 `streaming` 标记。

<span id="keep-update-costs-visible"></span>

## 让更新成本可见

1. 从每条消息一个累积字符串开始。额外的渲染器会带来协调和框架层面的工作；用不用它们是布局上的决定，不是自动的优化。
2. 插件数组、schema 和回调在含义变化之前保持稳定。把共享的策略对象当作不可变对象。
3. 留意持续增长的表格或其他未完成的结构，它们可能让每次更新都要处理很长的尾部。

<span id="continue-with-measured-guidance"></span>

## 继续阅读有测量依据的指南

- [验证与实测](verification.md)：项目做过哪些检查，以及每项结果的条件和局限。
- [运行性能测试](benchmarking.md)：用仓库工具比较两份构建。
- [React 增量渲染](streaming-and-performance.md)：缓存失效、稳定的 props 和性能分析。
- [Mantine 流式代码](../reference/react-mantine.md#streaming-code-source-display-and-asynchronous-work)：源码、显示的代码和异步的展示工作。
- [基准测试记录](benchmark.md)：其中记录的特定历史版本和工作负载的测量数据；它们不是对当前版本性能的承诺。
- [soak 测试覆盖](soak-coverage.md)：贡献者如何检查等价性并检验有状态的优化。
