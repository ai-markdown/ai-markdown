# 语言检测规则

[`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) 的评分方式，以及测量和添加规则的方法。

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

<span id="benchmarks"></span>

## 基准测试

下载语料库，然后测量准确率和流式检测：

```bash
node packages/code-language-detector/scripts/fetch-github-corpus.mjs [corpus-dir]
pnpm --filter @ai-markdown/code-language-detector evidence
```

- `scripts/github-tune.tsv` 列出用于设计规则的文件，`scripts/github-holdout.tsv` 列出只用于测量的留出文件。
- 留出文件一旦影响了规则设计，就把列表移到调参集，并重新选择文件，选择时不要运行检测器。
- 默认目录是系统临时目录下的 `code-language-detector-corpus`。用 `CORPUS_DIR` 指定其他目录，用 `CORPUS_FILES_PER_LANGUAGE` 调整流式检测的样本数（默认 25）。
- 每个文件都固定到一个 commit。这些文件保留各自的许可证，不要提交到仓库。

留出集的结果见[准确率](../../../../packages/code-language-detector/README.md#accuracy)。调参集的检出率为 78.9%，完全正确率为 94.1%，正确或相近率为 99.6%，流式检测时没有切换到不相近的语言。

测试套件还要求在 78 个合成样本上没有误报，且精确率为 100%。目前检测出其中 59 个，另外 19 个必须不返回语言。

<span id="adding-rules"></span>

## 添加规则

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

## 规则设计

- 不使用 `if`、`class` 等多种语言共有的关键字。
- 对于多种语言共有的语法，给这些语言相同的分数。`int main()` 在 C 和 C++ 中同样常见。
- 为不太可能的语言减分。`interface Foo` 为 TypeScript 加分，为 JavaScript 减分。
- 只有不会出现在其他语言的字符串、注释或导入语句中的写法，才能标记为 `definitive`。
- `excludes` 只用于锚定在代码开头的规则。
- 忽略注释和字符串中的代码，以及 YAML 或 Dockerfile 中的 shell 命令。
- 谨慎使用 `i` 标志。`FROM node:20` 是 Dockerfile，`from os` 是 Python。
- 有两项优化效果不佳：在每个正则表达式之前检查字面量（只快 1.2 倍），以及把输入限制为 6 KB（检出率降低 2 个百分点）。
