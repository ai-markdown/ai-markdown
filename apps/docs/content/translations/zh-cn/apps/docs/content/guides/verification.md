# 验证与实测

仓库测试了什么、测得的数据，以及每项结果的条件。

| 主题                                          | 类型     | 版本                              | 范围                        |
| --------------------------------------------- | -------- | --------------------------------- | --------------------------- |
| [输出一致性](#output-consistency)             | 测试方法 | 当前源码                          | Engine、Core、React、Vue    |
| [版本性能对比](#performance-between-versions) | 测试方法 | 任意两份构建                      | React 对 React，Vue 对 Vue  |
| [块复用](#block-reuse)                        | 实测结果 | 3.13.2 之后的源码，2026-12-25     | React、Vue                  |
| [公式预览](#formula-preview)                  | 实测结果 | 3.13.0 候选版，2026-12-20         | React、Vue、React + Mantine |
| [代码语言检测](#code-language-detection)      | 实测结果 | 2026-09-18 的数据，未注明构建版本 | `code-language-detector`    |

测试方法不代表某个版本已经通过。[2026 年 7 月基准测试](benchmark.md)是 1.x 开发构建的历史记录。

<span id="output-consistency"></span>
<span id="update-correctness"></span>
<span id="does-the-text-stay-correct-after-many-updates"></span>
<span id="choose-evidence"></span>
<span id="find-the-evidence-for-your-situation"></span>
<span id="先按应用场景找证据"></span>
<span id="反复更新后正文还正确吗"></span>

## 输出一致性

React 和 Vue 会话测试用两种方式渲染相同的输入，每一步都比较页面上的文字、链接目标和脚注。

| 渲染方式 | 输入                                                        |
| -------- | ----------------------------------------------------------- |
| 保持挂载 | 依次执行每一步：追加、改写，以及增加、移除和移动分段        |
| 重新挂载 | 只渲染当前输入，关闭 `incrementalParse`，不沿用上一步的缓存 |

- 重新挂载时，只有独立渲染才关闭 `blockMemo`。在 `AIMarkdownDocuments` 内要保持开启，分段之间才能共享定义和脚注。
- 测试还会统计整组会话中复用的块所占的比例。
- 两种渲染共用代码，可能有相同的错误，因此部分预期结果由人工编写。
- Mantine、服务端渲染和水合另有测试。

每项优化对应的测试见 [soak 测试覆盖](soak-coverage.md)。

<span id="example-rewritten-content"></span>
<span id="try-it-with-one-rewritten-answer"></span>
<span id="why-compare-with-a-fresh-render"></span>
<span id="用一条被改写的回答试一试"></span>
<span id="为什么要与重新渲染的结果对照"></span>

### 示例：内容改写

重放下面各帧，可以测试自己的设置。消息 A 有两个分段，使用同一个 `documentId`，消息 B 使用另一个 ID，全部放在同一个 `AIMarkdownDocuments` 中。

| 帧  | 消息 A，分段 1       | 消息 A，分段 2       | 消息 B               | 预期结果                        |
| --- | -------------------- | -------------------- | -------------------- | ------------------------------- |
| 1   | `See the [route][r]` | `Details follow.`    | `Another [route][r]` | 没有链接，方括号显示为文字      |
| 2   | 不变                 | 加入 `[r]: /route-a` | 不变                 | A 链接到 `/route-a`，B 仍是文字 |
| 3   | 不变                 | 改为 `[r]: /route-b` | 不变                 | A 链接到 `/route-b`             |
| 4   | 不变                 | 删除定义             | 不变                 | A 重新显示方括号                |
| 5   | 不变                 | 不变                 | 加入 `[r]: /only-b`  | B 链接到 `/only-b`，A 仍是文字  |

每条定义前要留一个空行。

<span id="performance-between-versions"></span>
<span id="version-comparison"></span>
<span id="does-an-upgrade-slow-the-same-adapter-down"></span>
<span id="同一适配器升级后会变慢吗"></span>

## 版本性能对比

`pnpm bench:sentinel` 在同一台机器的同一个 Chromium 实例中比较两个版本的构建产物。

<span id="test-conditions"></span>
<span id="run-both-versions-under-the-same-conditions"></span>
<span id="让两个版本在相同条件下运行"></span>

### 测试条件

- 两个版本接收相同的内容和 64 次更新，输出的文字必须相同。
- 内容包括中等长度的文字、长文字、代码块，以及由其他分段定义的引用。
- React 用 `flushSync` 提交每次更新，Vue 等待 `nextTick`。计时包括后续副作用和布局。
- 预热后每个版本各运行六次，比较总耗时的中位数。样本波动取两组极差中较大的一个。
- 不包括网络时间、平滑输出、帧率和输入延迟。

<span id="interpretation"></span>
<span id="what-the-result-can-tell-you"></span>
<span id="结果能说明什么"></span>

### 结果说明

| 结果     | 含义                                                           | 下一步                 |
| -------- | -------------------------------------------------------------- | ---------------------- |
| 通过     | 四种内容都没有明显变慢                                         | 测量自己最长的消息     |
| 变慢     | 耗时增幅超过 30%，且增加的时间同时超过 30 毫秒和样本波动的两倍 | 升级前找出受影响的内容 |
| 无法判断 | 超过限制，但样本波动过大                                       | 在空闲的机器上重新运行 |

这些数据不能用来比较 React 与 Vue。参见[测试方法](../../../../benchmarks/sentinel/README.md)和[运行性能测试](benchmarking.md)。

<span id="block-reuse"></span>
<span id="block-reuse-and-incremental-parsing"></span>

## 块复用与增量解析

2026-12-25 的本地测试用同一条消息对比默认设置和 `blockMemo={false}`。后者同时关闭增量解析。仓库未收录这条消息和对应的测试脚本，现有基准命令无法复现此表。

| 框架  | 设置             | 全部更新   | 三次运行的范围   | 单次更新中位数 | 单次更新 P95 |
| ----- | ---------------- | ---------- | ---------------- | -------------- | ------------ |
| React | 默认             | 763 毫秒   | 753–774 毫秒     | 1.7 毫秒       | 6.1 毫秒     |
| React | 关闭 `blockMemo` | 3,576 毫秒 | 3,549–3,679 毫秒 | 10.5 毫秒      | 20.0 毫秒    |
| Vue   | 默认             | 794 毫秒   | 719–819 毫秒     | 1.6 毫秒       | 5.9 毫秒     |
| Vue   | 关闭 `blockMemo` | 3,637 毫秒 | 3,504–3,673 毫秒 | 11.0 毫秒      | 19.8 毫秒    |

- **内容**：2 万字符，包含标题、段落、列表、公式、代码块、表格和脚注，每次追加 60 个字符，共 334 次更新。
- **耗时**：从状态改变到 DOM 更新完成，React 使用 `flushSync`，Vue 使用 `nextTick`。不包括网络、布局、绘制、代码高亮和图表。
- **环境**：3.13.2 之后源码的生产构建，无头 Chromium 160，不限制 CPU，Ryzen 9 7945HX，Linux。
- **输出**：两种设置最终的文字和 HTML 大小相同。
- **适用范围**：消息越短，差距越小；单张很长的表格几乎没有提升。这些数字不用于比较 React 和 Vue，也不用于比较其他库。

<span id="formula-preview"></span>
<span id="math-preview"></span>
<span id="what-formula-previews-gain-and-cost"></span>
<span id="公式预览的收益和代价"></span>

## 公式预览

不完整的公式会在流式输出时排版。测量对象为 3.13.0 候选版，与提交 `1c0b7e10` 对比，日期为 2026-12-20。

<span id="display"></span>
<span id="what-the-reader-sees"></span>
<span id="读者会看到什么"></span>

### 显示效果

| 已收到            | 显示                                                |
| ----------------- | --------------------------------------------------- |
| `$\frac{a`        | 分子                                                |
| `$\frac{a+b}{c`   | 分式，上方的公式不移动                              |
| `$\frac{a+b}{c}$` | 完整公式，带有无障碍 MathML                         |
| 中途停止          | 参见[不完整的公式](incomplete-markdown.md#formulas) |

<span id="speed-and-size"></span>
<span id="the-gain-and-the-size-increase"></span>
<span id="收益与增加的体积"></span>

### 速度与体积

| 测量项                  | 结果                                                   | 条件                                        |
| ----------------------- | ------------------------------------------------------ | ------------------------------------------- |
| 首次可见结果            | 18.0–48.7 毫秒                                         | 三个适配器各测五个公式                      |
| 后续更新，P95           | 不超过 34.0 毫秒                                       | 首次之后的 23 次更新                        |
| 重复流式输出            | 6,840 次预览、360 次公式闭合、360 次取消，没有失败     | 单独运行，每个适配器使用一个已挂载的组件    |
| 新增 JavaScript，gzip   | React 25,562 B、Vue 25,190 B、React + Mantine 25,351 B | 压缩后的测试应用与基线对比，不含 CSS 和字体 |
| 新增 JavaScript，Brotli | React 22,879 B、Vue 22,514 B、React + Mantine 22,899 B | 同一份打包结果                              |

- `math: false` 会关闭公式，但不会减小打包体积。
- 3.13.1 和 3.13.2 修改了部分流式公式的解析，尚未重新测量。

<details>
<summary>测试环境</summary>

- Linux x64、Ryzen 9 7945HX、Node 26.14.0
- 无界面 Chromium 159.0.8154.6，不限制 CPU，视口 1280 × 900
- Engine ESM 构建 `61422304`，两次体积检查使用相同的候选打包结果
- 时间包括等待动画帧

这些结果不能用来给适配器排名，也不能推算手机上的时间。

</details>

内存数据和打包总量见[完整记录](../../../../benchmarks/runner/math-preview.md#3130-candidate-on-2026-12-20)。

<span id="code-language-detection"></span>
<span id="language-detection"></span>
<span id="how-far-does-code-language-detection-go"></span>
<span id="代码语言能自动识别到什么程度"></span>

## 代码语言检测

[检测器](../../../../packages/code-language-detector/README.md)推测没有语言标记的代码围栏，依据不足时返回 `null`。

<span id="detection-scope"></span>
<span id="which-snippets-get-an-answer"></span>
<span id="哪些片段会得到判断"></span>

### 识别范围

| 输入                     | 结果                           |
| ------------------------ | ------------------------------ |
| 标记为 `js` 的围栏       | JavaScript，不会改变已有的标记 |
| 没有标记，语法特征明显   | 对应的语言，例如 `python`      |
| 没有标记，只有一行短代码 | 通常为 `null`，显示为普通文字  |

```ts
import { detectLanguage } from '@ai-markdown/code-language-detector';

const code = `def greet(name):
    return f"Hello, {name}"

if __name__ == "__main__":
    print(greet("Ada"))`;

detectLanguage(code).language; // 'python'
detectLanguage('npm install foo').language; // null
```

<span id="coverage-and-precision"></span>
<span id="coverage-and-precision-use-different-totals"></span>
<span id="覆盖率和精确率的分母不同"></span>

### 覆盖率与精确率

用 502 段来自真实项目的代码测量，它们没有用于设计规则。每段是文件开头的 8 到 35 行。

| 测量项             | 结果  | 统计范围       |
| ------------------ | ----- | -------------- |
| 给出结果的代码     | 74.7% | 全部 502 段    |
| 语言完全正确       | 88.5% | 给出结果的代码 |
| 完全正确或相近语言 | 96.8% | 给出结果的代码 |

全部代码中约 66% 得到了完全正确的语言。相近语言的例子是把 TypeScript 文件识别为 JavaScript。逐行到达的代码另有数据，见[准确率一节](../../../../packages/code-language-detector/README.md#accuracy-and-performance)。

<span id="recommendations"></span>
<span id="decide-whether-to-use-it"></span>
<span id="决定是否使用"></span>

### 适用建议

- 要求模型在围栏上标明语言。
- 用自己产品中的短命令、混合语言和不完整代码进行测试。
- 在[代码块](code-blocks.md)选项中设置 `autoDetectUnknownLanguage: false` 可以关闭识别。

<span id="verify-with-your-own-content"></span>
<span id="verify-your-app"></span>
<span id="check-it-with-your-own-answers"></span>
<span id="带着自己的回答再验证一次"></span>

## 自行验证

用相同的更新序列，在每个版本上多次重放一条真实消息。舍弃预热结果，再记录以下信息。

```text
框架、适配器版本和开启的功能：
设备、浏览器、是否为生产构建：
消息样本、增量顺序、完成或取消的时点：
预期的正文、链接和脚注：
最终输出是否一致：
首次可见结果、后续更新（中位数和 P95）、运行次数：
新增的 JavaScript、CSS 和字体：
观察到的差异、尚未解释的问题、复现方法：
```

先比较输出，再比较耗时。参见[性能测量](rendering-and-performance.md#measure-performance)。
