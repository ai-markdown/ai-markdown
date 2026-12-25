# Vue 参考

在这里查找 `@ai-markdown/vue` 的导入路径、prop、事件、插槽和组合式函数。想先显示一条回答，请从 [Vue 快速开始](../guides/vue-quick-start.md)入手；接入聊天回答，请继续阅读 [Vue 流式指南](../guides/vue-streaming.md)。

下面的每个导入路径、prop 和插槽都有一个 `#` 链接，可以复制分享。同一链接在中英文页面中指向相同条目。

**先确认适配器版本。** 本页使用 `3.11.0` 引入的 Vue API。用 `pnpm list @ai-markdown/vue` 查看项目安装的版本。若仍在使用 `3.10.0`，请继续从 `@ai-markdown/vue` 导入插件，升级前先阅读 [Vue 适配器迁移](../guides/framework-transition.md#vue-adapter-migration)。

<span id="requirements-and-dependencies"></span>

## 环境要求与依赖

- Vue **3.5.13 或更高版本的 Vue 3**（`^3.5.13`）。适配器依赖 `useId()` 生成能够在服务端渲染与客户端水合之间保持一致的应用局部 ID。`3.13.2` 及更早的包也接受更早的 3.5 补丁版本，但在那些版本上卸载 `AIMarkdownSmoothStream` 可能抛出异常。使用这些包时也请把 Vue 升级到 3.5.13 或更高版本。
- 服务端与构建环境要求 Node `>=22.12.0`；实际测试所用的 Node 版本以验证记录为准。
- 支持现代浏览器，需具备 `ResizeObserver`、`MutationObserver`、`requestAnimationFrame` 与 Web Crypto 的 `getRandomValues`。不强制要求安全上下文（Secure Context）：适配器不依赖 `crypto.randomUUID`，因此普通 `http://` 域名亦可正常渲染。如果环境完全缺乏 Web Crypto，跨 chunk 占位凭据将降级为普通非保密唯一值，且开发构建中每个挂载的 chunk 会输出一条 `console.error`。浏览器验收测试覆盖了 Chromium、Firefox 与 WebKit；这并不表示每个浏览器及其每个版本都经过了验证。
- `@ai-markdown/core` 与 `@ai-markdown/engine` 是常规依赖项，精确锁定为同一统一版本号，应用无需单独安装。Vue 本身作为对等依赖，在 ESM 与 CJS 产物中均作为外部依赖处理。
- KaTeX 是必需的对等依赖（`^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`）。请在应用中直接安装 `katex`，仅在展示数学公式时引入它的样式表。
- Mermaid 是可选对等依赖（`^12.4.1`）。注册默认的富代码块时请安装它，该代码块会渲染 Mermaid 图表。

以下命令安装 npm 上标为 `latest` 的版本。

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

有关包结构与 React、Vue 的 API 差异，请参阅[入门指南](../guides/getting-started.md)。

<span id="import-paths"></span>

## 导入路径

这个包有九个公开导入路径。

| 导入路径                                                                                                                                                                            | 主要导出                                                                                                                                           | Mermaid                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `@ai-markdown/vue` <a id="entry-root" href="#entry-root" aria-label="链接到 @ai-markdown/vue">#</a>                                                                                 | `AIMarkdown`（同时是默认导出）、`AIMarkdownDocuments`、`AIMarkdownSmoothStream`、`AIMarkdownStreamingCursor`、Provider、组合式函数、配置工具和类型 | 不使用                                             |
| `@ai-markdown/vue/plugins` <a id="entry-plugins" href="#entry-plugins" aria-label="链接到 @ai-markdown/vue/plugins">#</a>                                                           | `highlight`、`definitionList`、`smartypants`、`pangu`、`removeComments`、`defaultEnginePlugins`                                                    | 不使用                                             |
| `@ai-markdown/vue/components` <a id="entry-components" href="#entry-components" aria-label="链接到 @ai-markdown/vue/components">#</a>                                               | `MarkdownCodeBlock`、`MarkdownImage`、`MarkdownTable`，对应的 `create…` 工厂和 `preloadCodeAssets`                                                 | 需要安装 `mermaid`                                 |
| `@ai-markdown/vue/components/code` <a id="entry-code" href="#entry-code" aria-label="链接到 @ai-markdown/vue/components/code">#</a>                                                 | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`preloadCodeAssets`、`loadMermaid`、`createPeleLoader`、`createOndineLoader`                       | 需要安装 `mermaid`                                 |
| `@ai-markdown/vue/components/code/plain` <a id="entry-code-plain" href="#entry-code-plain" aria-label="链接到 @ai-markdown/vue/components/code/plain">#</a>                         | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`useCodeBlock`、`useCodeHighlight`                                                                 | 不使用，图表围栏保留为源码                         |
| `@ai-markdown/vue/components/code/independent` <a id="entry-code-independent" href="#entry-code-independent" aria-label="链接到 @ai-markdown/vue/components/code/independent">#</a> | `createMarkdownCodeBlock`、`createPeleLoader`、`createOndineLoader`、`preloadDiagramEngine`                                                        | 不使用，需自行传入 `mermaidEngine`，或设为 `false` |
| `@ai-markdown/vue/components/image` <a id="entry-image" href="#entry-image" aria-label="链接到 @ai-markdown/vue/components/image">#</a>                                             | `MarkdownImage`、`createMarkdownImage`                                                                                                             | 不使用                                             |
| `@ai-markdown/vue/components/table` <a id="entry-table" href="#entry-table" aria-label="链接到 @ai-markdown/vue/components/table">#</a>                                             | `MarkdownTable`、`createMarkdownTable`                                                                                                             | 不使用                                             |
| `@ai-markdown/vue/components/diagram` <a id="entry-diagram" href="#entry-diagram" aria-label="链接到 @ai-markdown/vue/components/diagram">#</a>                                     | `useDiagram`、`DiagramViewport`、`createPeleLoader`、`createOndineLoader`、`preloadDiagramEngine`                                                  | 不使用，需自行传入加载器                           |

`components`、`components/code` 和 `components/code/plain` 还导出 `CodeLanguageFormat`、`resolveCodeHighlightLanguage` 和 `createPierreHighlightAdapter`，用于[代码高亮](../guides/rich-components.md#shared-code-highlighting)。`dist/` 和 `src/` 下的文件不是公开入口。准确签名见 [API 与分发产物](#api-and-distribution)。

<span id="code-image-table-and-diagram-components"></span>

### 代码、图片、表格与图表组件

`AIMarkdown` 不需要额外导入就能渲染代码、图片和表格。需要操作按钮时，再导入对应组件并注册到相应标签。下面的例子只给表格加上复制和 CSV 下载：

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

defineProps<{ content: string }>();
const components = { table: MarkdownTable };
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

| 标签    | 组件                | 依赖最少的导入路径                                                        |
| ------- | ------------------- | ------------------------------------------------------------------------- |
| `pre`   | `MarkdownCodeBlock` | 不要图表用 `components/code/plain`，需要 Mermaid 图表用 `components/code` |
| `img`   | `MarkdownImage`     | `components/image`                                                        |
| `table` | `MarkdownTable`     | `components/table`                                                        |

`components/diagram` 用来搭建自己的图表界面，因此没有可以直接注册的组件。请在自己的组件中使用 `useDiagram` 和 `DiagramViewport`。另见[一次注册三种组件](../guides/rich-components.md#vue)、[不含 Mermaid 的导入](../guides/rich-components.md#imports-without-mermaid)、[图表界面](../guides/rich-components.md#custom-ui-and-lifecycle)，以及列出更小样式表的 [Styles 参考](../../../../packages/styles/README.md)。

<span id="minimal-component"></span>

## 最小组件示例

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const content = ref('# Answer\n\n**Markdown**, $x^2$ and 中文.');
</script>

<template>
  <AIMarkdown :content="content" />
</template>
```

请传入**累积的完整 Markdown 字符串**。由应用将解码后的网络数据持续追加到应用状态中；渲染器本身不负责 Fetch 请求、SSE 分帧、UTF-8 解码、请求取消或网络重试。支持直接替换字符串，并在必要时自动使保留的解析缓存失效。`streaming` 用于控制界面状态，并不是开启增量解析的开关。

导入 `@ai-markdown/styles/markdown.css` 可启用设计变量、默认排版和光标动画。数学公式使用单独的 KaTeX 样式表。

<span id="component-props"></span>

## 组件 props

以下 prop 属于 `AIMarkdown`。`AIMarkdownSmoothStream` 也接受它们，并增加[三个自己的 prop](#smooth-stream-props)。在模板中使用短横线写法，例如 `:document-id` 和 `:custom-components`。`Typography` 和 `ExtraStyles` 例外，请[放进对象，用 `v-bind` 传入](#typography-and-theme)。

| prop                                                                                                                                                          | 默认值               | 契约与说明                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `content` <a id="prop-content" href="#prop-content" aria-label="链接到 content">#</a>                                                                         | 必填                 | 当前累积的完整字符串。运行时传入 `null` 会渲染为空。                                                                                                                                                               |
| `documentId` <a id="prop-document-id" href="#prop-document-id" aria-label="链接到 documentId">#</a>                                                           | Vue `useId()`        | 只有非空字符串才能标识共享文档。省略、传入 `null` 或空字符串时，使用自动生成的 ID，分块独立渲染。                                                                                                                  |
| `documentIndex` <a id="prop-document-index" href="#prop-document-index" aria-label="链接到 documentIndex">#</a>                                               | 注册时的 DOM 顺序    | 显式指定分块顺序，用于跨分块引用和脚注。                                                                                                                                                                           |
| `fontSize` <a id="prop-font-size" href="#prop-font-size" aria-label="链接到 fontSize">#</a>                                                                   | `0.9375rem`          | CSS 长度或像素数值。空字符串和 null 使用默认值。                                                                                                                                                                   |
| `variant` <a id="prop-variant" href="#prop-variant" aria-label="链接到 variant">#</a>                                                                         | `default`            | 可自定义的排版变体名称                                                                                                                                                                                             |
| `colorScheme` <a id="prop-color-scheme" href="#prop-color-scheme" aria-label="链接到 colorScheme">#</a>                                                       | `light`              | 可自定义的配色名称，样式表内置 light 与 dark                                                                                                                                                                       |
| `Typography` <a id="prop-typography" href="#prop-typography" aria-label="链接到 Typography">#</a>                                                             | `DefaultTypography`  | 接收其声明的主题 prop 与默认插槽的容器组件                                                                                                                                                                         |
| `ExtraStyles` <a id="prop-extra-styles" href="#prop-extra-styles" aria-label="链接到 ExtraStyles">#</a>                                                       | —                    | 在排版容器内部包裹默认插槽的组件                                                                                                                                                                                   |
| `streaming` <a id="prop-streaming" href="#prop-streaming" aria-label="链接到 streaming">#</a>                                                                 | `false`              | 传递给自定义组件与元素插槽，控制光标显示                                                                                                                                                                           |
| `math` <a id="prop-math" href="#prop-math" aria-label="链接到 math">#</a>                                                                                     | `true`               | 开启数学和化学公式渲染，`streaming` 为真时支持[渐进排版](../guides/markdown-features.md#math-and-incomplete-input)。                                                                                               |
| `blockMemo` <a id="prop-block-memo" href="#prop-block-memo" aria-label="链接到 blockMemo">#</a>                                                               | `true`               | 复用已完成的块。设为 `false` 时每帧全量解析并转换整个分块，引用与脚注均在当前分块内解析。                                                                                                                          |
| `incrementalParse` <a id="prop-incremental-parse" href="#prop-incremental-parse" aria-label="链接到 incrementalParse">#</a>                                   | `true`               | 当 `blockMemo` 为 `false` 时忽略此项。在浏览器端启用前缀冻结的增量解析，服务端渲染使用完整流水线。`'conservative'` 不使用乐观策略（[详情](../guides/api/react-props.md#incrementalparse)）；`false` 则每帧全量解析 |
| `preserveOrphanReferences` <a id="prop-preserve-orphan-references" href="#prop-preserve-orphan-references" aria-label="链接到 preserveOrphanReferences">#</a> | `true`（独立渲染时） | 保留未被引用的脚注定义；在 `AIMarkdownDocuments` 内，容器的策略优先于该 prop，见[下文](#multiple-chunks-in-one-document)                                                                                           |
| `enginePlugins` <a id="prop-engine-plugins" href="#prop-engine-plugins" aria-label="链接到 enginePlugins">#</a>                                               | 全部内置 5 个插件    | 封闭目录选择；可选择启用哪些插件，规范执行顺序固定不变                                                                                                                                                             |
| `contentPreprocessors` <a id="prop-content-preprocessors" href="#prop-content-preprocessors" aria-label="链接到 contentPreprocessors">#</a>                   | `[]`                 | 在内置 LaTeX 预处理之后同步运行的字符串预处理函数数组                                                                                                                                                              |
| `sanitizeSchema` <a id="prop-sanitize-schema" href="#prop-sanitize-schema" aria-label="链接到 sanitizeSchema">#</a>                                           | 库内置 schema        | 视为不可变对象；若需扩展请使用 `extendSanitizeSchema`                                                                                                                                                              |
| `accessibilityLabels` <a id="prop-accessibility-labels" href="#prop-accessibility-labels" aria-label="链接到 accessibilityLabels">#</a>                       | 英文                 | 自定义脚注与无文字任务框的[无障碍名称](../guides/documents-and-references.md#accessible-names)。                                                                                                                   |
| `urlTransform` <a id="prop-url-transform" href="#prop-url-transform" aria-label="链接到 urlTransform">#</a>                                                   | 安全默认策略         | 清洗流程之后针对具体属性的最终 URL 策略                                                                                                                                                                            |
| `customComponents` <a id="prop-custom-components" href="#prop-custom-components" aria-label="链接到 customComponents">#</a>                                   | `{}`                 | HTML 标签到 Vue 组件的映射表                                                                                                                                                                                       |
| `metadata` <a id="prop-metadata" href="#prop-metadata" aria-label="链接到 metadata">#</a>                                                                     | `undefined`          | 应用提供的 `AIMarkdownMetadata` 对象，传给自定义组件和作用域插槽。                                                                                                                                                 |
| `streamingCursor` <a id="prop-streaming-cursor" href="#prop-streaming-cursor" aria-label="链接到 streamingCursor">#</a>                                       | —                    | 流式渲染时挂载的组件。可传入 `AIMarkdownStreamingCursor` 或已绑定定位容器的自定义指示器。                                                                                                                          |

<span id="finished-blocks"></span>
<span id="what-updates-finished-blocks"></span>

### 哪些变化会更新已完成的块

以下规则适用于 3.13.2 之后的版本。在 3.13.2 及更早版本中，只要使用了插槽或自定义 `urlTransform`，每次追加都会重新转换所有块；`streaming` 或 `metadata` 变化时，没有声明它们的组件也会重新渲染。

开启 `blockMemo` 时，追加内容只渲染有变化的块。前面的块在以下情况会重新渲染：

- **换了组件映射。** 映射与 React 一样按内容比较：传入内容相同的新对象时，已完成的块和组件实例都会保留。要更换映射，请传入新对象或使用响应式对象。就地修改普通对象不会触发更新。
- **收到新的插槽函数。** 模板插槽如果带有 `v-if`、使用动态名称或读取 `v-for` 变量，父组件每次渲染时 Vue 都会传入新的插槽。如果渲染器放在另一个组件里，而该组件用渲染函数或 JSX 调用自己的插槽，没有使用 `<slot />`，那么渲染器的所有模板插槽也会这样；`h()` 中的内联函数同理。只有用到该插槽的块会重新渲染。
- **换了 `urlTransform`。** 规则不变时，请保持函数引用稳定。
- **响应式数据变化。** 每个块在转换时会追踪插槽和 `urlTransform` 读取的响应式数据，数据变化后只更新用到它的块。普通变量无法追踪，请改用 `ref`，或传入新的函数。

`streaming` 与 `metadata` 变化时，只重新渲染声明了它们的组件，并更新读取它们的插槽。切换 `blockMemo` 会重新挂载块内的组件。

流式输出期间，开启块缓存时，源文本末尾的定义会产生隐藏标记，即使未配置光标也如此；关闭块缓存时，已配置的光标跟随正文末尾。

<span id="development-warnings"></span>

### 开发环境警告

开发环境会在以下情况给出警告：反复创建相同配置或更换组件和回调引用、传入未封装或重复的 `enginePlugins` 条目、`documentId` 含未配对的 UTF-16 代理码元，或排在前面的分块约十秒都没有显示进展。请复用配置和组件引用，每个导出的插件只传一次，检查 ID 的来源，并在生成结束时将 `streaming` 设为 `false`。

<span id="typography-and-theme"></span>
<span id="typography-and-theme-components"></span>

### 排版与主题组件

默认的 `DefaultTypography` 渲染 `div.aimd-typography-root`。自定义排版组件只有把 `fontSize`、`variant`、`colorScheme` 声明为 prop，才会收到它们；没有 `props` 选项的函数式组件会收到全部三项。使用 `defineAsyncComponent` 时，加载完成的组件首次渲染即可收到已声明的主题属性，服务端渲染也遵循这一规则。行内 `--aimd-font-size-root`、`class` 和 `style` 自动透传到单根排版组件。多根组件或设置 `inheritAttrs: false` 的组件可将 `$attrs` 绑定到指定元素。将渲染块和光标保留在同一个默认插槽中，光标自带定位容器。

用 `const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope })` 组合主题，再通过 `<AIMarkdown v-bind="theme" :content="text" />` 传入。若使用 DOM 模板，请显式注册 `ai-markdown`，沿用对象绑定并写出结束标签。有关组件键、导入和组合式函数的调整，见[迁移指南](../guides/framework-transition.md#vue-adapter-migration)。在内部渲染的组件可以用 [`useAIMarkdownTheme`](#useaimarkdowntheme) 读取解析后的值。

<span id="custom-vue-components-and-slots"></span>

## 自定义 Vue 组件与插槽

映射组件接收清洗后的元素属性。`node`、`streaming` 与 `metadata` 仅传给声明了对应 prop 的组件：支持数组或对象形式的 `props`，也支持通过 `extends` 或 `mixins` 继承的声明。没有声明这些 prop 的普通组件不会收到这些上下文值，避免它们作为多余属性透传到 DOM；没有 `props` 选项的函数式组件则会收到全部值。默认插槽包含转换后的 Vue 子节点。请按需转发属性；框架事件监听器属于应用组件代码，而非 Markdown 属性。

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import CodeBlock from './CodeBlock.vue';
const components = { code: CodeBlock };
</script>

<template>
  <AIMarkdown content="Use `const answer = 42` here." :custom-components="components" :metadata="{ messageId: 'a' }" />
</template>
```

若需定制任意 VNode 子元素，使用渲染函数插槽通常比模板语法更简洁：

```ts
import { h } from 'vue';
import AIMarkdown, { type MarkdownElementContext } from '@ai-markdown/vue';

const render = () =>
  h(
    AIMarkdown,
    { content: '**Hello**', metadata: { title: 'Answer preview' } },
    {
      strong: ({ children, metadata }: MarkdownElementContext) => h('strong', { title: metadata?.title }, children),
    }
  );
```

Markdown 文本不会被当作 Vue 模板进行二次解析。即使配置了宽松的清洗策略，适配器依然会剔除事件属性和 DOM 插入属性。自定义组件和插槽作为受信任的应用层代码，需自行保障输出内容的安全性。

<span id="slots-and-context-types"></span>

## 插槽与上下文类型

| 插槽                                                                                                                                                 | 写在哪里                                    | 收到什么                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------- |
| 元素插槽，例如 `#a` 或 `#strong` <a id="slot-element" href="#slot-element" aria-label="链接到元素插槽">#</a>                                         | `AIMarkdown` 或 `AIMarkdownSmoothStream` 内 | `MarkdownElementContext`，返回值会替换该元素 |
| 映射组件的默认插槽 <a id="slot-mapped-default" href="#slot-mapped-default" aria-label="链接到映射组件的默认插槽">#</a>                               | 自己组件中的 `<slot />`                     | 无参数，输出渲染好的子内容                   |
| `Typography` 与 `ExtraStyles` 的默认插槽 <a id="slot-theme-default" href="#slot-theme-default" aria-label="链接到主题组件的默认插槽">#</a>           | 自己组件中的 `<slot />`                     | 无参数，输出全部块和光标                     |
| `AIMarkdownDocuments` 与各 Provider 的默认插槽 <a id="slot-documents-default" href="#slot-documents-default" aria-label="链接到容器的默认插槽">#</a> | 包在渲染器外层                              | 无参数                                       |

元素插槽的优先级高于匹配的 `customComponents` 条目。`AIMarkdown` 没有默认插槽，Markdown 要通过 `content` 传入。参见[插槽与映射组件的对照](../guides/vue-customization.md#choose-between-a-component-and-a-slot)。

`MarkdownElementContext` 包含 `node`（渲染拥有的 HAST 元素节点）、`properties`（清洗后的元素属性）、`children`（转换后的 Vue 子节点）、`streaming`（布尔值）与 `metadata`（传入的 `metadata` prop，省略时为 `undefined`）。

`customComponents` 还可以指定原生标签，如 `{ h1: "h2" }`，或用 Vue 的 `Fragment` 仅保留子内容。将 `Fragment` 传给 `Typography` 或 `ExtraStyles` 也会保留内容并省去对应的外层元素。当排版外壳是 `Fragment` 时，没有根元素可承接 `class`、`style` 和事件监听器，请把这些属性绑定到外部元素。

`AIMarkdownCustomComponents` 将 Vue 原生元素名映射到组件、原生标签或 `Fragment`。`customComponents` prop 也接受值为 `undefined` 的条目，这类条目保留该标签的默认渲染。映射组件接收元素属性，以及 `node`、`streaming` 与 `metadata` 中它声明为 prop 的那些值，并在默认插槽中接收转换后的子节点。`MarkdownElementSlot` 是接收 `MarkdownElementContext` 并返回 Vue 子节点的函数类型。完整用法见[自定义渲染指南](../guides/vue-customization.md)。

<span id="multiple-chunks-in-one-document"></span>

## 单文档多 chunk 协调

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
const chunks = ['A claim[^source] and [site][url].', '[^source]: Shared citation\n\n[url]: https://example.com'];
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown
      v-for="(chunk, index) in chunks"
      :key="index"
      :content="chunk"
      document-id="answer-1"
      :document-index="index"
    />
  </AIMarkdownDocuments>
</template>
```

| 容器 prop                                                                                                                                                                                      | 默认值 | 契约与说明                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------- |
| `smoothTurnTaking` <a id="documents-smooth-turn-taking" href="#documents-smooth-turn-taking" aria-label="链接到 smoothTurnTaking">#</a>                                                        | `true` | 同一文档的平滑分块轮流显示。设为 `false` 会放行排队中的分块，让各分块独立显示 |
| `preserveOrphanReferences` <a id="documents-preserve-orphan-references" href="#documents-preserve-orphan-references" aria-label="链接到 AIMarkdownDocuments 的 preserveOrphanReferences">#</a> | `true` | 为容器内的每个分块保留未被引用的脚注定义，优先于各分块自身的同名 prop         |

`AIMarkdownDocuments` 渲染 fragment，不增加布局元素。只有同一容器内 `document-id` 相同且非空的分块才会协调。

每个 chunk 应当是结构完整的逻辑 Markdown 片段。被网络 chunk 从中间切断的代码围栏、表格行或其他语法结构，不会被注册表自动拼合。除非业务场景确实需要独立挂载各个区域，否则请优先传入单个累积的 `content`。

默认按分块注册时已连接的 DOM 节点顺序排列。即使虚拟列表中的行先后乱序挂载，重新挂载的行也会回到页面上的对应位置。如果各分块所在的根节点无法比较先后、只按 key 移动章节而不重新挂载、注册时排版节点尚不存在，或通过 `<Teleport>` 把内容显示在别处，请给每个分块设置 `documentIndex`。

引用可以先于其定义出现。共享注册表负责提供规范的链接/图片目标、全局统一的脚注编号与出现序号。注册表排序中的最后一个 chunk 负责渲染汇总脚注区；`documentIndex` 可以改变该顺序。更新或移除定义会同步更新读取方；切换 `documentId` 会释放旧的注册。不同的文档 ID 以及不同的 Provider 实例相互独立。

嵌套 `AIMarkdownDocuments` 会在开发环境抛出异常。在生产环境会记录错误，内层容器不起作用，分块仍归外层管理。需要隔离文档时，可使用并列的容器，也可以在同一容器内使用不同的文档 ID。脚注 ID 由文档 ID 生成，因此同一页面上显示的文档即使位于不同容器，也需要使用不同的 ID。

脚注及其回链的 ID 都以 `${id}-user-content-` 开头，其中 `id` 是经过缩短处理和 URL 编码的文档 ID。

汇总脚注区遵循容器的孤立引用策略。默认情况下，引用始终没有到达的定义（流提前中止，或某个 chunk 始终没有挂载）仍会保留在脚注区中。在容器之外，使用各 chunk 自身的 `preserveOrphanReferences`。React 按相同顺序解析这两个值。

服务端渲染（SSR）会渲染每个 chunk 的局部内容和局部脚注，不向外部注册或发布协调数据。客户端水合的首帧也遵循相同路径。跨 chunk 协调解析在组件挂载并提交协调数据后生效。因此，完全由其他 chunk 提供的引用定义不会预先解析在服务端 HTML 中。如果服务端渲染必须完整解析所有引用，请将完整文档通过单一组件渲染。

<span id="smooth-streaming-and-turn-taking"></span>
<span id="平滑流式与轮流呈现"></span>

## 平滑流式与轮流显示

`AIMarkdownSmoothStream` 控制追加文本的显示节奏。初始内容会完整显示，包括服务端渲染和重新挂载。后续追加的文本才播放动画。生成端结束后，组件先显示完剩余文本，再清除流式状态。替换文本会直接切换，不会重放无关内容。

```vue
<script setup lang="ts">
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';

defineProps<{ content: string; streaming: boolean }>();
const emit = defineEmits<{ shown: [] }>();
</script>

<template>
  <AIMarkdownSmoothStream
    :content="content"
    :streaming="streaming"
    :streaming-cursor="AIMarkdownStreamingCursor"
    smooth-pacing="responsive"
    document-id="answer-1"
    @smooth-drained="emit('shown')"
  />
</template>
```

<span id="smooth-stream-props"></span>

### 平滑流式 props

以下 prop 在全部[组件 props](#component-props)之外提供。

| prop                                                                                                                                | 默认值     | 契约与说明                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------ |
| `smoothPacing` <a id="prop-smooth-pacing" href="#prop-smooth-pacing" aria-label="链接到 smoothPacing">#</a>                         | `balanced` | `smooth`、`balanced` 或 `responsive`，流式期间可以更改                         |
| `smoothCoordination` <a id="prop-smooth-coordination" href="#prop-smooth-coordination" aria-label="链接到 smoothCoordination">#</a> | `true`     | 与同一文档的其他平滑分块轮流显示。设为 `false` 可退出，文档 ID 仍用于引用      |
| `smoothWaiting` <a id="prop-smooth-waiting" href="#prop-smooth-waiting" aria-label="链接到 smoothWaiting">#</a>                     | `false`    | 在输入到达前预留当前分块的轮次。开始接收输入或确认结果为空时，将其设回 `false` |

### `smoothDrained`

待显示的文本全部显示后，`AIMarkdownSmoothStream` 会发出这个事件，不带参数。它的名称取决于写在哪里：

| 写在哪里                                       | 名称              | 示例                                                                         |
| ---------------------------------------------- | ----------------- | ---------------------------------------------------------------------------- |
| 模板中的组件                                   | `@smooth-drained` | `<AIMarkdownSmoothStream @smooth-drained="showActions" … />`                 |
| `h()` 或 JSX 中的组件                          | `onSmoothDrained` | `h(AIMarkdownSmoothStream, { content, onSmoothDrained: showActions })`       |
| `useSmoothStream` 与 `useDocumentSmoothStream` | `onDrained`       | `useSmoothStream(() => ({ content: source.value, onDrained: showActions }))` |

`streaming` 为 `true` 时，最后一个字符可能还会变化，因此会暂不显示，事件通常要到生成端结束后才触发。如果之后又恢复流式输出，下一次全部显示完时会再次触发。

没有文本等待显示时，事件**不会**触发：挂载时回答已经完整、文本被替换，或流结束后又做了编辑。因此不要只凭这个事件判断回答是否完成。另外，它触发时 Vue 还没有把最后几个字符更新到 DOM，需要测量页面时请先调用 `await nextTick()`。

<span id="turn-taking"></span>

### 轮流显示

在 `AIMarkdownDocuments` 内，显式指定相同文档 ID 的平滑分块共享一个协调器。挂载时内容为空的分块会等待先注册的平滑分块显示完毕。排队中的分块渲染为空，在文档中保留自己的位置，直到轮到它显示。挂载时已有内容的分块不会隐藏已经可见的文本。

完成状态在当前注册期间保持不变：之后恢复的流不会再次阻塞后面的分块。同一次更新中挂载或重新激活的分块会一起排在先前注册的分块之后。在这一批分块中，已连接到文档的锚点按页面顺序排列，缺少锚点或锚点未连接的分块排在最后。`documentIndex` 只控制引用顺序。

<span id="composable-reference"></span>

## 组合式函数参考

从 `@ai-markdown/vue` 导入组合式函数及其输入类型，并在 `setup` 中调用。返回的 ref 都是只读的：脚本和渲染函数中使用 `.value`，模板会自动解包顶层 ref。

### `useSmoothStream`

```ts
function useSmoothStream(input: MaybeRefOrGetter<UseSmoothStreamOptions>): UseSmoothStreamResult;
```

控制一段文本的显示节奏，不参与文档协调。固定输入可直接传对象，动态输入可传响应式对象、ref 或[读取实时状态的 getter](../guides/vue-streaming.md#build-a-custom-wrapper-with-a-live-getter)。只在创建普通对象时读取一次 `props.content` 会保留初始值。

| 输入字段    | 类型                 | 默认值与契约                                                                 |
| ----------- | -------------------- | ---------------------------------------------------------------------------- |
| `content`   | `string`             | 必填，当前累积的完整源文本                                                   |
| `streaming` | `boolean`            | 省略时表示生成端未处于活跃状态                                               |
| `pacing`    | `SmoothStreamPacing` | `smooth`、`balanced` 或 `responsive`；省略时使用 engine 内置的 balanced 预设 |
| `onDrained` | `() => void`         | 积压文本显示完毕时调用，触发规则与 [`smoothDrained`](#smoothdrained) 相同    |

`UseSmoothStreamResult` 包含：

| 返回成员                          | 契约与说明                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| `content: ComputedRef<string>`    | 当前可见的源文本                                                                                    |
| `streaming: ComputedRef<boolean>` | 排队期间为 false。其余时候，只要生成端仍活跃或文本尚未显示完就为 true                               |
| `flush(): void`                   | 立即显示可释放的文本，仍会保留尚未确认的末尾字素。挂载前、排队期间或被 `KeepAlive` 停用时，调用无效 |

控制器与监听器在挂载时创建，在卸载时释放。初始内容和 SSR 内容会完整显示。更改 `pacing` 会更新现有控制器的选项。

### `useDocumentSmoothStream`

```ts
function useDocumentSmoothStream(source: MaybeRefOrGetter<UseDocumentSmoothStreamOptions>): UseSmoothStreamResult;
```

在 `useSmoothStream` 的基础上增加轮流显示。它接受相同的字段和下面两个字段，返回成员也相同。

| 输入字段     | 类型      | 默认值与契约                                                                                                   |
| ------------ | --------- | -------------------------------------------------------------------------------------------------------------- |
| `documentId` | `string`  | 轮流显示需要显式 ID，并要求外层 `AIMarkdownDocuments` 启用 `smoothTurnTaking`（默认 `true`）。省略即可独立显示 |
| `waiting`    | `boolean` | 等待输入期间保留轮次，默认 `false`                                                                             |

文档标识或协调资格变化时，它会释放旧协调器的订阅。

<span id="context-composables"></span>

### `useAIMarkdown`

```ts
function useAIMarkdown<TMetadata>(): AIMarkdownAggregate<TMetadata>;
```

返回 `{ document, metadata, state, theme, behaviors }`，也就是下面五个组合式函数的结果。请在 `AIMarkdown` 内部渲染的组件的 setup 中调用，在外部调用会抛出异常。只需要其中一项时，单独调用对应的函数即可。

`state`、`theme` 和 `behaviors` 是只读对象。请在模板或渲染函数中读取字段，或使用 `toRef(state, 'streaming')` 跟踪基本类型。在 setup 中解构基本类型只能得到当时的值。

### `useAIMarkdownState`

返回 `streaming` 和 `AIMarkdownStateProvider` 提供的[应用分组](#application-state-and-shared-configuration)。读取 `state.chat` 等分组时，请按封装层提供的类型缩窄。在 `AIMarkdownSmoothStream` 内，`streaming` 会保持为 true，直到可见文本追上源文本。

### `useAIMarkdownTheme`

返回解析后的 `fontSize`、`variant` 和 `colorScheme`。数值字号会以像素返回，例如 `16px`。

### `useAIMarkdownMetadata`

```ts
function useAIMarkdownMetadata<TMetadata>(): ComputedRef<TMetadata | undefined>;
```

返回当前 `metadata` prop 的计算属性 ref，省略时为 `undefined`。在脚本中读取 `metadata.value`。类型参数只描述数据，不会做运行时检查。

### `useAIMarkdownBehaviors`

返回渲染器上设置的 `math`、`blockMemo`、`incrementalParse` 和 `preserveOrphanReferences`，以及 `AIMarkdownBehaviorsProvider` 提供的分组。

### `useAIMarkdownDocument`

返回四个计算属性：解析后的 `documentId`、是否显式指定 ID 的 `documentIdExplicit`、锚点前缀 `clobberPrefix` 和文档身份对象 `scope`。同一 `AIMarkdownDocuments` 下显式 ID 相同的分块共享一个作用域，其他渲染器各自独立。

### `useDocumentRegistry`

```ts
function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit?: MaybeRefOrGetter<boolean | undefined>
): ComputedRef<Registry | null>;
```

读取文档的共享定义。在 `AIMarkdownDocuments` 下的任意位置都可以传入已知 ID。在渲染器内部，请传入 `useAIMarkdownDocument` 返回的 `document.documentId` 和 `document.documentIdExplicit`。ID 自动生成、为空或缺少外层容器时，结果为 `null`。

只有切换到另一个注册表时，这个 ref 才会变化。表内的变更要用 `subscribe` 或 `subscribeLabel` 订阅：

```ts
import { onMounted, shallowRef, watch } from 'vue';
import { useDocumentRegistry } from '@ai-markdown/vue';

export function useSourceUrl(documentId: string, label: string) {
  const registry = useDocumentRegistry(documentId);
  const url = shallowRef<string>();
  onMounted(() => {
    watch(
      registry,
      (current, _previous, onCleanup) => {
        const read = () => {
          url.value = current?.resolveLinkDef(label)?.url;
        };
        read();
        if (current) onCleanup(current.subscribeLabel('link', label, read));
      },
      { immediate: true }
    );
  });
  return url;
}
```

分块在客户端发布定义，因此 SSR 期间取不到值。URL 直接来自 Markdown 源文本，渲染前请应用自己的 [URL 策略](../guides/url-sanitization.md)。

### `useStableValue`

```ts
function useStableValue<T>(value: MaybeRef<T>): ComputedRef<T>;
```

新值与旧值相等时继续使用旧值。函数本身会被当作值，需要响应式计算时请传入 computed ref。

### `useStableRecord`

```ts
function useStableRecord<T extends object>(
  record: MaybeRefOrGetter<T>,
  table: AIMarkdownStabilityTable<T>
): ComputedRef<T>;
```

为每个键指定一种固定的 `AIMarkdownStabilityPolicy`。`DEEP_EQUAL` 复用等值快照，`WARN_ONLY` 在开发时提示引用频繁变化，`PASS_THROUGH` 直接传递原值。

<span id="application-state-and-shared-configuration"></span>

## 应用状态与共享配置

把 `AIMarkdownStateProvider` 和 `AIMarkdownBehaviorsProvider` 放在 `AIMarkdown` 外层，前者提供应用状态，后者提供封装层配置。两者的 `value` 都是按组名组织的对象。内层同名组会整体替换外层组，移除内层组后恢复继承。`streaming`、`math`、`blockMemo`、`incrementalParse` 和 `preserveOrphanReferences` 由渲染器决定。

```vue
<script setup lang="ts">
import { reactive } from 'vue';
import { AIMarkdown, AIMarkdownBehaviorsProvider, AIMarkdownStateProvider, definePipeline } from '@ai-markdown/vue';
import { createMarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/vue/components';

defineProps<{ content: string }>();
const state = { chat: reactive({ aborted: false }) };
const behaviors = { codeBlock: reactive({ defaultExpanded: false, highlightIntervalMs: 100 }) };
const pipeline = definePipeline({
  customComponents: {
    pre: createMarkdownCodeBlock({ highlightIntervalMs: 0 }),
    img: MarkdownImage,
    table: MarkdownTable,
  },
});
</script>

<template>
  <AIMarkdownStateProvider :value="state">
    <AIMarkdownBehaviorsProvider :value="behaviors">
      <AIMarkdown v-bind="pipeline" :content="content" />
    </AIMarkdownBehaviorsProvider>
  </AIMarkdownStateProvider>
</template>
```

这里的代码块继承 `defaultExpanded: false`，工厂指定的 `highlightIntervalMs: 0` 则覆盖组中的 `100`。先确定选中哪个组，再逐字段解析选项。只替换一种元素时，先展开 `pipeline.customComponents`，再指定要覆盖的标签。若要包装已有实现，先保存原组件，再替换该项。

在后代组件中用 [`useAIMarkdownState`](#useaimarkdownstate) 或 [`useAIMarkdownBehaviors`](#useaimarkdownbehaviors) 读取这些分组。

`defineTheme`、`defineBehaviors` 和 `definePipeline` 检查字段名并浅冻结可复用的 props 对象。`defineBehaviors` 配置渲染器的行为开关，额外的分组由 Provider 传递。

<span id="cursor-behavior"></span>

## 光标行为

React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。默认光标是闪烁的圆点。内容连续五秒没有变动时，圆点会变为旋转的圆环，内容再次变动时恢复为圆点。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。

光标通过 DOM Range 测量最终可见的正文文本位置，并跟随内容变更、尺寸调整与页面滚动。当遇到代码（行内代码或代码块）、数学公式、图片或不支持的元素末尾时会自动隐藏，不会错误定位到前置段落。未完成的图片与已完成的图片一样隐藏光标：它的“Generating…”胶囊声明了 `data-aimd-cursor="deny"`。共享的 `deriveTailSignal` 能够识别不可见的链接定义与脚注定义末尾；仅当脚注的实际尾部列表项位于当前组件内时才显示光标。监听器与动画帧在组件卸载时自动释放。默认动画遵循系统的减弱动态效果设置。

`customComponents` 中的组件可以用 `data-aimd-cursor` 为自己渲染的元素推翻按标签做出的判断：`allow` 让光标跟随文本进入一个不属于正文容器的标签，`deny` 则让光标不进入一个属于正文容器的标签，并在该元素位于尾部时隐藏光标。该属性会透传到组件唯一的根元素上。React 和 Vue 共用一份标签名单。两者都会进入表格单元格，只有声明了 `allow` 才会进入 `div`。完整规则列在[让自己的元素决定光标能否进入](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370)一节；`CURSOR_ENTRY_ATTRIBUTE` 与 `CursorEntry` 类型从 `@ai-markdown/vue` 导出。

下面的组件把引用块渲染为 `<aside>`。按标签判断，`<aside>` 不是正文容器，所以声明了 `allow`：

```ts
import { defineComponent, h } from 'vue';
import type { AIMarkdownCustomComponents } from '@ai-markdown/vue';

const components: AIMarkdownCustomComponents = {
  blockquote: defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('aside', { class: 'callout', 'data-aimd-cursor': 'allow' }, slots.default?.()),
  }),
};
```

定位组件的 `indicator` prop 接受 `AIMarkdownStreamingIndicatorComponent`。它会向指示器传入 `height` 和 `width`（末字符的像素尺寸），以及 `lastMutationAt`（指示器出现或内容变动时更新的 `performance.now()` 时间戳）。两组 props 的类型分别为 `AIMarkdownStreamingCursorProps` 和 `AIMarkdownStreamingIndicatorProps`。参见[自定义指示器示例](../guides/streaming-cursor.md#custom-indicators)。

<span id="api-and-distribution"></span>

## API 与分发产物

[导入路径](#import-paths)列出了全部公开入口。[经过检查的公开声明](../../../../tooling/api-reports/vue.api.txt)包含根入口的签名，其他入口的报告在同一目录。若要单独调用 `preprocessLaTeX`，请声明 `@ai-markdown/engine` 依赖并从中导入。渲染器已执行 LaTeX 预处理。

ESM 与 CJS 产物均提供开发版与生产版入口，并配有对应的类型声明文件。Vue、core 与 engine 保持外部依赖。无 React 对等依赖、React Context 或 `use client` 指令。生命周期辅助函数与 HAST 转换器属于内部实现细节。适配器与 React 共享 core 流水线与贡献会话。两者按 core 中的同一套规则判断哪些块可以复用。

<span id="verification-and-scope"></span>

## 验证与范围

```bash
pnpm build
pnpm --filter @ai-markdown/vue typecheck
pnpm --filter @ai-markdown/vue test
pnpm test:vue-browser
pnpm test:vue-browser:compat
pnpm check:public-api
pnpm test:packed-consumers
```

单元测试覆盖了服务端渲染、内容清洗、自定义渲染以及生命周期注册与释放。浏览器测试覆盖独立组件水合、跨分块引用、文档切换、自定义渲染、平滑流式输出的等待与排空，以及光标定位。打包使用测试在两种导出条件下加载 ESM/CJS，编译安装后的声明文件并在工作区外解析 CSS。

Vue 支持 `<KeepAlive>` 和 `<Suspense>`。章节被[缓存后恢复](../guides/vue-ssr.md#keepalive)，或[通过 Suspense 加载](../guides/vue-ssr.md#suspense)时，脚注、轮次和未显示完的文本会怎样变化，见对应示例。

本实现不声明与 React/Mantine 的 UI 表现完全对齐：Mantine 仅针对 React。Vue 的基础 Markdown 渲染把代码围栏保留为代码文本；可选的 `@ai-markdown/vue/components` 入口提供带 Mermaid 的代码块、图片预览和表格。Nuxt 专用打包仍需单独验证。解析正确性继续由仓库共享的 oracle 与发布 soak 测试门禁保障。

<span id="interactive-examples"></span>

## 交互式示例

在仓库根目录运行 `pnpm storybook:vue`。开发启动器直接解析包源码与样式，在 6008 端口提供热更新；`pnpm storybook` 会同时启动 React 并在 6006 端口提供聚合入口。

章节名称与顺序与 React 目录对齐。建议依次查阅 **Streaming/Streaming Basics**、**Incremental Parsing**、**Smooth Streaming**、**Streaming Cursor**、**Turn Taking** 与 **Error Recovery** 了解对应生命周期。**Documents/Cross-Chunk Coordination** 演示了后置定义与重复脚注；**Definition Lifecycle** 展示了更新与隔离机制。**Basics/Engine Plugins** 演示了响应式插件选择。**Customization/Custom Components** 与 **Metadata** 展示了元素映射、作用域插槽与上下文；**URL Sanitization**、**Content Preprocessors** 与 **Orphan References** 展示了输出策略。每个章节均包含使用说明与浏览器断言；相关示例提供可编辑的 Controls 控件。

排版容器和富组件读取同一实例主题。即使使用自定义排版，各富组件的根元素也会设置 `data-aimd-variant`、`data-aimd-color-scheme` 与行内 `--aimd-font-size-root`。

在 **Customization/Theming** 中可以查看两种容器和共享设计变量的示例。

通用示例读取语料库节选。跨 chunk 与插件语法的测试夹具仍然是专门编写的，以便单独验证各自的契约。可对照的 React 示例请参阅[目录指南](https://ai-markdown.github.io/docs/guides/storybook/)，并运行 `pnpm test:storybook:vue` 在 Chromium 中验证 Vue 示例。

<span id="browser-stress-verification"></span>

## 浏览器压力验证

构建工作区后，在仓库根目录运行 `pnpm test:vue-browser`。该命令已集成至 CI、发布验证与本地 preflight 中。它会在 Chromium 中检查水合、跨 chunk 引用、自定义渲染、平滑流式轮流呈现以及光标定位。

该命令还会保持文档 Provider 挂载并运行 24 个文档生命周期与 288 次追加更新。它会验证排队 chunk 是否按顺序等待、生成完成后的排空过程、取消正在生成的 chunk 能否正确释放后续 chunk、替换与文档切换能否正确更新渲染结果，以及组件卸载时是否释放了所有文档订阅。在 Provider 保持挂载的同时触发强制垃圾回收后，针对注册表与平滑协调器的弱引用必须被成功回收。这样无需依赖存在波动的堆大小绝对阈值即可可靠发现残留的文档状态。

这些是边界明确的浏览器回归测试，并非 engine 层面的全量一致性 soak 测试，也不构成无限长会话内存稳定性的证明。强制垃圾回收所有权检查仅针对 Chromium；Firefox 与 WebKit 则通过 `pnpm test:vue-browser:compat` 运行功能水合、引用、定制、平滑流式与光标测试。浏览器测试也覆盖了 `<KeepAlive>` 的失活与 `<Suspense>` 的水合。另行开展的 soak 测试共十一组，其中一组覆盖 Vue，也不能替代这些 Vue 生命周期检查。
