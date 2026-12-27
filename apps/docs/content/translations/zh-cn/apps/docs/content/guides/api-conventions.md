# API 约定

说明哪些导入是公开的、次版本可能改变什么，以及 React 与 Vue 的 API 差异。

<span id="public-import-paths"></span>
<span id="check-whether-an-import-is-public"></span>
<span id="判断一个导入是否公开"></span>

## 公开导入路径

路径列在包的 `exports` 中，才是公开导入。查看已安装的包有哪些路径：

```bash
node -p "Object.keys(require('@ai-markdown/react/package.json').exports).join('\n')"
```

| 导入                                  | 是否公开                                        |
| ------------------------------------- | ----------------------------------------------- |
| `@ai-markdown/react/components/table` | 是，`./components/table` 在列表中               |
| `@ai-markdown/react/dist/index.js`    | 否，Node 会报告 `ERR_PACKAGE_PATH_NOT_EXPORTED` |
| `packages/react/src/` 下的文件        | 否，任何版本都可能改变                          |

框架包不会重新导出全部内容。要调用 `preprocessLaTeX` 等引擎函数，请安装相同版本的 `@ai-markdown/engine` 并从中导入。

<span id="defaults-and-options"></span>
<span id="find-a-default-or-an-option"></span>
<span id="查找默认值和选项"></span>

## 默认值与选项

| 内容                              | 参考                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------- |
| React props                       | [React props](api/react-props.md)                                                 |
| React Hooks 与 Provider           | [React Hooks](api/react-hooks.md)                                                 |
| Vue props、事件、插槽和组合式函数 | [`@ai-markdown/vue`](../reference/vue.md)                                         |
| Mantine                           | [`@ai-markdown/react-mantine`](../reference/react-mantine.md#props-api-reference) |
| 引擎插件                          | [Markdown 语法与公式](markdown-features.md)                                       |
| CSS 变量                          | [设计变量](design-tokens.md)                                                      |
| 样式表                            | [`@ai-markdown/styles`](../../../../packages/styles/README.md)                    |
| Core 与 Engine 函数               | [Core 与 Engine 契约](api/core-engine-contracts.md)                               |

<span id="stability-policy"></span>
<span id="moved-sections"></span>
<span id="已迁移的章节"></span>
<span id="a-note-on-stability"></span>
<span id="关于稳定性策略"></span>

## 稳定性策略

从 3.0.0 起，公开 API 遵循语义化版本。以下次版本是例外，包含不兼容变更：[3.2.0](release-highlights.md#320)、[3.4.0](release-highlights.md#340)、[3.8.0](release-highlights.md#380)、[3.9.0](release-highlights.md#390) 和 [3.11.0](release-highlights.md#3110)。升级次版本前，请先阅读[升级说明](release-highlights.md#check-before-you-upgrade)。

| API                                      | 次版本中的变化                                      |
| ---------------------------------------- | --------------------------------------------------- |
| 组件 props 和插件名称                    | 稳定，可能新增                                      |
| Hook 和组合式函数                        | 稳定                                                |
| props 的默认值                           | 可能改变                                            |
| CSS 变量名，例如 `--aimd-spacing-md`     | 稳定                                                |
| CSS 变量的默认值                         | 可能改变                                            |
| `UrlTransform`、`SanitizeSchema`         | 跟随 `react-markdown` 和 `rehype-sanitize` 的主版本 |
| `Registry`                               | 稳定，只读                                          |
| `@ai-markdown/engine` 中有文档说明的导出 | 稳定                                                |
| 具体的 HTML 输出                         | 不稳定，测试中请使用语义化查询                      |

应用依赖某个默认值时，请自行设置。

<span id="react-and-vue-differences"></span>
<span id="react-与-vue-的差别"></span>

## React 与 Vue 的差异

两者的解析方式和大多数选项名称相同，以下写法不同：

| 任务                       | React 与 Mantine                              | Vue                                                |
| -------------------------- | --------------------------------------------- | -------------------------------------------------- |
| 传入内容                   | `content={content}`                           | `:content="content"`                               |
| 设置流式状态               | `streaming={streaming}`                       | `:streaming="streaming"`                           |
| 导入插件                   | `@ai-markdown/react/plugins`                  | `@ai-markdown/vue/plugins`                         |
| 替换元素                   | `customComponents`                            | `customComponents` 或具名插槽，插槽优先            |
| 读取元数据和流式状态       | `useAIMarkdownMetadata`、`useAIMarkdownState` | 同名组合式函数、元素 props 或插槽 props            |
| 替换排版组件               | `Typography={MyTypography}`                   | `v-bind="theme"`，对象中包含 `Typography`          |
| 显示光标                   | `streamingCursor={AIMarkdownStreamingCursor}` | `:streaming-cursor="AIMarkdownStreamingCursor"`    |
| 在自己的组件中使用平滑输出 | `useSmoothStream({ … })`                      | 在 `setup` 中调用 `useSmoothStream(() => ({ … }))` |
| 响应平滑输出完成           | `onSmoothDrained`                             | `@smooth-drained`                                  |
| 共享引用                   | `AIMarkdownDocuments` 中的 `documentId`       | `AIMarkdownDocuments` 中的 `document-id`           |

<span id="check-a-version-difference"></span>
<span id="遇到版本差异时怎样查证"></span>

## 核对版本差异

1. 运行 `pnpm list "@ai-markdown/*"` 查看已安装的版本。
2. 在[版本更新](release-highlights.md)中查找该功能。本站跟随 `main` 分支，[Unreleased](release-highlights.md#unreleased) 下的内容尚未发布到 npm。
3. 在编辑器中查看已安装包的类型声明。
4. 打开对应标签的仓库，例如 [`v3.13.2`](https://github.com/ai-markdown/ai-markdown/tree/v3.13.2)。

<span id="shared-packages"></span>

## 共享包

`@ai-markdown/react` 和 `@ai-markdown/vue` 会安装完全相同版本的 `@ai-markdown/core` 和 `@ai-markdown/engine`。只有自己的代码导入它们时才需要单独安装，并让统一发布的包保持同一版本。参见[包概览](getting-started.md)。

<span id="documentation-conventions"></span>
<span id="conventions-used-in-the-guides"></span>
<span id="指南中的约定"></span>
<span id="conventions-used-in-this-guide"></span>
<span id="本指南遵循的规范"></span>

## 文档约定

- 完整示例包含导入语句。简短的代码片段只写有变化的部分，并沿用上方示例中的值。
- `// ✅` 表示推荐写法，`// ⚠️` 表示错误写法。
- React 的 `AIMarkdown` 示例同样适用于 `MantineAIMarkdown`，另有标签说明的除外。

<span id="reporting-issues-with-these-docs"></span>

## 文档问题反馈

请提交 [issue](https://github.com/ai-markdown/ai-markdown/issues)，说明页面和小节、包版本、最小复现，以及实际和预期的行为。

<span id="source-code"></span>
<span id="reading-the-implementation-alongside-the-guides"></span>
<span id="结合源码实现阅读指南"></span>

## 对照源码

| 内容                   | 位置                                                        |
| ---------------------- | ----------------------------------------------------------- |
| React props 的默认值   | `packages/react/src/resolveFlatProps.ts`                    |
| 语法、预处理和增量解析 | `packages/engine/src`                                       |
| 块复用与会话           | `packages/core/src`                                         |
| 共享引用               | `packages/engine/src/components/documentRegistry.ts`        |
| 平滑输出               | `packages/engine/src/components/smoothStream/controller.ts` |
| Mantine 代码块         | `packages/react-mantine/src`                                |

各部分如何配合，参见[内部架构](architecture.md)。
