# 语言检测规则

[`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) 根据语法特征评分，依据不足时返回 `language: null`。

<span id="how-it-works"></span>

## 工作原理

1. 长度不超过 2,000,000 个字符的有效 JSON 对象和数组返回 `json`，置信度为 0.98。
2. 其他情况下，检测器先清空嵌套代码围栏中的内容，保留围栏所在行。
3. 按匹配的规则加分或减分。代码超过 20,000 个字符时，只对开头和结尾各 10,000 个字符评分。
4. 得分最高的语言置信度达到 0.8 时返回。

<span id="scoring"></span>

### 评分

- **置信度**：由得分（55%）、领先幅度（30%）和依据的多样性（15%）决定。只匹配一条规则时上限为 0.72。代码少于 30 个字符时，置信度再降低 20%。
- **决定性规则**：如果剩余语言中只有一种匹配这类规则，且排名第一，经过上述调整后的置信度至少为 0.95。
- **排除语言**：三条规则根据代码开头排除语言：`<script>`、`<?php` 和三引号文档字符串。
- **平分**：先比较依据数量，再比较流行度（2026 年 9 月的 TIOBE 指数，18 种未上榜的语言使用估计值）。
- **相近语言**：如果前两名同属 JavaScript、C 或 CSS 家族，且置信度低于 0.8，检测器会把第一名与族外得分最高的语言比较。重新计算的置信度达到 0.8 时，以 0.8 返回第一名。
- **候选语言**：至少需要 3 分，并达到最高分的 40%。

<span id="streaming-strategies"></span>
<span id="流式策略"></span>

### 流式检测策略

检测器把相近的语言归为同一族，包括 JavaScript/TypeScript/JSX/TSX、C/C++/Objective-C、HTML/XML/Vue/Svelte、CSS/SCSS/Less、JSON/YAML/TOML/INI、Bash/PowerShell、Java/Kotlin/Groovy/Scala 和 MATLAB/Julia。其他语言各自成一族。

- 追加代码时，`update` 忽略置信度更低的结果。默认比上次检测时至少增长 80 个字符且增长比例达到 50% 才会重新检测。置信度达到 0.9 时锁定结果。
- 即使结果已锁定，`finalize` 也会重新检测整个代码块。同族结果即使置信度更低也会采用，未检出语言时保留之前的语言。
- 两个方法在跨族切换时都要求置信度至少提高 `familySwitchMargin`（默认 0.1）。
- 替换代码块时调用 `reset()`。两次完整前缀比较之间，文本增长 256 个字符或上次检查长度的 1/32（取较大值）后，检测器才会核对上次检查过的末尾 64 个字符。

<span id="benchmarks"></span>

## 基准测试

在仓库根目录运行以下两条命令。下载脚本默认在系统临时目录下的 `code-language-detector-corpus` 中**删除并重建**清单对应的 `<split>/<language>` 子目录。

```bash
node packages/code-language-detector/scripts/fetch-github-corpus.mjs
pnpm --filter @ai-markdown/code-language-detector evidence
```

- 如需更换目录，运行两条命令前先用 `export` 将 `CORPUS_DIR` 设为专用目录的绝对路径，在 `node` 命令末尾加上 `"$CORPUS_DIR"`。基准测试直接读取环境变量。
- `CORPUS_FILES_PER_LANGUAGE` 限制流式检测中每种语言的文件数（默认 25）。同一种语言中，前三个非空行相同的文件只计一次。
- 在 `packages/code-language-detector/` 下，`scripts/github-tune.tsv` 列出用于设计规则的文件，`scripts/github-holdout.tsv` 列出只用于测量的留出文件。
- 留出文件一旦影响了规则设计，就把列表移到调参集，并重新选择文件，选择时不要运行检测器。
- 每个文件都固定到一个 commit。这些文件保留各自的许可证，不要提交到仓库。

留出集的结果和统计口径见[准确率](../../../../packages/code-language-detector/README.md#accuracy)。调参集中有 78.9% 的片段检出了语言，其中 94.1% 完全正确，99.6% 命中同一语言家族。流式检测期间没有文件出现跨族误判。

测试套件还要求在 78 个合成样本上没有误报，且精确率为 100%。目前检测出其中 59 个，另外 19 个必须不返回语言。

<span id="adding-rules"></span>

## 添加规则

1. 在 `src/rules/<language>.ts` 中添加规则。新文件要在 `src/rules/index.ts` 中注册。
2. 在 `src/__tests__/fixtures.ts` 中添加一个样本，并为最容易混淆的语言也添加一个。
3. 运行 `pnpm --filter @ai-markdown/code-language-detector test`。
4. 运行[基准测试](#benchmarks)。两个数据集中，流式检测期间曾出现跨族误判的文件比例都不能上升。逐一检查受影响的语言，确保留出集上单次检测的同族精确率（`loose`）不下降。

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
