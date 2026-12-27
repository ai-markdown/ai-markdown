# 迁移

从 `@ai-react-markdown` 迁移到 `@ai-markdown`，或将 `@ai-markdown/vue` 从 `3.10.0` 升级到 `3.11.0`。先列出已安装的包：

```sh
pnpm list "@ai-react-markdown/*" "@ai-markdown/*"
```

| 已安装                                     | 步骤                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `@ai-react-markdown/*` 1.x                 | 先[从 1.x 升级](migrating-to-v2.md)，再阅读本页                                                         |
| `@ai-react-markdown/core` 2.x              | [React 迁移](#react-migration)                                                                          |
| `@ai-react-markdown/mantine` 2.x           | [React 迁移](#react-migration)和 [Mantine 迁移](#mantine-migration)                                     |
| `@ai-markdown/vue` 3.10.0                  | [Vue 迁移](#vue-migration)                                                                              |
| `@ai-markdown/vue` 3.10.0 之前             | 到 3.10.0 的[升级说明](release-highlights.md#check-before-you-upgrade)，再看 [Vue 迁移](#vue-migration) |
| `@ai-markdown/*` 3.x，Vue 为 3.11.0 或更高 | 只需阅读[升级说明](release-highlights.md#check-before-you-upgrade)                                      |

- **直升当前版**：核对[安装要求](getting-started.md#installation)和[升级说明](release-highlights.md#check-before-you-upgrade)，再按上表运行对应的安装命令。
- **从 2.14.1 升到 3.0.0**：按 [3.0.0 迁移指南](https://github.com/ai-markdown/ai-markdown/blob/v3.0.0/docs/framework-transition.md) 更换包名，将 `@ai-markdown/react` 固定在 `3.0.0`。使用 Mantine 时，`@ai-markdown/react-mantine` 也固定在此版本。3.8.0 之前，React 默认样式从 `@ai-markdown/react/typography/default.css` 导入，无需安装 `@ai-markdown/styles`。

<span id="look-up-an-error"></span>
<span id="find-a-failed-import-or-prop"></span>
<span id="查找报错的导入或属性"></span>

## 按报错查找

| 旧的导入或属性                                                       | 改用                                             | 说明                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------- |
| 从 `@ai-react-markdown/*` 导入的内容                                 | 对应的 `@ai-markdown/*` 包                       | [包名对照](#package-and-import-mapping)               |
| 从 `@ai-markdown/core` 导入 `AIMarkdown`                             | `@ai-markdown/react`。新的 `core` 不含组件       | [包名对照](#package-and-import-mapping)               |
| `@ai-markdown/react/typography/*.css`、`@ai-markdown/vue/styles.css` | 从 3.8.0 起用 `@ai-markdown/styles/markdown.css` | [Styles 包](../../../../packages/styles/README.md)    |
| 从 `@ai-markdown/vue` 导入 `defaultEnginePlugins`、`pangu` 等插件    | 从 3.11.0 起用 `@ai-markdown/vue/plugins`        | [Vue 迁移](#vue-migration)                            |
| 从 `@ai-markdown/vue` 导入 `preprocessLaTeX`                         | 从 3.11.0 起用 `@ai-markdown/engine`             | [Vue 迁移](#vue-migration)                            |
| Vue 的 `typography` 和 `extraStyles`，不报错但不生效                 | 从 3.11.0 起用 `Typography` 和 `ExtraStyles`     | [Vue 迁移](#vue-migration)                            |
| Vue 渲染器的 `components`                                            | 从 3.9.0 起用 `customComponents`                 | [3.9.0 说明](release-highlights.md#vue-upgrade-notes) |

<span id="package-and-import-mapping"></span>
<span id="相关包与导入映射"></span>

## 包与导入映射

| 旧                                              | 新                                                 |
| ----------------------------------------------- | -------------------------------------------------- |
| `@ai-react-markdown/core`                       | `@ai-markdown/react`                               |
| `@ai-react-markdown/core/plugins`               | `@ai-markdown/react/plugins`                       |
| `@ai-react-markdown/core/typography/<name>.css` | `@ai-markdown/styles/markdown.css`（3.8.0 及以上） |
| `@ai-react-markdown/mantine`                    | `@ai-markdown/react-mantine`                       |
| `@ai-react-markdown/mantine/styles.css`         | `@ai-markdown/react-mantine/styles.css`            |
| `@ai-react-markdown/engine`                     | `@ai-markdown/engine`                              |
| `@ai-react-markdown/runtime`（私有）            | `@ai-markdown/core`                                |
| `@ai-react-markdown/remark-mark-highlight`      | `@ai-markdown/remark-mark-highlight`               |

- 旧的 `core` 现在是 `react`。新的 `core` 不含组件。
- 框架包会安装 `core` 和 `engine`。直接从它们导入时，把用到的包以相同版本加入应用依赖。
- 新旧包不能混用，所有导入要一次改完。
- 不能通过修改导入路径把 React 组件迁移到 Vue。请从 [Vue 快速开始](quick-start.md?framework=vue)入手。

<span id="react-migration"></span>
<span id="react-installation-and-api-continuity"></span>
<span id="react-安装与-api-延续性"></span>

## React 迁移

```bash
pnpm remove @ai-react-markdown/core
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

修改导入：

```diff
-import AIMarkdown from '@ai-react-markdown/core';
-import { defaultEnginePlugins, pangu } from '@ai-react-markdown/core/plugins';
-import '@ai-react-markdown/core/typography/default.css';
+import AIMarkdown from '@ai-markdown/react';
+import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';
+import '@ai-markdown/styles/markdown.css';
```

- 组件、Hook 和 prop 名称不变。
- 需要 React 19。
- `createRemendPreprocessor` 从 `@ai-markdown/react` 导入，插件从 `@ai-markdown/react/plugins` 导入。
- 显示公式时，在 `@ai-markdown/styles/markdown.css` 之前导入 `katex/dist/katex.min.css`。

<span id="mantine-migration"></span>
<span id="mantine-integration"></span>
<span id="mantine-集成"></span>

## Mantine 迁移

从 3.5.0 起，默认图表需要应用自行安装 `mermaid`。当前版使用 Mermaid 12。使用独立入口时见[不安装 Mermaid](diagrams.md?framework=mantine#leave-mermaid-out)。

```bash
pnpm remove @ai-react-markdown/mantine
pnpm add @ai-markdown/react @ai-markdown/react-mantine mermaid@^12.4.1
```

- 按 [Mantine 安装要求](../reference/react-mantine.md#installation)核对 React 19、Mantine 9 和高亮适配器的依赖。
- `@ai-markdown/react` 与 `@ai-markdown/react-mantine` 使用相同版本。
- 在 Mantine 样式之后导入 `@ai-markdown/react-mantine/styles.css`，保留现有的 Provider。
- `MantineAIMarkdown` 及其 `codeBlock` prop 不变。

<span id="vue-migration"></span>
<span id="vue-adapter-migration"></span>
<span id="vue-适配器迁移"></span>

## Vue 迁移

`3.11.0` 对使用 `3.10.0` 的应用包含不兼容变更。包、配置和导入要一起更新。

<span id="plugin-imports"></span>

### 插件导入

插件从根入口移到了 `@ai-markdown/vue/plugins`：

```ts
// 3.10.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

```ts
// 3.11.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue/plugins';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

类型 `AIMarkdownEnginePlugin` 和 `AIMarkdownEnginePluginName` 可以从两个路径导入。

要检查新的导入，把下面的代码保存为 `check-vue.mjs`，再运行 `node check-vue.mjs`：

```js
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import AIMarkdown from '@ai-markdown/vue';
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue/plugins';

const withoutPangu = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

for (const enginePlugins of [defaultEnginePlugins, withoutPangu]) {
  const app = createSSRApp({ render: () => h(AIMarkdown, { content: '今天rain', enginePlugins }) });
  console.log((await renderToString(app)).match(/<p>.*<\/p>/)?.[0]);
}
```

输出为 `<p>今天 rain</p>`，以及去掉 `pangu` 后的 `<p>今天rain</p>`。如果找不到 `@ai-markdown/vue/plugins`，先检查 `@ai-markdown/vue` 是否已升级到 `3.11.0` 或更高版本。

<span id="latex-preprocessing"></span>

### LaTeX 预处理

渲染器会自动规范化公式。如果应用直接调用 `preprocessLaTeX`，请安装与 `@ai-markdown/vue` 版本相同的 `@ai-markdown/engine`，并从中导入该函数。

<span id="theme-components"></span>

### 主题组件

`typography` 和 `extraStyles` 改为 `Typography` 和 `ExtraStyles`。在模板中以对象形式绑定，才能保留大写字母：

```vue
<script setup lang="ts">
import AIMarkdown, { defineTheme, type AIMarkdownCustomComponents } from '@ai-markdown/vue';
import ArticleShell from './ArticleShell.vue';
import QuoteScope from './QuoteScope.vue';

defineProps<{ content: string }>();
const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope });
const components: AIMarkdownCustomComponents = { h1: 'h2' };
</script>

<template>
  <AIMarkdown v-bind="theme" :content="content" :font-size="16" :custom-components="components" />
</template>
```

- 只用一次时，写 `v-bind="{ Typography: ArticleShell, ExtraStyles: QuoteScope }"`。
- `:Typography` 只适用于编译模板。浏览器会把 DOM 模板中的属性名转为小写。
- `:typography` 和 `:extra-styles` 会被忽略。
- 用 Vue 的 `Fragment` 可以省略包装。省略外层包装后，类名、样式和事件监听器放在父元素上。
- 在 DOM 模板中，注册 `app.component('ai-markdown', AIMarkdown)` 并使用 `<ai-markdown>`。

<span id="types-and-composables"></span>

### 类型与组合式函数

| Vue `3.10.0`                                           | Vue `3.11.0`                                                                                                                                                                              |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SmoothStreamInput`、`DocumentSmoothStreamInput`       | `UseSmoothStreamOptions`、`UseDocumentSmoothStreamOptions`。在 `useDocumentSmoothStream` 中省略 `documentId` 可让分段独立显示                                                             |
| `AIMarkdownSmoothStream` 的 `smoothCoordination: null` | 省略这个 prop 或传入布尔值。组合式函数不接受该选项                                                                                                                                        |
| `MarkdownComponents`                                   | `AIMarkdownCustomComponents`，键为标签名，值为组件、标签、`Fragment` 或 `undefined`                                                                                                       |
| `MarkdownComponentProps`                               | 从 `@ai-markdown/vue/components` 导入 `MarkdownCodeBlockProps`、`MarkdownImageProps` 或 `MarkdownTableProps`。插槽使用 `MarkdownElementContext`，setup 中使用 `useAIMarkdown*` 组合式函数 |
| `metadata: 1`                                          | `metadata: { value: 1 }`。类型使用 `AIMarkdownProps<MyMetadata>`，或扩展 `AIMarkdownMetadata`                                                                                             |
| 只读的 `contentPreprocessors`                          | 复制一次：`[...preprocessors]`                                                                                                                                                            |
| `useCodeBlock` 的 `block.value.text`                   | `const { text, language, generation } = useCodeBlock(…)`，再读取 `text.value`                                                                                                             |
| `useCodeHighlight` 的 `highlight.result.value.status`  | `const { language, status, result, error, retry } = useCodeHighlight(…)`，再读取 `status.value` 和 `result.value`                                                                         |

<span id="element-overrides"></span>

### 元素覆盖

- 插槽转发 `properties`，组件转发 `$attrs`。
- 表格对齐以 `style.textAlign` 传入，并覆盖冲突的内联样式。原始值在 `node.properties` 中。
- 覆盖脚注和引用时，使用 `sup`、`a` 和 `img`。
- 行内标签变为另一种标签时（例如 `a` 变为 `em`），即使两者使用同一个组件，也会重新挂载。

<span id="footnote-links"></span>
<span id="cross-chunk-references-and-ssr"></span>
<span id="跨-chunk-引用与服务端渲染ssr"></span>

## 脚注链接

从 `3.11.0` 起，React 和 Vue 为重复引用保留 `-2`、`-3` 等后缀。检查以下两类标签生成的 ID。

- 标签以 `-N` 结尾，且 N 是不带前导零、至少为 2 的整数。`[^note-2]` 的定义和引用 ID 分别以 `fn-note%2d2` 和 `fnref-note%2d2` 结尾。`[^note-02]` 不变。
- 标签中直接写了 `%20` 等转义序列。对照实际 ID 更新链接，例如 `note%20two` 变为 `note%2520two`，`note%41` 不变。

更新手写的链接、选择器和快照。Markdown 内容和自动生成的返回链接不需要修改。`documentId`、key 和分段顺序保持不变。

<span id="verification"></span>
<span id="check-the-upgraded-application"></span>
<span id="升级后检查应用"></span>

## 验证

- 再次运行 `pnpm list "@ai-react-markdown/*" "@ai-markdown/*"`。旧包应当全部移除，适配器、Styles 和 Mantine 包的版本相同。独立插件有自己的版本。
- 打开包含标题、表格和公式的页面，检查样式。
- 使用服务端渲染时，检查 [React](react-ssr.md#check-the-first-frames-before-release) 或 [Vue](vue-ssr.md) 的水合。
- 使用多个分段时，测试跨分段的链接、脚注和返回链接。
- 停止一条消息，再开始另一条，文字应当只出现一次。

<span id="old-packages"></span>
<span id="background"></span>
<span id="status-of-the-legacy-packages"></span>
<span id="shared-core-ownership"></span>
<span id="public-api-and-release-policy"></span>
<span id="validation-and-second-framework-limits"></span>
<span id="documentation-site"></span>
<span id="背景资料"></span>
<span id="旧包的状态"></span>
<span id="共享-core-职责归属"></span>
<span id="公开-api-与发布策略"></span>
<span id="验证与第二框架边界"></span>
<span id="文档站点"></span>

## 旧包

`@ai-react-markdown` 的各个包仍保留在 npm 上，并带有迁移提示。它们不再增加新功能，仅在必要时修复严重问题。新包的历史见[版本更新](release-highlights.md#300-beta2--vue-35-adapter-and-explicit-shared-apis)。

旧版私有的 `runtime` 现已作为 `@ai-markdown/core` 发布。各包的职责见[共享 core 与框架适配器](architecture.md#shared-core-and-framework-adapters)。

3.0 版的框架支持范围见[兼容性约定](releasing-3.0.md#compatibility-contract)。开发新适配器时，参考 [Core 与 Engine 契约](api/core-engine-contracts.md)。
