# 开发命令

以下命令都在仓库根目录运行。如果你只想在应用中使用 AI Markdown，请从[介绍](../index.md)开始。

<span id="set-up-the-checkout"></span>

## 准备工作区

使用 `.nvmrc` 指定的 Node 版本和 `package.json` 中 `packageManager` 指定的 pnpm 版本，然后安装：

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox webkit
```

第二条命令只有浏览器测试和完整预检需要。只有视觉回归需要 Docker。公开包位于 `packages/*`；Storybook 应用、文档、共享工具、语料和基准测试都是私有工作区。

<span id="start-from-your-change"></span>

## 按改动选择检查

先运行能发现这次改动问题的最小检查，提交 PR 之前再扩大范围。

| 改动                                                  | 先运行                                                                                                     | 在哪里看结果                                                                                                      | 随后                                                                                                                                                                  |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 只改一篇中文指南                                      | `pnpm build:docs`，再运行 `pnpm test:docs`                                                                 | 终端会列出页面和失效的链接或锚点。用 `pnpm preview:docs` 阅读成品                                                 | `pnpm format:check`。不需要构建包                                                                                                                                     |
| 共享会话，例如 `packages/core/src/pipelineSession.ts` | `pnpm test:core-contracts`                                                                                 | 失败的序列会打印种子、路径和最短步骤，见 [core 测试](core-testing.md#reproducing-failures-and-extending-coverage) | `pnpm build`，再运行 `pnpm --filter @ai-markdown/react test` 和 `pnpm --filter @ai-markdown/vue test`。提交后，用 `pnpm check:soak-impact` 查看发布需要哪些 soak 分支 |
| 富组件，例如 `packages/react/src/rich/table.tsx`      | `pnpm storybook:react`，再运行 `pnpm build` 和 `pnpm --filter @ai-markdown/react exec vitest run src/rich` | 在 **Customization/Rich Components** 中操作组件。测试失败时会打印 DOM                                             | `pnpm test:storybook:react` 和 `pnpm test:rich-components`。如果改了 `packages/core/src/components` 中的共享代码，还要运行 Vue 测试                                   |

公开导出或类型有变化时，还要运行 `pnpm build` 与 `pnpm check:public-api`，并更新[公开选项的文档](documentation-site.md#when-a-public-option-changes)。

<span id="everyday-development"></span>

## 日常开发

| 命令                                          | 适用范围与前置要求                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pnpm storybook`                              | 使用工作区源码启动 React、Vue 及组合入口。无需预先构建包。                                                          |
| `pnpm storybook:react` / `pnpm storybook:vue` | 启动单一渲染器的组件目录。                                                                                          |
| `pnpm build`                                  | 构建八个带构建步骤的公开包并执行其分发断言；`@ai-markdown/styles` 直接发布源文件。不包含 Storybook 和基准测试应用。 |
| `pnpm lint` / `pnpm lint:fix`                 | 检查 ESLint 规范 / 自动修复可修复项。                                                                               |
| `pnpm format:check` / `pnpm format`           | 检查格式化 / 使用 Prettier 重新格式化文件。                                                                         |
| `pnpm typecheck`                              | 同时运行工作区和 Storybook 的类型检查。需先构建包。                                                                 |
| `pnpm typecheck:packages`                     | 递归执行工作区类型检查，包含公开包、语料库和基准测试应用。                                                          |
| `pnpm typecheck:storybook`                    | Storybook 配置、Stories、共享工具链与根目录 Vitest 配置的类型检查。                                                 |
| `pnpm test:unit`                              | 使用各包自身配置递归运行工作区单元测试套件。需先构建包。不运行 Storybook 浏览器套件。                               |

`test:unit` 会清除 `CORE_SEQUENCE_SEED`、`CORE_SEQUENCE_PATH` 与 `CORE_SEQUENCE_RUNS` 环境变量，使聚合测试门禁使用源码中提交的 core 序列预算。若需进行定向重放，请直接使用 core 包的测试，具体见 [core 测试](core-testing.md)。根目录的 Vitest 配置仍可用于针对性运行，但 CI 和预检会执行 `test:unit`，随后执行独立的 Storybook 套件。

<span id="focused-validation"></span>

## 专项验证

| 命令                            | 验证内容                                                                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm check:overrides`          | 工作区依赖覆盖（overrides）配置。                                                                                                                            |
| `pnpm check:public-api`         | 检查 engine、core、React、React plugins、Mantine 和 Vue 的公开声明快照及边界规则。需先构建；用 `node scripts/check-public-api.mjs --update` 更新快照并审核。 |
| `pnpm test:core-contracts`      | 独立的 core 验证门禁：构建其依赖闭包，检查类型并使用受保护的序列设置运行所有 core 测试。                                                                     |
| `pnpm test:command-control`     | 预检快速失败行为、构建复用机制及受保护的单元测试设置。                                                                                                       |
| `pnpm test:dependency-security` | 验证已安装的依赖安全补丁，覆盖漏洞复现与正常行为；参见[安全策略](../../../../SECURITY.md#dependency-security-patches)。                                      |
| `pnpm test:soak-control`        | soak 运行器控制逻辑与改动影响分类。不会启动实际的 soak 测试。                                                                                                |
| `pnpm test:release-control`     | 发布认证与发布控制逻辑。不会发布任何包。                                                                                                                     |
| `pnpm packcheck`                | 对所有公开包分发产物执行 attw 与 publint 检查。需要先完成构建。                                                                                              |
| `pnpm test:packed-consumers`    | 打包并在隔离环境中安装包，验证运行时与类型入口。需要构建产物及依赖安装网络访问权限。                                                                         |
| `pnpm test:rich-components`     | 在 Chromium 中检查打包后的 React 和 Vue 组件，并在 Chromium、Firefox 和 WebKit 中验证宿主 KaTeX 的样式、字体和公式布局。需要构建产物及依赖安装网络访问权限。 |
| `pnpm test:document-lifetime`   | Chromium 下 React 并发文档所有权与垃圾回收回归测试。                                                                                                         |
| `pnpm test:vue-browser`         | Chromium 下 Vue SSR、水合及浏览器适配器回归测试。                                                                                                            |
| `pnpm check:corpus`             | 用构建后的 engine 验证语料文档。需先构建。                                                                                                                   |
| `pnpm check:diagram-boundaries` | 检查独立图表与代码入口没有导入可选引擎。需先构建。                                                                                                           |
| `pnpm test:benchmark-control`   | 基准测试运行器对预览服务器和浏览器的清理。                                                                                                                   |
| `pnpm test:perf-control`        | 有界性能检查的比较规则。不打开浏览器。                                                                                                                       |

运行完整的浏览器测试前，请使用 `pnpm exec playwright install chromium firefox webkit` 安装浏览器。适配器浏览器检查需要已构建的包依赖；Vue 检查还会读取其生成的 CSS 样式。

<span id="single-packages"></span>

## 单个包

| 包                     | 命令                                                                  | 说明                                                                                                                                            |
| ---------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| core                   | `pnpm --filter @ai-markdown/core test`                                | 先构建，因为分发测试会加载构建后的文件。源文件的职责见[内部架构](architecture.md)                                                               |
| engine                 | `pnpm --filter @ai-markdown/engine fuzz:splice`                       | 对比增量解析与完整解析的结果。每个已知差异都保留为固定测试。`src/experiments/prefixFreeze/README.md` 中的数字来自最初的研究，不代表当前的扫描器 |
| remark-mark-highlight  | `pnpm --filter @ai-markdown/remark-mark-highlight test`               | 与原始包对比 50 个用例，不包含 GFM。每次修改语法，都要添加一个解析示例和一个往返示例                                                            |
| remark-mark-highlight  | `node packages/remark-mark-highlight/scripts/audit-serialization.mjs` | 用生成的输入检查序列化。先构建                                                                                                                  |
| code-language-detector | 见[语言检测规则](language-detection-rules.md)                         | 性能测试和新增规则                                                                                                                              |

<span id="documentation"></span>

## 文档站

| 命令                | 运行内容                                                   |
| ------------------- | ---------------------------------------------------------- |
| `pnpm dev:docs`     | 文档站开发服务器。                                         |
| `pnpm check:docs`   | Astro 内容与配置诊断。                                     |
| `pnpm build:docs`   | 在 `apps/docs/dist/` 生成静态站点和搜索索引。              |
| `pnpm test:docs`    | 测试源文件与导航，再检查现有构建中的链接和锚点。需先构建。 |
| `pnpm preview:docs` | 预览现有构建，包括搜索。                                   |

这些命令都不需要构建包。页面源文件与部署见[文档站点](documentation-site.md)。

<span id="storybook-validation-and-export"></span>

## Storybook 验证与静态导出

| 命令                                                    | 运行内容                                                                                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm test:storybook`                                   | 依次运行 React/Mantine 和 Vue 的浏览器 Story 测试套件。                                                                                          |
| `pnpm test:storybook:react` / `pnpm test:storybook:vue` | 运行单一渲染器的浏览器 Story 测试套件。                                                                                                          |
| `pnpm test:storybook:dev`                               | 进程管理回归测试、开发组合、源码/CSS 热更新与关闭检查。要求端口 6006–6008 保持空闲。该命令会临时修改并还原源文件，请在空闲的代码检出分支上运行。 |
| `pnpm build:storybook`                                  | 构建公开包，然后生成组合后的静态站点。                                                                                                           |
| `pnpm build:storybook --skip-build`                     | 复用当前源码已构建的包。仅跳过包构建，不跳过站点构建。切勿在分发产物陈旧或缺失时使用。                                                           |
| `pnpm test:storybook:site`                              | 验证嵌套部署路径下的现有静态导出，包括导航、Controls 面板与隔离 iframe。                                                                         |
| `pnpm test:storybook:visual`                            | 在固定的 Linux Playwright 容器中比较已审查的截图；需要 Docker 和已构建的静态 Storybook。                                                         |

若需导出公开文档，使用 `STORYBOOK_DOCS_EXPORT=1 pnpm build:storybook`。

<span id="full-local-preflight"></span>

## 完整本地预检

```bash
pnpm preflight
```

预检在任一步骤失败时立即停止。它先检查配置，遇到发布候选版本时，还会将已提交的独立包版本与 npm 比对。Lint 与格式检查通过后，预检只构建一次公开包，随后立即用构建出的引擎运行 `check:corpus`，在耗时较长的测试开始前发现未同步的语料文档。

接下来，预检检查类型、公开 API 快照和图表入口边界，运行控制测试和单元测试，验证打包产物和外部使用端。随后运行浏览器 Stories，导出并验证静态 Storybook，检查开发模式，最后运行 React 生命周期、富组件和 Vue 浏览器回归测试，其中 Vue 测试还会在 Firefox 和 WebKit 中运行。

预检不会构建或测试文档站，也不运行暗色主题 Stories 或截图对比，这些由 CI 执行。改动涉及相应内容时，请自行运行 `pnpm build:docs`、`pnpm test:docs`、`STORYBOOK_TEST_THEME=dark pnpm test:storybook` 或 `pnpm test:storybook:visual`。

构建、工作区类型检查与单元测试步骤覆盖了与独立 core 门禁相同的 core 检查，无需重复构建与重新运行 core。CI 保留了一个独立的纯 core 任务，用于验证该包能够独立完成验证。发布验证同样使用共享的单元测试与类型检查命令。

预检需要已安装的 Chromium、Firefox 和 WebKit、空闲的 Storybook 端口、空闲的检出以及能访问 npm 仓库的网络。它不会安装依赖、修改版本、发布包、运行性能基准测试或启动长时间 soak 测试。它不能替代发布工作流中的 soak 测试决策与批准流程。

<span id="soak"></span>

## soak 测试

在仓库根目录执行下列命令。将示例中的 ID 换成 `run` 或 `status` 输出的值。

| 命令                                            | 用途                                                                                                     |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `pnpm check:soak-coverage`                      | 验证覆盖映射表。                                                                                         |
| `pnpm test:soak-smoke`                          | 构建包后用固定输入检查全部 11 类测试。                                                                   |
| `pnpm check:soak-impact`                        | 解释自前一个统一发布标签以来的影响。用 `--base` 和 `--head` 比对指定范围。                               |
| `pnpm soak plan`                                | 离线预览受影响的包、可复用的证据和阻断原因。                                                             |
| `pnpm soak run`                                 | 准备隔离目录并运行所需计划。可用 `--workers 8` 限制本机并发，或用 `--host infra:6` 加入受信的 SSH 主机。 |
| `pnpm soak status --watch`                      | 跨 worktree 观察本项目的批次。脚本可用 `pnpm --silent` 并加 `--json`。                                   |
| `pnpm soak pause --batch BATCH_ID`              | 停止派发，等正在执行的任务完成。加 `--now` 可立即请求停止。                                              |
| `pnpm soak resume --batch BATCH_ID`             | 核对各次执行记录后继续原工作。如需 SSH 主机，请重新指定。                                                |
| `pnpm soak verify RUN_ID`                       | 离线校验某个包的归档。                                                                                   |
| `pnpm soak replay --failure FAILURE_ID`         | 复现已登记的失败。                                                                                       |
| `pnpm check:release-soak --tag TAG`             | 按发布目标核对证据和待处理事项。批准前加 `--check CHECK_ID` 复核。                                       |
| `pnpm check:reused-versions [ref]`              | 将独立版本的包与 npm 比对。默认使用 `HEAD`。                                                             |
| `pnpm check:reused-versions:candidate [ref]`    | 统一版本尚未发布时运行上述版本复用检查。                                                                 |
| `pnpm --filter @ai-markdown/engine fuzz:splice` | 运行增量拼接专项模糊测试。                                                                               |

测试预算、失败处理、远端执行、备份和审批规则见 [soak 测试覆盖](soak-coverage.md)。

<span id="performance-and-versions"></span>

## 性能测试与版本管理

| 命令                                   | 用途                                                                                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm bench:unit`                      | Vitest 微基准测试；当前为 LaTeX 预处理器。                                                                                                            |
| `pnpm bench:web`                       | 生产环境浏览器基准测试场景。                                                                                                                          |
| `pnpm bench:web:selftest`              | 验证浏览器基准测试工具本身。                                                                                                                          |
| `pnpm bench:web:scale`                 | 文档规模伸缩性测试，每 24 个字符推送一次。                                                                                                            |
| `pnpm bench:web:scale:cold`            | 文档规模伸缩性测试，单次完整更新。                                                                                                                    |
| `pnpm bench:web:scale:steps`           | 文档规模伸缩性测试，固定 100 次更新。                                                                                                                 |
| `pnpm bench:streaming`                 | 用构建后的包专项测量 React 与 Vue 的流式更新。                                                                                                        |
| `pnpm bench:code-prefix`               | 针对不断增长的 JSON 代码块的 Node 微基准测试。                                                                                                        |
| `pnpm bench:sentinel --baseline <dir>` | 在本机把当前 React、Vue 包与另一份已构建的检出对比。                                                                                                  |
| `pnpm version-packages <version>`      | 重写根目录和六个统一发布的包的版本及相关引用。高亮插件、rehype-katex 与代码语言检测器保持独立版本。该命令不会发布；执行后需同步 lockfile 并进行审查。 |

用[运行性能测试](benchmarking.md)选择工具，解读结果前先阅读[浏览器基准测试指南](../../../../benchmarks/README.md)。npm 发布由[发布工作流](releasing.md)完成。

<span id="compatibility-aliases"></span>

## 兼容别名

以下旧名称仍可使用。新文档和 CI 请使用规范名称：

| 现有命令              | 规范命令              |
| --------------------- | --------------------- |
| `build-storybook`     | `build:storybook`     |
| `test:storybook-dev`  | `test:storybook:dev`  |
| `test:storybook-site` | `test:storybook:site` |
| `bench`               | `bench:unit`          |

`typecheck` 现已覆盖工作区与 Storybook。使用 `typecheck:storybook` 可限定在旧的较窄范围。根目录不提供有歧义的 `test` 别名：请明确选择单元测试、Storybook、适配器或完整预检。

<span id="stable-v3-compatibility"></span>

## 稳定版 v3 兼容性

`pnpm test:vue-browser:compat` 会在 Firefox 与 WebKit 下运行 Vue 的水合、引用、自定义、平滑流式、光标和卸载契约。请使用 `pnpm exec playwright install firefox webkit --with-deps` 安装它们。Chromium 命令保留了额外的强制 GC 压力检查。CI 和 Release 还在 Node 22.12.0、24.22.3 和 26.13.1 上运行打包使用端测试；第一个为声明的运行时最低版本要求。这些任务在工作区外使用真实的 tarball 包执行。
