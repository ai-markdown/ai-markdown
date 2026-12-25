# 按任务查找

从最接近的情况开始。如果还没有显示过内容，先看[快速开始](quick-start.md)。有多个框架写法的页面都带标签，会记住你的选择。

- [我已经有原文](#i-already-have-the-text)
- [我正在接收消息](#i-am-receiving-a-message)
- [我想改变显示效果](#i-want-to-change-how-something-looks)
- [我准备上线](#i-am-getting-ready-to-deploy)
- [显示不对](#find-a-symptom)
- [我知道包名或 API 名称](#find-a-package)
- [我要升级](#upgrade)
- [我要开发集成或参与贡献](#build-an-integration)

<span id="choose-your-adapter"></span>
<span id="选择适配器"></span>
<span id="i-already-have-the-text"></span>

## 我已经有原文

| 任务                           | 指南                                       |
| ------------------------------ | ------------------------------------------ |
| 显示一条完整回答               | [快速开始](quick-start.md)                 |
| 确认某种 Markdown 语法能否使用 | [Markdown 语法支持](markdown-features.md)  |
| 高亮代码，添加复制按钮         | [代码块](code-blocks.md)                   |
| 显示 Mermaid 图表              | [图表](diagrams.md)                        |
| 让读者复制表格或下载 CSV       | [表格](tables.md)                          |
| 显示图片加载状态和全屏预览     | [图片](images.md)                          |
| 调整中日韩文字与西文混排       | [中日韩排版](cjk-typography.md)            |
| 在解析前清理或转换原文         | [解析前改写文本](content-preprocessors.md) |

<span id="by-scenario-start-here"></span>
<span id="按任务查找指南"></span>
<span id="streaming"></span>
<span id="流式渲染"></span>
<span id="i-am-receiving-a-message"></span>

## 我正在接收消息

| 任务                                   | 指南                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------ |
| 通过 SSE 制作聊天消息                  | [流式聊天](chat.md)                                                      |
| 把网络响应的字节变成文本               | [读取 SSE 事件](reading-sse.md)                                          |
| 确认 SDK 给出的是增量还是全文          | [增量与快照](streaming-input.md#tell-deltas-from-snapshots)              |
| 处理停止或重试按钮                     | [完成、取消与重新开始](streaming-input.md#finish-cancel-and-start-again) |
| 了解公式、链接或图片还没写完时显示什么 | [还没写完的内容](unfinished-content.md)                                  |
| 让成批到达的文字平滑出现               | [平滑输出](smooth-streaming.md)                                          |
| 在文字末尾显示光标                     | [流式光标](streaming-cursor.md)                                          |
| 在回答中间插入工具卡片，或跨段共享脚注 | [多段回答与共享引用](documents-and-references.md)                        |

<span id="content-and-styling"></span>
<span id="内容与样式"></span>
<span id="i-want-to-change-how-something-looks"></span>

## 我想改变显示效果

| 任务                               | 指南                                            |
| ---------------------------------- | ----------------------------------------------- |
| 确认该改哪项设置                   | [配置渲染](configuration.md)                    |
| 替换链接、标题或其他元素           | [自定义组件](custom-components.md)              |
| 把消息的数据交给这些组件           | [消息数据](metadata-context.md)                 |
| 修改间距、颜色或字体               | [CSS 设计变量](design-tokens.md)                |
| 使用自己的排版外壳                 | [自定义排版](custom-typography.md)              |
| 选择需要导入的样式表               | [Styles](../../../../packages/styles/README.md) |
| 翻译按钮、提示和读屏软件读出的名称 | [界面文字](interface-text.md)                   |

<span id="integrations-and-performance"></span>
<span id="集成与性能"></span>
<span id="i-am-getting-ready-to-deploy"></span>

## 我准备上线

| 任务                          | 指南                                              |
| ----------------------------- | ------------------------------------------------- |
| 在服务端渲染并完成水合        | [React SSR](react-ssr.md) · [Vue SSR](vue-ssr.md) |
| 决定允许哪些链接、图片和 HTML | [链接与 HTML 安全](url-sanitization.md)           |
| 找出长回答变慢的原因          | [性能](rendering-and-performance.md)              |
| 查看测试过什么，以及测试条件  | [验证与实测](verification.md)                     |

<span id="troubleshooting-and-upgrades"></span>
<span id="故障排查与升级"></span>
<span id="find-a-symptom"></span>
<span id="something-looks-wrong"></span>

## 显示不对

| 看到的现象                       | 检查                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| 页面没有排版，或公式显示错乱     | [缺少样式表](troubleshooting.md#markdown-or-math-has-no-styling)                           |
| 有表格，但没有下载按钮           | [注册表格组件](tables.md)                                                                  |
| 同样的文字出现两次               | [把快照当成了增量](streaming-input.md#tell-deltas-from-snapshots)                          |
| 停止或响应结束后，文字还在出现   | [平滑显示还没追上](troubleshooting.md#text-is-still-appearing-after-the-response-finished) |
| Vue 平滑消息不再更新             | [传入实时 getter](troubleshooting.md#a-vue-smooth-wrapper-stops-reacting)                  |
| 光标没有出现                     | [光标何时隐藏](troubleshooting.md#the-streaming-cursor-is-hidden)                          |
| 缺少脚注，或引用仍显示为文本     | [跨段引用](troubleshooting.md#a-reference-stays-literal-or-a-footnote-is-missing)          |
| 链接或图片地址消失               | [URL 过滤](troubleshooting.md#a-link-or-image-url-disappears)                              |
| 服务端 HTML 与客户端首次渲染不同 | [水合](troubleshooting.md#server-html-and-hydration-differ)                                |
| 长回答越来越慢                   | [找出变慢的阶段](troubleshooting.md#long-streamed-documents-slow-down)                     |
| 升级后 Vue 插件导入失败          | [新的插件导入路径](framework-transition.md#vue-adapter-migration)                          |
| 构建时找不到 `mermaid`           | [不使用 Mermaid](diagrams.md#leave-mermaid-out)                                            |

其他情况见[常见问题排查](troubleshooting.md)。

<span id="find-a-package"></span>
<span id="api-reference"></span>
<span id="api-参考"></span>
<span id="i-know-the-package-or-api-name"></span>

## 我知道包名或 API 名称

| 包                                    | 用途                                   | 参考                                                                    |
| ------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------- |
| `@ai-markdown/react`                  | 在 React 中显示 Markdown               | [React](../reference/react.md)                                          |
| `@ai-markdown/vue`                    | 在 Vue 中显示 Markdown                 | [Vue](../reference/vue.md)                                              |
| `@ai-markdown/react-mantine`          | 在 React 中使用 Mantine 排版和代码块   | [Mantine](../reference/react-mantine.md)                                |
| `@ai-markdown/styles`                 | 添加默认排版或组件样式                 | [Styles](../../../../packages/styles/README.md)                         |
| `@ai-markdown/core`                   | 在自己的适配器中管理渲染会话           | [Core](../../../../packages/core/README.md)                             |
| `@ai-markdown/engine`                 | 解析 Markdown 并处理语法树             | [Engine](../../../../packages/engine/README.md)                         |
| `@ai-markdown/rehype-katex`           | 在自己的 unified 流程中渲染公式        | [KaTeX 插件](../../../../packages/rehype-katex/README.md)               |
| `@ai-markdown/remark-mark-highlight`  | 在自己的 unified 流程中支持 `==标记==` | [高亮标记插件](../../../../packages/remark-mark-highlight/README.md)    |
| `@ai-markdown/code-language-detector` | 推断代码语言或转换语言名称             | [代码语言检测器](../../../../packages/code-language-detector/README.md) |

最后三个包不依赖 React、Vue 或 AI Markdown 的其他部分。要核对版本并确认该安装哪些包，查看[包与兼容性](getting-started.md)。

查询 API 的某一部分：

- **属性与默认值**：[React](api/react-props.md) · [Vue](../reference/vue.md#component-props) · [Mantine](../reference/react-mantine.md#props-api-reference)
- **状态与上下文**：[React Hooks](api/react-hooks.md) · [Vue 组合式函数](../reference/vue.md#composable-reference)
- **分段共享的定义和脚注**：[读取共享引用](api/document-registry.md)
- **类型**：[React 类型](typescript-generics.md) · [Vue 插槽与上下文](../reference/vue.md#slots-and-context-types)
- **哪些内容会随版本变化**：[API 约定与稳定性](api-conventions.md)

<span id="upgrade"></span>

## 升级

| 任务                                                    | 指南                                    |
| ------------------------------------------------------- | --------------------------------------- |
| 查看某个版本的变化                                      | [发布历史](release-highlights.md)       |
| 从 `@ai-react-markdown` 迁移，或更新 Vue 导入与主题属性 | [包名迁移](framework-transition.md)     |
| 从 1.x 升级到 2.0                                       | [从 1.x 迁移到 2.0](migrating-to-v2.md) |

1.x 指南只包含那一次升级。完成后继续按包名迁移指南升级到当前版本。

<span id="build-an-integration"></span>

## 开发集成

| 任务                                 | 指南                                                |
| ------------------------------------ | --------------------------------------------------- |
| 支持其他框架                         | [开发框架适配器](building-an-adapter.md)            |
| 把 AI Markdown 封装进 React 设计系统 | [构建 React 集成包](extending-via-subpackage.md)    |
| 查看 Core 和 Engine 保证了什么       | [Core 与 Engine 契约](api/core-engine-contracts.md) |

<span id="full-topic-index"></span>
<span id="完整主题索引"></span>
<span id="contributing"></span>

## 参与贡献

| 任务                       | 指南                                |
| -------------------------- | ----------------------------------- |
| 运行检查、测试和构建       | [开发命令](development-commands.md) |
| 查找文件属于哪个包         | [架构](architecture.md)             |
| 编辑或部署本站             | [文档站点](documentation-site.md)   |
| 测量一项代码改动           | [性能测试](benchmarking.md)         |
| 测试 Core 和连续的状态变化 | [Core 测试](core-testing.md)        |
| 判断改动是否需要 soak 测试 | [soak 测试覆盖](soak-coverage.md)   |
| 准备发布                   | [发布流程](releasing.md)            |

<span id="release-maintenance"></span>
<span id="发布维护"></span>

发布维护者还可以[验证已发布的包](releasing.md#repeatable-published-artifact-verification)。[3.0 发布记录](releasing-3.0.md)和 [2026 年 7 月性能测试](benchmark.md)作为历史资料保留，不代表当前版本。

<span id="moved-sections"></span>
<span id="已迁移的章节"></span>
<span id="sections-that-moved"></span>

### 已移走的章节

<span id="a-note-on-stability"></span>
<span id="关于稳定性策略"></span>
<span id="conventions-used-in-this-guide"></span>
<span id="本指南遵循的规范"></span>
<span id="reporting-issues-with-these-docs"></span>
<span id="文档问题反馈"></span>
<span id="reading-the-implementation-alongside-the-guides"></span>
<span id="结合源码实现阅读指南"></span>

这些章节原来在本页：

- [稳定性策略](api-conventions.md#stability-policy)与[共享包](api-conventions.md#shared-packages)
- [指南中的约定](api-conventions.md#conventions-used-in-the-guides)
- [文档问题反馈](api-conventions.md#reporting-issues-with-these-docs)
- [结合源码实现阅读指南](api-conventions.md#reading-the-implementation-alongside-the-guides)
