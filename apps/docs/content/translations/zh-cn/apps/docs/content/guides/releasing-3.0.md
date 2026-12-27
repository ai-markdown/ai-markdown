# 3.0 版本发布验收记录

**历史档案，2026 年 9 月。** 本页记录 `3.0.0` 的验收过程。下文的要求、版本和结果只针对该版本，不再更新。

- 现在要发布版本？请看[版本发布指南](releasing.md)。
- 核对当前的包要求？请看[选择包与核对兼容性](getting-started.md)。
- 查找当前版本的验证依据？请从[验证与实测](verification.md)开始。

在该次晋级中，engine、core、React、React/Mantine 以及 Vue 均以 `3.0.0` 版本发布到 npm `latest` 渠道；独立版本发布的高亮插件版本为 `1.0.2`。后续版本的更新情况请参阅[版本更新亮点](release-highlights.md)。[稳定发布版本](https://github.com/ai-markdown/ai-markdown/releases/tag/v3.0.0)及其[发布工作流](https://github.com/ai-markdown/ai-markdown/actions/runs/34494100859)已成功执行完毕。精确版本安装与默认 npm 安装均通过了已发布使用端检查。

<span id="compatibility-contract"></span>

## 兼容性契约

以下是 `3.0.0` 当时的约定：

- 公开 Node 使用端要求 `^20.19.0 || >=22.12.0`。更早的 Node 20 版本在 CJS 输出加载 ESM 依赖时会报错。CI 用打包后的使用端测试了 Node 20.19.0、22.12.0 和 24.20.0。
- React 要求 React 19，Vue 要求 `^3.5.0`。Mantine 集成遵循其声明的对等依赖范围，且仅适用于 React。打包使用端测试在工作区外验证了 ESM/CJS、类型声明、样式以及 React/Mantine/Vue SSR。
- 类型声明快照覆盖了 engine、core、React、React 插件、Mantine 与 Vue。已记录的公开契约自 3.0.0 起遵循语义化版本，破坏性变更需要升级主版本。
- Vue 浏览器测试在 Chromium、Firefox 与 WebKit 中覆盖了水合、引用、更新、平滑流式、光标排版与卸载。强制 GC 的生命周期断言只在 Chromium 中运行，未验证 Nuxt 专用打包。当前对 `<KeepAlive>` 和 `<Suspense>` 的支持见 [Vue SSR 与生命周期](vue-ssr.md)。

<span id="candidate-acceptance"></span>

## 候选版本验收

`3.0.0-rc.1` 的证据[见下文](#recorded-rc-acceptance-and-review-exception)。现在验收候选版本，请使用[现行流程](releasing.md#candidate-acceptance)。不要重新发布 3.0.0。

<span id="stable-promotion"></span>

## 晋级稳定版

RC 晋级至 3.0.0 的流程已完成。相对于 `3.0.0-rc.1`，稳定版的改动仅限于版本元数据、稳定对等依赖范围与文档更新。运行时源码未发生任何改动。在该次晋级中，Mantine 声明 React 适配器对等依赖为 `^3.0.0`；core 和 engine 是版本完全相同的依赖。

对于后续的版本晋级，请遵循[版本发布指南](releasing.md#promote-a-candidate)。

<span id="recorded-rc-acceptance-and-review-exception"></span>

## 记录的 RC 验收与审查例外

全新的测试轮次 `rc1-acceptance-20260910T102525Z-e575f03` 在随机种子 `202689100` 下测试了干净的提交 `e575f03e6f940c21e0a3e0fc1ca30166752eaefb`，涵盖全部 84 项测试任务。该轮测试耗时 10,917 秒全部通过，且 `repositoryChanged: false`。原始测试报告完整保存在维护者的本地归档中。

提交 `2cdbf9a4be93fc5eaf62c3c1b27b6de276048bc8` 修复了证据聚合器中的 ANSI 字符规范化问题，并补充了带颜色判定结果的回归测试。在该候选版本下，全部 37 项 soak 控制测试均顺利通过。修复后的聚合器原封不动地接受了原始测试报告，但由于聚合器机制发生了变动，严格的候选版本覆盖门禁仍判定祖先提交的测试证据无效。

2026-09-10，维护者通过人工审查明确批准接受该祖先测试轮次的证据。替代测试运行被中断，不构成通过的证据。这是一次专门针对 ANSI 判定解析修复的特定例外处置；它并未变更未来的改动影响规则，也未变更必需审查人（required reviewer）环境。

在通过人工审查后，[RC 发布工作流](https://github.com/ai-markdown/ai-markdown/actions/runs/34491579512)成功执行完成。全部五个 `3.0.0-rc.1` 包与插件 `1.0.2` 均通过 OIDC 完成发布。已发布的 tarball 包顺利通过完整性与溯源一致性检查、ESM/CJS、React/Mantine/Vue SSR、CSS、类型声明以及 Vue 3.5.0 的安装使用测试。随后的稳定版工作流顺利完成了 `3.0.0` 的发布与验证。

<span id="repeatable-published-artifact-verification"></span>

## 可复现的已发布产物验证

请使用[当前验证流程](releasing.md#repeatable-published-artifact-verification)。当新版本推进了渠道指向后，旧版本的标签在执行渠道检查时会按预期失败。
