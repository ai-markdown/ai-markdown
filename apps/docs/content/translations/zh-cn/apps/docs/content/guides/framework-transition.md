# 从 ai-react-markdown 迁移到 ai-markdown

先查看应用正在使用哪些包，再按对应的一行操作：

```sh
pnpm list "@ai-react-markdown/*" "@ai-markdown/*"
```

| 当前安装                                                                         | 操作                                                                                                                   |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `@ai-react-markdown/*` 1.x                                                       | 先[从 1.x 升级](migrating-to-v2.md)，再回到本页                                                                        |
| `@ai-react-markdown/core` 2.x                                                    | [React](#react-installation-and-api-continuity)                                                                        |
| `@ai-react-markdown/mantine` 2.x                                                 | 先看 [React](#react-installation-and-api-continuity)，再看 [Mantine](#mantine-integration)                             |
| `@ai-markdown/vue` 3.10.0                                                        | [Vue 3.10.0 到 3.11.0](#vue-adapter-migration)                                                                         |
| `@ai-markdown/vue` 3.10.0 之前                                                   | 先看当前版本到 3.10.0 的[升级说明](release-highlights.md#check-before-you-upgrade)，再看 [Vue](#vue-adapter-migration) |
| `@ai-markdown/react` 或 `react-mantine` 3.x，或 `@ai-markdown/vue` 3.11.0 及以上 | 包名不变，查看[升级说明](release-highlights.md#check-before-you-upgrade)                                               |

包名迁移针对旧版 `2.14.1` 到 `@ai-markdown` 下的 `3.0.0` 稳定版。Vue 一节针对 `3.10.0` 到 `3.11.0` 的不兼容变更。如果目标版本更新，还要阅读之后的[发布记录](release-highlights.md)。当前版本、对等依赖范围和安装命令见[快速开始](getting-started.md)。

本页的样式表导入使用 `@ai-markdown/styles`，该包从 3.8.0 开始发布，因此要求 `@ai-markdown/react` 或 `@ai-markdown/vue` 为 3.8.0 或更高版本。3.8.0 之前的 3.x 版本把样式表放在框架包内，请按所安装版本的 README 操作。

<span id="find-a-failed-import-or-prop"></span>
<span id="look-up-an-error"></span>
<span id="查找报错的导入或属性"></span>

## 按报错查找

如果构建、类型检查或页面不再接受某个导入或属性，请在这里查找：

| 旧的导入或属性                                                       | 改用                                             | 说明                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------- |
| 从 `@ai-react-markdown/*` 导入的内容                                 | 对应的 `@ai-markdown/*` 包                       | [包名对照](#package-and-import-mapping)               |
| 从 `@ai-markdown/core` 导入 `AIMarkdown`                             | `@ai-markdown/react`。新的 `core` 不含组件       | [包名对照](#package-and-import-mapping)               |
| `@ai-markdown/react/typography/*.css`、`@ai-markdown/vue/styles.css` | 从 3.8.0 起用 `@ai-markdown/styles/markdown.css` | [Styles 包](../../../../packages/styles/README.md)    |
| 从 `@ai-markdown/vue` 导入 `defaultEnginePlugins`、`pangu` 等插件    | 从 3.11.0 起用 `@ai-markdown/vue/plugins`        | [Vue 迁移](#vue-adapter-migration)                    |
| 从 `@ai-markdown/vue` 导入 `preprocessLaTeX`                         | 从 3.11.0 起用 `@ai-markdown/engine`             | [Vue 迁移](#vue-adapter-migration)                    |
| Vue 的 `typography` 和 `extraStyles`，不报错但不生效                 | 从 3.11.0 起用 `Typography` 和 `ExtraStyles`     | [Vue 迁移](#vue-adapter-migration)                    |
| Vue 渲染器的 `components`                                            | 从 3.9.0 起用 `customComponents`                 | [3.9.0 说明](release-highlights.md#vue-upgrade-notes) |

<span id="package-and-import-mapping"></span>

<span id="相关包与导入映射"></span>

## 包与导入映射

| 旧包或路径                                      | 新包或路径                              | 职责定位                                                               |
| ----------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------- |
| `@ai-react-markdown/engine`                     | `@ai-markdown/engine`                   | 语法解析、语法树转换、增量算法、注册表与 URL 原语                      |
| 私有 `@ai-react-markdown/runtime`               | `@ai-markdown/core`                     | 会话管理、规划、已提交贡献、聚合 HAST 与呈现协调                       |
| `@ai-react-markdown/core`                       | `@ai-markdown/react`                    | React 组件、Hook、Context、节点缓存与 DOM 集成                         |
| `@ai-react-markdown/core/plugins`               | `@ai-markdown/react/plugins`            | 面向 React 的插件与预处理导出                                          |
| `@ai-react-markdown/core/typography/<name>.css` | `@ai-markdown/styles/markdown.css`      | 默认排版样式表，位于需单独安装的 `@ai-markdown/styles`（3.8.0 及以上） |
| `@ai-react-markdown/mantine`                    | `@ai-markdown/react-mantine`            | Mantine 排版与代码/图表展示                                            |
| `@ai-react-markdown/mantine/styles.css`         | `@ai-markdown/react-mantine/styles.css` | Mantine 集成样式表                                                     |
| `@ai-react-markdown/remark-mark-highlight`      | `@ai-markdown/remark-mark-highlight`    | 独立版本发布的 unified 插件                                            |

**旧版 React core 更名为 `react`，而非新的共享 `core`。** 应用程序应当安装对应的框架包。engine 与共享 core 属于常规依赖项，会自动随框架包引入。自定义适配器的开发者可以显式依赖二者。新旧依赖图谱之间不提供别名包装层；请同步更新应用程序的导入路径与集成依赖。

Vue 没有旧版 React 的导入映射。安装 `@ai-markdown/vue`、`@ai-markdown/styles` 与 Vue `^3.5.13`，导入 `@ai-markdown/styles/markdown.css`，并按照 [Vue 安装指南](getting-started.md#vue-35) 进行配置。不能仅仅通过将导入中的路径简单替换为 `/vue` 来迁移 React 组件与 Hook。

<span id="react-installation-and-api-continuity"></span>
<span id="react-migration"></span>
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

组件的 props 保持不变：

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} />;
}
```

继续传入完整的累积 Markdown 字符串。`AIMarkdown`、窄粒度 Hook、`AIMarkdownDocuments`、组件插槽以及平铺配置名称均保持原有的 React API 规范。默认排版样式表是 `@ai-markdown/styles/markdown.css`。从 React 根模块导入 `createRemendPreprocessor`，从 `@ai-markdown/react/plugins` 导入密封的插件对象。`/plugins` 入口导出插件清单及其类型，不导出预处理器。两个 Vue 版本的导入路径见 [Vue 适配器迁移](#vue-adapter-migration)。

React 19 是当前支持的初始对等依赖范围。保留了 ESM/CJS、开发/生产条件导出、类型声明以及 React `use client` 指令。KaTeX 是必需的对等依赖。请在应用中直接安装 `katex`，仅在展示数学公式时引入它的样式表。自定义渲染器仍须执行文档中说明的最终元素 URL 策略。

<span id="mantine-integration"></span>
<span id="mantine-migration"></span>
<span id="mantine-集成"></span>

## Mantine 迁移

```bash
pnpm remove @ai-react-markdown/mantine
pnpm add @ai-markdown/react @ai-markdown/react-mantine
```

保留现有的 React 19、Mantine 9 与 highlight.js 对等依赖。初始的 3.0.0 集成声明 React 适配器对等依赖为 `^3.0.0`；后续版本可能会提升最低版本要求。请参照当前参考文档将二者一同升级。在 Mantine 样式之后引入 `@ai-markdown/react-mantine/styles.css`，并保留 [Mantine 参考文档](../reference/react-mantine.md) 中展示的 Provider。`MantineAIMarkdown`、`codeBlock` 及调用方插槽优先级保持不变。

该集成保持专属于 React；它不能渲染 Vue 节点。Mermaid 加载逻辑与可选的数学公式样式表遵循现有的集成行为。

<span id="vue-adapter-migration"></span>
<span id="vue-migration"></span>
<span id="vue-适配器迁移"></span>

## Vue 迁移

**从 `3.10.0` 升级到 `3.11.0` 时，Vue API 有不兼容变更。** 先用 `pnpm list @ai-markdown/vue` 查看项目安装的版本。若仍在使用 `3.10.0`，请保留原有导入方式和小写排版属性。升级时一起更新包、配置和调用代码。Vue 继续使用具名插槽、生命周期钩子和响应式 ref。

**插件导入**　`3.10.0` 从 Vue 根入口导出插件，该版本没有 `/plugins` 子路径。

```ts
// 3.10.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

从 `3.11.0` 起，`highlight`、`definitionList`、`smartypants`、`pangu`、`removeComments` 和 `defaultEnginePlugins` 改从 `@ai-markdown/vue/plugins` 导入。根入口与子入口均导出 `AIMarkdownEnginePlugin` 和 `AIMarkdownEnginePluginName` 两个类型。

```ts
// 3.11.0
import { defaultEnginePlugins, pangu } from '@ai-markdown/vue/plugins';

const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);
```

要检查新的导入，可以在应用中把下面的代码保存为 `check-vue.mjs`，再运行 `node check-vue.mjs`：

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

第一行输出 `<p>今天 rain</p>`，第二行去掉了 `pangu`，输出 `<p>今天rain</p>`。如果 `/plugins` 导入报错，说明安装的版本仍低于 `3.11.0`。

**LaTeX 预处理**　渲染器已自动规范化公式。若应用直接调用 `preprocessLaTeX`，请将导入路径从 `@ai-markdown/vue` 改为 `@ai-markdown/engine`，并把 `@ai-markdown/engine@3.11.0` 加入应用依赖。

**排版组件**　在配置对象、`h()` 和封装组件中，将 `typography`、`extraStyles` 改成 `Typography`、`ExtraStyles`。在 Vue 模板中绑定整个对象就能保留大小写，其余属性仍按 Vue 惯例使用 `:font-size` 和 `:custom-components` 等写法。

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

只使用一次时也可写 `v-bind="{ Typography: ArticleShell, ExtraStyles: QuoteScope }"`。对象绑定适用于单文件组件和 DOM 模板，也符合 `vue/attribute-hyphenation` 规则。直接写 `:Typography` 和 `:ExtraStyles` 只适用于保留精确大小写的编译模板。浏览器会把 DOM 模板的属性名转为小写。旧的 `:typography`、`:extra-styles` 绑定不再生效。两层包装都可以用 Vue 的 `Fragment` 省略。省略外层时，类名、样式和事件监听器应绑定到父元素。

若由浏览器直接解析 DOM 模板，请先用 `app.component('ai-markdown', AIMarkdown)` 注册，再写 `<ai-markdown v-bind="theme" :content="content"></ai-markdown>`。显式注册可避免组件名中的 `AI` 被解析为 `Ai`。

| Vue `3.10.0`                                              | Vue `3.11.0`                                                                                                                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SmoothStreamInput` 和 `DocumentSmoothStreamInput`        | 改用 `UseSmoothStreamOptions` 和 `UseDocumentSmoothStreamOptions`。组件的 `smoothCoordination` 传布尔值，使用默认值时省略。                                                                                  |
| `MarkdownComponents`                                      | 改用 `AIMarkdownCustomComponents`，键为原生标签名，值可以是 Vue 组件、原生标签、`Fragment` 或 `undefined`。                                                                                                  |
| `MarkdownComponentProps`                                  | 按需从 `@ai-markdown/vue/components` 引入 `MarkdownCodeBlockProps`、`MarkdownImageProps` 或 `MarkdownTableProps`。插槽用 `MarkdownElementContext`，组件在 setup 中可用 `useAIMarkdown*` 系列函数读取上下文。 |
| `metadata: 1`                                             | 改用 `metadata: { value: 1 }` 并同步改读对象字段。局部类型使用 `AIMarkdownProps<MyMetadata>`，共享字段可通过声明合并扩展 `@ai-markdown/vue` 中的 `AIMarkdownMetadata`。                                      |
| 只读 `contentPreprocessors` 数组                          | 定义管线时用 `[...preprocessors]` 复制一次。                                                                                                                                                                 |
| `useCodeBlock` 返回的 `block.value.text`                  | 解构 `{ text, language, generation }`，脚本内读取 `text.value`。                                                                                                                                             |
| `useCodeHighlight` 返回的 `highlight.result.value.status` | 解构 `{ language, status, result, error, retry }`。分别读取 `status.value` 和 `result.value`，直接调用 `retry()`。                                                                                           |

**元素覆盖**　插槽转发 `properties`，组件转发 `$attrs`。表格对齐转换为 `style.textAlign`，显式对齐优先于冲突的内联样式。未指定对齐的列保留宿主样式。原始对齐属性或样式字符串可从 `node.properties` 读取。脚注和跨块引用请覆盖最终的 `sup`、`a`、`img`，两个适配器都保留内部占位标签。

**组件状态**　开启 `blockMemo` 时，有位置信息的顶层块继续按源码偏移确定键。行内兄弟节点使用原始标签名及该标签在同一父级下的序号。即使 `a` 和 `em` 映射到同一组件，标签切换时也会重新挂载。关闭 `blockMemo` 时顶层也按标签和序号确定键，只改前一段的长度会保留后续实例。

<span id="cross-chunk-references-and-ssr"></span>

## 跨 chunk 引用与服务端渲染（SSR）

**升级到 `3.11.0` 时检查脚注链接。** React 和 Vue 都会为重复引用保留 `-2`、`-3` 等后缀。标签本身若以 `-N` 结尾（N 为不带前导零且至少为 2 的整数），生成 ID 时会把末尾数字前的连字符编码为 `%2d`。例如，`[^note-2]` 的定义 ID 后缀从 `fn-note-2` 变为 `fn-note%2d2`，引用 ID 后缀从 `fnref-note-2` 变为 `fnref-note%2d2`。请更新手写的深层链接、选择器和快照，保留文档前缀。原始 Markdown 和自动生成的回链无需修改。

在变更导入时，请保留现有的逻辑 `documentId`、稳定的 chunk 标识以及文档顺序。`AIMarkdownDocuments` 仍用于界定协调范围。注册与贡献发布在已提交的生命周期工作中进行；解析与规划阶段切勿进行发布。被丢弃的并发渲染不会保留永久占用的文档作用域。

SSR 不会运行注册相关的生命周期逻辑，并保留局部脚注行为。宿主环境为服务端输出选用单次解析；随后的客户端帧必须建立自己的会话与注册。切勿将某个请求中可变的注册表或规划器序列化传递给另一个请求。稳定版 v3 保留了 React SSR 的既有表现；Vue 同样支持服务端渲染与初始水合，直到挂载完成后协调机制才激活。

<span id="check-the-upgraded-application"></span>
<span id="升级后检查应用"></span>

## 升级后的检查

1. **版本一致**　再次运行 `pnpm list "@ai-react-markdown/*" "@ai-markdown/*"`。应用中不应再有 `@ai-react-markdown` 的包，适配器、Styles 和 Mantine 的版本应该相同。独立插件有自己的版本号。
2. **样式**　打开一个包含标题、表格和公式的页面。旧样式表失效时，类型检查不一定会报错。
3. **首屏**　使用服务端渲染时，对比服务端 HTML 和水合后的页面。见 [React SSR](react-ssr.md#check-the-first-frames-before-release) 或 [Vue SSR](vue-ssr.md)。
4. **跨段引用**　在分成多段的回答中，点击定义在另一段的链接，再点击脚注和它的回链。保存过的脚注链接也要打开检查。
5. **正在生成的回答**　停止一条回答，再开始另一条，确认文字只出现一次。

<span id="background"></span>

## 背景资料

以下内容记录各个包的拆分和首次发布过程，升级应用时无需阅读。

<span id="status-of-the-legacy-packages"></span>

### 旧包的状态

GitHub 代码仓库已迁移至 `ai-markdown/ai-markdown`。包名、目录归属与共享 core 的分发方式同时调整。React 组件、Hook、配置项名称和样式表行为保持原有形态。第一个 Beta 版本确立了新的包边界，Beta.2 增加了 Vue 适配器，并收窄了进阶 engine/core API。

四个旧版 `@ai-react-markdown` 包的所有已发布版本都附有各自的迁移通知。现有版本与 Git 标签仍可访问，dist-tag 与 tarball 保持不变。旧版本线不再接收新功能，紧急修复视情况评估。

<span id="shared-core-ownership"></span>

### 共享 core 职责归属

旧版的架构拆分在变更公开导入前就已提取出可复用的计算逻辑。新的 core 现已独立发布，拥有明确的导出列表，而不再捆绑打包进 React。engine 和 core 是适配器的精确版本依赖项。它们不导入 React、Vue 或 DOM API；适配器可以直接使用 engine，无需将所有原语都通过 core 重新导出。

core 负责管理流水线会话、幻影准备、块规划、贡献指纹、转换后正文提取、聚合脚注 HAST、平滑队列状态以及源码尾部分类。它返回语法树和协调事实。React 负责管理节点、缓存的 React 输出、Context 订阅、溯源凭据、生命周期调度、最终占位符转换以及 DOM 光标测量。

`createRegistry` 暴露了 engine 的 `RegistryController` 写契约，不包含私有的订阅者/引用计数容器。core 的贡献发布器仅要求 `ContributionRegistry` 能力。`createSmoothCoordinator` 通过 `SmoothCoordinator` 暴露文档中声明的状态与方法。这些类型边界不会深度冻结返回值。[core README](../../../../packages/core/README.md) 详细记录了职责归属、失效处理与只读快照规则。

<span id="public-api-and-release-policy"></span>

### 公开 API 与发布策略

engine、core、react 与 react-mantine 在 `3.0.0-beta.1` 开始统一发布；Vue 在 `3.0.0-beta.2` 加入。这五个包在 npm `latest` 上随稳定版 `3.0.0` 统一发布。高亮插件保持其独立的 1.x 版本线；现有的 rehype/raw fork 保留各自的代码仓库以及与上游对应的版本。后续的预发布版本不得变更 npm `latest` 指向，也不得作为 GitHub 稳定发布。Vue 的首次发布根据维护者决定保留了初始的 `latest → 3.0.0-beta.2` 映射；该历史映射已被正式的稳定发布所取代。[发布记录](release-highlights.md#300-beta2--vue-35-adapter-and-explicit-shared-apis)记录了该例外情况。

已记录的 engine/core 契约自 3.0.0 起遵循语义化版本规范。测试夹具与实现容器被排除在公共根目录之外。框架应用应避免导入源码路径或未记录的辅助函数。发布验证包括签名审查、受支持的使用端检查以及完整的发布门禁。详情请参阅[共享 API 契约](api/core-engine-contracts.md)与[架构全景](architecture.md)。

代码仓库迁移与统一发布的五个包的首次发布已全部完成。2026-09-11 检查的 npm 注册表元数据显示，[engine](https://registry.npmjs.org/@ai-markdown%2Fengine)、[core](https://registry.npmjs.org/@ai-markdown%2Fcore)、[React](https://registry.npmjs.org/@ai-markdown%2Freact)、[Vue](https://registry.npmjs.org/@ai-markdown%2Fvue) 以及 [Mantine](https://registry.npmjs.org/@ai-markdown%2Freact-mantine) 的 `latest` 均指向 `3.0.0`。发布其他包仍需要针对各包配置专用凭据与可信发布者；仅拥有代码仓库所有权并不会自动完成配置。

<span id="validation-and-second-framework-limits"></span>

### 验证与第二框架边界

共享 core 测试会在全新的 Node 进程中加载生产与开发环境的 ESM 及 CJS，禁止框架模块解析，并在无浏览器全局对象的环境中执行解析与规划。会话测试将增量输出与 engine 完整流水线进行对比，并覆盖重置、回退以及显式贡献时机。React 测试覆盖节点身份比对、SSR、严格模式（Strict Mode）、跨 chunk 协调与浏览器交互。发布的构建产物还必须在工作区之外正常解析，包括类型声明、插件入口与 CSS 路径。

[Vue 适配器](../reference/vue.md)现在同样采用相同的准备契约，并提供 VNode 转换、作用域引用、SSR 水合、组件/插槽扩展以及流式 UI。它要求 Vue `^3.5.13`；首个稳定版本为 3.0.0。原有的原型已被归档。稳定契约以及自 beta.1 以来的进阶 API 变更详见 [API 契约](api/core-engine-contracts.md)。

Vue 已随稳定版统一发布。功能集成检查覆盖 Chromium、Firefox 与 WebKit；强制垃圾回收生命周期检查仍专属于 Chromium。Nuxt 专用打包仍需单独验证。

React `<Activity>` 与 Vue `<KeepAlive>` 都支持跨分块协调。分块隐藏或被缓存时暂时退出文档，不占脚注编号、不渲染汇总脚注区，并让出平滑流式轮次。再次显示时，分块回到页面上的对应位置。已经轮到的分块从上次显示的位置继续，仍在排队的分块继续等待。Vue 也支持 `<Suspense>`，其中的异步分块在分支就绪后注册。

<span id="documentation-site"></span>

### 文档站点

当前接入指南和 API 参考见[文档站](https://ai-markdown.github.io/docs/)，最小接入示例见各包 README。

包 README 继续包含完整的安装步骤、最小示例、运行环境要求及关键限制。旧版 1.x 到 2.x 的指导内容作为历史资料保留；新用户应从当前框架的 README 与本迁移指南开始阅读。
