# API 规范与稳定性

本页帮你判断一个导入能否依赖、默认值记录在哪里，以及次版本可能改变什么，并对比 React 与 Vue 的 API。要完成具体任务，请查[指南目录](../index.md)。

<span id="check-whether-an-import-is-public"></span>
<span id="public-import-paths"></span>
<span id="判断一个导入是否公开"></span>

## 公开导入路径

路径列在包的 `exports` 中，并且类型声明导出了对应名称，这个导入就是公开的。用 Node 可以列出已安装包的路径：

```bash
node -p "Object.keys(require('@ai-markdown/react/package.json').exports).join('\n')"
```

| 导入                                  | 能否依赖                                                             |
| ------------------------------------- | -------------------------------------------------------------------- |
| `@ai-markdown/react/components/table` | 能。列表中有 `./components/table`。                                  |
| `@ai-markdown/react/dist/index.js`    | 不能。列表中没有它，Node 会报 `ERR_PACKAGE_PATH_NOT_EXPORTED`。      |
| `packages/react/src/` 下的文件        | 不能。即使在 GitHub 上搜得到，源码文件也可能在任何版本中移动或改变。 |

适配器不会转导出共享包的全部内容。要调用 `preprocessLaTeX` 这类 engine 函数，请把与适配器同版本的 `@ai-markdown/engine` 加入项目依赖，再从它导入。

<span id="find-a-default-or-an-option"></span>
<span id="defaults-and-options"></span>
<span id="查找默认值和选项"></span>

## 默认值与选项

| 要查的内容                       | 参考                                                              |
| -------------------------------- | ----------------------------------------------------------------- |
| React 属性及其默认值             | [React props](api/react-props.md)                                 |
| React Hook 或 Provider           | [React Hooks](api/react-hooks.md)                                 |
| Vue 属性、事件、插槽或组合式函数 | [Vue 参考](../reference/vue.md)                                   |
| Mantine 增加或覆盖了什么         | [Mantine 参考](../reference/react-mantine.md#props-api-reference) |
| 五个 engine 插件                 | [Markdown 语法](markdown-features.md#selectable-engine-plugins)   |
| CSS 变量                         | [设计变量](design-tokens.md)                                      |
| 样式表                           | [`@ai-markdown/styles`](../../../../packages/styles/README.md)    |
| core 或 engine 的函数            | [core 与 engine 契约](api/core-engine-contracts.md)               |

<span id="stability-policy"></span>

## 稳定性策略

公开 API 自 3.0.0 起遵循语义化版本规范。请将统一发布的包一同升级。下表描述了稳定的 React API 策略；早期预发布版本可能存在不同的契约。Vue 拥有独立的公开 props 与类型，具体记录在其[参考文档](../reference/vue.md)中。

| 层面                                                                                                      | 次版本更新下的稳定性保证                                              |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 组件 props（`AIMarkdownProps`、`MantineAIMarkdownProps`）                                                 | 稳定。新增 props 属于非破坏性变更；props 更名或移除需要主版本递增     |
| Hook 签名（五个窄粒度 Hook、`useAIMarkdown`、`useDocumentRegistry`、`useStableValue`、`useStableRecord`） | 稳定                                                                  |
| 平铺 prop **名称**与**职责**（包括密封插件名称）                                                          | 稳定                                                                  |
| 平铺 prop **默认值**                                                                                      | 可能会随默认行为优化在次版本中微调——若需锁定行为请显式覆盖            |
| CSS 自定义属性**名称**（例如 `--aimd-spacing-md`）                                                        | 稳定                                                                  |
| CSS 自定义属性**默认值**                                                                                  | 可能会随视觉设计演进在次版本中调整                                    |
| `UrlTransform`、`SanitizeSchema` 类型                                                                     | 跟踪上游 `react-markdown` / `rehype-sanitize`；随上游主版本升级而变更 |
| `Registry` 接口                                                                                           | 稳定的只读接口；修改器方法故意不导出                                  |
| 内部逐字节对应的 HTML 输出                                                                                | 不保证稳定——应用测试建议使用语义化查询和断言                          |
| `@ai-markdown/engine` 导出的全部内容                                                                      | 3.0.0 起记录的稳定公开契约——详见下文                                  |

如果应用依赖某个默认值，请显式设置它。

**升级次版本前也要看发布说明。** 上表是一般规则，3.x 的一些次版本有过例外。例如 [3.8.0](release-highlights.md#380)、[3.9.0](release-highlights.md#390) 和 [3.11.0](release-highlights.md#3110) 都包含破坏性变更，各自的条目写明了需要修改的地方。

<span id="react-and-vue-differences"></span>
<span id="react-与-vue-的差别"></span>

## React 与 Vue 的差异

两个适配器共用解析逻辑，大多数选项的名称也相同。下表列出同一任务在两边的不同写法。

| 任务                       | React / React Mantine                                                  | Vue                                                                    |
| -------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 传入当前源文本             | `content={content}`                                                    | `:content="content"`                                                   |
| 声明生成端状态             | `streaming={streaming}`                                                | `:streaming="streaming"`                                               |
| 选择引擎功能插件           | 从 `@ai-markdown/react/plugins` 导出的清单中选择                       | 从 `@ai-markdown/vue/plugins` 导出的清单中选择                         |
| 替换 HTML 元素渲染         | `customComponents` 映射（React 组件）                                  | `customComponents` 映射或具名元素插槽；插槽优先                        |
| 读取元数据与流式状态       | `useAIMarkdownMetadata`、`useAIMarkdownState`                          | 同名组合式函数，也可使用元素 props 和插槽上下文                        |
| 定制包装器样式             | 属性 `Typography`、`ExtraStyles`、`fontSize`、`variant`、`colorScheme` | 名称相同。在模板中用 `v-bind="theme"` 传入前两个组件                   |
| 显示流式光标               | 通过 `streamingCursor={AIMarkdownStreamingCursor}` 显式启用            | 通过 `:streaming-cursor="AIMarkdownStreamingCursor"` 显式启用          |
| 平滑流式展示               | `AIMarkdownSmoothStream`、接收当前配置对象的 Hooks                     | `AIMarkdownSmoothStream`、接收实时 getter 的 setup 组合式函数          |
| 平滑消息排队等待时显示界面 | 由应用自行渲染；`smoothWaiting` 只负责占位排队                         | 排队中的渲染器留空占位，等待提示由应用显示。                           |
| 共享引用上下文             | 使用 React 的 `AIMarkdownDocuments` 并传入显式 `documentId`            | 使用 Vue 的 `AIMarkdownDocuments` 并传入显式 `document-id`             |
| 保留孤立引用定义           | 渲染器 prop 与文档 Provider 策略                                       | 渲染器 prop（默认 `true`）与 `AIMarkdownDocuments` 策略（默认 `true`） |
| 得知平滑显示已追上         | `AIMarkdownSmoothStream` 的 `onSmoothDrained` 回调                     | `AIMarkdownSmoothStream` 的 `@smooth-drained` 事件                     |

圆点和停顿圆环的动画由 `@ai-markdown/styles/cursor.css` 提供，未加载动画时两者仍然可见。`@ai-markdown/styles/markdown.css` 和 `@ai-markdown/react-mantine/styles.css` 都包含这些动画。

两个适配器在客户端均默认启用增量解析，`enginePlugins`、`contentPreprocessors`、`sanitizeSchema` 和 `urlTransform` 的配置方式一致。配置未变化时，请保持数组和策略对象的引用稳定。传入 `enginePlugins` 会整体替换已启用的插件集合，请从插件清单中选择。

<span id="check-a-version-difference"></span>
<span id="遇到版本差异时怎样查证"></span>

## 核对版本差异

示例与实际结果不一致时：

1. 运行 `pnpm list "@ai-markdown/*"`，查看已安装的版本。
2. 在[发布历史](release-highlights.md)中查找这个功能。本站指南跟随 `main` 分支，列在[尚未发布](release-highlights.md#unreleased)下的内容还没有发布到 npm。
3. 在编辑器中打开已安装包的类型声明，它描述的就是这个版本。
4. 在仓库中切换到对应标签查看源码和 README，例如 [`v3.13.2`](https://github.com/ai-markdown/ai-markdown/tree/v3.13.2)。

Vue 的最低版本就是一个例子。已发布的包接受什么范围、`main` 要求什么版本，见[选择包与核对兼容性](getting-started.md#published-release-and-main)。

<span id="shared-packages"></span>

## 共享包

`@ai-markdown/core` 负责与框架无关的会话、规划、贡献及平滑协调；`@ai-markdown/engine` 负责语法解析、语法树算法及注册表原语。两者均为具有明确导出的公开包。安装 `@ai-markdown/react` 或 `@ai-markdown/vue` 时，会将二者解析为精确版本依赖项。适配器开发者可以直接使用它们，保持六个统一发布的包（styles、engine、core、react、vue 和 react-mantine）处于严格相同的版本。对其已记录公开契约的破坏性变更需要升级主版本；React 包提供了在应用指南中使用的组件和 Hook API。已记录的契约本身见 [core 与 engine 契约](api/core-engine-contracts.md)。

<span id="conventions-used-in-the-guides"></span>
<span id="documentation-conventions"></span>
<span id="指南中的约定"></span>

## 文档约定

- **代码块**按用途进行标注。完整方案包含所需的导入语句；较小的片段假定已存在周围的应用上下文变量；封装模板使用明确命名的占位符模块。在使用前请安装包的对等依赖并导入必需的 CSS。
- **避坑指南**章节（如有）收集了常见反模式与稳定性陷阱。有关跨适配器的故障现象与修复方案，请参阅[故障排查](troubleshooting.md)。
- `// ✅` 与 `// ⚠️` 标注分别标识推荐模式与反模式代码行。
- 当某项行为由 `@ai-markdown/react` 与 `@ai-markdown/react-mantine` 共享时，示例使用 `AIMarkdown`（React 适配器）；该用法同样适用于 `MantineAIMarkdown`。

<span id="reporting-issues-with-these-docs"></span>

## 文档问题反馈

如果你发现文档记录的 API 行为与实际不符，或者自定义配置在版本边界处发生破坏，请提交 Issue 并提供以下信息：

- 文档名称与所在章节，
- 精确的包版本（`@ai-markdown/react@x.y.z` 等），
- 最小化复现用例，
- 观察到的实际行为与预期行为。

Issue 追踪平台：<https://github.com/ai-markdown/ai-markdown/issues>

<span id="reading-the-implementation-alongside-the-guides"></span>
<span id="source-code"></span>
<span id="结合源码实现阅读指南"></span>

## 对照源码

在修改某项特性的文档之前，请沿其归属模块追踪该数据。公开 props 在 React 适配器中解析；语法与增量算法归属于 engine；流水线会话、规划与贡献编排归属于共享 core；React Provider、生命周期 Effect 与缓存元素构建归属于 React 适配器；Mantine 负责自身的代码展示与分组默认值。在 engine 中导出的符号并不自动等同于受支持的 React API。

| 疑问点                               | 应查阅的源码实现                        | 应保持同步的指南            |
| ------------------------------------ | --------------------------------------- | --------------------------- |
| 省略某个 prop 会产生什么行为？       | React prop 解析器与包装器的参数默认值   | props 参考文档、迁移指南    |
| 何时可以复用原有的解析结果或块结构？ | 增量步进算法、块规划器、MarkdownContent | 架构设计、流式输出与性能    |
| 哪个 chunk 拥有某项引用？            | 文档注册表与使用端占位符                | 跨 chunk 协调、URL 安全清洗 |
| 展示或复制的文本具体是什么？         | engine 预处理器链与 Mantine 代码渲染器  | 内容预处理器、Mantine 参考  |
| 流式结果何时宣告完成？               | 传输状态、平滑控制器、文档队列          | 对话示例、平滑流式输出      |
| 哪些测试证据能证明优化确实被执行了？ | 覆盖映射表、oracle 测试、soak 测试清单  | soak 测试覆盖、实验记录     |

在贡献文档时，请保留有价值的示例与历史测量数据，但须注明其对应版本与适用范围。请对照当前代码检出分支核对 API 名称、默认值、相对链接与 CLI 命令。构建成功仅证明包产物能够通过编译，本身并不足以验证所有正文论断或性能估算。
