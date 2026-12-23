# soak 测试覆盖映射

发布 soak 测试将有状态的增量实现与更简单的无状态 oracle（参考实现）进行比对。仅当优化路径确实被执行时，相等的断言才具有实际意义。因此，每个条目都同时记录了 oracle 以及反虚无条件（anti-vacuity condition）——即受测路径确实参与计算的可测量要求。

机器可读的配置源文件是 [`scripts/soak/coverage-map.json`](../../../../scripts/soak/coverage-map.json)。其验证脚本 [`assert-coverage-map.mjs`](../../../../scripts/soak/assert-coverage-map.mjs) 会检查引用的源码与测试用例是否存在，并确保每个发布测试分支都有明确的归属。

<span id="coverage-by-optimization"></span>

## 按优化特性的测试覆盖

| 条目           | 无状态 oracle                                 | 发布测试分支            | 反虚无条件要求                                                                 |
| -------------- | --------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------ |
| 增量解析       | 全新全量解析                                  | `fuzz`、`state`         | 增量帧比例、引用修复、关闭数学时的拼接、生成族底线；每种状态变化之后的增量帧数 |
| 恢复冻结扫描   | 全新边界扫描                                  | `fuzz`、`census`        | 非零参与度与穷尽 P3                                                            |
| 冻结方向       | 追加危险后续内容之后的全量解析                | `dir`、`oracle`         | 边界与文档探测底线                                                             |
| 任务列表释放   | 追加后到的定义、setext 或表格行之后的全量解析 | `fuzz`、`dir`           | 释放过任务项的文档数                                                           |
| 定义标签扫描器 | 全量 `collectDefLabels` 解析                  | `scanner`、`state`      | 四种语法组合下各自的跳过次数与续扫次数                                         |
| 虚拟定义的收尾 | 无状态 `phantomSuffixCloser`                  | `state`                 | 需要收尾的后缀数、被撤回的标签数                                               |
| LaTeX 预处理器 | 无状态 `preprocessLaTeX`                      | `latex`、`state`        | 每种配置下的冻结、回退与组合接缝底线；冻结之后的内容替换                       |
| 流式公式预览   | 可见的 KaTeX 内容及全新计算结果               | `math-preview`、`latex` | 跨分块保留排版进展，受保护正文保持完整                                         |

这八个测试分支名称是测试运行器的标识符，并非可互换的测试分类。例如，恢复扫描器同时由随机拼接流与有界穷尽普查进行测试；定义扫描器拥有独立的测试分支，因为其配置与输出契约与渲染解析器不同。

`state` 分支覆盖只追加的数据流到达不了的部分：缓存状态何时必须丢弃。其他随机分支都是在同一套配置下输入一份不断变长的文档（`latex` 还会重放较早的快照）。`state` 的每个会话则混合追加、改写回答、修改中间内容、撤回空行、切换配置、丢弃已有语法树，以及其他分块的标签到来和消失。每一步之后，解析器、标签扫描器和虚拟定义收尾的结果都必须与重新计算一致。另一项属性检查在同一个 LaTeX 预处理器里用一份流替换另一份流。每个分片的种子为基础种子加 600 再加分片编号。`FUZZ6` 控制每项的样本数，正式发布至少 4,000，smoke 为 300。回放时保留基础种子、分片数和样本数，设置 `SOAK_PROFILE=smoke RUN_KIND=replay LEGS=state`。

<span id="adding-or-changing-an-entry"></span>

`math-preview` 每个分片运行两项属性检查，种子为基础种子加 500 再加分片编号。`FUZZ5` 控制每项的样本数，正式发布要求至少 4,000，smoke 采用 1,000。缺少任何一个分支的报告，两套配置都不接受。回放时保留基础种子、分片数和样本数，设置 `SOAK_PROFILE=smoke RUN_KIND=replay LEGS=math-preview`。失败记录包含输入、分块和首个异常前缀，fast-check 报告另含缩减路径。

复现单条失败时，在仓库根目录执行错误中附带的命令，使用该分片运行记录里的原始 `FUZZ_SEED` 和 `FUZZ_RUNS`。负例会用 `FUZZ_SEED ^ 0x3344` 计算 fast-check 内部种子，直接传入这个内部种子会重复转换。每个 `math-preview-<shard>.log` 记录实测检查点、渲染次数、冻结前缀和样本差异。重复检查同一位置可能看到相同的排版。

## 新增或修改条目

每个有状态或增量条目都必须指明其无状态 oracle、CI 测试用例、发布 soak 测试分支以及反虚无条件。在引入优化时应同步添加该映射，随后确认对应的测试在可能产生陈旧状态的中间快照处比对了输出结果。

在植入故障能使属性断言或参与度断言失败之前，新增的条目是不完整的。如果实现在每一帧都静默回退，仅仅与参考实现比对仍可能保持通过状态。反之，单独的覆盖率计数器也无法证明正确性。必须同时保留两项检查，并在因失败发现新的输入族时记录回归测试夹具。

<span id="run-profiles-and-evidence"></span>

## 运行配置与测试证据

开发环境运行使用 `SOAK_PROFILE=smoke`。使用先前发现的种子进行诊断重跑时，额外设置 `RUN_KIND=replay`。这些运行有助于排查故障；切勿将其作为全新的正式发布测试轮次提交。

增量相关的各条 leg 每轮只运行一种引用规则，由 `REFERENCES` 选择（默认 `optimistic`，也可设为 `l4`），并作为 `references` 参数记录在 manifest 中。每个任务通过 `INCREMENTAL_REFERENCES` 接收该值。发布 profile 要求 `optimistic`，即流水线会话实际发布的规则；L4 规则仍由 CI 中的 engine 测试套件覆盖。

只有完整的发布配置才能生成发布合格（PASS）结论。运行器会输出 `.soak-logs/<run-id>/manifest.json` 与 `result.json`，其中记录了聚合器所需的运行标识与测试结果。在代码库根目录下检查完整或拆分后的测试结果：

```sh
node scripts/soak/soak-aggregate.mjs \
  .soak-logs/<main-run-id> .soak-logs/<census-run-id>
```

请将占位符目录替换为实际的运行目录。切勿根据部分通过的日志就推断发布合格：聚合器会跨所有必需的测试分支与拆分运行综合检查测试证据。针对单个失败种子进行诊断的重放测试不能替代使用全新随机种子的完整发布配置测试。

<span id="related-records"></span>

## 相关记录

[前缀冻结实验](../../../../packages/engine/src/experiments/prefixFreeze/README.md)阐述了边界研究与验证技术栈的演进历程。[架构设计全景](architecture.md)指明了生产流水线架构。发布说明中的历史 soak 测试规模描述的是当时的特定发布；当前的覆盖映射表与运行器定义了当前的发布契约。

<span id="when-a-release-needs-engine-soak"></span>

## 何时发布需要 engine 的 soak 测试

这八个测试分支执行的是 engine 测试。它们并不直接验证 core 的状态管理或框架适配器。仅限于 core、React、Vue、Mantine、文档或包版本元数据的改动，使用其对应的 CI 门禁进行验证，本身不需要额外启动 engine 的 soak 测试轮次。

`rehype-katex-v1.0.0` 等独立包标签不发布 engine。发布 CI 通过 `--release-tag` 识别这类标签，跳过完整 engine soak 及其审批，保留常规发布检查和按需运行的有界 smoke。下一次联合发布仍从上一个联合发布标签起累计评估所有改动，包括已独立发布的改动。

`pnpm check:soak-impact` 比较已提交的候选版本与最近的前序统一版本发布标签。可用 `--base <commit-or-tag> --head <commit>` 检查指定祖先区间。PR CI 累计评估检出的合并候选版本，发布 CI 重新评估最终候选版本。报告分别列出**需要完整 soak 的原因**和**需要有界 smoke 的原因**：

| 变更                                                                                                                                | 所需验证                                     |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 测试分支会加载的 engine 源码、生成器与 oracle；插件实现、语料、构建配置与依赖、采样预算或发布契约                                   | 本地完整 release-profile soak 与发布审批     |
| 八个入口测试文件的可执行代码、`soak.sh`、`soak-contract.mjs` 或 `test-inventory.json`                                               | 同时运行八项 smoke 和完整发布测试            |
| Vitest 及其执行依赖、包管理器/安装机制、验证任务的 Node 版本、执行器/报告工具，或字面量缓存/并发/超时设置                           | 自动运行八项 smoke（`pnpm test:soak-smoke`） |
| 没有测试分支加载的 engine 源码、core/适配器/UI/文档、普通单测、基准测试、独立 evidence、Stryker 工具、影响判定/审批规则及其控制测试 | 对应的常规 CI 检查                           |

某个 engine 源文件是否被测试分支加载，是计算出来的，不靠人工清单。判定会从八个入口测试文件出发，沿运行时导入遍历变更前后的 engine 源码。两边都到达不了的文件，不会改变 soak 能观察到的任何结果，例如文档注册表和平滑输出控制器，它们由 CI 中各自的测试覆盖。如果导入关系无法完整解析，任何 engine 源码变更都要求完整 soak。

单独升级测试框架不会使 engine 的大规模随机/穷举覆盖失效，但必须证明新工具能正确执行全部八项测试。smoke 使用两个分片、两个 worker、固定重放种子、每项 fuzz 1,000 个样本（`state` 为 300 个）、oracle 100 个样本，以及 K=2 的 census/name 范围。它保留原有断言与防空转阈值，并校验测试数量、实际环境和结构化报告，不能替代完整的新种子发布测试。CI 和发布验证均按判定自动执行 smoke，失败会阻止验证通过。若同时存在两类变更，CI 跑 smoke，完整发布门禁也仍然生效。

依赖影响沿历史 lockfile 的传递依赖和本地工作区依赖追踪。运行时与生成器依赖优先，即使测试工具也使用它们。完整依赖图只排除已知开发测试工具与 `@types/*`；未知的 engine 开发依赖仍视为有影响。仅影响 Stryker 的补丁与无关 override 不触发 soak；影响 engine/构建图的补丁需要完整 soak，影响执行工具的补丁需要 smoke。解析策略以 frozen lockfile 的实际依赖图为准。排除 engine 工作区 或无法解析依赖影响时保守要求完整 soak。engine 引用的生成器即使在 `packages/engine` 之外，其源码变化也会被追踪。`corpus/documents` 属于验证输入，不是普通文档。

八项测试使用 `packages/engine/vitest.config.ts`。仅字面量缓存、worker、并行和超时设置可单独走 smoke；setup、alias、测试筛选、计算表达式与未知配置变化仍要求完整 soak。根目录/Storybook、独立插件单测、基准测试、mutation 与独立 evidence 配置由各自 CI 验证。控制测试检查 engine 与插件模块没有导入被排除的测试/基准测试/evidence 入口。注释和被擦除的 TypeScript 类型不触发 soak。

CI 和发布验证均运行 `pnpm check:soak-coverage`，即使本次变更无需启动 smoke 或完整测试。每项 `@soak-entry` 标记必须位于清单指定的源码文件中，清单还须列出各分支实际执行的测试文件。

判定规则和控制测试由 `pnpm test:soak-control` 验证；算法 soak 本身不会执行这些规则。执行器、元数据和聚合工具变化另需 smoke。采样脚本、共享 soak 契约、release profile 和未知 soak 脚本仍触发完整测试。Node 固定版本按 engine 验证任务（含 matrix）比较，无关文档任务不触发 smoke；删除或更名验证任务需要兼容性验证。

CI 分别显示 **FULL required before release**、**SMOKE verified** 或 **NOT REQUIRED**。判定或 smoke 失败会使检查失败。成功的判定不代表完整 soak 已通过。没有前序发布标签时需要初次完整验证，非法 Git 区间会使检查失败。仅完整 soak 要求会触发现有的人工发布审批。

验证已提交的发布候选版本和本地完整测试证据：

```sh
pnpm check:release-soak --evidence .soak-logs/<run-id>
```

发布验证始终使用干净检出的 `HEAD` 及其前序统一版本发布标签；它不接受自定义的基准或候选版本覆盖参数。探索性的区间比对请使用 `check:soak-impact`。对于拆分运行的测试轮次，可在 `--evidence` 后指定多个目录。该命令会检查发布配置，并要求每个受测提交都必须是候选版本的祖先提交，且中间不存在影响 engine 的改动。文档、适配器或仅工具变化可复用有效的完整测试证据；工具变化还必须通过有界 smoke。新增影响 engine 的改动则需要启动全新的完整测试轮次。分类器判定需要时，本地发布验证器也会运行 smoke。请妥善保存测试清单与报告以供发布审查人员查验。它们是生成的测试证据，不是需要提交到代码库的源文档。

<span id="manual-release-approval"></span>

## 人工发布批准

发布工作流首先完成其自动化质量检查，并在工作流摘要中报告对比基准、候选提交 SHA 以及 soak 测试触发原因。如果需要 soak 测试，一个独立的任务会等待 GitHub 环境 `soak-approval` 的人工审批。发布取决于自动化验证的通过，并在需要时取决于人工审批的通过。被拒绝、取消或缺失的审批均无法完成发布。对于没有 engine 影响的发布，会自动跳过该审批任务。

在批准之前，审查人员必须确认候选版本已通过 `pnpm check:release-soak` 校验，且完整的全新测试轮次已顺利通过所有必需的测试分支。在审批评论中注明受测的提交 SHA、测试运行标识符以及报告位置或结果摘要。批准即代表对测试证据进行了核验；CI 不会主动去检查仅保存在开发者本地机器上的文件。如果测试证据未通过，请拒绝该任务，并在修复候选版本后重新启动发布流程。

代码仓库管理员必须配置 **Settings → Environments → soak-approval → Required reviewers**。仅仅在 YAML 中引用该环境并不会开启必需的人工审查。当前的维护模式允许发布发起人自行审批其运行；管理员绕过机制已被禁用。审批任务与 npm 发布任务相互独立，因此不会为现有的 npm Trusted Publisher 配置增加环境要求。手动执行发布恢复同样遵循该门禁。
