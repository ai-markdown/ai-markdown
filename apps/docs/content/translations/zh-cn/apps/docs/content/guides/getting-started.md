# 安装与选择框架

先选择适合应用的适配器，再按对应的快速开始完成接入。每篇快速开始都包含安装命令、所需样式和完整的首次渲染示例。

<span id="start-with-your-framework"></span>

## 从你的框架开始

| 应用                     | 对应指南                                         |
| ------------------------ | ------------------------------------------------ |
| React 19，使用自己的 UI  | [React 快速开始](react-quick-start.md)           |
| Vue 3.5，使用自己的 UI   | [Vue 快速开始](vue-quick-start.md)               |
| React 19，使用 Mantine 9 | [Mantine 快速开始](react-mantine-quick-start.md) |

通常只需安装一个框架适配器及其对等依赖，core 和 engine 会自动安装。如果 React 应用需要 Mantine 的排版、代码高亮和图表展示，再选择 Mantine 集成。

首次渲染成功后，继续阅读 [React 流式聊天](streaming-chat-example.md)或 [Vue 流式输出](vue-streaming.md)。下面的内容用于查询包的职责、兼容范围和已有项目的安装要求。

<span id="current-release"></span>

## 确认版本

本指南针对 `3.13.2` 版本系列。安装时省略版本号会使用 npm 的 `latest` 标签，它可能落后于文档。用 `pnpm view @ai-markdown/vue dist-tags.latest` 查询当前发布的稳定版，用 `pnpm list @ai-markdown/vue` 查看项目安装的版本。需要可复现的构建时，请固定版本并保留锁文件。

**Vue 用户从 `3.10.0` 升级前**请先阅读 [Vue 适配器迁移](framework-transition.md#vue-adapter-migration)。`3.10.0` 从 `@ai-markdown/vue` 导入插件，排版属性为 `typography` 和 `extraStyles`。下文示例使用 `3.11.0` 的 API。

<span id="choose-a-package"></span>

## 选择包

| 包                                    | 直接安装的场景                                                         | 公开入口                                                                                                                                                                                                          |
| ------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ai-markdown/react`                  | 构建 React 应用                                                        | 根入口、`/plugins`、`/components` 及其子路径                                                                                                                                                                      |
| `@ai-markdown/vue`                    | 构建 Vue 3.5 应用                                                      | 根入口、`/plugins`、`/components` 及其子路径                                                                                                                                                                      |
| `@ai-markdown/react-mantine`          | 为 React 添加 Mantine 9 排版样式、代码高亮与 Mermaid 图表              | 根入口、`/styles.css`、`/components`、`/components/code/independent`、`/independent`                                                                                                                              |
| `@ai-markdown/core`                   | 构建需要会话管理、执行规划与跨文档协调的框架适配器                     | 根入口、`/components`                                                                                                                                                                                             |
| `@ai-markdown/engine`                 | 构建适配器或纯字符串 / AST 语法处理流水线                              | 根入口                                                                                                                                                                                                            |
| `@ai-markdown/styles`                 | 导入默认排版或富组件样式表（无论使用哪个框架包），或构建适配器         | `/markdown.css`、`/tokens.css`、`/typography.css`、`/cursor.css`、`/image-generating.css`、`/components.css`、`/components/code.css`、`/components/table.css`、`/components/image.css`、`/components/diagram.css` |
| `@ai-markdown/rehype-katex`           | 在独立的 unified 流水线中使用应用安装的 KaTeX 渲染公式                 | 根入口                                                                                                                                                                                                            |
| `@ai-markdown/remark-mark-highlight`  | 为独立的 unified 处理流水线添加 `==mark==` 语法                        | 根入口                                                                                                                                                                                                            |
| `@ai-markdown/code-language-detector` | 在内置代码块之外检测未标注语言的代码，或把围栏语言名映射为高亮器的写法 | 根入口                                                                                                                                                                                                            |

每个包均提供 `/package.json`。请使用文档列出的公开入口，避免直接导入 `src/` 或 `dist/` 内部路径。`@ai-markdown/react/plugins` 与 `@ai-markdown/vue/plugins` 随各自的适配器一起安装。

React 和 Vue 会自动安装同版本的 core 与 engine。Mantine 集成要求使用同版本的 React 适配器，请参阅[对等依赖要求](../reference/react-mantine.md#peer-dependencies)并将两者一同升级。若使用样式表，请安装与适配器同版本的 `@ai-markdown/styles`。两个适配器都把它声明为可选对等依赖。

engine 依赖 `@ai-markdown/remark-mark-highlight` 和 `@ai-markdown/rehype-katex`。core、React、Vue 与 Mantine 均依赖 `@ai-markdown/code-language-detector`。这三个工具包各自独立管理版本。

早期的旧包 `@ai-react-markdown/core` 是一个 React 渲染器；其替代者是 `@ai-markdown/react`。新的 `@ai-markdown/core` 中不包含任何 React 组件或 Vue 组件。在重命名现有导入语句前，请先参阅[包迁移指南](framework-transition.md)。

<span id="runtime-requirements"></span>

## 运行环境要求

服务端与构建环境要求 Node `>=22.12.0`。CJS 产物通过 Node 的 `require(ESM)` 支持来加载 ESM 依赖；在更早的 Node 22 版本中可能会因 `ERR_REQUIRE_ESM` 报错失败。仓库贡献者请遵循 [`.nvmrc`](../../../../.nvmrc) 与 [`package.json`](../../../../package.json) 中指定的运行时版本。

React 适配器要求 React 与 React DOM 19。Vue 要求 `^3.5.13`；Mantine 集成基于 Mantine 9。下方的框架快速开始指南列出了各自所需的对等依赖与样式文件导入。KaTeX 是必需的对等依赖。请在应用中直接安装 `katex`，仅在展示数学公式时引入它的样式表。

浏览器端 API 要求与水合边界请参阅 [React 兼容性](../reference/react.md#compatibility)与 [Vue 环境要求与依赖](../reference/vue.md#requirements-and-dependencies)。共享同一套解析逻辑并不意味着框架层面或浏览器行为完全一致。

## React 19

请遵循 [React 快速开始](react-quick-start.md)指南，获取安装步骤、所需样式文件以及一份完整的最小化示例。

## Vue 3.5

请遵循 [Vue 快速开始](vue-quick-start.md)指南，获取安装步骤、所需样式文件以及一份完整的最小化示例。

<span id="react-with-mantine-9"></span>

## React 与 Mantine 9

请遵循 [Mantine 快速开始](react-mantine-quick-start.md)指南，获取安装步骤、所需样式文件以及一份完整的最小化示例。

<span id="react-and-vue-api-differences"></span>

## React 与 Vue 的 API 差异

| 任务                       | React / React Mantine                                             | Vue                                                                    |
| -------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 传入当前源文本             | `content={content}`                                               | `:content="content"`                                                   |
| 声明生产端状态             | `streaming={streaming}`                                           | `:streaming="streaming"`                                               |
| 选择引擎功能插件           | 从 `@ai-markdown/react/plugins` 导出的清单中选择                  | 从 `@ai-markdown/vue/plugins` 导出的清单中选择                         |
| 替换 HTML 元素渲染         | `customComponents` 映射（React 组件）                             | `customComponents` 映射或具名元素插槽；插槽优先                        |
| 读取元数据与流式状态       | `useAIMarkdownMetadata`、`useAIMarkdownState`                     | 同名组合式函数，也可使用元素 props 和插槽上下文                        |
| 定制包装器样式             | `Typography`、`ExtraStyles`、`fontSize`、`variant`、`colorScheme` | `Typography`, `ExtraStyles`, `fontSize`, `variant`, `colorScheme`      |
| 显示流式光标               | 通过 `streamingCursor={AIMarkdownStreamingCursor}` 显式启用       | 通过 `:streaming-cursor="AIMarkdownStreamingCursor"` 显式启用          |
| 平滑流式展示               | `AIMarkdownSmoothStream`、接收当前配置对象的 Hooks                | `AIMarkdownSmoothStream`、接收实时 getter 的 setup 组合式函数          |
| 平滑消息排队等待时显示界面 | 由应用自行渲染；`smoothWaiting` 只负责占位排队                    | 排队中的渲染器留空占位，等待提示由应用显示。                           |
| 共享引用上下文             | 使用 React 的 `AIMarkdownDocuments` 并传入显式 `documentId`       | 使用 Vue 的 `AIMarkdownDocuments` 并传入显式 `document-id`             |
| 保留孤立引用定义           | 渲染器 prop 与文档 Provider 策略                                  | 渲染器 prop（默认 `true`）与 `AIMarkdownDocuments` 策略（默认 `true`） |
| 切换块级渲染缓存           | `blockMemo` prop                                                  | `blockMemo` prop                                                       |

圆点和停顿圆环的动画由 `@ai-markdown/styles/cursor.css` 提供，未加载动画时两者仍然可见。`@ai-markdown/styles/markdown.css` 和 `@ai-markdown/react-mantine/styles.css` 都包含这些动画。

两个适配器在客户端均默认启用增量解析，`enginePlugins`、`contentPreprocessors`、`sanitizeSchema` 和 `urlTransform` 的配置方式一致。配置未变化时，请保持数组和策略对象的引用稳定。传入 `enginePlugins` 会整体替换已启用的插件集合，请从插件清单中选择。

<span id="streaming-input-and-document-boundaries"></span>

## 流式输入与文档边界

每次更新时，请向组件传入单个完整的当前累积字符串。由应用负责传输协议解码、数据分帧、取消以及重试；`streaming` 仅用于向渲染器通报生产端的运行状态，并不用于控制是否开启增量解析。

关于生成完成检测与平滑文本呈现，请参阅[流式输入](streaming-input.md)；当单个逻辑文档需要有意跨多个渲染器共享引用时，请参阅[文档与引用](documents-and-references.md)。接下来可继续参考 [React 聊天示例](streaming-chat-example.md)或 [Vue 流式指南](vue-streaming.md)。

<span id="run-the-examples-in-this-repository"></span>

## 运行本仓库中的示例

```bash
pnpm install --frozen-lockfile
pnpm storybook
```

Storybook 导航页运行在 6006 端口，React 示例运行在 6007 端口，Vue 示例运行在 6008 端口。本地开发时可直接解析工作区源码与样式，无需预先执行包构建。运行 `pnpm storybook:react` 或 `pnpm storybook:vue` 可单独启动对应的框架目录。静态构建则会使用公开包导出并优先构建依赖包。

公开包位于 `packages/*` 目录下。`apps/storybook-*` 应用、`tooling/storybook-kit`、基准语料集、benchmarks 以及归档原型均属于私有工作区。相关构建与校验命令请参阅[交互式示例](storybook.md)与[开发命令](development-commands.md)。
