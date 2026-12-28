# 版本发布指南

推送版本标签会启动发布工作流。[3.0 验收记录](releasing-3.0.md)中的审查例外仅适用于那次发布。

| 标签                                             | 发布内容                                                                                  |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `vX.Y.Z`                                         | 统一版本的一组包：styles、engine、core、react、react-mantine 和 vue，以及有新版本的独立包 |
| `<directory>-vX.Y.Z`，例如 `rehype-katex-v1.0.0` | 单个独立版本的包：`rehype-katex`、`remark-mark-highlight` 或 `code-language-detector`     |

两份名单以 [`scripts/release-packages.mjs`](../../../../scripts/release-packages.mjs) 为准。

<span id="prepare-a-version"></span>

## 准备发布版本

**单包发布**：只更新 `packages/<directory>/package.json` 中的 `version`，运行 `pnpm install` 同步 lockfile。跳过 `pnpm version-packages`。GitHub 会为 `<directory>-vX.Y.Z` 标签自动生成发布说明。

**统一发布**：如果有独立包一同发布新版本，先在各自的清单中修改版本号。将 `NEXT_VERSION` 设为新的统一版本号，再运行以下命令更新根目录和六个主包的版本，并同步 lockfile。

```bash
pnpm version-packages "${NEXT_VERSION:?Set NEXT_VERSION to the intended release version}"
pnpm install
```

统一发布时，在 `release-highlights.md` 的 `### <version>` 标题下添加发布说明。工作流从英文版提取内容，直到下一个二级或三级标题。

<span id="candidate-acceptance"></span>

## 候选版本验收

检查全部改动，包括对等依赖范围、lockfile 和当前文档。提交候选版本，确认工作区干净，将 `RELEASE_TAG` 设为计划使用的标签。每次发布都要使用新的版本号和标签。

1. 在最终源码上运行 `pnpm preflight`。它覆盖了构建、Lint、代码格式化、类型声明、单元与控制测试、tarball 打包、使用端集成、Storybook 以及浏览器/生命周期检查。
2. 确保 CI 通过，包括在多个 Node 版本上安装打包产物的测试和 core 契约测试。CI 和发布验证都会运行 `pnpm check:soak-coverage`，并按需运行 `pnpm test:soak-smoke`。
3. 运行 `pnpm check:soak-impact --release-tag "$RELEASE_TAG"`。统一发布需要 [soak 测试](soak-coverage.md) 时，用 `pnpm soak plan` 预览受影响的包，再运行 `pnpm soak run`。用 `pnpm check:release-soak --tag "$RELEASE_TAG"` 复核发布候选。单包标签跳过完整 soak 和人工审批，仍按需运行 smoke。
4. 统一发布时，对已提交的 `HEAD` 运行 `pnpm check:reused-versions`。独立包自上次发布后，只要包根目录的 `README.md` 和清单中的 `devDependencies` 之外有改动，就要升级版本。预检会检查尚未发布的统一版本，工作流会在上传前检查标签涵盖的独立包。
5. 给验证通过的提交打标签并推送标签。工作流必须通过自动化验证，并按需通过人工 `soak-approval` 审查。批准前给本地校验命令加 `--check CHECK_ID` 复核。手动恢复发布时还要用 `--workflow-sha SHA` 指定实际工作流提交。保留审查过的证据和校验 ID。
6. 对 npm 上已有的包使用 Trusted Publishing。稳定版使用 `latest`，Beta 和 RC 版分别使用 `beta` 和 `rc`。统一发布时，先按各自渠道发布独立包的新版本。
7. 发布后须通过 npm 产物验证和安装测试。工作流会在创建 GitHub Release 前归档报告。只读验证工作流可以复查已发布的版本。

**仅首次发布**：如果 npm 上还没有这个包，从发布标签手动运行工作流。将 `release_tag` 设为该标签，`first_publish_package` 设为完整包名，只有该包会收到 `FIRST_PUBLISH_NPM_TOKEN`。发布后为它配置 Trusted Publisher，后续发布时将 `first_publish_package` 留空。

本地测试通过并不能替代远程 CI、已发布产物验证或必要的人工审查。在测试运行与证据标识符生成后，请如实记录其实际 URL 与标识。

<span id="keep-one-record-per-candidate"></span>

### 为每个候选版本保留一份记录

写明检查了什么、针对哪个提交，以及哪些没有检查。审查者应当只凭这份记录就能决定是否接受：

```text
版本与标签：
提交（完整 SHA）：
该标签发布的包及版本：
预检：日期、Node 版本、结果
CI 运行地址：
soak：受影响的包、运行 ID、受测提交、校验 ID、历史快照、结果
试用的应用：框架版本、SSR/水合、流式输出、结果
已知问题与接受的例外，以及由谁接受：
决定：发布，或换成新的候选版本
发布之后：发布运行地址、published-release-verification 结果
```

跳过的检查要写明“未运行”。检查之后提交又有变化时，记录哪些结果仍然有效；soak 证据的规则见 [soak 测试覆盖](soak-coverage.md#when-a-release-needs-soak)。

<span id="promote-a-candidate"></span>

## 晋级候选版本

统一发布时，把候选版本安装到有代表性的 React、Mantine 和 Vue 应用中。记录运行时版本、SSR、水合和流式输出结果，并留出收集反馈的时间。

解决回归问题，确定新的稳定版本号，按相同的标签类型重新[准备发布版本](#prepare-a-version)并[验收](#candidate-acceptance)。核对最终的对等依赖范围、tarball 和 soak 要求。

稳定版使用 npm `latest` 渠道，并创建正式的 GitHub Release。保留已有标签和产物，发布新的补丁版本或候选版本来修复缺陷。

<span id="repeatable-published-artifact-verification"></span>

## 可复现的已发布产物验证

发布到 npm 后，工作流会在创建 GitHub Release 前运行 `pnpm test:published-release "$RELEASE_TAG"`，在工作区外安装已发布的产物。

- **单包标签**：只检查目标包的元数据、溯源信息和隔离安装结果。发布前的本地 tarball 测试仍覆盖整个工作区。
- **统一发布标签**：一起安装各包，验证 ESM/CJS、开发条件导出、React/Mantine/Vue SSR、CSS、类型声明、私有 API 边界及 Vue 3.5.13 兼容性。稳定版还会检查不指定版本时 npm 选中的版本。RC 验证精确版本和预发布渠道，保持 `latest` 不变。

将 `RELEASE_TAG` 设置为一个现有的 Git 标签（其预期的 npm 渠道仍指向该版本），然后运行：

```bash
pnpm test:published-release "${RELEASE_TAG:?Set RELEASE_TAG to an existing release tag}" .local-notes/published-release
```

请使用现有标签以及包含完整 Git 历史的代码检出。对于这些注册表检查，不需要在本地构建工作区或安装依赖项。Node 版本必须满足包的 engine 范围要求；系统中必须安装并可用 `npm`、`pnpm`、`git` 和 `tar`。独立版本包的版本直接读取自该标签下的清单文件，而非硬编码版本。GitHub 的 `Verify published release` 工作流为现有标签提供了相同的只读检查，无需执行发布操作，也无需 soak 测试批准。

验证流程会检查 npm 渠道、依赖项与 engine 元数据、tarball SHA-512，以及溯源仓库、工作流、源码标签、提交 SHA 与 tarball 主题。这属于溯源**内容与源码一致性**验证，而非加密 Sigstore 签名校验。

复用版本或重试发布时，溯源信息仍指向最初发布的工作流。原始提交必须是当前提交的祖先，包的实现源码必须保持不变。独立包沿用[候选版本验收](#candidate-acceptance)中的复用规则，统一发布的包还要求包清单和 lockfile 保持不变。

注册表可见性检查最多重试 12 次，每次尝试间隔 5 秒，单次请求超时时间为 30 秒。持续不匹配会导致验证失败。生成的 JSON 报告会记录目标 SHA、Node 版本、源码调用、哈希值与测试结果（包括失败时的部分结果）。CI 会将其归档为 `published-release-verification`。重试操作可以验证已有的上传内容，并保留已发布的 GitHub Release 完整无损。在恢复未完成的上传时，请从发布标签运行发布工作流，以使新的溯源记录该标签；切勿移动已有标签或覆盖已发布的 npm 版本。历史审计要求预期渠道仍指向该版本；一旦后续的新发布推进了渠道指向，较早的历史审计会按预期在渠道检查项上报错失败。

<span id="update-the-documentation"></span>

## 更新文档

统一发布时，`pnpm version-packages` 会同步更新中英文文档中的[当前版本号和示例](documentation-site.md#keep-current-versions-accurate)。打标签前，核对中英文发布说明。

两种发布都要更新行为有变化的指南。旧的测量数据和发布记录保留原来的版本。发布后，[验证公开部署](documentation-site.md#verify-the-public-deployment)。
