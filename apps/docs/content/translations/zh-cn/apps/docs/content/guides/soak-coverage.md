# soak 测试覆盖映射

发布 soak 用大量随机会话运行优化后的代码，并在每一步与不保留状态的简单实现对比。本页写给修改这些优化的贡献者，以及审批发布的维护者。这些检查对应用意味着什么，见[验证与实测](verification.md#update-correctness)。

| 你想                      | 前往                                                   |
| ------------------------- | ------------------------------------------------------ |
| 判断某项改动是否需要 soak | [何时发布需要 soak 测试](#when-a-release-needs-soak)   |
| 快速试跑，或重放一次失败  | [试跑、重放与发布运行](#smoke-replay-and-release-runs) |
| 判断别人给出的报告        | [读懂一份通过报告](#read-a-passing-report)             |
| 为新的优化补充覆盖        | [新增或修改条目](#adding-or-changing-an-entry)         |
| 审批发布                  | [人工发布批准](#manual-release-approval)               |

如果优化路径根本没有运行，输出相同也说明不了什么。因此，下表的每个条目都写明两件事：与哪个简单实现对比（即 oracle），以及用什么可测量的指标证明优化确实生效（即反虚无条件）。

机器可读的配置源文件是 [`scripts/soak/coverage-map.json`](../../../../scripts/soak/coverage-map.json)。验证脚本 [`assert-coverage-map.mjs`](../../../../scripts/soak/assert-coverage-map.mjs) 检查引用的源码与测试是否存在，以及每个发布测试分支是否都有归属。

<span id="coverage-by-optimization"></span>

## 按优化特性的测试覆盖

| 条目           | 无状态 oracle                                    | 发布测试分支            | 反虚无条件要求                                                                 |
| -------------- | ------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------ |
| 增量解析       | 全新全量解析                                     | `fuzz`、`state`         | 增量帧比例、引用修复、关闭数学时的拼接、生成族底线；每种状态变化之后的增量帧数 |
| 恢复冻结扫描   | 全新边界扫描                                     | `fuzz`、`census`        | 非零参与度与穷尽 P3                                                            |
| 冻结方向       | 追加危险后续内容之后的全量解析                   | `dir`、`oracle`         | 边界与文档探测底线                                                             |
| 任务列表释放   | 追加后到的定义、setext 或表格行之后的全量解析    | `fuzz`、`dir`           | 释放过任务项的文档数                                                           |
| 定义标签扫描器 | 全量 `collectDefLabels` 解析                     | `scanner`、`state`      | 四种语法组合下各自的跳过次数与续扫次数                                         |
| 虚拟定义的收尾 | 无状态 `phantomSuffixCloser`                     | `state`                 | 需要收尾的后缀数、被撤回的标签数                                               |
| LaTeX 预处理器 | 无状态 `preprocessLaTeX`                         | `latex`、`state`        | 每种配置下的冻结、回退与组合接缝底线；冻结之后的内容替换                       |
| 流式公式预览   | 可见的 KaTeX 内容及全新计算结果                  | `math-preview`、`latex` | 跨分块保留排版进展，受保护正文保持完整                                         |
| 分块会话       | 对每个分块单独做 engine 解析，再从语法树解析定义 | `core`                  | 保留已解析块、引用其他分块、失去标签、被发布事件唤醒的帧数                     |
| 块复用         | 从空缓存开始规划并绘制的块                       | `core`                  | 复用块的占比、内容没变却重绘的占比、每种步骤之后的复用情况                     |
| React 更新     | 用相同 props 重新挂载，全量解析且不用块缓存      | `react`                 | 按文本变化种类统计的未动块占比与多余重绘占比；共享页脚与来自其他分块的链接     |
| Vue 更新       | 用相同 props 重新挂载，全量解析且不用块缓存      | `vue`                   | 按文本变化种类统计的未动块占比与多余重绘占比；共享页脚与来自其他分块的链接     |

这些测试分支名称是测试运行器的标识符，并非可互换的测试分类。例如，恢复扫描器同时由随机拼接流与有界穷尽普查进行测试；定义扫描器拥有独立的测试分支，因为其配置与输出契约与渲染解析器不同。

`state` 会话混合追加、改写回答、修改中间内容、撤回空行、切换配置、丢弃语法树，以及增减其他分块的标签。每一步都将解析器、标签扫描器和虚拟定义收尾的结果与重新计算的结果对比。另一项属性检查会在同一 LaTeX 预处理器中用一份流替换另一份流。

`core`、`react`、`vue` 共用 `tests/sessions/sessions.ts`。一到两份文档的多个分块在相互引用的同时，流式增长、改写、新增、移除、换序、隐藏或切换配置。`core` 用最小宿主检查引用解析、块规划和重绘。两个适配器用 `tests/sessions/renderSessions.ts` 在每一步对比已挂载组件和使用相同 props 重新挂载的结果。`math-preview` 对每个种子运行正反两项属性检查，失败报告会给出首个出错的前缀、原始输入和分块大小。

<span id="smoke-replay-and-release-runs"></span>

## 试跑、重放与发布运行

要在固定输入上试跑全部 11 个分支，请先构建各包，再从仓库根目录运行 `pnpm test:soak-smoke`。验证发布候选时，先提交改动，再依次执行以下命令。

```sh
pnpm soak plan
pnpm soak run
pnpm soak status --watch
```

`plan` 只读本地历史，单列尚未提交的改动，不预约种子，也不连接其他机器。`run` 要求工作区干净。主控在项目锁内检查已有工作，在独立目录检出提交，按锁文件安装依赖、构建并检查执行环境，然后才启动新计划。默认只用本机。可加 `--workers 8` 限制本机并发，或加 `--detach` 在后台运行。在另一终端用 `status` 查看批次、各包的运行 ID、已核验任务数和机器状态。退出观察命令不会停止主控。

**执行机工具版本。** 本机和远端均优先沿用当前兼容的 Node 版本。不兼容时可回退到本机已安装的受测提交 `.nvmrc` 指定版本。Engine 和 Core 接受同时满足构建和测试工具要求的 `^22.18.0 || ^24.11.0 || >=26.0.0`。React 和 Vue 的渲染会话使用 jsdom 30.1.3，因此要求 `^22.22.2 || ^24.15.0 || >=26.0.0`。全局 pnpm 版本不限，项目实际使用的版本必须与受测提交的 `packageManager` 字段一致。每台机器都须独立构建并通过固定的行为探针，才能领取任务。

**按需加入 SSH 机器。** 仅选择受信任、可接收仓库历史并运行候选代码的机器。SSH 别名应支持非交互登录，机器上需具备 Git、Node 和 pnpm。主控通过 Git bundle 将提交传入独立目录，并比对各机的构建和探针结果。以下命令用 `infra` 举例。

在干净的 checkout 中运行 `node scripts/soak/compare.mjs probe --host infra`，让两台机器各用同一批固定输入，按探测预算跑完四包 11 类任务。命令会记录双方的运行时版本，核对构建、输入、覆盖和用例结果。结果仅用于诊断。日常多机执行时，主控将队列中的任务分给各自兼容的机器。

```sh
pnpm soak run --workers 8 --host infra:6
pnpm soak host limit infra 4 --batch BATCH_ID
pnpm soak host remove infra --batch BATCH_ID
pnpm soak host add infra --batch BATCH_ID
```

每台机器加入时按有效 CPU 核数和可用内存确定一次并发数。主控为系统预留 1 个核和 1 GiB 内存，每个槽位按 1.5 GiB 计算。资源较少的机器通过准入后至少可运行 1 个任务。调度器优先填满合格机器的空位，仅使用该机同类别、同预算、同并发下已核验的耗时修正估算。准入探针只核对行为。心跳、任务完成和重试都不会改变并发数。

用 `--workers` 限制本机并发，用 `--host infra:6` 限制远端并发。调低上限时，在途任务可继续完成。`pnpm soak host limit infra auto --batch BATCH_ID` 恢复该机加入时确定的并发数。移除后重新加入会重新评估资源。

移除机器默认等待在途任务完成，加 `--now` 可请求立即停止。错过一次 15 秒心跳就暂停向该机派发新任务。60 秒租约到期会请求停止。失联本身无法证明任务已停止或通过。

**任务进度。** 估时只用于调度和预计剩余时间。只要阶段计数持续增加，任务就可以继续执行。连续 2 分钟无进展时，`status` 显示 `stalled`。连续 15 分钟无进展时，执行端停止任务并记录 `timeout`。重复计数和 SSH 心跳不能重置停滞计时。每个任务因停滞或确认内存耗尽而自动重试的机会合计只有一次。重试优先选其他有空位的合格机器。smoke、probe 和 replay 同样检查停滞。普通 Vitest 测试保留原有用例时限。

**实时状态与恢复。** 主控从内存提供进度和预计剩余时间。主控不可达时，`status` 显示最近一次提交的状态。派发授权、失败事件、回执和控制决策在重启后仍可恢复。每个任务的日志保留已知 KaTeX 重复警告的首条内容和出现次数。

**构建检查。** 执行端在隔离目录内完整计算构建摘要，把独占的输入文件设为只读。每个任务在测试前后检查文件清单、文件身份、时间戳、权限和工作区依赖链接。元数据变化或无法可靠复用时，重新核对完整内容。开发模式始终执行完整检查。

**远端结果回传。** 连接中断或连续 2 分钟没有收到新字节时，主控自动重新获取同一次尝试的原件一次。SSH 心跳不能重置回传计时。再次中断后保留未决状态，等待对账。回传重试不会重新执行测试。主控核验成功并提交账本后，向远端确认回执。远端收到确认后清理对应成功副本，保留派发记录。失败、中断和未决尝试仍保留原件。

**暂停和续跑。** `pnpm soak pause --batch BATCH_ID` 停止派发新任务，等待在途任务结束。加 `--now` 或在前台主控按 Ctrl-C 可请求立即中断。用 `pnpm soak resume --batch BATCH_ID` 复核原任务的回执，再按原提交续跑。远端需重新用 `--host` 指定，尤其是仍有待确认任务的机器。只处理一个包时，用 `RUN_ID` 替换 `--batch BATCH_ID`。确认中断后才可重试，缺少结果的任务仍标为未决。`pnpm soak cancel RUN_ID` 在对账后永久放弃一个未完成的包计划。其成功结果不能复用，种子仍被占用，失败、无效结果和未决项仍保留在历史中。

**调查失败。** 确认失败会停止整批运行。使用 `status` 返回的 ID 查找原始输入和已有的缩减反例。

```sh
pnpm soak failure FAILURE_ID
pnpm soak replay --failure FAILURE_ID
pnpm soak replay --failure FAILURE_ID --target worktree
pnpm soak replay RUN_ID TASK_ID --attempt ATTEMPT_ID
pnpm soak repair --file repair.json
```

先在原提交上重放，再用工作区或指定修复提交验证改动，把触发失败的输入转为回归测试。修复记录要填写 `failureId`、`rootCause`、完整的修复提交 `commit`、`acceptance`、涉及的 `suites` 以及逐包的 `reasons`。有已验证的重放记录时可附上 `replay` ID。主控会根据 Git 复核影响范围。机器永久丢失时，须逐一处置缺少回执的任务并验证原始输入的重放。记录修复后，用 `plan` 查看哪些包需要新的发布证据。

<span id="read-a-passing-report"></span>

**已确认的测试误报。** 产品故障仍须修复实现。复核确认对照测试有误时，在修复记录中填写 `"classification": "test-false-positive"`，并用 `acceptance` 说明独立核验方法。先在原提交上复现同一条断言，再执行 `pnpm soak replay --failure FAILURE_ID --target FIX_COMMIT`，将第二次回放的 ID 填入 `replay`。修复须改动发生失败的测试入口，其他改动仅限同一套件的单元测试。保留原失败记录和两次回放目录供复核。未受影响的计划可以续跑，受影响的套件全部重新开始。

如果后续另一次测试修正改动了同一入口，在新修正提交上回放原失败样本。重新登记原修复时，保留原来的 `commit` 和 `replay`，将新验证通过的回放 ID 填入 `recheck`。保留三份回放记录，在 `suites` 和 `reasons` 中覆盖期间所有改动的影响。受影响套件须在包含新修正的版本上重新运行。

## 读懂一份通过报告

`pnpm soak verify RUN_ID` 可离线独立核验单包归档。请确认受测提交、包名、任务数、`release` 配置和 `fresh` 运行类型。例如，核验通过的 14 个 React 任务覆盖 React 测试组。水合、服务端入口、富组件、Mantine 和浏览器行为还要看各自的 CI 结果。

单份归档无法证明项目历史完整。审批前用[发布验证](#manual-release-approval)一并检查所有受影响包、未解决的失败、必要的 smoke 和实际候选提交。

<span id="adding-or-changing-an-entry"></span>

## 新增或修改条目

每个有状态或增量条目都必须指明其无状态 oracle、CI 测试用例、发布 soak 测试分支以及反虚无条件。在引入优化时应同步添加该映射，随后确认对应的测试在可能产生陈旧状态的中间快照处比对了输出结果。

在植入故障能使属性断言或参与度断言失败之前，新增的条目是不完整的。如果实现在每一帧都静默回退，仅仅与参考实现比对仍可能保持通过状态。反之，单独的覆盖率计数器也无法证明正确性。必须同时保留两项检查，并在因失败发现新的输入族时记录回归测试夹具。

<span id="run-profiles-and-evidence"></span>

## 运行配置与测试证据

每批可以包含多个包，每个受影响包有独立计划。完整运行四个包时，每个分支有 14 个逻辑分片。仅 `latex` 把每个分片拆为四个任务。每个任务分别包含 `soup`、`seam`、`short` 三组各 10,000 个样本，每组每分片合计 40,000 个样本。新增的 `short` 使用独立种子，接缝前填充 1–3 行。各检查点仍与无状态实现对照。`oracle` 每个分片分别运行 20,000 个正常样本和 20,000 个风险样本。每个 `census` 分片完整运行。engine 共 154 个任务，core、React、Vue 各 14 个，共 196 个。

全部预算见[发布配置](../../../../scripts/soak/profiles/release.json)。例如，每个分片中 `core` 运行 4,000 个会话，`react` 和 `vue` 各 1,000 个。增量测试采用 `optimistic` 引用规则，CI 另外覆盖 L4。探针、smoke 和重放用于诊断或兼容性检查。

项目状态默认保存在 `~/.local/state/ai-markdown-soak/<project>/`，同一仓库的关联 worktree 共享。`runs/<runId>/` 下的 `plan.json` 记录输入，`evidence.json` 索引已核验的尝试和覆盖情况。每次尝试的 `attempts/<taskId>/<attemptId>/` 保存回执 `attempt.json`、有序事件 `events.jsonl` 和 `task.log`。通过的尝试还需 `runtime.json` 与 `vitest.json`。请保留这些原件供审批时查阅。`~/.cache/ai-markdown-soak/<project>/` 下的性能缓存可重新生成。

**迁移主控。** 先停止派发，等在途任务结束并处理所有待确认项。主控停止后，用 `pnpm soak backup DESTINATION` 为 `ledger.db` 建立快照，并记录 `runs/`、`checks/` 和 `replays/` 下文件的校验值。复制备份，另行同步所需的 Git 提交与标签。在新机器创建项目状态之前运行 `pnpm soak restore SOURCE`。目标已存在或文件被修改时恢复会拒绝执行。请只保留一份活跃的主控历史，恢复后用 `pnpm soak status` 和 `pnpm soak plan` 核对。

<span id="related-records"></span>

## 相关记录

[前缀冻结实验](../../../../packages/engine/src/experiments/prefixFreeze/README.md)阐述了边界研究与验证技术栈的演进历程。[架构设计全景](architecture.md)指明了生产流水线架构。发布说明中的历史 soak 测试规模描述的是当时的特定发布；当前的覆盖映射表与运行器定义了当前的发布契约。

<span id="when-a-release-needs-soak"></span>

## 何时发布需要 soak 测试

测试分支分为四组。`core`、`react`、`vue` 各有一个同名分支，其余全部测试 engine。一项改动只要求会加载它的那几组，因此改 React 只需要 `react` 分支，改解析器则全部都要：

| 改动的源码                                   | 需要的分支             |
| -------------------------------------------- | ---------------------- |
| 解析用到的 engine 或插件代码                 | 全部                   |
| 只负责协调分块的 engine 代码，例如文档注册表 | `core`、`react`、`vue` |
| core 的规划、复用与会话代码                  | `core`、`react`、`vue` |
| React 或 Vue 的渲染                          | `react` 或 `vue`       |

报告会列出涉及的测试组和需要运行的分支，由 `pnpm soak plan` 自动选择。适配器的 `rich` 入口、服务端入口、浏览器行为、水合、Mantine、文档和包版本元数据不由任何分支覆盖，使用各自的 CI 门禁。

`rehype-katex-v1.0.0` 等独立包标签不发布 engine。发布 CI 通过 `--release-tag` 识别这类标签，跳过完整 engine soak 及其审批，保留常规发布检查和按需运行的有界 smoke。下一次联合发布仍从上一个联合发布标签起累计评估所有改动，包括已独立发布的改动。

`pnpm check:soak-impact` 比较已提交的候选版本与最近的前序统一版本发布标签。可用 `--base <commit-or-tag> --head <commit>` 检查指定祖先区间。PR CI 累计评估检出的合并候选版本，发布 CI 重新评估最终候选版本。报告分别列出**需要完整 soak 的原因**和**需要有界 smoke 的原因**：

| 变更                                                                                                                        | 所需验证                                           |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 测试分支会加载的 engine、插件、core、React、Vue 源码，以及生成器与 oracle；语料、构建配置与依赖、采样预算或发布契约         | 本地完整 release-profile soak 与发布审批           |
| 任一入口测试文件的可执行代码、`coverage.mjs`、`soak-contract.mjs` 或 `test-inventory.json`                                  | 同时运行 smoke 和完整发布测试                      |
| Vitest 及其执行依赖、包管理器/安装机制、验证任务的 Node 版本、执行器/报告工具，或字面量缓存/并发/超时设置                   | 自动运行全部分支的 smoke（`pnpm test:soak-smoke`） |
| 没有测试分支加载的源码、Mantine、样式、文档、普通单测、基准测试、独立 evidence、Stryker 工具、影响判定/审批规则及其控制测试 | 对应的常规 CI 检查                                 |

某个源文件被哪几组加载，是计算出来的，不靠人工清单。判定会从各组的入口测试文件出发，沿运行时导入遍历变更前后的工作区源码。导入其他包的入口时，会走到该入口加载的全部模块，因为构建后的包会把它们全部执行。适配器的 `rich` 入口与任何一组都无关；它们与普通组件共用的部分位于 `@ai-markdown/core/components`，两个适配器的测试组都会加载。任何一组都到达不了的文件，不会改变 soak 能观察到的结果，由 CI 中各自的测试覆盖。如果某一组的导入关系无法完整解析，它可能加载的包一有变更就要求运行该组。

单独升级测试框架不会使 engine 的大规模随机/穷举覆盖失效，但必须证明新工具能正确执行全部测试分支。smoke 使用两个分片共 22 个任务、固定重放种子、每项 fuzz 1,000 个样本（`state` 为 300 个，`core` 为 100 个会话，`react` 和 `vue` 各 40 个）、oracle 100 个样本，以及 K=2 的 census/name 范围。它保留原有断言与防空转阈值，并校验测试数量、实际环境和结构化报告，不能替代完整的新种子发布测试。CI 和发布验证均按判定自动执行 smoke，失败会阻止验证通过。若同时存在两类变更，CI 跑 smoke，完整发布门禁也仍然生效。

依赖影响沿历史 lockfile 的传递依赖和本地工作区依赖追踪。运行时与生成器依赖优先，即使测试工具也使用它们。完整依赖图只排除已知开发测试工具与 `@types/*`；未知的 engine 开发依赖仍视为有影响。仅影响 Stryker 的补丁与无关 override 不触发 soak；影响 engine/构建图的补丁需要完整 soak，影响执行工具的补丁需要 smoke。解析策略以 frozen lockfile 的实际依赖图为准。对 `core`、`react`、`vue`，只计算各自分支实际导入的包及其解析到的全部依赖。排除 engine 工作区或无法解析依赖影响时保守要求完整 soak。engine 引用的生成器即使在 `packages/engine` 之外，其源码变化也会被追踪。`corpus/documents` 属于验证输入，不是普通文档。

每组测试使用所在包自己的 `vitest.config.ts`。仅字面量缓存、worker、并行和超时设置可单独走 smoke；setup、alias、测试筛选、计算表达式与未知配置变化仍要求完整 soak。根目录/Storybook、独立插件单测、基准测试、mutation 与独立 evidence 配置由各自 CI 验证。控制测试检查 engine 与插件模块没有导入被排除的测试/基准测试/evidence 入口。注释和被擦除的 TypeScript 类型不触发 soak。

CI 和发布验证均运行 `pnpm check:soak-coverage`，即使本次变更无需启动 smoke 或完整测试。每项 `@soak-entry` 标记必须位于清单指定的源码文件中，清单还须列出各分支实际执行的测试文件。

判定规则和控制测试由 `pnpm test:soak-control` 验证；算法 soak 本身不会执行这些规则。执行器、元数据和核验工具变化另需 smoke。采样脚本、共享 soak 契约、release profile 和未知 soak 脚本仍触发完整测试。Node 固定版本按 engine 验证任务（含 matrix）比较，无关文档任务不触发 smoke；删除或更名验证任务需要兼容性验证。

CI 分别显示 **FULL required before release**、**SMOKE verified** 或 **NOT REQUIRED**。判定或 smoke 失败会使检查失败。成功的判定不代表完整 soak 已通过。没有前序发布标签时需要初次完整验证，非法 Git 区间会使检查失败。仅完整 soak 要求会触发现有的人工发布审批。

<span id="manual-release-approval"></span>

## 人工发布批准

在干净的工作区检出实际候选提交。若已有本地发布标签，候选提交须与标签一致。手动恢复发布工作流时，检出实际工作流提交，并在两条命令中都加上 `--workflow-sha SHA`。将 `CHECK_ID` 换成首次核验通过后返回的 ID。

```sh
pnpm check:release-soak --tag "$RELEASE_TAG"
pnpm check:release-soak --tag "$RELEASE_TAG" --check CHECK_ID
```

首次检查核验完整计划、未解决的问题和必要的 smoke。若某包加载的输入从受测祖先提交到候选提交都未受影响，可复用该包的通过记录。例如仅修复 React 时，未受影响的 engine 计划仍可能有效。同一包不能跨计划拼接部分结果，重放成功也不能抹去失败。批准前执行第二次检查，过期的摘要会被拒绝。

当发布工作流请求 `soak-approval` 时，请将摘要中的候选提交、基线、所需测试组与本地核验结果逐项比对。批准备注应包含受测 SHA、核验 ID、运行 ID 和证据位置或摘要。请由审查人员核验本地证据，CI 无法读取主控上的文件。核验失败时拒绝审批。必需的审批缺失、被拒绝或取消均会阻止发布。

代码仓库管理员必须配置 **Settings → Environments → soak-approval → Required reviewers**。仅仅在 YAML 中引用该环境并不会开启必需的人工审查。当前的维护模式允许发布发起人自行审批其运行；管理员绕过机制已被禁用。审批任务与 npm 发布任务相互独立，因此不会为现有的 npm Trusted Publisher 配置增加环境要求。手动执行发布恢复同样遵循该门禁。
