# 按任务查找

从最接近的情况开始。如果还没有显示过内容，先看 [React](quick-start.md?framework=react)、[Vue](quick-start.md?framework=vue) 或 [React + Mantine](quick-start.md?framework=mantine) 快速开始。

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

| 任务                           | 指南                                                                                                                        |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 显示一条完整回答               | [React](quick-start.md?framework=react) · [Vue](quick-start.md?framework=vue) · [Mantine](quick-start.md?framework=mantine) |
| 确认某种 Markdown 语法能否使用 | [Markdown 语法支持](markdown-features.md)                                                                                   |
| 让读者复制表格或下载 CSV       | [表格导出](rich-components.md#table-export)                                                                                 |
| 高亮代码、预览图片或显示图表   | [React 与 Vue 组件](rich-components.md) · [Mantine 代码块](mantine-code-blocks.md)                                          |
| 调整中日韩文字与西文混排       | [中日韩排版](cjk-typography.md)                                                                                             |
| 在解析前清理或转换原文         | [内容预处理](content-preprocessors.md)                                                                                      |

<span id="by-scenario-start-here"></span>
<span id="按任务查找指南"></span>
<span id="streaming"></span>
<span id="流式渲染"></span>
<span id="i-am-receiving-a-message"></span>

## 我正在接收消息

| 任务                       | React                                                                                                   | Vue                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 通过 SSE 制作聊天消息      | [React 聊天](streaming-chat-example.md) · [搭配 Mantine](streaming-chat-example.md#render-with-mantine) | [Vue 聊天](vue-streaming.md#stream-a-chat-response-over-sse) |
| 让成批到达的文字平滑出现   | [React 平滑输出](smooth-streaming.md) · [搭配 Mantine](../reference/react-mantine.md#smooth-streaming)  | [Vue 平滑组件](smooth-streaming.md#in-vue)                   |
| 在文字末尾显示光标         | [流式光标](streaming-cursor.md)                                                                         | [在 Vue 中定制光标](vue-streaming.md#customize-the-cursor)   |
| 在多个段落间共享脚注和链接 | [React 分段](documents-and-references.md?framework=react)                                               | [Vue 分段](documents-and-references.md?framework=vue)        |

下面几篇适用于所有框架：

- 手里是网络响应的字节时，[读取 SSE 事件](reading-sse.md)。
- SDK 直接给出文本时，[区分增量与快照](streaming-input.md#tell-deltas-from-snapshots)。
- 处理停止或重试按钮时，查看[完成、取消与重新开始](streaming-input.md#finish-cancel-and-start-again)。
- 回答中间插入工具卡片时，[判断是否需要分段](documents-and-references.md)。

<span id="content-and-styling"></span>
<span id="内容与样式"></span>
<span id="i-want-to-change-how-something-looks"></span>

## 我想改变显示效果

| 任务                       | 指南                                                                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 确认该改哪项设置           | [配置渲染](configuration.md)                                                                                                                  |
| 替换链接、标题或其他元素   | [React 组件](custom-components.md) · [Vue 组件与插槽](vue-customization.md) · [Mantine 组件](../reference/react-mantine.md#custom-components) |
| 修改间距、颜色或字体       | [CSS 变量](design-tokens.md)                                                                                                                  |
| 使用自己的排版外壳         | [自定义排版](custom-typography.md)                                                                                                            |
| 选择需要导入的样式表       | [Styles](../../../../packages/styles/README.md)                                                                                               |
| 把消息的数据传给自定义组件 | [React 元数据](metadata-context.md) · [Vue 组件与插槽](../reference/vue.md#custom-vue-components-and-slots)                                   |
| 翻译读屏软件读出的名称     | [无障碍名称](documents-and-references.md#accessible-names)                                                                                    |

<span id="integrations-and-performance"></span>
<span id="集成与性能"></span>
<span id="i-am-getting-ready-to-deploy"></span>

## 我准备上线

| 任务                              | 指南                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| 在服务端渲染并完成水合            | [React SSR](react-ssr.md) · [Vue SSR 与生命周期](vue-ssr.md) |
| 决定允许哪些链接、图片和 HTML     | [URL 与 HTML 策略](url-sanitization.md)                      |
| 找出更新开销来自哪里              | [渲染与性能](rendering-and-performance.md)                   |
| 减少 React 在文字到达时的重复工作 | [React 增量渲染](streaming-and-performance.md)               |
| 查看测试过什么，以及测试条件      | [验证与实测](verification.md)                                |

<span id="troubleshooting-and-upgrades"></span>
<span id="故障排查与升级"></span>
<span id="find-a-symptom"></span>
<span id="something-looks-wrong"></span>

## 显示不对

| 看到的现象                       | 检查                                                                                                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 页面没有排版，或公式显示错乱     | [缺少样式表](troubleshooting.md#markdown-or-math-has-no-styling)                                                                                                        |
| 有表格，但没有下载按钮           | [注册表格组件](rich-components.md#table-export)                                                                                                                         |
| 同样的文字出现两次               | [把快照当成了增量](streaming-input.md#tell-deltas-from-snapshots)                                                                                                       |
| 停止或响应结束后，文字还在出现   | [平滑显示还没追上](troubleshooting.md#text-is-still-appearing-after-the-response-finished)                                                                              |
| Vue 平滑消息不再更新             | [传入实时 getter](troubleshooting.md#a-vue-smooth-wrapper-stops-reacting)                                                                                               |
| 光标没有出现                     | [光标何时隐藏](troubleshooting.md#the-streaming-cursor-is-hidden)                                                                                                       |
| 缺少脚注，或引用仍显示为文本     | [跨段引用](troubleshooting.md#a-reference-stays-literal-or-a-footnote-is-missing)                                                                                       |
| 链接或图片地址消失               | [URL 过滤](troubleshooting.md#a-link-or-image-url-disappears)                                                                                                           |
| 服务端 HTML 与客户端首次渲染不同 | [水合](troubleshooting.md#server-html-and-hydration-differ)                                                                                                             |
| 长回答越来越慢                   | [找出变慢的阶段](troubleshooting.md#long-streamed-documents-slow-down)                                                                                                  |
| 升级后 Vue 插件导入失败          | [新的插件导入路径](framework-transition.md#vue-adapter-migration)                                                                                                       |
| 构建时找不到 `mermaid`           | [React 与 Vue 不安装 Mermaid 的导入方式](rich-components.md#imports-without-mermaid) · [Mantine 不带图表的配置](mantine-code-blocks.md#highlight-code-without-diagrams) |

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

最后三个包不依赖 React、Vue 或 AI Markdown 的其他部分。要核对版本并确认该安装哪些包，查看[安装与选择框架](getting-started.md)。

查询 API 的某一部分：

- **属性与默认值**：[React](api/react-props.md) · [Vue](../reference/vue.md#component-props) · [Mantine](../reference/react-mantine.md#props-api-reference)
- **状态与上下文**：[React Hooks](api/react-hooks.md) · [Vue 组合式函数](../reference/vue.md#composable-reference)
- **类型**：[React 泛型](typescript-generics.md) · [Vue 插槽与上下文](../reference/vue.md#slots-and-context-types)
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
