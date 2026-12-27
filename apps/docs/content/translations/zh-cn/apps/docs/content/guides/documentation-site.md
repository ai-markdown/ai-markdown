# 文档站点

本页写给修改或部署文档的人。站点位于私有工作区 `apps/docs`，使用 [Astro Starlight](https://starlight.astro.build/getting-started/) 构建。英文页面不带语言前缀，简体中文页面位于 `/zh-cn/` 下。

| 你要做的事                   | 从这里开始                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------- |
| 修正某一页或它的译文         | [找到正文源文件](#one-source-per-document)，再[同步两种语言](#translations-and-anchors)        |
| 新增指南或包参考             | [新增一个主题](#add-a-topic)                                                                   |
| 移动主题，或调整上一页下一页 | [导航与阅读路径](#navigation-and-reading-paths)                                                |
| 公开属性有新增、改动或删除   | [公开选项变更时如何更新文档](#when-a-public-option-changes)                                    |
| 部署，或排查线上页面未更新   | [链接与部署路径](#links-and-deployment-paths)，再[验证公开部署](#verify-the-public-deployment) |

<span id="run-and-build"></span>

## 运行与构建

使用代码库固定的 Node 和 pnpm 版本，然后运行：

```bash
pnpm install
pnpm dev:docs      # Astro 开发服务器，通常为 http://localhost:4321
pnpm check:docs    # Astro 内容与配置诊断
pnpm build:docs    # 静态输出到 apps/docs/dist，包含 Pagefind 搜索
pnpm test:docs     # 先测试源文件，再检查构建后站点的链接和锚点
pnpm preview:docs  # 在本地预览生产构建
```

无需预先构建渲染器包。该站点负责渲染文档与代码片段。`test:docs` 读取 `apps/docs/dist/`，因此每次修改后都要重新构建，检查才会覆盖新内容。搜索索引也由生产构建生成，可用 `pnpm preview:docs` 试搜。

<span id="one-source-per-document"></span>

## 单一文档源原则

- `apps/docs/content/guides/*.md` 与 `apps/docs/content/guides/api/*.md` 是规范的使用指南、架构文档与维护指南。
- `apps/docs/content/reference/{react,vue,react-mantine}.md` 拥有完整的适配器参考文档。它们的路由保持为 `/docs/react/`、`/docs/vue/` 和 `/docs/react/mantine/`。
- 六个包以 `packages/<name>/README.md` 作为站内参考的源文件：styles、core、engine，以及独立发布的 KaTeX 插件、高亮插件和代码语言检测器。同一份文件也会发布到 npm。React、Vue 和 Mantine 的 README 只包含安装步骤、最小示例及文档链接。
- `apps/docs/content/translations/zh-cn/` 存放每一页的中文源文件，路径与英文文件在仓库中的路径一致。
- `apps/docs/content/index.md` 是文档总览的源文件。英文和中文首页路由共享 `apps/docs/src/components/Home.astro`；示例路由共享 `Examples.astro`。
- `apps/docs/scripts/content.mjs` 将这些源文件映射为路由，并生成带有规范文件编辑链接的 Starlight frontmatter。适配器参考文档将其旧的 README 路径声明为源别名，以便原有的 README 链接和锚点仍能解析到完整的站点参考文档。
- `apps/docs/src/content/docs/` 是由脚本生成并被 Git 忽略的目录。请勿手动编辑。开发模式会监视规范源文件，并重新生成发生变动的页面，包括文件的添加与删除。

指南只从 `guides/` 与 `guides/api/` 中收录。其他子目录（例如规划或审查记录）不会发布。

<span id="add-a-topic"></span>

## 新增一个主题

[Styles 参考](../../../../packages/styles/README.md)会用到全部步骤，适合当作范例。新增指南可以跳过第一步：放进 `guides/` 或 `guides/api/` 的文件会按文件名得到路由。

1. **映射源文件。** 在 `apps/docs/scripts/content.mjs` 的 `pages()` 中，把包名加入 README 列表。`styles` 这一项把 `packages/styles/README.md` 映射到 `/docs/styles/`。
2. **写英文源文件。** 开头写唯一的一级标题，它就是页面标题。README 也会在 npm 和 GitHub 上阅读，因此从 README 链接站内页面时，使用完整的 `https://ai-markdown.github.io/docs/…` 地址。指南使用指向源文件的相对链接。
3. **添加中文镜像。** 路径与英文相同：`apps/docs/content/translations/zh-cn/packages/styles/README.md`。
4. **放进侧边栏。** 在 `apps/docs/scripts/navigation.mjs` 中添加一项，写好中英文名称。只有存在自然的下一页时，才把它加入阅读路径。
5. **从其他页面链接过来。** 选择读者最先需要它的地方。对 Styles 来说，是快速开始、包列表和组件指南。
6. **构建并测试。** 运行 `pnpm build:docs` 与 `pnpm test:docs`。再运行 `pnpm preview:docs`，用两种语言分别搜索包名和一条准确的导入路径，并打开结果。

其余文件由构建生成，不要手动创建或修改：

| 生成路径                                                                 | 内容                                               |
| ------------------------------------------------------------------------ | -------------------------------------------------- |
| `apps/docs/src/content/docs/docs/styles.md`                              | 英文页面，附带 frontmatter 与编辑链接              |
| `apps/docs/src/content/docs/zh-cn/docs/styles.md`                        | 中文页面，附带同样的元数据                         |
| `apps/docs/dist/docs/styles/`、`apps/docs/dist/zh-cn/docs/styles/`       | 构建后的页面                                       |
| `apps/docs/dist/docs/styles.md`、`apps/docs/dist/zh-cn/docs/styles.md`   | 同一页面的 Markdown 版本，供复制按钮和 AI 工具使用 |
| `apps/docs/dist/llms.txt`、`apps/docs/dist/zh-cn/llms.txt`               | 主题索引，含每页摘要、文档合集链接和文件大小       |
| `apps/docs/dist/llms-small.txt`、`apps/docs/dist/llms-full.txt`          | 精简文档与完整文档，`zh-cn/` 下也有对应文件        |
| `apps/docs/dist/llms/styles.txt`、`apps/docs/dist/zh-cn/llms/styles.txt` | Styles 包参考及相关指南                            |
| `apps/docs/dist/pagefind/`                                               | 两种语言的搜索索引                                 |

缺少中文源文件或侧边栏条目、链接或锚点失效、包参考漏列公开导入路径时，`pnpm test:docs` 都会失败。它无法判断译文是否准确，也不会运行示例，这两项需要自己检查。

<span id="coding-agent-files"></span>

## AI 编程助手文档

开发服务器与静态构建共用 Markdown 源文件。新增包时，在 `apps/docs/scripts/navigation.mjs` 的 `packageDocs` 中指定包参考的路径和要收录的指南。只有所选页面的每组框架标签都包含对应示例时，才填写 `framework`。在中英文[概览页](coding-agents.md#by-package)中补上文件链接和用途。

`apps/docs/scripts/llms.mjs` 中的 `essentials` 决定精简版收录哪些指南。完整版把版本更新和归档放在最后。部署时设置 `DOCS_SITE_URL`，确保助手在站外读取文件时也能打开其中的链接。

<span id="translations-and-anchors"></span>

## 翻译与锚点

在同一次改动中更新两种语言，保持代码一致。用标签切换框架示例的页面还要保持 shell 注释一致。相对链接照抄英文源文件，这些链接按英文文件的位置解析，再指向读者当前语言的页面。

切换语言时，网址中的锚点会保留。`pnpm test:docs` 会逐个检查英文小节的锚点在译文中能否定位。如果中文标题生成的锚点不同，就在标题上方补上英文锚点。

```md
<span id="translations-and-anchors"></span>

## 翻译与锚点
```

这样，`documentation-site.md#translations-and-anchors` 在两种语言中都能到达。每个标题还会按自身文字生成锚点，中文标题也一样。修改或删除任一语言的标题时，用同样的写法把旧锚点放在替代内容的标题上方，已有链接就不会失效。换标题时不要改文件名，文件名就是页面地址。

只有中文页面必须指向英文站点时，才使用 `english:` 链接前缀。发布记录和测量数据的译文保留原文的版本、日期与数字。

<span id="navigation-and-reading-paths"></span>

## 导航与阅读路径

在 `apps/docs/scripts/navigation.mjs` 中为每个主题添加一项，写好中英文名称。两个区域各有自己的侧边栏。

| 区域          | 分组                                         |
| ------------- | -------------------------------------------- |
| `guides`      | 入门、包、流式输出、内容、自定义、部署、参考 |
| `maintenance` | 构建集成、维护仓库、归档                     |

两个侧边栏都包含 `agents` 分组，指向 [AI 编程助手概览](coding-agents.md)。`apps/docs/src/route-data.ts` 会根据当前语言补上各个文本文件的链接。

React 和 Vue 共用的主题放在同一页，用标签切换示例，参见[快速开始](quick-start.md)。只适用于一个框架的页面，在名称里写明框架。

`readingPath` 单独指定上一页和下一页，不受侧边栏顺序影响。例如，两个框架都按“快速开始 → 流式聊天 → 流式输入”的顺序翻页。不在任何序列中的页面没有上一页和下一页，可在正文中链接到下一步。

`navigation.test.mjs` 检查每个主题只出现一次，并检查每条翻页链接能否在同一语言、同一部署中返回。

<span id="keep-current-versions-accurate"></span>

## 保持当前版本准确

[包安装要求页面](getting-started.md)写明了当前统一版本号。`pnpm version-packages <version>` 会更新中英文页面的当前版本说明，以及中英文白名单内的 React 安装与对等依赖代码片段。避免在其他引导文案中重复出现该版本号；改用链接指向安装要求页面或相关对等依赖表格。

`pnpm test:release-control` 会对照根目录清单核验安装要求说明，并对照 Mantine 清单核验集成对等依赖代码片段。它还会在真实的安装要求页面上测试候选版到稳定版的更新流程，同时保持发布历史不变。这些检查覆盖了版本声明与对等依赖代码片段，并非涵盖每个 API 或外部依赖项要求：当框架与 Node 的清单变更时，仍需人工核查它们的版本要求。

历史发布记录、迁移记录与基准测试数据保留其原始版本。不要将它们添加到更新器的当前指南白名单中。已发布的 npm README 快照属于原始 tarball 产物；修改代码库中的 README 并不会替换已发布的版本。

<span id="when-a-public-option-changes"></span>

## 公开选项变更时如何更新文档

1. 共享选项要同步更新中英文的 React 属性条目和 Vue 属性表。两端默认值或用法有差异时，在各自的参考页说明。文档测试会对照 `tooling/api-reports` 中两端的 `AIMarkdownProps` 检查属性名。
2. 完整示例放在对应指南中，用工作区的包运行后，从参考页链接过去。包 README 保留安装说明，根 README 负责介绍各框架入口。
3. 用手机宽度查看实际页面。每行介绍一个选项或任务的表格可以通过 `scripts/reference-tables.mjs` 将翻译后的表头用作移动端标签。需要横向对比的表格保留并排布局。
4. 在仓库根目录运行 `pnpm build:docs` 和 `pnpm test:docs`。链接检查还会用构建产物核对根 README 和各包 README 中的官网链接。

<span id="links-and-deployment-paths"></span>

## 链接与部署路径

文档中指向所收录文档的 Markdown 链接、引用链接与原生 HTML 链接均会转换为站点内部路由。源码链接保持为 GitHub 链接。指向收录文档的绝对 GitHub `blob/main` 链接也会转换为站点内部路由。代码块内容绝不被重写。编辑链接始终指向规范源文件。

在构建时通过环境变量配置静态部署：

| 环境变量             | 用途                                                               | 默认值                        |
| -------------------- | ------------------------------------------------------------------ | ----------------------------- |
| `DOCS_SITE_URL`      | 规范 URL（canonical URL）与站点地图（sitemap）生成的绝对站点源地址 | 本地开发时未设置              |
| `DOCS_BASE`          | URL 路径前缀，例如 `/preview/`                                     | `/`                           |
| `DOCS_STORYBOOK_URL` | `/examples/` 页面嵌入的地址                                        | 站点基本路径下的 `storybook/` |

```bash
DOCS_SITE_URL=https://docs.example.com DOCS_BASE=/preview/ pnpm build:docs
DOCS_BASE=/preview/ pnpm test:docs
```

API 类型声明快照保存在 `tooling/api-reports/` 目录下，并通过 `pnpm check:public-api` 进行验证。发布自动化工具会读取 `apps/docs/content/guides/release-highlights.md`。根目录下的 `docs/` 目录已被废弃。

请将 `apps/docs/dist/` 下的所有文件一并上传。其 HTML、静态资源与 Pagefind 索引构成了单次构建的完整整体。使用 `404.html` 配置托管服务的未找到页面；这是一个静态多页站点，请勿将所有未知路径重定向到首页。代码库 CI 会在特定前缀下构建并检查文档，并保留静态构建产物。

`apps/docs/.openai/hosting.json` 中的可选 Sites 配置标识了私有预览环境，并不定义项目的公开文档域名。Storybook 指向指南的链接使用公开组织文档站点。

<span id="homepage-themes-and-languages"></span>

## 首页、主题与多语言

站点根路径 `/` 是独立的项目首页。`/docs/` 是文档总览页面，各类指南与包参考文档位于该路径下方（例如 `/docs/react/` 和 `/docs/guides/getting-started/`）。`DOCS_BASE` 作为整个站点的可选部署前缀依然有效，例如 `/preview/` 会生成 `/preview/` 和 `/preview/docs/`。

共享头部在首页与文档页面上均提供文档导航、搜索、语言菜单以及 Starlight 的自动/浅色/深色主题切换选项。自动模式遵循系统配色方案；显式选择的主题在跨页面导航与刷新后依然保留。语言菜单可在保持对等页面的同时在英文与简体中文之间切换。

语言配置位于 `apps/docs/src/i18n/config.mjs` 中。英文为 `root` 语言环境，因此英文 URL 没有 `/en/` 前缀。自定义导航翻译位于 `apps/docs/src/content/i18n/`；Starlight 提供标准的界面翻译。

新增语言时，在 `config.mjs` 中注册语言，在 `apps/docs/content/translations/<locale>/` 下按[源文件路径和锚点规则](#translations-and-anchors)翻译每一页。导出 Markdown 需要完整的译文，还要在 `apps/docs/scripts/llms.mjs` 的 `introduction` 中为 `llms.txt` 补上该语言的介绍。修改 `apps/docs/scripts/reference-tables.mjs`，让它在匹配需要响应式表格的页面前，先去掉已注册的语言前缀。

在 `apps/docs/scripts/navigation.mjs` 中翻译侧边栏和翻页链接，在 `apps/docs/src/route-data.ts` 中翻译两个区域之间的链接。除了 `/<locale>/docs/...` 下的文档，还要添加对应的首页和示例路由。Storybook 的控件和示例名称保留英文。

## GitHub Pages

`.github/workflows/pages.yml` 从同一提交中同时构建首页、文档与组合后的 Storybook。Pull Request 会验证并上传组合构建产物。组织仓库对 `main` 运行同一工作流，重新构建并部署网站。PR 产物是可下载的构建文件，而非托管的 PR 预览 URL。

在代码仓库中启用 **Settings → Pages → Build and deployment → GitHub Actions**。`actions/configure-pages` 会提供实际的源地址与基本路径，包括已配置的自定义域名。构建所用的地址取自这些设置。

在代码库根目录下复现组合构建。Storybook 检查需要 Chromium，如果尚未安装，先运行 `pnpm exec playwright install chromium`。

```bash
export DOCS_SITE_URL=https://ai-markdown.github.io
export DOCS_BASE=/
export DOCS_STORYBOOK_URL=https://ai-markdown.github.io/storybook/
pnpm check:docs
pnpm build:docs
STORYBOOK_DOCS_EXPORT=1 pnpm build:storybook
pnpm test:storybook:site
pnpm assemble:pages
DOCS_DIST=_site pnpm test:docs
```

`_site/` 目录被 Git 忽略，其根目录下包含文档构建，`storybook/` 目录下包含完整的 Storybook 构建。链接检查会对照该组合目录验证文档链接，包括指向 React 和 Vue 目录的同源链接。Pages 仅在两套构建及其检查全部通过后才会接收单一构建产物。切勿将文档与 Storybook 分别单独部署到同一个 Pages 站点：每次部署都会完全替换该站点的构建产物。

<span id="organization-root-website"></span>

## 组织根域名网站

公开首页是 **`https://ai-markdown.github.io/`**。发布仓库 `ai-markdown/ai-markdown.github.io` 调用可复用的 Pages 工作流，从 `ai-markdown/ai-markdown` 检出源码。它大约每 15 分钟检查一次变更，定时任务可能延迟。

推送到本仓库的 `main` 时，会部署跳转页，将 `/ai-markdown/` 下的旧地址转到组织站点的对应路径。配置了 `SITE_PUBLISH_TOKEN` 时，推送还会启用并启动组织站点的工作流。未配置时，等待定时任务或手动启动工作流。

组织站点的文档位于 `/docs/`，`/examples/` 嵌入 Storybook，也可以直接访问 `/storybook/`。

<span id="verify-both-public-deployments"></span>
<span id="验证两处公开部署"></span>
<span id="verify-the-public-deployment"></span>

### 验证公开部署

本仓库的 Pages 运行只部署跳转页，它成功并不代表网站已经用上新的源码。

发布仓库连续 60 天没有活动时，GitHub 可能会停用定时工作流。如果工作流已停用，先启用它，再手动运行。

```bash
gh workflow enable publish.yml --repo ai-markdown/ai-markdown.github.io
gh workflow run publish.yml --repo ai-markdown/ai-markdown.github.io --ref main
gh run list --repo ai-markdown/ai-markdown.github.io --workflow publish.yml --limit 3
```

等待该运行成功完成。将组织根站点上的 `/source-commit.txt` 与预期的源码提交进行比对，然后打开修改后的文档页面。检查示例页面及其嵌入的 Storybook，确认其作为组合站点的一部分正常工作；仅在本地进行文档构建并不能保证组件目录已成功部署。

<span id="related-maintenance-guides"></span>

## 相关维护指南

文档站以外的检查见[开发命令](development-commands.md)。API 页面需要准确写明的稳定性承诺见 [API 稳定性与约定](api-conventions.md)。
