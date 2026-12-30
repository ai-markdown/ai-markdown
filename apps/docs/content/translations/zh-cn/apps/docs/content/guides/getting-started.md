# 包概览

AI Markdown 由九个包组成。大多数应用只需按[快速开始](quick-start.md)安装一个框架包、它的对等依赖和样式表。

需要语法树、HTML、CSV 或自己的渲染器时，参见[独立使用 Engine 和 Core](engine-and-core.md)。

<span id="package-list"></span>
<span id="choose-a-package"></span>
<span id="packages"></span>
<span id="选择包"></span>
<span id="find-a-package"></span>

## 包列表

| 包                                                                                             | 用途                                       | 版本     |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------ | -------- |
| [`@ai-markdown/react`](../reference/react.md)                                                  | 在 React 中渲染 Markdown                   | 统一发布 |
| [`@ai-markdown/vue`](../reference/vue.md)                                                      | 在 Vue 中渲染 Markdown                     | 统一发布 |
| [`@ai-markdown/react-mantine`](../reference/react-mantine.md)                                  | 为 React 包添加 Mantine 排版、代码块和图表 | 统一发布 |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | 加载默认排版和可选组件的样式               | 统一发布 |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | 管理解析会话、按块规划渲染或复用组件工具   | 统一发布 |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | 不借助框架处理 Markdown 和语法树           | 统一发布 |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | 在 unified 流水线中渲染公式                | 独立版本 |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | 为 unified 流水线添加 `==mark==` 语法      | 独立版本 |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | 检测未标注语言的代码                       | 独立版本 |

- **依赖**：React 和 Vue 包会自动安装相同版本的 `core` 和 `engine`。只有代码直接导入它们时才需要自行安装。
- **旧包**：`@ai-react-markdown/core` 已由 `@ai-markdown/react` 取代，参见[迁移](framework-transition.md)。

<span id="features-by-framework"></span>
<span id="start-with-your-framework"></span>
<span id="从你的框架开始"></span>

## 各框架支持的功能

| 功能                                                             | React                          | Vue                            | React + Mantine                 |
| ---------------------------------------------------------------- | ------------------------------ | ------------------------------ | ------------------------------- |
| GFM、公式、Emoji、清洗后的 HTML                                  | 自带                           | 自带                           | 自带                            |
| [流式光标](streaming-cursor.md)、[平滑输出](smooth-streaming.md) | 自带                           | 自带                           | 来自 `@ai-markdown/react`       |
| [分段渲染](documents-and-references.md)                          | 自带                           | 自带                           | 来自 `@ai-markdown/react`       |
| 默认排版                                                         | `@ai-markdown/styles` 的样式表 | `@ai-markdown/styles` 的样式表 | 自带样式表                      |
| [复制代码](code-blocks.md)                                       | 可选组件                       | 可选组件                       | 自带                            |
| [代码高亮](code-blocks.md#highlighters)                          | 可选组件，加上自选的高亮器     | 可选组件，加上自选的高亮器     | 自带，需配置 Mantine 高亮适配器 |
| [图表](diagrams.md)                                              | 可选组件                       | 可选组件                       | 自带                            |
| [复制和下载表格](tables.md)                                      | 可选组件                       | 可选组件                       | 可选组件                        |
| [图片预览](images.md)                                            | 可选组件                       | 可选组件                       | 可选组件                        |
| [自定义组件](custom-components.md)                               | 组件                           | 组件或插槽                     | 组件                            |

可选组件已包含在包中，按需导入并[注册](optional-components.md)。

<span id="installation"></span>
<span id="install-only-what-you-use"></span>
<span id="只安装用得到的包"></span>

## 安装

以下命令适用于已有的 React 或 Vue 项目。已使用 AI Markdown 或 Mantine 的项目只需补装缺少的包，安装前请[核对版本](#versions)。

<!-- framework-tabs -->

**React**

<span id="react-19"></span>

需要 React 19 和 React DOM 19。

```bash
pnpm add @ai-markdown/react @ai-markdown/styles katex
```

`@ai-markdown/styles` 是可选的。自行提供全部样式时可以不安装。

**Vue**

<span id="vue-35"></span>

需要 Vue 3.5.13 或更高的 3.x 版本。

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles katex
```

`@ai-markdown/styles` 是可选的。自行提供全部样式时可以不安装。

**React + Mantine**

<span id="react-with-mantine-9"></span>
<span id="react-与-mantine-9"></span>

需要 Mantine 9，以及与之兼容的 React 19 和 React DOM 19。

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  @mantine/core @mantine/hooks @mantine/code-highlight \
  highlight.js katex mermaid@^12.4.1
```

- Mantine 使用其他高亮器时，可以不安装 `highlight.js`。
- 使用[独立入口](#default-and-independent-entries)时，可以不安装 `mermaid`。
- 使用[表格](tables.md)、[图片](images.md)组件或[自定义语言预览](code-blocks.md?framework=mantine#custom-rendering-for-a-language)的工具栏时，另需安装 `@ai-markdown/styles`。

<!-- /framework-tabs -->

即使内容中没有公式，以上三种接入方式也都需要安装 KaTeX。

<span id="standalone-packages"></span>
<span id="standalone-plugins"></span>
<span id="独立插件"></span>
<span id="a-unified-pipeline"></span>
<span id="unified-流水线"></span>

### 独立包

以下两个插件可单独用于 unified 流水线，不需要 React 或 Vue：

```bash
pnpm add @ai-markdown/rehype-katex katex
pnpm add @ai-markdown/remark-mark-highlight
```

[代码块组件](code-blocks.md)会自动检测未标注语言的代码。自行渲染代码时，可安装语言检测器并直接调用 [`detectLanguage(code)`](../../../../packages/code-language-detector/README.md#usage)。

```bash
pnpm add @ai-markdown/code-language-detector
```

<span id="peer-dependencies"></span>

### 对等依赖

| 对等依赖                                   | 声明者                                          | 版本范围                                         | 何时需要                                     |
| ------------------------------------------ | ----------------------------------------------- | ------------------------------------------------ | -------------------------------------------- |
| `react`、`react-dom`                       | React、Mantine                                  | `^19.0.0`                                        | 始终需要                                     |
| `vue`                                      | Vue                                             | `^3.5.13`                                        | 始终需要                                     |
| `katex`                                    | React、Vue、Mantine、core、engine、rehype-katex | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0` | 始终需要                                     |
| `@ai-markdown/react`                       | Mantine                                         | 相同版本                                         | 始终需要                                     |
| `@mantine/core`、`@mantine/code-highlight` | Mantine                                         | `^9.0.0`                                         | 始终需要                                     |
| `@ai-markdown/styles`                      | React、Vue                                      | 相同版本                                         | 使用默认排版或可选组件时。Mantine 自带样式表 |
| `mermaid`                                  | React、Vue、Mantine                             | `^12.4.1`                                        | 使用会加载 Mermaid 的入口时                  |
| `highlight.js`                             | Mantine                                         | `^11.11.2`                                       | 使用 Mantine 的 highlight.js 适配器时        |

<span id="optional-component-entries"></span>
<span id="default-and-independent-entries"></span>
<span id="默认入口与独立入口"></span>

## 可选组件的导入路径

| 导入路径                                                 | 内容                                | 需要 Mermaid   |
| -------------------------------------------------------- | ----------------------------------- | -------------- |
| `@ai-markdown/react/components/table`                    | 可复制和下载的表格                  | 否             |
| `@ai-markdown/react/components/image`                    | 可预览的图片                        | 否             |
| `@ai-markdown/react/components/code/plain`               | 不含图表的代码块                    | 否             |
| `@ai-markdown/react/components/code/independent`         | 使用自选图表引擎的代码块            | 仅在自行传入时 |
| `@ai-markdown/react/components/diagram`                  | 用于自定义图表视图的部件            | 仅在自行传入时 |
| `@ai-markdown/react/components/code`                     | 支持 Mermaid 图表的代码块           | 是             |
| `@ai-markdown/react/components`                          | 代码块、图片和表格                  | 是             |
| `@ai-markdown/react-mantine`                             | Mantine 渲染组件                    | 是             |
| `@ai-markdown/react-mantine/components`                  | Mantine 组件                        | 是             |
| `@ai-markdown/react-mantine/independent`                 | 使用自选图表引擎的 Mantine 渲染组件 | 仅在自行传入时 |
| `@ai-markdown/react-mantine/components/code/independent` | 使用自选图表引擎的 Mantine 代码块   | 仅在自行传入时 |

- Vue 在 `@ai-markdown/vue` 下提供相同的路径。
- “是”表示需要安装 `mermaid`。没有安装时，Vite 仍能完成构建，但显示图表时会提示“Diagram engine could not load.”；其他打包工具可能构建失败。
- 这些入口不会自动加载样式。React 和 Vue 项目从 `@ai-markdown/styles` 导入所需的[样式表](../../../../packages/styles/README.md#css-entries)。
- [Mantine](../../../../packages/styles/README.md#mantine-css) 使用 `@ai-markdown/react-mantine/styles.css`。使用表格、图片或自定义语言预览时，还需从 `@ai-markdown/styles` 导入对应的样式表。

<span id="versions"></span>
<span id="current-release"></span>
<span id="check-your-version"></span>
<span id="确认版本"></span>

## 版本

本指南针对 `3.13.5` 版本系列。该版本之后合并、尚未发布的改动见[未发布](release-highlights.md#unreleased)。

- **统一发布的包**　在 `@ai-markdown` 下，`react`、`vue`、`react-mantine`、`styles`、`core` 和 `engine` 统一发布。补装其中任何一个包时，版本号须与已安装的包完全一致。
- **独立包** `rehype-katex`、`remark-mark-highlight` 和 `code-language-detector` 各自维护版本号。
- **Mantine** 的 `@mantine/hooks`、`@mantine/code-highlight` 等 `@mantine/*` 包都要与已安装的 `@mantine/core` 版本一致。

用下面的命令对比已安装版本和 npm 上的版本。第二条命令以 Vue 适配器为例，查看最新版本及其对等依赖要求。

```bash
pnpm list "@ai-markdown/*" "@mantine/*"
pnpm view @ai-markdown/vue dist-tags.latest peerDependencies
```

要复现构建结果，请固定版本并保留锁文件。安装时遇到对等依赖冲突，见[包版本冲突](troubleshooting.md#package-version-conflicts)。

<span id="notes-for-vue"></span>
<span id="published-release-and-main"></span>
<span id="已发布版本与-main-分支"></span>
<span id="已发布版本与主干"></span>

### Vue 注意事项

- **Vue 版本**：`3.13.2` 及更早版本也接受 Vue `^3.5.0`，但在 Vue 3.5.13 之前，卸载 `AIMarkdownSmoothStream` 可能抛出错误。请使用 3.5.13 或更高版本。
- **包版本 `3.10.0`**：插件导入路径和主题 props 不同，参见[迁移](framework-transition.md#vue-adapter-migration)。

<span id="upgrading"></span>
<span id="upgrade-packages-together"></span>
<span id="哪些包要一起升级"></span>

### 升级

升级前先看[版本更新](release-highlights.md)，次版本也可能需要调整代码。统一发布的包要一起升级。以下命令也会升级项目中已安装的独立包。

```bash
pnpm update --latest "@ai-markdown/*"
```

<span id="runtime-requirements"></span>

## 运行环境要求

- **服务端与构建**：Node `>=22.12.0`。CommonJS 产物会加载 ESM 依赖，更早的版本可能报错 `ERR_REQUIRE_ESM`。
- **浏览器**：参见 [React](../reference/react.md#compatibility) 和 [Vue](../reference/vue.md#compatibility)。

<span id="related-pages"></span>
<span id="choose-your-next-task"></span>
<span id="react-and-vue-api-differences"></span>
<span id="streaming-input-and-document-boundaries"></span>
<span id="run-the-examples-in-this-repository"></span>
<span id="接下来做什么"></span>
<span id="react-与-vue-的-api-差异"></span>
<span id="流式输入与文档边界"></span>
<span id="运行本仓库中的示例"></span>

## 相关文档

- [流式聊天](chat.md)与[流式输入](streaming-input.md)
- [React 与 Vue 的差异](api-conventions.md#react-and-vue-differences)
- [验证与实测](verification.md)
- 本仓库的[开发命令](development-commands.md)
