# 验证与实测

这一页帮你判断一项检查或测量是否适用于自己的框架、内容和版本。如果你关心聊天回答反复更新后的正确性，先看更新后的结果是否与重新渲染一致。如果你在评估升级，先看同一适配器的版本对照。每一节都写明测试对象、结果能支持的判断，以及仍需在应用里确认的部分。

<span id="choose-evidence"></span>
<span id="find-the-evidence-for-your-situation"></span>
<span id="overview"></span>
<span id="先按应用场景找证据"></span>

## 概览

| 你在做什么                       | 先读哪一节                                          | 在自己的页面上再看什么                               |
| -------------------------------- | --------------------------------------------------- | ---------------------------------------------------- |
| 回答可以中途停止或重新生成的聊天 | [反复更新后正文还正确吗](#update-correctness)       | 旧回答是否残留，脚注或链接是否串到另一条消息         |
| 升级 React 或 Vue 适配器         | [同一适配器升级后会变慢吗](#version-comparison)     | 长消息、代码块和跨段引用的交互延迟                   |
| 数学辅导等公式较多的界面         | [公式预览的收益和代价](#math-preview)               | 目标设备上首个公式的出现时间、滚动跳动和新增下载体积 |
| 展示经常缺少语言标记的代码块     | [代码语言能自动识别到什么程度](#language-detection) | 判断错误和没有判断时的显示效果                       |

每一节的首行标明证据类型：

- **检查方法**说明仓库对照了什么、怎样对照，不代表某个版本已经通过。
- **有实测结果**给出指定构建或数据集的数字。
- **历史记录**保留旧版本的数字作为背景。例如在 1.x 开发构建上运行的 [2026 年 7 月基准测试](benchmark.md)。

日期指记录的日期，与本页的更新时间无关。来源没有给出版本或日期时，首行会直接说明。只有实际运行过 React + Mantine 集成的测试，才会列出它。

<span id="update-correctness"></span>
<span id="does-the-text-stay-correct-after-many-updates"></span>
<span id="output-consistency"></span>
<span id="反复更新后正文还正确吗"></span>

## 输出一致性

**检查方法** · Engine、Core、React 和 Vue · 当前仓库源码 · 此处不引用运行结果

<span id="try-it-with-one-rewritten-answer"></span>
<span id="example-rewritten-content"></span>
<span id="用一条被改写的回答试一试"></span>

### 示例：内容改写

你可以在应用里重放下面的例子。它只用于演示，与仓库的自动化测试无关。回答 A 是一份文档，分成两段显示，回答 B 是另一份文档。单元格里是该帧的 Markdown。

| 帧  | 回答 A 第一段   | 回答 A 第二段        | 回答 B              | 应看到什么                          |
| --- | --------------- | -------------------- | ------------------- | ----------------------------------- |
| 1   | `查看[路线][r]` | `详情如下。`         | `另一条[路线][r]`   | 还没有链接，方括号按原文显示        |
| 2   | 不变            | 加入 `[r]: /route-a` | 不变                | A 的链接指向 `/route-a`，B 仍是原文 |
| 3   | 不变            | 改为 `[r]: /route-b` | 不变                | A 的链接改为指向 `/route-b`         |
| 4   | 不变            | 删除定义             | 不变                | A 的链接消失，重新显示方括号        |
| 5   | 不变            | 不变                 | 加入 `[r]: /only-b` | B 指向 `/only-b`，A 仍是原文        |

每条定义前要留一个空行。要得到上面的结果，需满足四个条件：

- 三个渲染器都放在同一个 `AIMarkdownDocuments` 里。
- 回答 A 的两段使用相同的显式 `documentId`。
- 回答 B 使用另一个 `documentId`。
- `blockMemo` 保持开启，这也是默认值。

完整写法见[多段回答与共享引用](documents-and-references.md)。普通聊天消息只需要一个渲染器。

<span id="why-compare-with-a-fresh-render"></span>
<span id="comparison-method"></span>
<span id="为什么要与重新渲染的结果对照"></span>

### 对照方法

适配器会保留已完成的块，只重新解析可能变化的部分。这里一旦出错，页面上就可能留下旧文字或旧链接。仓库用两种方式渲染相同的输入来检查：

| 渲染方式 | 收到的输入                                           | 对照什么                   |
| -------- | ---------------------------------------------------- | -------------------------- |
| 持续挂载 | 依次收到每一步，包括追加、改写，以及分段的增删和换序 | 每一步之后的页面           |
| 重新挂载 | 只收到当前输入，完整解析且不用块缓存                 | 相同的文本、链接目标和脚注 |

只有持续挂载的页面确实复用了块或走了增量路径，对照才算数。否则只是两次完整渲染互相一致，什么也证明不了。

这个方法也有局限。两种渲染共用部分代码，可能犯同样的错误，所以还需要像上表那样手写几条预期结果。这些会话也不覆盖 Mantine、服务端渲染和水合，它们另有各自的检查。

[soak 测试覆盖](soak-coverage.md)列出了每项优化的对照方式，以及由哪一组 soak 测试覆盖。如果要说明某个版本已经通过，请链接该版本的运行报告。测试出现在覆盖表里，不等于已经通过。

<span id="version-comparison"></span>
<span id="does-an-upgrade-slow-the-same-adapter-down"></span>
<span id="performance-between-versions"></span>
<span id="同一适配器升级后会变慢吗"></span>

## 版本性能对比

**检查方法** · React 对 React，Vue 对 Vue · 任意两个已构建的版本 · 此处不引用运行结果

<span id="run-both-versions-under-the-same-conditions"></span>
<span id="test-conditions"></span>
<span id="让两个版本在相同条件下运行"></span>

### 测试条件

仓库的有界性能检查会分别构建新旧两个版本，在同一台机器、同一个 Chromium 实例里运行。每组对照收到相同的字节，同样更新 64 次，最终文本也必须一致。检查覆盖四种内容：中篇正文、长篇正文、代码围栏，以及定义在另一段里的引用。

<span id="what-the-result-can-tell-you"></span>
<span id="interpretation"></span>
<span id="结果能说明什么"></span>

### 结果说明

| 结果     | 含义                                                            | 接下来做什么                 |
| -------- | --------------------------------------------------------------- | ---------------------------- |
| 通过     | 这四种情况没有明显变慢，但仍可能有较小的差异                    | 升级前再测一条最长的真实消息 |
| 发现回归 | 新版本慢了 30% 以上且超过 30 毫秒，差距也大于样本波动范围的两倍 | 升级前先查清受影响的内容     |
| 无法判断 | 变慢幅度超过上限，但样本波动太大，无法确认                      | 换到空闲的机器上重跑         |

React 用 `flushSync` 提交每次更新，Vue 则等待 `nextTick`。这样能固定工作量，便于比较两个版本，但不包含自然批处理、网络节奏、平滑输出、帧率和输入延迟。这项检查也不能用来给 React 和 Vue 排名。

[同机比较方法](../../../../benchmarks/sentinel/README.md)记录了阈值和内存检查。选择仓库工具见[运行性能测试](benchmarking.md)，测量自己的应用见[测量应用的渲染开销](rendering-and-performance.md)。

<span id="math-preview"></span>
<span id="what-formula-previews-gain-and-cost"></span>
<span id="formula-preview"></span>
<span id="公式预览的收益和代价"></span>

## 公式预览

**有实测结果** · React、Vue 和 React + Mantine · 3.13.0 候选构建对照提交 `1c0b7e10` · 2026-12-20

<span id="what-the-reader-sees"></span>
<span id="display"></span>
<span id="读者会看到什么"></span>

### 显示效果

开启预览后，公式还没写完就会开始排版。没有预览时，读者要等到公式闭合。

| 时刻                         | 观察什么                                           |
| ---------------------------- | -------------------------------------------------- |
| 收到 `$\frac{a`              | 分子已经排好，这就是首次可见结果                   |
| 继续追加到 `$\frac{a+b}{c`   | 分母随之出现，上方已有的公式不移动                 |
| 收到结尾的 `$`               | 显示完整公式，并带有供辅助技术读取的 MathML        |
| 用户提前停止，再开始新的回答 | 不会冒出旧回答的公式。没有闭合的独立公式可能被隐藏 |

有些输入要等后面的字符，例如可能表示价格的美元符号，或只写了一半的命令名。详见[数学公式与未完成输入](markdown-features.md#math-and-incomplete-input)。

<span id="the-gain-and-the-size-increase"></span>
<span id="speed-and-size"></span>
<span id="收益与增加的体积"></span>

### 速度与体积

下面的数字都来自同一份候选构建。

| 测量项                    | 结果                                                            | 范围                                             |
| ------------------------- | --------------------------------------------------------------- | ------------------------------------------------ |
| 首次可见结果              | 18.0–48.7 毫秒                                                  | 15 组工作负载，三个适配器各测五种公式输入        |
| 后续更新 P95              | 不超过 34.0 毫秒                                                | 每组工作负载在首个结果之后的 23 次更新           |
| 反复流式输出              | 6,840 次预览、360 次公式闭合、360 次取消并重置，未报告失败      | 另一项实验，每个适配器始终使用同一个已挂载的组件 |
| JavaScript 增量（gzip）   | React 25,562 字节，Vue 25,190 字节，React + Mantine 25,351 字节 | 整个压缩后的测试应用与基线之差，不含 CSS 和字体  |
| JavaScript 增量（Brotli） | React 22,879 字节，Vue 22,514 字节，React + Mantine 22,899 字节 | 同一批产物                                       |

P95 表示约 95% 的更新没有超过这个耗时。计时和反复流式输出是两项实验，样本量不能相加。

**体积检查最初没有通过。** 当时的上限是 gzip 16 KiB、Brotli 15 KiB，六项体积检查全部超限。随后上限调整为 28 KiB 和 25 KiB，同一批产物才通过，代码体积并没有缩小。项目为这项功能接受了增加的体积。

设置 `math: false` 会关闭某个组件的公式处理，但不会减小打包体积。

<details>
<summary>测试环境与局限</summary>

- Linux x64，Ryzen 9 7945HX，Node 26.14.0
- 无界面 Chromium 159.0.8154.6，未限制 CPU，视口 1280 × 900
- Engine ESM 构建标识 `61422304`，两次体积检查使用相同的候选产物

计时包含等待动画帧的时间。这些结果不用于给适配器排名，也不能推算手机上的耗时。公式内容、输入节奏和设备都会影响结果。体积是测试应用两次构建之间的差值，请在自己的产物里另行测量。反复流式输出的实验无法排除缓慢的内存泄漏，也不能代表长得多的会话。

后来的 3.13.1 和 3.13.2 调整了部分流式公式的解析。上面的数字没有在这两个版本上测量。

</details>

内存结果、产物总体积和报告名称见[完整记录](../../../../benchmarks/runner/math-preview.md#3130-candidate-on-2026-12-20)。

<span id="language-detection"></span>
<span id="how-far-does-code-language-detection-go"></span>
<span id="code-language-detection"></span>
<span id="代码语言能自动识别到什么程度"></span>

## 代码语言识别

**有实测结果** · `@ai-markdown/code-language-detector` · 留出集数据发布于 2026-09-18，来源未注明对应的包构建

<span id="which-snippets-get-an-answer"></span>
<span id="detection-scope"></span>
<span id="哪些片段会得到判断"></span>

### 识别范围

只有代码围栏没有标明语言时，才会使用检测器。证据不足时它返回 `null`，代码块按纯文本显示。

| 输入                         | 高亮使用的语言              |
| ---------------------------- | --------------------------- |
| 标明 `js` 的围栏             | 按标记使用 JavaScript       |
| 没有标记，但语法特征足够明显 | 探测出的语言，例如 `python` |
| 没有标记，只有一行短代码     | 往往没有判断，按纯文本显示  |

```ts
import { detectLanguage } from '@ai-markdown/code-language-detector';

const code = `def greet(name):
    return f"Hello, {name}"

if __name__ == "__main__":
    print(greet("Ada"))`;

detectLanguage(code).language; // 'python'
detectLanguage('npm install foo').language; // null
```

探测结果不会覆盖围栏里写明的语言。另外，没有判断和判断错误是两回事，请分开统计。

<span id="coverage-and-precision-use-different-totals"></span>
<span id="coverage-and-precision"></span>
<span id="覆盖率和精确率的分母不同"></span>

### 覆盖率与精确率

留出集由真实项目文件组成，从未用于设计规则。504 个文件中有 502 个长度足够，计入统计。每个片段取文件开头的 8 到 35 行，一次性交给检测器。

| 问题                       | 结果  | 分母               |
| -------------------------- | ----- | ------------------ |
| 有多少片段得到判断？       | 74.7% | 全部 502 个片段    |
| 得到的判断有多少完全正确？ | 88.5% | 只计得到判断的片段 |
| 有多少至少属于相近的语言？ | 96.8% | 只计得到判断的片段 |

相近的语言指同一语言家族，例如把 TypeScript 文件判断为 JavaScript，高亮效果通常差别不大。把前两个比例相乘可知，全部片段中约 66% 得到了完全正确的语言。因此 88.5% 不是所有代码块的正确率。

逐行输入的实验使用了不同的样本，判断时点也不同，数字不能与上表混用。结果见[检测器的准确率说明](../../../../packages/code-language-detector/README.md#accuracy-and-performance)。

<span id="decide-whether-to-use-it"></span>
<span id="recommendations"></span>
<span id="决定是否使用"></span>

### 适用建议

尽量让模型在围栏里写明语言，有标记时优先采用。其余情况，请从自己的产品里收集短命令、混合语言和尚未写完的代码，分别记录判断错误、没有判断和输出途中语言变化的次数。

[React 和 Vue 的可选代码块](optional-components.md)以及 [Mantine 代码块](code-blocks.md?framework=mantine#behavior-while-streaming)默认开启探测。如果纯文本更适合你的内容，在 `codeBlock` 选项中设置 `autoDetectUnknownLanguage: false`。

<span id="verify-your-app"></span>
<span id="check-it-with-your-own-answers"></span>
<span id="verify-with-your-own-content"></span>
<span id="带着自己的回答再验证一次"></span>

## 自行验证

选一条你最担心的真实回答，按相同的增量重放，并填写下面的记录。评估升级时，每个版本各填一份。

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

先核对输出，再比较耗时。如果丢了文字或链接，再快也算失败。

- 要重放消息，并把解析与高亮、布局分开，请看[测量应用的渲染开销](rendering-and-performance.md)。
- 要运行仓库自己的对照，请看[运行性能测试](benchmarking.md)和[soak 测试覆盖](soak-coverage.md)。
- 准备接入时，打开 [React](quick-start.md?framework=react)、[Vue](quick-start.md?framework=vue) 或 [React + Mantine](quick-start.md?framework=mantine) 快速开始。
- 只使用语言检测器时，直接看它的[包参考](../../../../packages/code-language-detector/README.md)。
