# @ai-markdown/code-language-detector

[文档](https://ai-markdown.github.io/docs/plugins/code-language-detector/) · [示例](https://ai-markdown.github.io/examples/) · [官网](https://ai-markdown.github.io/)

[![@ai-markdown/code-language-detector latest](https://img.shields.io/npm/v/@ai-markdown/code-language-detector/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector?activeTab=versions)
[![@ai-markdown/code-language-detector monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/code-language-detector?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/code-language-detector)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE)

识别没有语言标记的代码块，或将围栏上的语言名称转换为 Shiki 或 highlight.js 使用的名称。检测函数同步执行，支持 [42 种语言](#supported-languages)，没有运行时依赖。

React、Vue 和 Mantine 的[代码块组件](https://ai-markdown.github.io/docs/guides/code-blocks/)已内置检测功能。编写自己的高亮器或[流式渲染器](#streaming)时可以单独安装。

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

优先使用代码围栏上的语言标记。没有标记时，可以把下面的示例保存为 `detect.mjs`，用 Node.js 22.12 或更高版本运行 `node detect.mjs`。

```js
import { detectLanguage } from '@ai-markdown/code-language-detector';

for (const code of ['fn main() {\n    let mut total = 0;\n}', 'x = 1']) {
  const result = detectLanguage(code);
  console.log(result.language ?? 'text');
}
```

```text
rust
text
```

第一段包含 Rust 的 `let mut`。多种语言都能写 `x = 1`，因此第二次检测的 `language` 为 `null`，示例将其作为纯文本处理。[检测结果](#detection-result)还会列出候选语言。检测到的 `CodeLanguage` 与 Shiki 的语言 ID 一致。

<span id="choose-a-function"></span>

### 选择函数

| 输入                 | 使用                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------- |
| 代码围栏上有语言名称 | [`normalizeHighlightJsLanguage` 或 `normalizeShikiLanguage`](#normalizing-language-names) |
| 没有名称的完整代码   | `detectLanguage`                                                                          |
| 尚未写完的代码       | [`StreamingLanguageDetector`](#streaming)                                                 |
| 每次渲染都相同的代码 | [`DetectionCache`](#cache)                                                                |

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

- 传入目前收到的全部代码，不要只传新增部分。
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

把围栏上的语言名传给 `info`，没有标注时传空字符串，让检测器识别语言。按需安装所用的高亮器。

### highlight.js

```bash
pnpm add highlight.js
```

在显示 HTML 的页面加载主题样式，例如 `highlight.js/styles/github.css`。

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

```bash
pnpm add shiki
```

```ts
import { bundledLanguages, codeToHtml } from 'shiki';
import { detectLanguage, normalizeShikiLanguage } from '@ai-markdown/code-language-detector';

export function highlight(code: string, info: string) {
  const language = info || detectLanguage(code).language;
  const name = language ? normalizeShikiLanguage(language) : 'text';
  return codeToHtml(code, { lang: name in bundledLanguages ? name : 'text', theme: 'github-light' });
}
```

名称转换函数只返回名称。请先确认高亮器已加载对应的语法，缺少时显示为纯文本。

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

留出集包含 236 个公开仓库中的 504 个文件，每种语言 12 个。规则从未针对这些文件调整。同族命中包括语言完全正确和识别为相近语言，例如把 TypeScript 识别为 JavaScript。

| 单次检测，取文件开头 8 到 35 行 | 结果  | 统计范围                  |
| ------------------------------- | ----- | ------------------------- |
| 检测出语言                      | 74.7% | 符合条件的全部 502 个片段 |
| 语言完全正确                    | 88.5% | 检测出语言的片段          |
| 同族命中                        | 96.8% | 检测出语言的片段          |

流式检测经过筛选和去重，计入 457 个文件。逐行传入每个文件的前 40 行，再对这部分内容调用 `finalize`。

| 流式检测                                              | 结果                               |
| ----------------------------------------------------- | ---------------------------------- |
| `update` 期间至少一次命中同族                         | 85.8% 的文件                       |
| `finalize` 后命中同族                                 | 90.8% 的文件                       |
| `update` 期间首次命中同族的行号（仅统计命中过的文件） | 第 7 行（中位数），第 27 行（p90） |
| `update` 期间曾出现跨族误判，包括首次就误判           | 2.4% 的文件                        |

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

- **没有类型注解的 TypeScript** 可能被识别为 `javascript`。同时也是有效 C 代码的 C++ 可能被识别为 `c`，简单的 SCSS 或 Less 可能被识别为 `css`。
- **HTML 和 XML** 容易混淆，例如 SVG。建议两者使用同一种语法。
- **从文件中间截取的代码** 准确率较低，例如含有大段 SQL 字符串的 Python。
- **`build.gradle.kts`** 会检测为 `groovy`。
- **较长的输入** 只对开头和结尾各 10,000 个字符评分。评分前，检测器会尝试完整解析不超过 2,000,000 个字符的 JSON 对象和数组。

<span id="faq"></span>
<span id="footguns"></span>
<span id="避坑指南"></span>

## 常见问题

<span id="the-language-is-null"></span>

### 语言为 `null`

`npm install foo` 等简短或通用的代码依据不足，显示为纯文本即可。只有掌握文件名等其他信息时，才使用 `candidates`。

<span id="the-language-stays-null-while-streaming"></span>

### 流式检测时语言一直为 `null`

传入目前收到的全部代码。只传新增部分可能导致检测器重置或沿用过时的结果。

<span id="the-language-changes-while-streaming"></span>

### 流式检测时语言发生变化

TSX 文件可能先被识别为 `typescript`，等 JSX 标签出现后再变为 `tsx`。追加代码时，`update` 会忽略置信度更低的结果。

<span id="the-language-does-not-change-after-finalize"></span>

### 调用 `finalize` 后语言没有变化

如果完整代码未能检出语言，`finalize` 会保留之前的语言。同族结果即使置信度更低也会采用，跨族切换仍要求置信度至少提高 `familySwitchMargin`。需要忽略之前的结果时，调用 `detectLanguage(code)`。

<span id="the-language-of-the-previous-block-appears"></span>

### 显示了上一个代码块的语言

替换代码块时，请创建新的检测器或调用 `reset()`。较长的替换内容可能要等到下次增长达到阈值、检查末尾字符或调用 `finalize` 时才会被发现。

<span id="the-confidence-is-exactly-08"></span>

### 置信度正好是 0.8

0.8 是返回语言的置信度门槛。这个值可能来自四舍五入，也可能是从 C 和 C++ 等相近语言中选出一种时给出的。需要区分时，结合 `candidates` 和文件扩展名判断。

<span id="development"></span>
<span id="how-it-works"></span>
<span id="scoring"></span>
<span id="streaming-strategies"></span>
<span id="流式策略"></span>
<span id="benchmarks"></span>
<span id="adding-rules"></span>
<span id="rule-design"></span>
<span id="design-principles"></span>
<span id="工作原理"></span>
<span id="评分"></span>
<span id="流式检测策略"></span>
<span id="基准测试"></span>
<span id="添加规则"></span>
<span id="规则设计"></span>
<span id="设计原则"></span>

## 开发

评分方式、基准测试和添加规则的方法参见[语言检测规则](https://ai-markdown.github.io/docs/guides/language-detection-rules/)。

<span id="versioning"></span>
<span id="版本策略"></span>

## 版本

本包使用独立的版本号。规则变化可能改变部分代码的检测结果。

<span id="license"></span>
<span id="开源协议"></span>

## 许可证

MIT。C、C++ 和 Objective-C 的区分模式以及 MATLAB 的 `%` 注释规则源自 [GitHub Linguist](https://github.com/github-linguist/linguist) 的启发式规则（MIT），归属信息参见 [LICENSE](https://github.com/ai-markdown/ai-markdown/blob/main/packages/code-language-detector/LICENSE)。
