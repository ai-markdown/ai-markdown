# 包与兼容性

大多数应用只需安装一个框架包和它的对等依赖。如果还没有渲染过内容，请先看[快速开始](quick-start.md)。需要增加可选功能、核对版本或准备升级时，再查本页其余部分。

<span id="start-with-your-framework"></span>
<span id="features-by-framework"></span>
<span id="从你的框架开始"></span>

## 各框架支持的功能

React 19 和 Vue 3.5 各有自己的包，界面由你决定。React 应用也可以使用 Mantine 集成：应用已经在用 Mantine 9，或者想要它的排版、代码高亮和图表时，选择它。

[快速开始](quick-start.md)为这三种情况各准备了一个标签。下表列出各自包含的功能。

| 功能                                                             | React                          | Vue                            | React + Mantine                 |
| ---------------------------------------------------------------- | ------------------------------ | ------------------------------ | ------------------------------- |
| GFM、公式、Emoji、清洗后的 HTML                                  | 自带                           | 自带                           | 自带                            |
| [流式光标](streaming-cursor.md)、[平滑输出](smooth-streaming.md) | 自带                           | 自带                           | 来自 `@ai-markdown/react`       |
| [跨段引用](documents-and-references.md)                          | 自带                           | 自带                           | 来自 `@ai-markdown/react`       |
| 默认排版                                                         | `@ai-markdown/styles` 的样式表 | `@ai-markdown/styles` 的样式表 | 自带样式表                      |
| [复制代码](code-blocks.md)                                       | 可选组件                       | 可选组件                       | 自带                            |
| [代码高亮](code-blocks.md#highlighters)                          | 可选组件，加上你的高亮器       | 可选组件，加上你的高亮器       | 自带，需配置 Mantine 高亮适配器 |
| [图表](diagrams.md)                                              | 可选组件                       | 可选组件                       | 自带                            |
| [复制表格、下载 CSV](tables.md)                                  | 可选组件                       | 可选组件                       | 可选组件                        |
| [图片预览](images.md)                                            | 可选组件                       | 可选组件                       | 可选组件                        |
| [替换元素](custom-components.md)                                 | 组件                           | 组件或插槽                     | 组件                            |

可选组件已包含在包里，导入并注册需要的那个即可。

<span id="choose-a-package"></span>
<span id="packages"></span>
<span id="选择包"></span>

## 包列表

点击包名进入对应的参考，查看这个包的导入路径。

| 包                                                                                             | 什么时候自己安装                                                 | 版本     |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------- |
| [`@ai-markdown/react`](../reference/react.md)                                                  | 在 React 中渲染 Markdown                                         | 统一发布 |
| [`@ai-markdown/vue`](../reference/vue.md)                                                      | 在 Vue 中渲染 Markdown                                           | 统一发布 |
| [`@ai-markdown/react-mantine`](../reference/react-mantine.md)                                  | 使用 Mantine 的排版、代码块和图表，需与 React 包一起安装         | 统一发布 |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | 导入默认排版，或可选组件的样式表                                 | 统一发布 |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | 为其他框架开发适配器，或复用代码、表格、图片组件背后的逻辑       | 统一发布 |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | 不借助框架，直接处理 Markdown 字符串和语法树                     | 统一发布 |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | 在自己的 unified 流水线中渲染公式                                | 独立版本 |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | 为自己的 unified 流水线添加 `==mark==` 语法                      | 独立版本 |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | 在自己的代码中识别未标注的语言，或把围栏语言名转换成高亮器的写法 | 独立版本 |

React 和 Vue 包会带上同版本的 core 与 engine。engine 会带上 KaTeX 插件和标记语法插件，core 会带上语言检测器。只有自己的代码要直接导入其中某个包时，才需要把它加入项目依赖。

旧包 `@ai-react-markdown/core` 是 React 渲染器，现由 `@ai-markdown/react` 替代。新的 `@ai-markdown/core` 不含 React 或 Vue 组件。修改导入语句前，请先看[包迁移指南](framework-transition.md)。

<span id="install-only-what-you-use"></span>
<span id="installation"></span>
<span id="只安装用得到的包"></span>

## 安装

凡是负责渲染或解析公式的包，都把 `katex` 列为必需的对等依赖，内容里没有公式时也要安装。它的样式表只在显示公式时引入。

<span id="framework-packages"></span>

### 框架包

<!-- framework-tabs -->

**React**

<span id="react-19"></span>

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

如果 CSS 全部由自己编写，可以去掉 `@ai-markdown/styles`。

**Vue**

<span id="vue-35"></span>

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

如果 CSS 全部由自己编写，可以去掉 `@ai-markdown/styles`。Vue 补丁版本的要求见[已发布版本与主干](#published-release-and-main)。

**React + Mantine**

<span id="react-with-mantine-9"></span>
<span id="react-与-mantine-9"></span>

项目已有 React 19 和 `@mantine/core` 9 时，运行：

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react @mantine/code-highlight@^9 \
  highlight.js@^11.11.2 mermaid@^12.4.1 katex
```

各个 `@mantine/*` 包应保持同一版本。为 Mantine 配置其他高亮器时，可以去掉 `highlight.js`。使用[独立入口](#default-and-independent-entries)时，可以去掉 `mermaid`。这个集成自带样式表，排版不需要 `@ai-markdown/styles`。

<!-- /framework-tabs -->

样式表、Provider 和首次渲染见[快速开始](quick-start.md)。

<span id="a-unified-pipeline"></span>
<span id="standalone-plugins"></span>
<span id="unified-流水线"></span>

### 独立插件

下面三个工具都能单独使用，无需安装框架包、core 或 engine。只运行需要的那一行即可。

```bash
# 公式，接在 remark-math 和 remark-rehype 之后
pnpm add @ai-markdown/rehype-katex katex@^0.19

# ==mark== 语法
pnpm add @ai-markdown/remark-mark-highlight

# 语言检测
pnpm add @ai-markdown/code-language-detector
```

完整的流水线见各自的参考：[公式](../../../../packages/rehype-katex/README.md#render-markdown)、[文本标记](../../../../packages/remark-mark-highlight/README.md#use)、[语言检测](../../../../packages/code-language-detector/README.md#use)。

<span id="peer-dependencies"></span>

### 对等依赖

| 对等依赖                                   | 由谁声明                                        | 版本范围                                         | 何时需要                              |
| ------------------------------------------ | ----------------------------------------------- | ------------------------------------------------ | ------------------------------------- |
| `react`、`react-dom`                       | React、Mantine                                  | `^19.0.0`                                        | 始终需要                              |
| `vue`                                      | Vue                                             | [随发布版本而定](#published-release-and-main)    | 始终需要                              |
| `katex`                                    | React、Vue、Mantine、core、engine、rehype-katex | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0` | 始终需要                              |
| `@ai-markdown/react`                       | Mantine                                         | 相同版本                                         | 始终需要                              |
| `@mantine/core`、`@mantine/code-highlight` | Mantine                                         | `^9.0.0`                                         | 始终需要                              |
| `@ai-markdown/styles`                      | React、Vue                                      | 相同版本                                         | 导入它的 CSS 时                       |
| `mermaid`                                  | React、Vue、Mantine                             | `^12.4.1`                                        | 导入会加载 Mermaid 的入口时           |
| `highlight.js`                             | Mantine                                         | `^11.11.2`                                       | 使用 Mantine 的 highlight.js 适配器时 |

<span id="default-and-independent-entries"></span>

## 默认入口与独立入口

React 和 Vue 包的根入口会把表格、图片和代码围栏渲染成普通元素。想要复制按钮、下载、预览或图表，需要另外导入组件并[注册](optional-components.md)。下表以 React 为例，Vue 在 `@ai-markdown/vue` 下有相同的路径。

| 想要的效果                        | 导入路径                                                 | 是否需要 Mermaid    |
| --------------------------------- | -------------------------------------------------------- | ------------------- |
| 复制和下载表格                    | `@ai-markdown/react/components/table`                    | 不需要              |
| 预览图片                          | `@ai-markdown/react/components/image`                    | 不需要              |
| 不带内置图表引擎的代码块          | `@ai-markdown/react/components/code/plain`               | 不需要              |
| 由你传入图表引擎的代码块          | `@ai-markdown/react/components/code/independent`         | 传入 Mermaid 时需要 |
| 在代码块之外显示图表              | `@ai-markdown/react/components/diagram`                  | 传入 Mermaid 时需要 |
| 带 Mermaid 图表的代码块           | `@ai-markdown/react/components/code`                     | 需要                |
| 以上全部组件                      | `@ai-markdown/react/components`                          | 需要                |
| Mantine 渲染器                    | `@ai-markdown/react-mantine`                             | 需要                |
| 由你传入图表引擎的 Mantine 渲染器 | `@ai-markdown/react-mantine/independent`                 | 传入 Mermaid 时需要 |
| 由你传入图表引擎的 Mantine 代码块 | `@ai-markdown/react-mantine/components/code/independent` | 传入 Mermaid 时需要 |
| 全部 Mantine 组件                 | `@ai-markdown/react-mantine/components`                  | 需要                |

“需要”指的是构建阶段。这些入口包含对 Mermaid 的动态导入，即使页面从不显示图表，打包工具也必须能找到这个包。组件入口不会导入 CSS，请从 [`@ai-markdown/styles`](../../../../packages/styles/README.md#css-entries) 选择对应的文件。

<span id="current-release"></span>
<span id="check-your-version"></span>
<span id="确认版本"></span>

## 检查版本

本指南针对 `3.13.2` 版本系列。先列出项目已安装的版本，再与 npm 对照：

```bash
pnpm list "@ai-markdown/*"
pnpm view @ai-markdown/vue dist-tags.latest peerDependencies
```

安装时省略版本号，会使用 npm 的 `latest` 标签。需要可复现的构建时，请固定版本并保留锁文件。

<span id="published-release-and-main"></span>
<span id="已发布版本与主干"></span>

### 已发布版本与 main 分支

文档描述的是 `main` 分支，内容可能比 npm 新。列在[尚未发布](release-highlights.md#unreleased)下的变化还没有进入任何已发布的包。

**Vue 版本**　`3.13.2` 及更早的版本接受 Vue `^3.5.0`。之后的版本（包括 `main` 分支）要求 `^3.5.13`。无论使用哪一种，都建议安装 Vue 3.5.13 或更高版本。在更早的 3.5 补丁版本上，卸载 `AIMarkdownSmoothStream` 时可能抛出异常。

**仍在使用 `3.10.0` 的 Vue 项目**从 `@ai-markdown/vue` 导入插件，排版属性写作 `typography` 和 `extraStyles`。从 `3.11.0` 起，名称与本站指南一致。升级前请先看 [Vue 适配器迁移](framework-transition.md#vue-adapter-migration)。

<span id="upgrade-packages-together"></span>
<span id="upgrading"></span>
<span id="哪些包要一起升级"></span>

## 升级

| 版本方式 | 包                                                          | 升级时怎么做                                                |
| -------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| 统一发布 | styles、engine、core、react、vue、react-mantine             | 把自己直接安装的那几个升到同一版本                          |
| 独立版本 | rehype-katex、remark-mark-highlight、code-language-detector | core 和 engine 接受一个兼容范围，自己直接安装的可以单独升级 |

统一发布说明哪些版本应当配套，并不是安装清单。例如，使用默认 CSS 的 React 项目只需升级适配器和 `@ai-markdown/styles` 这两个包。使用 Mantine 时，请同时升级 `@ai-markdown/react`。

```bash
pnpm update --latest "@ai-markdown/*"
```

升级前先看两个版本之间的[发布历史](release-highlights.md)，次版本也不例外。有些次版本需要修改代码或对等依赖。

<span id="runtime-requirements"></span>

## 运行环境要求

服务端和构建环境需要 Node `>=22.12.0`。CommonJS 产物通过 `require(ESM)` 加载 ESM 依赖，更早的 Node 22 可能报 `ERR_REQUIRE_ESM`。参与本仓库开发时，请使用 [`.nvmrc`](../../../../.nvmrc) 和 [`package.json`](../../../../package.json) 指定的版本。

浏览器要求和水合限制见 [React](../reference/react.md#compatibility) 与 [Vue](../reference/vue.md#requirements-and-dependencies) 参考。

<span id="choose-your-next-task"></span>
<span id="next-steps"></span>
<span id="接下来做什么"></span>

## 后续步骤

<span id="react-and-vue-api-differences"></span>
<span id="react-与-vue-的-api-差异"></span>

**在 React 与 Vue 之间切换？** 查看[两套 API 的差别](api-conventions.md#react-and-vue-differences)。

<span id="streaming-input-and-document-boundaries"></span>
<span id="流式输入与文档边界"></span>

**要接收流式回答？** 每次更新都传入到目前为止的完整文本，解码、取消和重试由应用负责。先看[读取 SSE 事件](reading-sse.md)，再看[流式聊天](chat.md)。如何判断回答结束见[流式输入](streaming-input.md)，一条回答分给多个渲染器时见[多段回答与共享引用](documents-and-references.md)。

**还在比较方案？** 查看[项目做过哪些验证与实测](verification.md)。

<span id="run-the-examples-in-this-repository"></span>
<span id="run-the-repository-examples"></span>
<span id="运行本仓库中的示例"></span>

## 运行仓库示例

参与本仓库开发请看[开发命令](development-commands.md)。
