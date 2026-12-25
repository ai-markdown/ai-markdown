# @ai-markdown/code-language-detector

[文档](https://ai-markdown.github.io/docs/plugins/code-language-detector/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/code-language-detector latest](https://img.shields.io/npm/v/@ai-markdown/code-language-detector/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector?activeTab=versions)
[![@ai-markdown/code-language-detector monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/code-language-detector?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/code-language-detector)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE)

检测没有语言标记的代码块，返回 Shiki 或 highlight.js 使用的语言名称。

- **42 种语言**：约 335 条规则，没有运行时依赖，同步执行。
- **流式检测**：代码尚未写完时，也能给出稳定的结果。
- **谨慎判断**：依据不足时返回 `null` 和候选列表。
- **名称转换**：把 `objc`、`Makefile` 等名称转换为高亮器使用的名称。

React、Vue 和 Mantine 的[代码块](https://ai-markdown.github.io/docs/guides/code-blocks/)已经使用它。只有编写自己的渲染器时才需要安装。

<span id="install"></span>

## 安装

```bash
pnpm add @ai-markdown/code-language-detector
```

<span id="usage"></span>
<span id="use"></span>
<span id="one-shot-detection"></span>
<span id="使用"></span>
<span id="一次性检测"></span>

## 用法

传入完整的代码片段：

```ts
import { detectLanguage } from '@ai-markdown/code-language-detector';

const result = detectLanguage('fn main() {\n    let mut total = 0;\n}');

result.language; // 'rust', or null when the evidence is not enough
result.candidates; // ['rust']
```

`language` 是 `CodeLanguage` 的值。这些值就是 Shiki 的语言 ID，可以直接与字符串比较。

<span id="choose-a-function"></span>

### 选择函数

| 输入                 | 使用                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------- |
| 围栏上有语言名称     | [`normalizeHighlightJsLanguage` 或 `normalizeShikiLanguage`](#normalizing-language-names) |
| 没有名称的完整代码   | `detectLanguage`                                                                          |
| 尚未写完的代码       | [`StreamingLanguageDetector`](#streaming)                                                 |
| 每次渲染都相同的代码 | [`DetectionCache`](#cache)                                                                |

围栏上的名称比检测结果可靠，没有名称时才需要检测。

<span id="streaming"></span>

## 流式检测

每个代码块创建一个检测器。代码增长时调用 `update`，围栏闭合时调用 `finalize`：

```ts
import { StreamingLanguageDetector } from '@ai-markdown/code-language-detector';

export async function renderStream(chunks: AsyncIterable<string>, render: (code: string, language: string) => void) {
  const detector = new StreamingLanguageDetector();
  let code = '';
  for await (const chunk of chunks) {
    code += chunk;
    render(code, detector.update(code).language ?? 'text');
  }
  render(code, detector.finalize(code).language ?? 'text');
}
```

- 传入到目前为止的完整代码，不要只传新增部分。
- 大多数调用直接返回上一次的结果，不会重新检测。
- 确定代码块已被替换时，调用 `reset()`。

| 选项                 | 类型     | 默认值 | 说明                                          |
| -------------------- | -------- | ------ | --------------------------------------------- |
| `lockConfidence`     | `number` | `0.9`  | 达到此置信度后，结果保持不变，直到 `finalize` |
| `growthRatio`        | `number` | `0.5`  | 下一次检测前需要增长的比例                    |
| `minGrowthChars`     | `number` | `80`   | 下一次检测前至少需要增长的字符数              |
| `familySwitchMargin` | `number` | `0.1`  | 切换到不相近的语言时需要高出的置信度          |

<span id="cache"></span>
<span id="cache-across-renders"></span>
<span id="跨渲染缓存"></span>

## 缓存

在多次渲染之间复用结果：

```ts
import { DetectionCache } from '@ai-markdown/code-language-detector';

const cache = new DetectionCache(500);
const { language } = cache.detect('SELECT id FROM users WHERE active = 1;');
```

- 默认最多保存 500 个结果，优先移除最久未使用的。
- 传入 `0` 会关闭缓存。负数和小数会抛出 `RangeError`。

<span id="highlighter-names"></span>

## 高亮器名称

### highlight.js

使用围栏上的名称，没有名称时再检测：

```ts
import hljs from 'highlight.js';
import { detectLanguage, normalizeHighlightJsLanguage } from '@ai-markdown/code-language-detector';

export function highlight(code: string, info: string) {
  const language = info || detectLanguage(code).language;
  const name = language ? normalizeHighlightJsLanguage(language) : 'plaintext';
  return hljs.highlight(code, { language: hljs.getLanguage(name) ? name : 'plaintext' }).value;
}
```

### Shiki

```ts
import { bundledLanguages, codeToHtml } from 'shiki';
import { detectLanguage, normalizeShikiLanguage } from '@ai-markdown/code-language-detector';

export function highlight(code: string, info: string) {
  const language = info || detectLanguage(code).language;
  const name = language ? normalizeShikiLanguage(language) : 'text';
  return codeToHtml(code, { lang: name in bundledLanguages ? name : 'text', theme: 'github-light' });
}
```

这些函数只返回名称，不保证语法已经加载。请先确认高亮器支持该语言，不支持时显示为纯文本。

<span id="normalizing-language-names"></span>

### 规范化语言名称

两个函数都忽略大小写和首尾空格，并且总是返回字符串。未知的名称转为小写后返回。

| 围栏上的名称                     | `normalizeHighlightJsLanguage` | `normalizeShikiLanguage` |
| -------------------------------- | ------------------------------ | ------------------------ |
| `objc`                           | `objectivec`                   | `objective-c`            |
| `vue`                            | `xml`                          | `vue`                    |
| `txt`、`text`、`plain`、空字符串 | `plaintext`                    | `text`                   |
| `console`                        | `shell`                        | `shellsession`           |
| `batch`、`bat`、`cmd`            | `dos`                          | `bat`                    |
| `Makefile`                       | `makefile`                     | `make`                   |
| `coffee`                         | `coffeescript`                 | `coffee`                 |
| `viml`                           | `vim`                          | `viml`                   |
| `jinja2`                         | `django`                       | `jinja`                  |
| `proto`                          | `protobuf`                     | `proto`                  |
| `patch`                          | `diff`                         | `diff`                   |
| `ndjson`                         | `json`                         | `jsonl`                  |
| `mm`、`objective-c++`            | `objectivec`                   | `objective-cpp`          |
| `haskell`、`jsonc`（其他名称）   | 仅转为小写                     | 仅转为小写               |

转换表还包括 Fortran、Delphi、Mathematica、Common Lisp、Elixir 和 Perl。

<span id="converting-a-codelanguage"></span>
<span id="converters"></span>
<span id="转换函数"></span>

### 转换 `CodeLanguage`

`toShikiLanguage` 原样返回。`toHighlightJsLanguage` 会转换以下名称：

| `CodeLanguage`          | highlight.js 名称          |
| ----------------------- | -------------------------- |
| `objective-c`           | `objectivec`               |
| `vb`                    | `vbnet`                    |
| `asm`                   | `x86asm`                   |
| `jsx`、`tsx`            | `javascript`、`typescript` |
| `html`、`vue`、`svelte` | `xml`                      |

`zig` 保持不变，但 highlight.js 需要安装第三方语法。

<span id="checking-for-a-supported-language"></span>

### 判断是否为支持的语言

`normalizeCodeLanguage` 根据名称、文件扩展名或别名返回 `CodeLanguage`：

```ts
import { normalizeCodeLanguage } from '@ai-markdown/code-language-detector';

normalizeCodeLanguage('py'); // CodeLanguage.Python
normalizeCodeLanguage('x86asm'); // CodeLanguage.Assembly
normalizeCodeLanguage('haskell'); // null: not one of the 42
```

- `null` 表示名称不属于这 42 种语言，但高亮器仍可能支持它。
- 有歧义的名称返回 `null`：`m`、`s`、`sc`、`conf`、`cfg`、`console`、`sass`、`gradle`、`jsp` 和 `mm`。
- `jsonc` 和 `json5` 不是普通的 JSON，也返回 `null`。`h` 返回 C。

<span id="api-列表"></span>

## API

| 导出                                       | 说明                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `detectLanguage(code)`                     | 检测单个片段，返回 `LanguageDetectionResult`                           |
| `StreamingLanguageDetector`                | `update(code)`、`finalize(code)`、`reset()` 和 `current`               |
| `DetectionCache`                           | `new DetectionCache(limit = 500)`、`detect(code)`、`clear()` 和 `size` |
| `normalizeHighlightJsLanguage(name)`       | 围栏名称对应的 highlight.js 名称                                       |
| `normalizeShikiLanguage(name)`             | 围栏名称对应的 Shiki 名称                                              |
| `normalizeCodeLanguage(name)`              | 名称对应的 `CodeLanguage`，或 `null`                                   |
| `toHighlightJsLanguage(language)`          | `CodeLanguage` 对应的 highlight.js 名称                                |
| `toShikiLanguage(language)`                | `CodeLanguage` 对应的 Shiki 名称                                       |
| `CodeLanguage`                             | 42 种语言的枚举                                                        |
| `LanguageDetectionResult`（类型）          | 检测结果                                                               |
| `StreamingLanguageDetectorOptions`（类型） | [流式检测选项](#streaming)                                             |

<span id="detection-result"></span>

### 检测结果

| 字段         | 类型                      | 说明                                                          |
| ------------ | ------------------------- | ------------------------------------------------------------- |
| `language`   | `CodeLanguage \| null`    | 检测到的语言，置信度达到 0.8 才会给出                         |
| `confidence` | `number`                  | 0 到 1                                                        |
| `candidates` | `readonly CodeLanguage[]` | 最多四种语言，按可能性排列。`language` 为 `null` 时也可能有值 |
| `evidence`   | `readonly string[]`       | 匹配的规则 ID，用于调试                                       |

结果由所有调用方共享，请勿修改。

<span id="supported-languages"></span>

## 支持的语言

`*` 表示该语言有能够直接确定结果的特征，例如 `<?php` 或 `let mut`。

| 分组          | 语言                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C 家族        | `c` · `cpp`\* · `objective-c`\*                                                                                                                              |
| ECMAScript    | `javascript` · `typescript` · `jsx` · `tsx`                                                                                                                  |
| JVM / .NET    | `java`\* · `csharp`\* · `kotlin`\* · `groovy`\* · `scala`\*                                                                                                  |
| 现代类 C 语言 | `go`\* · `rust`\* · `swift`\* · `zig`\* · `dart`\*                                                                                                           |
| 标记 / 文档   | `html`\* · `xml`\* · `markdown`                                                                                                                              |
| 数据 / 配置   | `json` · `yaml` · `toml`\* · `ini`                                                                                                                           |
| 样式表        | `css` · `scss`\* · `less`\*                                                                                                                                  |
| 单文件组件    | `vue`\* · `svelte`\*                                                                                                                                         |
| 独立语言      | `sql`\* · `vb`\* · `python`\* · `ruby`\* · `matlab`\* · `julia`\* · `php`\* · `asm`\* · `lua` · `powershell`\* · `bash`\* · `applescript`\* · `dockerfile`\* |

<span id="accuracy"></span>
<span id="accuracy-and-performance"></span>
<span id="准确率与性能"></span>

## 准确率

使用 236 个公开仓库中的 504 个文件测量，每种语言 12 个。规则从未针对这些文件调整。

| 8 到 35 行的完整片段 | 结果  |
| -------------------- | ----- |
| 检测出语言           | 74.7% |
| 语言完全正确         | 88.5% |
| 语言正确或相近       | 96.8% |

| 流式检测，前 40 行 | 结果                               |
| ------------------ | ---------------------------------- |
| 40 行内检测出语言  | 85.8%                              |
| 最终结果正确       | 90.8%                              |
| 首次得到正确结果   | 第 7 行（中位数），第 27 行（p90） |
| 切换到不相近的语言 | 2.4% 的文件                        |

跳过过短和重复的文件后，完整片段计入 502 个文件，流式检测计入 457 个。

<span id="performance"></span>

### 性能

| 场景                                  | 耗时                                               |
| ------------------------------------- | -------------------------------------------------- |
| 检测 8 到 35 行的片段                 | 0.32 ms（中位数），0.6 ms（p95）                   |
| 检测 20,000 个字符的片段              | 5.6 到 7.7 ms                                      |
| 单个流式代码块的全部检测，平均 7.9 KB | 3.0 ms（中位数），8.4 ms（p90），34.9 ms（最大值） |

测试环境为 Apple M3 Max 和 Node.js 24。第二行数据来自早期原型。

<span id="limitations"></span>
<span id="known-limitations"></span>

## 已知限制

- **没有类型注解的 TypeScript** 会返回 `javascript`。同时也是有效 C 代码的 C++ 返回 `c`，简单的 SCSS 或 Less 返回 `css`。
- **HTML 和 XML** 容易混淆，例如 SVG。建议两者使用同一种语法。
- **从文件中间截取的代码** 准确率较低，例如含有大段 SQL 字符串的 Python。
- **`build.gradle.kts`** 会检测为 `groovy`。
- **较长的输入** 只读取前 10,000 和后 10,000 个字符。

<span id="faq"></span>
<span id="footguns"></span>
<span id="避坑指南"></span>

## 常见问题

<span id="the-language-is-null"></span>

### 语言为 `null`

`npm install foo` 等简短或通用的代码依据不足，显示为纯文本即可。只有掌握文件名等其他信息时，才使用 `candidates`。

<span id="the-language-stays-null-while-streaming"></span>

### 流式检测时语言一直为 `null`

确认传入的是到目前为止的完整代码。只传新增部分时，检测器每次都会重新开始。

<span id="the-language-changes-while-streaming"></span>

### 流式检测时语言发生变化

切换到相近的语言属于正常情况，例如 TSX 文件在第一个 JSX 标签出现之前是 `typescript`。切换到不相近的语言很少见，并且需要明显更强的依据。

<span id="the-language-does-not-change-after-finalize"></span>

### 调用 `finalize` 后语言没有变化

除非另一种语言明显更合适，否则 `finalize` 保留流式检测的结果。需要忽略之前的结果时，调用 `detectLanguage(code)`。

<span id="the-language-of-the-previous-block-appears"></span>

### 显示了上一个代码块的语言

检测器被重复使用了。对于更长的替换内容，它要等文本增长 256 个字符，或 1/32 的长度（取较大值）后才能发现。请创建新的检测器，或调用 `reset()`。

<span id="the-confidence-is-exactly-08"></span>

### 置信度正好是 0.8

语言的类别已确定，但具体是哪一种还不确定：JavaScript 或 TypeScript，C 或 C++，CSS、SCSS 或 Less。需要准确的语言时，查看 `candidates`。

<span id="how-it-works"></span>

## 工作原理

1. 有效的 JSON 对象和数组返回 `json`，置信度为 0.98。
2. 移除嵌套代码围栏中的内容。
3. 每条规则为一些语言加分，为另一些语言减分。
4. 得分最高的语言置信度达到 0.8 时返回。

<span id="scoring"></span>

### 评分

- **置信度**：由得分（55%）、领先幅度（30%）和依据的多样性（15%）决定。只有一处匹配时上限为 0.72，很短的代码会降低置信度。
- **决定性规则**：只有一种语言匹配这类规则并且得分领先时，置信度提高到 0.95。
- **排除语言**：三条规则根据代码开头排除语言：`<script>`、`<?php` 和三引号文档字符串。
- **平分**：先比较依据数量，再比较流行度（2026 年 9 月的 TIOBE 指数，18 种未上榜的语言使用估计值）。
- **相近语言**：JavaScript 与 TypeScript、C 与 C++，以及 CSS、SCSS 与 Less 之间平分时，以 0.8 返回最合适的一种。
- **候选语言**：至少需要 3 分，并达到最高分的 40%。

<span id="streaming-strategies"></span>
<span id="流式策略"></span>

### 流式检测策略

- 置信度更低的结果不会替换已有结果。
- 相近的语言可以互相替换，分组为 JavaScript/TypeScript/JSX/TSX、C/C++/Objective-C、HTML/XML/Vue/Svelte、CSS/SCSS/Less、JSON/YAML/TOML/INI、Bash/PowerShell、Java/Kotlin/Groovy/Scala 和 MATLAB/Julia。
- 文本增长足够多时才重新检测，因此总耗时随文本长度线性增长。
- 新文本不是原文本的延续时，检测器会重置。两次完整比较之间，只比较上次检查过的最后 64 个字符。

<span id="development"></span>

## 开发

<span id="benchmarks"></span>

### 基准测试

下载语料库，然后测量准确率和流式检测：

```bash
node packages/code-language-detector/scripts/fetch-github-corpus.mjs [corpus-dir]
pnpm --filter @ai-markdown/code-language-detector evidence
```

- `scripts/github-tune.tsv` 列出用于设计规则的文件，`scripts/github-holdout.tsv` 列出只用于测量的留出文件。
- 留出文件一旦影响了规则设计，就把列表移到调参集，并重新选择文件，选择时不要运行检测器。
- 默认目录是系统临时目录下的 `code-language-detector-corpus`。用 `CORPUS_DIR` 指定其他目录，用 `CORPUS_FILES_PER_LANGUAGE` 调整流式检测的样本数（默认 25）。
- 每个文件都固定到一个 commit。这些文件保留各自的许可证，不要提交到仓库。

| 数据集 | 检测出语言 | 完全正确 | 正确或相近 | 流式检测时切换 |
| ------ | ---------- | -------- | ---------- | -------------- |
| 留出集 | 74.7%      | 88.5%    | 96.8%      | 2.4%           |
| 调参集 | 78.9%      | 94.1%    | 99.6%      | 0%             |

测试套件还要求在 78 个合成样本上没有误报，且精确率为 100%。目前检测出其中 59 个，另外 19 个必须不返回语言。

<span id="adding-rules"></span>

### 添加规则

1. 在 `src/rules/<language>.ts` 中添加规则。新文件要在 `src/rules/index.ts` 中注册。
2. 在 `src/__tests__/fixtures.ts` 中添加一个样本，并为最容易混淆的语言也添加一个。
3. 运行 `pnpm --filter @ai-markdown/code-language-detector test`。
4. 运行[基准测试](#benchmarks)。两个数据集的流式切换比例都不能上升，留出集的“正确或相近”不能下降。

添加新语言还需要：

- 在 `CodeLanguage` 中添加成员，在 `src/aliases.ts` 中添加名称，在 `src/popularity.ts` 中设置数值
- 有相近语言时，在 `src/families.ts` 中设置分组
- 在两个列表中加入来自不同仓库的文件

<span id="rule-design"></span>
<span id="design-principles"></span>
<span id="设计原则"></span>

### 规则设计

- 不使用 `if`、`class` 等多种语言共有的关键字。
- 对于多种语言共有的语法，给这些语言相同的分数。`int main()` 在 C 和 C++ 中同样常见。
- 为不太可能的语言减分。`interface Foo` 为 TypeScript 加分，为 JavaScript 减分。
- 只有不会出现在其他语言的字符串、注释或导入语句中的写法，才能标记为 `definitive`。
- `excludes` 只用于锚定在代码开头的规则。
- 忽略注释和字符串中的代码，以及 YAML 或 Dockerfile 中的 shell 命令。
- 谨慎使用 `i` 标志。`FROM node:20` 是 Dockerfile，`from os` 是 Python。
- 有两项优化效果不佳：在每个正则表达式之前检查字面量（只快 1.2 倍），以及把输入限制为 6 KB（检出率降低 2 个百分点）。

<span id="versioning"></span>
<span id="版本策略"></span>

## 版本

本包使用独立的版本号。规则变化可能改变部分代码的检测结果。

<span id="license"></span>
<span id="开源协议"></span>

## 许可证

MIT。C、C++ 和 Objective-C 的区分模式以及 MATLAB 的 `%` 注释规则源自 [GitHub Linguist](https://github.com/github-linguist/linguist) 的启发式规则（MIT），归属信息参见 [LICENSE](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE)。
