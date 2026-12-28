# @ai-markdown/vue

用于渲染流式 Markdown 的 Vue 组件、组合式函数和类型。

- **流式输出**：复用已完成的块，大多数更新只需解析末尾。
- **内置支持**：GFM、公式、Emoji、换行和清洗后的 HTML。
- **插槽或组件**：在模板中或通过组件替换任意元素。
- **服务端渲染**：支持 SSR、水合、`<KeepAlive>` 和 `<Suspense>`。

<span id="installation"></span>
<span id="requirements-and-dependencies"></span>
<span id="环境要求与依赖"></span>

## 安装

需要 Vue 3.5.13 或更高的 3.x 版本。

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles katex
```

- `core` 和 `engine` 会自动安装为相同版本。
- `@ai-markdown/styles` 是可选的，版本需与本包一致。
- 使用绘制 Mermaid 图表的入口时，另需安装 `mermaid@^12.4.1`。
- `3.10.0` 的插件导入路径和主题 props 不同，参见[迁移](../guides/framework-transition.md#vue-adapter-migration)。

<span id="usage"></span>
<span id="minimal-component"></span>
<span id="最小组件示例"></span>

## 用法

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

defineProps<{ content: string; streaming: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" />
</template>
```

- `content` 传入目前收到的全文，而不是最新的片段。
- 完成、出错和停止时，把 `streaming` 设为 `false`。
- JavaScript 入口不会加载样式。KaTeX 样式表仅在显示公式时需要。

完整示例参见[流式聊天](../guides/chat.md?framework=vue)。

<span id="import-paths"></span>

## 导入路径

| 导入路径                                                                                                                                                                            | 主要导出                                                                                                                     | Mermaid            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `@ai-markdown/vue` <a id="entry-root" href="#entry-root" aria-label="链接到 @ai-markdown/vue">#</a>                                                                                 | `AIMarkdown`（默认导出）、`AIMarkdownSmoothStream`、`AIMarkdownDocuments`、组合式函数、Provider 和类型                       | 不导入             |
| `@ai-markdown/vue/plugins` <a id="entry-plugins" href="#entry-plugins" aria-label="链接到 @ai-markdown/vue/plugins">#</a>                                                           | `highlight`、`definitionList`、`removeComments`、`smartypants`、`pangu`、`defaultEnginePlugins`                              | 不导入             |
| `@ai-markdown/vue/components` <a id="entry-components" href="#entry-components" aria-label="链接到 @ai-markdown/vue/components">#</a>                                               | `MarkdownCodeBlock`、`MarkdownImage`、`MarkdownTable`、对应的工厂函数和 `preloadCodeAssets`                                  | 需要安装           |
| `@ai-markdown/vue/components/code` <a id="entry-code" href="#entry-code" aria-label="链接到 @ai-markdown/vue/components/code">#</a>                                                 | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`preloadCodeAssets`、`loadMermaid`、`createPeleLoader`、`createOndineLoader` | 需要安装，按需加载 |
| `@ai-markdown/vue/components/code/plain` <a id="entry-code-plain" href="#entry-code-plain" aria-label="链接到 @ai-markdown/vue/components/code/plain">#</a>                         | `MarkdownCodeBlock`、`createMarkdownCodeBlock`、`useCodeBlock`、`useCodeHighlight`                                           | 不导入             |
| `@ai-markdown/vue/components/code/independent` <a id="entry-code-independent" href="#entry-code-independent" aria-label="链接到 @ai-markdown/vue/components/code/independent">#</a> | `createMarkdownCodeBlock`、`createPeleLoader`、`createOndineLoader`、`preloadDiagramEngine`                                  | 仅通过自定义加载器 |
| `@ai-markdown/vue/components/image` <a id="entry-image" href="#entry-image" aria-label="链接到 @ai-markdown/vue/components/image">#</a>                                             | `MarkdownImage`、`createMarkdownImage`                                                                                       | 不导入             |
| `@ai-markdown/vue/components/table` <a id="entry-table" href="#entry-table" aria-label="链接到 @ai-markdown/vue/components/table">#</a>                                             | `MarkdownTable`、`createMarkdownTable`                                                                                       | 不导入             |
| `@ai-markdown/vue/components/diagram` <a id="entry-diagram" href="#entry-diagram" aria-label="链接到 @ai-markdown/vue/components/diagram">#</a>                                     | `useDiagram`、`DiagramViewport`、`createPeleLoader`、`createOndineLoader`、`preloadDiagramEngine`                            | 仅通过自定义加载器 |

包还导出 `package.json`，其余路径属于内部实现。`components`、`components/code` 和 `components/code/plain` 还导出 `CodeLanguageFormat`、`resolveCodeHighlightLanguage` 和 `createPierreHighlightAdapter`。

<span id="component-props"></span>

## 组件 props

默认导出的 `AIMarkdown` 只有 `content` 必填。模板中的 prop 名用短横线连接，例如 `:document-id`。[`Typography` 和 `ExtraStyles`](#typography-and-theme) 要保留首字母大写，用 `v-bind="theme"` 传入。

| Prop                                                                                                                                                          | 类型                                | 默认值              | 说明                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `content` <a id="prop-content" href="#prop-content" aria-label="链接到 content">#</a>                                                                         | `string`                            | 必填                | 目前收到的全部 Markdown                                                                                              |
| `streaming` <a id="prop-streaming" href="#prop-streaming" aria-label="链接到 streaming">#</a>                                                                 | `boolean`                           | `false`             | 内容是否仍在输出。控制光标显示，并传给自定义组件和插槽                                                               |
| `documentId` <a id="prop-document-id" href="#prop-document-id" aria-label="链接到 documentId">#</a>                                                           | `string`                            | `useId()`           | [分段渲染](#multiple-chunks-in-one-document)的共享 ID。省略或传入空字符串时自动生成                                  |
| `documentIndex` <a id="prop-document-index" href="#prop-document-index" aria-label="链接到 documentIndex">#</a>                                               | `number`                            | 页面顺序            | 共享引用和脚注的分段顺序，不影响平滑输出的顺序                                                                       |
| `fontSize` <a id="prop-font-size" href="#prop-font-size" aria-label="链接到 fontSize">#</a>                                                                   | `string \| number`                  | `0.9375rem`         | CSS 长度，或以像素为单位的数字                                                                                       |
| `variant` <a id="prop-variant" href="#prop-variant" aria-label="链接到 variant">#</a>                                                                         | `AIMarkdownVariant`                 | `'default'`         | 排版变体名称                                                                                                         |
| `colorScheme` <a id="prop-color-scheme" href="#prop-color-scheme" aria-label="链接到 colorScheme">#</a>                                                       | `AIMarkdownColorScheme`             | `'light'`           | 配色方案，样式表内置 `light` 和 `dark`                                                                               |
| `Typography` <a id="prop-typography" href="#prop-typography" aria-label="链接到 Typography">#</a>                                                             | `AIMarkdownTypographyComponent`     | `DefaultTypography` | 包裹内容的排版组件，接收其声明的主题 props                                                                           |
| `ExtraStyles` <a id="prop-extra-styles" href="#prop-extra-styles" aria-label="链接到 ExtraStyles">#</a>                                                       | `AIMarkdownExtraStylesComponent`    | —                   | `Typography` 内部的附加外层组件                                                                                      |
| `math` <a id="prop-math" href="#prop-math" aria-label="链接到 math">#</a>                                                                                     | `boolean`                           | `true`              | [数学与化学公式](../guides/markdown-features.md?framework=vue#math-and-incomplete-input)，包括流式输出中未完成的公式 |
| `blockMemo` <a id="prop-block-memo" href="#prop-block-memo" aria-label="链接到 blockMemo">#</a>                                                               | `boolean`                           | `true`              | 复用已完成的块。`false` 表示每次更新都转换全部内容，且引用只在当前分段内解析                                         |
| `incrementalParse` <a id="prop-incremental-parse" href="#prop-incremental-parse" aria-label="链接到 incrementalParse">#</a>                                   | `IncrementalParseMode`              | `true`              | 浏览器中的[增量解析](#incremental-parsing)，可选 `true`、`'conservative'` 或 `false`                                 |
| `preserveOrphanReferences` <a id="prop-preserve-orphan-references" href="#prop-preserve-orphan-references" aria-label="链接到 preserveOrphanReferences">#</a> | `boolean`                           | `true`              | 保留没有引用的脚注定义。`AIMarkdownDocuments` 的设置优先                                                             |
| `enginePlugins` <a id="prop-engine-plugins" href="#prop-engine-plugins" aria-label="链接到 enginePlugins">#</a>                                               | `readonly AIMarkdownEnginePlugin[]` | 全部五个            | 选用的内置[插件](../guides/markdown-features.md?framework=vue#selectable-engine-plugins)                             |
| `contentPreprocessors` <a id="prop-content-preprocessors" href="#prop-content-preprocessors" aria-label="链接到 contentPreprocessors">#</a>                   | `AIMDContentPreprocessor[]`         | `[]`                | 同步的[文本转换](../guides/content-preprocessors.md?framework=vue)，在 LaTeX 规范化之后运行                          |
| `sanitizeSchema` <a id="prop-sanitize-schema" href="#prop-sanitize-schema" aria-label="链接到 sanitizeSchema">#</a>                                           | `SanitizeSchema`                    | 内置规则            | 允许的 HTML。用 [`extendSanitizeSchema`](../guides/url-sanitization.md?framework=vue) 生成修改后的副本               |
| `urlTransform` <a id="prop-url-transform" href="#prop-url-transform" aria-label="链接到 urlTransform">#</a>                                                   | `UrlTransform \| null`              | 安全协议            | 清洗之后对每个属性应用的 [URL 规则](../guides/url-sanitization.md?framework=vue)                                     |
| `accessibilityLabels` <a id="prop-accessibility-labels" href="#prop-accessibility-labels" aria-label="链接到 accessibilityLabels">#</a>                       | `AIMarkdownAccessibilityLabels`     | 英文                | 脚注和无文字任务项的[无障碍名称](../guides/interface-text.md?framework=vue#accessible-names)                         |
| `customComponents` <a id="prop-custom-components" href="#prop-custom-components" aria-label="链接到 customComponents">#</a>                                   | `AIMarkdownCustomComponents`        | `{}`                | 标签到 [Vue 组件](#custom-vue-components-and-slots)的映射                                                            |
| `metadata` <a id="prop-metadata" href="#prop-metadata" aria-label="链接到 metadata">#</a>                                                                     | `TMetadata`                         | `undefined`         | 传给自定义组件和插槽的数据，`TMetadata` 默认为 `AIMarkdownMetadata`                                                  |
| `streamingCursor` <a id="prop-streaming-cursor" href="#prop-streaming-cursor" aria-label="链接到 streamingCursor">#</a>                                       | `Component`                         | —                   | 流式输出时显示在末尾的组件，例如 `AIMarkdownStreamingCursor`                                                         |

TypeScript 仅允许给 `urlTransform` 传 `null`。运行时，`content` 或 `documentId` 收到 `null` 会按空字符串处理。

<span id="incremental-parsing"></span>

### 增量解析

`incrementalParse` 决定每次更新时重新解析多少文本，各个值的输出相同：

- **`true`**：即使 `[1]` 等引用还没有定义，也可复用前文。新增或移除定义时，重新解析全文。如果追加内容只改变了 URL 或标题，引擎可以只重新渲染前文中引用该定义的块。
- **`'conservative'`**：只保留到第一个定义尚未完成的引用为止。如果消息先引用、后给出定义，速度会变慢。可用于排查解析问题。
- **`false`**：每次更新都解析全文。

`blockMemo` 为 `false` 时，增量解析也会关闭。切换 `blockMemo` 会重新挂载块内组件，重置其本地状态。替换文本时通常需要完整解析，服务端渲染始终完整解析。

<span id="updates-of-finished-blocks"></span>
<span id="finished-blocks"></span>
<span id="what-updates-finished-blocks"></span>
<span id="哪些变化会更新已完成的块"></span>

### 已完成块的更新

启用 `blockMemo` 时，新增文字只渲染受影响的块。以下情况会重新渲染已完成的块：

- **组件映射**：内容发生变化。内容相同的新对象没有影响，直接修改普通对象不会触发更新。
- **插槽函数**：函数是新的。插槽带有 `v-if`、动态名称或读取 `v-for` 变量时，父组件每次渲染都会创建新函数。只有用到该插槽的块会重新渲染。
- **`urlTransform`**：函数是新的，请保持引用稳定。
- **响应式数据**：插槽或 `urlTransform` 读取的值发生变化。普通变量不会被跟踪。

`streaming` 或 `metadata` 变化时，声明了对应 prop 的映射组件和没有 `props` 选项的函数式组件都会更新。插槽读取了这个值时，整个块会重新渲染。

`3.13.2` 及更早版本中，使用任何插槽或自定义 `urlTransform` 都会在每次更新时转换全部块。

<span id="development-warnings"></span>

### 开发环境警告

开发环境会对以下情况给出警告：

- 每次渲染都重新创建的配置 props
- 未知或重复的 `enginePlugins`
- `documentId` 中的无效 UTF-16 字符
- 平滑分段等待前一分段约十秒，且后者没有进展

<span id="typography-and-extrastyles"></span>
<span id="typography-and-theme"></span>
<span id="typography-and-theme-components"></span>
<span id="排版与主题组件"></span>

### `Typography` 与 `ExtraStyles`

用 `const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope })` 定义主题，再通过 `<AIMarkdown v-bind="theme" :content="text" />` 传入。

- **Props**：`Typography` 按声明接收 `fontSize`、`variant` 和 `colorScheme`。没有 `props` 选项的函数式组件会收到全部三项。`ExtraStyles` 只接收默认插槽。
- **属性**：`class`、`style` 和 `--aimd-font-size-root` 传给 `Typography` 的根元素。有多个根元素或设置了 `inheritAttrs: false` 时，将 `$attrs` 绑定到目标元素。
- **不使用外层元素**：任一组件都可传 `Fragment`。将 `Typography` 设为 `Fragment` 时，把 `class` 和 `style` 设在父元素上。

示例参见[样式](../guides/custom-typography.md?framework=vue)。

<span id="smooth-streaming-and-turn-taking"></span>
<span id="平滑流式与轮流呈现"></span>
<span id="平滑流式与轮流显示"></span>

## `<AIMarkdownSmoothStream>`

以均匀的节奏显示新增文字。挂载时已有的文字立即显示。替换后的内容也会立即显示，仍在排队的分段除外。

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
    @smooth-drained="emit('shown')"
  />
</template>
```

<span id="smooth-stream-props"></span>
<span id="平滑流式-props"></span>

### 平滑输出 props

支持全部[组件 props](#component-props)，另有三个：

| Prop                                                                                                                                | 类型                 | 默认值       | 说明                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ------------ | ------------------------------------------------------------------ |
| `smoothPacing` <a id="prop-smooth-pacing" href="#prop-smooth-pacing" aria-label="链接到 smoothPacing">#</a>                         | `SmoothStreamPacing` | `'balanced'` | `'smooth'`、`'balanced'` 或 `'responsive'`，输出过程中可以更改     |
| `smoothCoordination` <a id="prop-smooth-coordination" href="#prop-smooth-coordination" aria-label="链接到 smoothCoordination">#</a> | `boolean`            | `true`       | 与同一文档的其他平滑分段依次显示                                   |
| `smoothWaiting` <a id="prop-smooth-waiting" href="#prop-smooth-waiting" aria-label="链接到 smoothWaiting">#</a>                     | `boolean`            | `false`      | 为空分段保留队列位置。开始输入、结果为空、出错或停止时设回 `false` |

### `smoothDrained`

内容输出结束且剩余文字全部显示后触发，不带参数。

| 使用位置                                     | 名称              |
| -------------------------------------------- | ----------------- |
| 模板                                         | `@smooth-drained` |
| `h()` 或 JSX                                 | `onSmoothDrained` |
| `useSmoothStream`、`useDocumentSmoothStream` | `onDrained`       |

- 没有剩余文字需要显示时不会触发，因此不能作为判断完成的唯一依据。
- 在最后一次 DOM 更新之前触发，测量尺寸前请调用 `await nextTick()`。
- 恢复输出后，再次显示完毕时会重新触发。

<span id="turn-taking"></span>
<span id="轮流显示"></span>

### 依次显示

在 `AIMarkdownDocuments` 内，以空内容挂载且 `document-id` 相同的分段按注册顺序依次显示。同一次更新中挂载或重新激活的分段按页面顺序入队。新消息需要重新排队时，请换用新的 `key`。

参见[平滑输出](../guides/smooth-streaming.md?framework=vue#reveal-sections-in-order)。

<span id="cursor-behavior"></span>
<span id="光标行为"></span>

## `<AIMarkdownStreamingCursor>`

通过 `:streaming-cursor="AIMarkdownStreamingCursor"` 传入。唯一的 prop 是 `indicator`，该组件接收 `height`、`width` 和 `lastMutationAt`。参见[流式光标](../guides/streaming-cursor.md?framework=vue)。

<span id="multiple-chunks-in-one-document"></span>
<span id="split-rendering"></span>
<span id="单文档多-chunk-协调"></span>

## `<AIMarkdownDocuments>`

为各分段显式指定相同的 `document-id`，并保持 `blockMemo` 开启，即可共享脚注和链接定义。容器不会在页面中增加元素。

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';

const chunks = ['A claim[^source] and [site][url].', '[^source]: Shared citation\n\n[url]: https://example.com'];
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown v-for="(chunk, index) in chunks" :key="index" :content="chunk" document-id="answer-1" />
  </AIMarkdownDocuments>
</template>
```

| Prop                                                                                                                                                                                          | 类型      | 默认值 | 说明                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------ | --------------------------------------------------- |
| `smoothTurnTaking` <a id="documents-smooth-turn-taking" href="#documents-smooth-turn-taking" aria-label="链接到 smoothTurnTaking">#</a>                                                       | `boolean` | `true` | 平滑分段依次显示。`false` 表示各自独立显示          |
| `preserveOrphanReferences` <a id="documents-preserve-orphan-references" href="#documents-preserve-orphan-references" aria-label="链接到AIMarkdownDocuments 的 preserveOrphanReferences">#</a> | `boolean` | `true` | 保留没有引用的脚注定义，优先于各分段自己的同名 prop |

- **顺序**：以挂载时的页面顺序为准。使用 `<Teleport>` 或移动带 `key` 的分段时，为每个分段设置 `documentIndex`。
- **完整的语法**：代码块或表格不能延续到下一个分段。
- **服务端渲染**：跨分段的引用在挂载后才会解析。
- **嵌套**：开发环境会抛出错误，生产环境会记录错误并使用外层容器。

脚注、ID 和缺失的定义参见[分段渲染](../guides/documents-and-references.md?framework=vue)。

<span id="custom-vue-components-and-slots"></span>

## 自定义 Vue 组件与插槽

通过插槽或 `customComponents` 中的组件替换元素，插槽优先。

```vue
<script setup lang="ts">
import type { FunctionalComponent, VNodeChild } from 'vue';
import AIMarkdown from '@ai-markdown/vue';

defineProps<{ content: string }>();
const Children: FunctionalComponent<{ nodes: VNodeChild[] }> = (props) => props.nodes;
Children.props = ['nodes'];
</script>

<template>
  <AIMarkdown :content="content">
    <template #strong="{ children }">
      <strong class="key-term"><Children :nodes="children" /></strong>
    </template>
  </AIMarkdown>
</template>
```

`children` 是渲染后的节点数组，由 `Children` 组件输出。`customComponents` 中的组件遵循以下规则：

- **属性**：组件接收元素清洗后的属性，子内容位于默认插槽。
- **上下文**：`node`、`streaming` 和 `metadata` 只有声明为 props 才会传入。没有 `props` 选项的函数式组件会接收全部三项。
- **其他目标**：可映射为标签，例如 `{ h1: 'h2' }`，或映射为 `Fragment`，仅保留子内容。
- **安全**：Markdown 不会作为模板编译，事件属性始终会被移除。

更多示例参见[自定义组件](../guides/custom-components.md?framework=vue)。

<span id="slots-and-context-types"></span>

### 插槽与上下文类型

| 插槽                                                                                                                                                 | 位置                                        | 接收内容                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------ |
| 元素插槽，例如 `#a` <a id="slot-element" href="#slot-element" aria-label="链接到元素插槽">#</a>                                                      | `AIMarkdown` 或 `AIMarkdownSmoothStream` 内 | `MarkdownElementContext` |
| 映射组件的默认插槽 <a id="slot-mapped-default" href="#slot-mapped-default" aria-label="链接到映射组件的默认插槽">#</a>                               | 自定义组件中的 `<slot />`                   | 无，输出子内容           |
| `Typography` 和 `ExtraStyles` 的默认插槽 <a id="slot-theme-default" href="#slot-theme-default" aria-label="链接到主题组件的默认插槽">#</a>           | 自定义组件中的 `<slot />`                   | 无，输出全部块和光标     |
| `AIMarkdownDocuments` 和各 Provider 的默认插槽 <a id="slot-documents-default" href="#slot-documents-default" aria-label="链接到容器的默认插槽">#</a> | 包在渲染组件外层                            | 无                       |

`MarkdownElementContext` 包含以下字段：

| 字段         | 说明                                    |
| ------------ | --------------------------------------- |
| `node`       | HAST 元素                               |
| `properties` | 清洗后的属性                            |
| `children`   | 渲染后的子内容                          |
| `streaming`  | `streaming` prop                        |
| `metadata`   | `metadata` prop，未传入时为 `undefined` |

<span id="optional-components"></span>
<span id="code-image-table-and-diagram-components"></span>
<span id="代码图片表格与图表组件"></span>

### 可选组件

导入组件并注册到对应的标签。以下示例为表格添加复制和 CSV 下载：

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

- **其他元素**：`MarkdownCodeBlock` 对应 `pre`，`MarkdownImage` 对应 `img`。参见[可选组件](../guides/optional-components.md?framework=vue)。
- **按钮文字**：向工厂函数传入 `labels`，例如 `createMarkdownTable({ labels: { copy: 'Copy table' } })`。全部文字参见[本地化与无障碍](../guides/interface-text.md?framework=vue)。
- **自定义界面**：参见[组件开发工具](../guides/component-toolkit.md)。

<span id="composable-reference"></span>
<span id="组合式函数参考"></span>

## 组合式函数

在 `setup` 中调用，返回的 ref 为只读。

### `useSmoothStream`

```ts
function useSmoothStream(input: MaybeRefOrGetter<UseSmoothStreamOptions>): UseSmoothStreamResult;
```

传入 [getter](../guides/smooth-streaming.md?framework=vue#complete-example)、ref 或响应式对象来跟踪更新。在 `setup` 中把 `props.content` 复制到普通对象里，只能读到初始值。

| 选项              | 类型                 | 说明                                          |
| ----------------- | -------------------- | --------------------------------------------- |
| `content`         | `string`             | 必填，目前收到的全文                          |
| `streaming`       | `boolean`            | 内容是否仍在输出，默认 `false`                |
| `pacing`          | `SmoothStreamPacing` | 默认 `'balanced'`                             |
| `onDrained`       | `() => void`         | 规则与 [`smoothDrained`](#smoothdrained) 相同 |
| `now`、`schedule` | 函数                 | 替换时钟和帧调度，例如用于测试                |

| 返回值                            | 说明                                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------- |
| `content: ComputedRef<string>`    | 当前显示的文字                                                                            |
| `streaming: ComputedRef<boolean>` | 输入仍在继续或文字尚未显示完时为 `true`                                                   |
| `flush(): void`                   | 立即显示已确认的文字。输入未结束时可能保留最后一个字符。挂载前或被 `KeepAlive` 停用时无效 |

### `useDocumentSmoothStream`

```ts
function useDocumentSmoothStream(source: MaybeRefOrGetter<UseDocumentSmoothStreamOptions>): UseSmoothStreamResult;
```

在文档内依次显示。返回值相同，另有两个选项：

| 选项         | 类型      | 说明                                             |
| ------------ | --------- | ------------------------------------------------ |
| `documentId` | `string`  | 依次显示时必填，外层还需要 `AIMarkdownDocuments` |
| `waiting`    | `boolean` | 等待输入时保留队列位置，默认 `false`             |

排队时 `content` 为空，`streaming` 为 `false`，`flush()` 无效。排队期间替换为非空内容，轮到该分段并显示完毕后，仍可能触发 `onDrained`。

<span id="context-composables"></span>

### `useAIMarkdown`

```ts
function useAIMarkdown<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(): AIMarkdownAggregate<TMetadata>;
```

返回 `{ document, metadata, state, theme, behaviors }`，即以下五个函数的结果。这六个函数只能在 `AIMarkdown` 内部渲染的组件中使用。

`state`、`theme` 和 `behaviors` 是响应式对象。请使用 `toRef(state, 'streaming')`，不要解构。

### `useAIMarkdownState`

返回 `streaming` 和 `AIMarkdownStateProvider` 的分组。在 `AIMarkdownSmoothStream` 中，`streaming` 跟随[平滑输出](#usedocumentsmoothstream)的状态，排队时为 `false`。

### `useAIMarkdownTheme`

返回 `fontSize`、`variant` 和 `colorScheme`。数字字号以像素形式返回，例如 `16px`。

### `useAIMarkdownMetadata`

```ts
function useAIMarkdownMetadata<TMetadata extends AIMarkdownMetadata = AIMarkdownMetadata>(): ComputedRef<
  TMetadata | undefined
>;
```

返回 `metadata` prop。运行时不会检查类型参数。

### `useAIMarkdownBehaviors`

返回补全默认值后的组件配置 `math`、`blockMemo`、`incrementalParse`、`preserveOrphanReferences`，以及 `AIMarkdownBehaviorsProvider` 的分组。实际渲染时，脚注保留策略以文档容器为准，SSR 或关闭 `blockMemo` 时始终完整解析。

### `useAIMarkdownDocument`

返回四个计算属性：`documentId`、`documentIdExplicit`、`clobberPrefix`（锚点 ID 的前缀）和 `scope`（同一文档的分段共享同一对象）。

### `useDocumentRegistry`

```ts
function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit?: MaybeRefOrGetter<boolean | undefined>
): ComputedRef<Registry | null>;
```

读取[共享引用](../guides/api/document-registry.md?framework=vue)时，已知显式 ID 可直接传入。第二个参数默认是 `true`。在 `AIMarkdown` 内部传入下面两个 ref，才能识别自动生成的 ID。

用 `watch` 跟踪注册表切换，再订阅当前注册表中的定义更新。

```ts
import { onMounted, shallowRef, watch } from 'vue';
import { useAIMarkdownDocument, useDocumentRegistry } from '@ai-markdown/vue';

export function useSourceUrl(label: string) {
  const { documentId, documentIdExplicit } = useAIMarkdownDocument();
  const registry = useDocumentRegistry(documentId, documentIdExplicit);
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

没有文档容器、ID 为空或 `documentIdExplicit` 为 `false` 时，返回的 ref 值为 `null`。SSR 时注册表可能存在，但没有分段数据。URL 未经处理，渲染前请应用自己的 [URL 规则](../guides/url-sanitization.md?framework=vue)。

### `useStableValue`

```ts
function useStableValue<T>(value: MaybeRef<T>): ComputedRef<T>;
```

内容相同时返回之前的值。需要计算时传入计算属性，而不是 getter。

### `useStableRecord`

```ts
function useStableRecord<T extends object>(
  record: MaybeRefOrGetter<T>,
  table: AIMarkdownStabilityTable<T>
): ComputedRef<T>;
```

为每个键应用一种 `AIMarkdownStabilityPolicy`：`DEEP_EQUAL` 保留相同的值，`WARN_ONLY` 在开发环境报告引用变化，`PASS_THROUGH` 直接传递。

<span id="providers"></span>
<span id="application-state-and-shared-configuration"></span>
<span id="应用状态与共享配置"></span>

## Provider

`AIMarkdownStateProvider` 向内部组件传递应用状态，`AIMarkdownBehaviorsProvider` 传递组件选项：

```vue
<script setup lang="ts">
import { reactive } from 'vue';
import { AIMarkdown, AIMarkdownBehaviorsProvider, AIMarkdownStateProvider } from '@ai-markdown/vue';
import { MarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

defineProps<{ content: string }>();
const state = { chat: reactive({ aborted: false }) };
const behaviors = { codeBlock: reactive({ defaultExpanded: false }) };
const components = { pre: MarkdownCodeBlock };
</script>

<template>
  <AIMarkdownStateProvider :value="state">
    <AIMarkdownBehaviorsProvider :value="behaviors">
      <AIMarkdown :content="content" :custom-components="components" />
    </AIMarkdownBehaviorsProvider>
  </AIMarkdownStateProvider>
</template>
```

- 内层分组会整体替换外层的同名分组。读取 `state.chat` 等分组的字段前，先将 `object | undefined` 缩小到实际类型。
- `createMarkdownCodeBlock` 中设置的选项优先于 `codeBlock` 分组。
- 状态分组的保留名称是 `streaming`，行为分组的保留名称是 `math`、`blockMemo`、`incrementalParse` 和 `preserveOrphanReferences`。

<span id="functions-constants-and-types"></span>
<span id="api-and-distribution"></span>
<span id="api-与分发产物"></span>

## 函数、常量与类型

- **Props 分组**：`defineTheme`、`defineBehaviors` 和 `definePipeline` 返回带类型的冻结对象，用于 `v-bind`。参见[配置](../guides/configuration.md?framework=vue)。
- **文本与安全**：`createRemendPreprocessor`、`extendSanitizeSchema`、`defaultUrlTransform`。
- **显示节奏**：`createSmoothStreamController`、`SMOOTH_STREAM_PACING_PRESETS`。
- **其他**：`DefaultTypography`、`AIMarkdownStabilityPolicy`、`CURSOR_ENTRY_ATTRIBUTE`。

| 用途           | 类型                                                                                                                                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Props          | `AIMarkdownProps`、`AIMarkdownSmoothStreamProps`、`AIMarkdownDocumentsProps`、`AIMarkdownMetadata`、`AIMarkdownCustomComponents`、`AIMarkdownAccessibilityLabels`、`IncrementalParseMode`                                              |
| 元素插槽       | `MarkdownElementContext`、`MarkdownElementSlot`                                                                                                                                                                                        |
| 样式           | `AIMarkdownTypographyProps`、`AIMarkdownTypographyComponent`、`AIMarkdownExtraStylesProps`、`AIMarkdownExtraStylesComponent`、`AIMarkdownVariant`、`AIMarkdownColorScheme`                                                             |
| 解析与安全     | `AIMDContentPreprocessor`、`RemendPreprocessorOptions`、`AIMarkdownEnginePlugin`、`AIMarkdownEnginePluginName`、`SanitizeSchema`、`UrlTransform`                                                                                       |
| `define*` 函数 | `AIMarkdownThemeProps`、`AIMarkdownBehaviorProps`、`AIMarkdownPipelineProps`                                                                                                                                                           |
| 组合式函数     | `AIMarkdownAggregate`、`AIMarkdownDocumentInfo`、`AIMarkdownThemeInfo`、`AIMarkdownStateCore`、`AIMarkdownBehaviorsCore`、`AIMarkdownStateGroups`、`AIMarkdownBehaviorGroups`、`AIMarkdownExtensionGroups`、`AIMarkdownStabilityTable` |
| 流式光标       | `AIMarkdownStreamingCursorProps`、`AIMarkdownStreamingIndicatorProps`、`AIMarkdownStreamingIndicatorComponent`、`CursorEntry`                                                                                                          |
| 平滑输出       | `SmoothStreamPacing`、`SmoothStreamPacingParams`、`SmoothStreamOptions`、`SmoothStreamController`、`UseSmoothStreamOptions`、`UseSmoothStreamResult`、`UseDocumentSmoothStreamOptions`                                                 |
| 共享引用       | `Registry`、`ChunkData`、`FootnoteDef`、`LinkDef`、`RefRecord`、`RefKind`                                                                                                                                                              |

全部签名参见[类型声明](../../../../tooling/api-reports/vue.api.txt)。

<span id="compatibility"></span>
<span id="verification-and-scope"></span>
<span id="interactive-examples"></span>
<span id="browser-stress-verification"></span>
<span id="验证与范围"></span>
<span id="交互式示例"></span>
<span id="浏览器压力验证"></span>

## 兼容性

| 项目           | 要求                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------- |
| Vue            | `^3.5.13`。`3.13.2` 及更早的包接受更早的 3.5 版本，但卸载 `AIMarkdownSmoothStream` 时可能抛出错误       |
| KaTeX          | `^0.16.0 \|\| ^0.17.0 \|\| ^0.18.2 \|\| ^0.19.0`，必需                                                  |
| Mermaid        | `^12.4.1`，可选                                                                                         |
| Node           | `>=22.12.0`                                                                                             |
| 浏览器 API     | `ResizeObserver`、`MutationObserver`、`requestAnimationFrame` 和 `crypto.getRandomValues`。不要求 HTTPS |
| 已测试的浏览器 | Chromium、Firefox 和 WebKit                                                                             |
| 产物格式       | ESM 和 CommonJS，附带 TypeScript 类型                                                                   |

- **缓存与异步加载**：参见 [`<KeepAlive>`](../guides/vue-ssr.md#keepalive) 和 [`<Suspense>`](../guides/vue-ssr.md#suspense)。
- **不包含**：Mantine 集成仅支持 React，自动化测试不包括 Nuxt。用法见 [Nuxt](../guides/vue-ssr.md#nuxt)。
- **测试**：参见[验证与实测](../guides/verification.md)和[开发命令](../guides/development-commands.md)。

其他包参见[包概览](../guides/getting-started.md)。
