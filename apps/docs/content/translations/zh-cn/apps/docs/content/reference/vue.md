# @ai-markdown/vue

用于渲染流式 Markdown 的 Vue 组件、组合式函数和类型。

- **流式输出**：复用已完成的块，只解析新增的末尾。
- **内置支持**：GFM、公式、Emoji、换行和清洗后的 HTML。
- **插槽或组件**：在模板中或通过组件替换任意元素。
- **服务端渲染**：支持 SSR、水合、`<KeepAlive>` 和 `<Suspense>`。

<span id="installation"></span>
<span id="requirements-and-dependencies"></span>
<span id="环境要求与依赖"></span>

## 安装

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

- `core` 和 `engine` 会自动安装为相同版本。
- `@ai-markdown/styles` 是可选的，版本需与本包一致。
- 使用绘制 Mermaid 图表的入口时，另需安装 `mermaid@^12.4.1`。
- `3.10.0` 的插件导入路径和主题 props 不同，参见 [Vue 迁移](../guides/framework-transition.md#vue-adapter-migration)。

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

- `content` 传入到目前为止的全文，而不是最新的一段。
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

包内其他路径属于内部实现。`components`、`components/code` 和 `components/code/plain` 还导出 `CodeLanguageFormat`、`resolveCodeHighlightLanguage` 和 `createPierreHighlightAdapter`。

<span id="component-props"></span>

## 组件 props

默认导出 `AIMarkdown` 的 props。在模板中使用短横线写法，例如 `:document-id`。

| Prop                                                                                                                                                          | 默认值              | 说明                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content` <a id="prop-content" href="#prop-content" aria-label="链接到 content">#</a>                                                                         | 必填                | 到目前为止的完整 Markdown。`null` 不渲染内容                                                                                                                      |
| `streaming` <a id="prop-streaming" href="#prop-streaming" aria-label="链接到 streaming">#</a>                                                                 | `false`             | 内容是否仍在输出。控制光标显示，并传给自定义组件和插槽                                                                                                            |
| `documentId` <a id="prop-document-id" href="#prop-document-id" aria-label="链接到 documentId">#</a>                                                           | `useId()`           | [分段渲染](#multiple-chunks-in-one-document)的共享 ID。省略、`null` 或空字符串时自动生成                                                                          |
| `documentIndex` <a id="prop-document-index" href="#prop-document-index" aria-label="链接到 documentIndex">#</a>                                               | 页面顺序            | 在相同 `documentId` 的分段中的次序                                                                                                                                |
| `fontSize` <a id="prop-font-size" href="#prop-font-size" aria-label="链接到 fontSize">#</a>                                                                   | `0.9375rem`         | CSS 长度，或以像素为单位的数字                                                                                                                                    |
| `variant` <a id="prop-variant" href="#prop-variant" aria-label="链接到 variant">#</a>                                                                         | `'default'`         | 排版变体名称                                                                                                                                                      |
| `colorScheme` <a id="prop-color-scheme" href="#prop-color-scheme" aria-label="链接到 colorScheme">#</a>                                                       | `'light'`           | 配色方案，样式表内置 `light` 和 `dark`                                                                                                                            |
| `Typography` <a id="prop-typography" href="#prop-typography" aria-label="链接到 Typography">#</a>                                                             | `DefaultTypography` | 内容的外层组件，接收其声明的主题 props                                                                                                                            |
| `ExtraStyles` <a id="prop-extra-styles" href="#prop-extra-styles" aria-label="链接到 ExtraStyles">#</a>                                                       | —                   | `Typography` 内部的附加外层组件                                                                                                                                   |
| `math` <a id="prop-math" href="#prop-math" aria-label="链接到 math">#</a>                                                                                     | `true`              | [数学与化学公式](../guides/markdown-features.md#math-and-incomplete-input)，包括流式输出中未完成的公式                                                            |
| `blockMemo` <a id="prop-block-memo" href="#prop-block-memo" aria-label="链接到 blockMemo">#</a>                                                               | `true`              | 复用已完成的块。`false` 表示每次更新都转换全部内容，且引用只在当前分段内解析                                                                                      |
| `incrementalParse` <a id="prop-incremental-parse" href="#prop-incremental-parse" aria-label="链接到 incrementalParse">#</a>                                   | `true`              | 在浏览器中只解析新增的末尾。[`'conservative'`](../guides/api/react-props.md#incrementalparse) 不使用乐观策略，`false` 表示解析全文。`blockMemo` 为 `false` 时忽略 |
| `preserveOrphanReferences` <a id="prop-preserve-orphan-references" href="#prop-preserve-orphan-references" aria-label="链接到 preserveOrphanReferences">#</a> | `true`              | 保留没有引用的脚注定义。`AIMarkdownDocuments` 的设置优先                                                                                                          |
| `enginePlugins` <a id="prop-engine-plugins" href="#prop-engine-plugins" aria-label="链接到 enginePlugins">#</a>                                               | 全部五个            | 选用的内置[插件](../guides/markdown-features.md#selectable-engine-plugins)                                                                                        |
| `contentPreprocessors` <a id="prop-content-preprocessors" href="#prop-content-preprocessors" aria-label="链接到 contentPreprocessors">#</a>                   | `[]`                | 同步的[文本转换](../guides/content-preprocessors.md)，在 LaTeX 规范化之后运行                                                                                     |
| `sanitizeSchema` <a id="prop-sanitize-schema" href="#prop-sanitize-schema" aria-label="链接到 sanitizeSchema">#</a>                                           | 内置规则            | 允许的 HTML。用 [`extendSanitizeSchema`](../guides/url-sanitization.md) 生成修改后的副本                                                                          |
| `urlTransform` <a id="prop-url-transform" href="#prop-url-transform" aria-label="链接到 urlTransform">#</a>                                                   | 安全协议            | 清洗之后对每个属性应用的 [URL 规则](../guides/url-sanitization.md)                                                                                                |
| `accessibilityLabels` <a id="prop-accessibility-labels" href="#prop-accessibility-labels" aria-label="链接到 accessibilityLabels">#</a>                       | 英文                | 脚注和无文字任务项的[无障碍名称](../guides/interface-text.md#accessible-names)                                                                                    |
| `customComponents` <a id="prop-custom-components" href="#prop-custom-components" aria-label="链接到 customComponents">#</a>                                   | `{}`                | 标签到 [Vue 组件](#custom-vue-components-and-slots)的映射                                                                                                         |
| `metadata` <a id="prop-metadata" href="#prop-metadata" aria-label="链接到 metadata">#</a>                                                                     | `undefined`         | 传给自定义组件和插槽的数据                                                                                                                                        |
| `streamingCursor` <a id="prop-streaming-cursor" href="#prop-streaming-cursor" aria-label="链接到 streamingCursor">#</a>                                       | —                   | 流式输出时显示在末尾的组件，例如 `AIMarkdownStreamingCursor`                                                                                                      |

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

`streaming` 和 `metadata` 变化时，只渲染读取它们的组件和插槽。`3.13.2` 及更早版本中，使用任何插槽或自定义 `urlTransform` 都会在每次更新时转换全部块。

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

通过 `v-bind` 传入对象，例如 `const theme = defineTheme({ Typography: ArticleShell })` 配合 `<AIMarkdown v-bind="theme" :content="text" />`。

- **Props**：组件声明后可接收 `fontSize`、`variant` 和 `colorScheme`。
- **属性**：`class`、`style` 和 `--aimd-font-size-root` 传给根元素。有多个根元素时，将 `$attrs` 绑定到其中一个。
- **不使用外层元素**：传入 `Fragment`，此时 `class` 和 `style` 没有可应用的元素。

示例参见[样式](../guides/custom-typography.md)。

<span id="smooth-streaming-and-turn-taking"></span>
<span id="平滑流式与轮流呈现"></span>
<span id="平滑流式与轮流显示"></span>

## `<AIMarkdownSmoothStream>`

以均匀的节奏显示文字。挂载时已有的文字立即显示，被替换的内容不会播放动画。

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

| Prop                                                                                                                                | 默认值       | 说明                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------- |
| `smoothPacing` <a id="prop-smooth-pacing" href="#prop-smooth-pacing" aria-label="链接到 smoothPacing">#</a>                         | `'balanced'` | `'smooth'`、`'balanced'` 或 `'responsive'`，输出过程中可以更改 |
| `smoothCoordination` <a id="prop-smooth-coordination" href="#prop-smooth-coordination" aria-label="链接到 smoothCoordination">#</a> | `true`       | 与同一文档的其他平滑分段依次显示                               |
| `smoothWaiting` <a id="prop-smooth-waiting" href="#prop-smooth-waiting" aria-label="链接到 smoothWaiting">#</a>                     | `false`      | 为空分段保留次序。开始输入或确认结果为空时设回 `false`         |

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

在 `AIMarkdownDocuments` 内，`document-id` 相同的平滑分段依次显示，等待中的分段渲染为空。参见[平滑输出](../guides/smooth-streaming.md)。

<span id="cursor-behavior"></span>
<span id="光标行为"></span>

## `<AIMarkdownStreamingCursor>`

通过 `:streaming-cursor="AIMarkdownStreamingCursor"` 传入。唯一的 prop 是 `indicator`，该组件接收 `height`、`width` 和 `lastMutationAt`。参见[流式光标](../guides/streaming-cursor.md)。

<span id="multiple-chunks-in-one-document"></span>
<span id="split-rendering"></span>
<span id="单文档多-chunk-协调"></span>

## `<AIMarkdownDocuments>`

让 `document-id` 相同的分段共享脚注和链接定义，不会在页面中增加元素。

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

| Prop                                                                                                                                                                                          | 默认值 | 说明                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------- |
| `smoothTurnTaking` <a id="documents-smooth-turn-taking" href="#documents-smooth-turn-taking" aria-label="链接到 smoothTurnTaking">#</a>                                                       | `true` | 平滑分段依次显示。`false` 表示各自独立显示          |
| `preserveOrphanReferences` <a id="documents-preserve-orphan-references" href="#documents-preserve-orphan-references" aria-label="链接到AIMarkdownDocuments 的 preserveOrphanReferences">#</a> | `true` | 保留没有引用的脚注定义，优先于各分段自己的同名 prop |

- **顺序**：以挂载时的页面顺序为准。使用 `<Teleport>` 或移动带 `key` 的分段时，为每个分段设置 `documentIndex`。
- **完整的语法**：代码块或表格不能延续到下一个分段。
- **服务端渲染**：跨分段的引用在挂载后才会解析。
- **嵌套**：开发环境会抛出错误，生产环境会记录错误并使用外层容器。

脚注、ID 和缺失的定义参见[分段渲染](../guides/documents-and-references.md)。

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

`MarkdownCodeBlock` 对应 `pre`，`MarkdownImage` 对应 `img`。参见[可选组件](../guides/optional-components.md)和[组件工具包](../guides/component-toolkit.md)。

<span id="composable-reference"></span>
<span id="组合式函数参考"></span>

## 组合式函数

在 `setup` 中调用，返回的 ref 为只读。

### `useSmoothStream`

```ts
function useSmoothStream(input: MaybeRefOrGetter<UseSmoothStreamOptions>): UseSmoothStreamResult;
```

控制一段文字的显示节奏。请传入 [getter](../guides/smooth-streaming.md#build-a-custom-wrapper-with-a-live-getter) 或响应式对象，以便接收更新。

| 选项              | 类型                 | 说明                                          |
| ----------------- | -------------------- | --------------------------------------------- |
| `content`         | `string`             | 必填，到目前为止的全文                        |
| `streaming`       | `boolean`            | 内容是否仍在输出，默认 `false`                |
| `pacing`          | `SmoothStreamPacing` | 默认 `'balanced'`                             |
| `onDrained`       | `() => void`         | 规则与 [`smoothDrained`](#smoothdrained) 相同 |
| `now`、`schedule` | 函数                 | 替换时钟和帧调度，例如用于测试                |

| 返回值                            | 说明                                                            |
| --------------------------------- | --------------------------------------------------------------- |
| `content: ComputedRef<string>`    | 当前显示的文字                                                  |
| `streaming: ComputedRef<boolean>` | 显示完全部文字之前为 `true`，等待次序时为 `false`               |
| `flush(): void`                   | 立即显示已有文字。挂载前、等待次序时或被 `KeepAlive` 停用时无效 |

### `useDocumentSmoothStream`

```ts
function useDocumentSmoothStream(source: MaybeRefOrGetter<UseDocumentSmoothStreamOptions>): UseSmoothStreamResult;
```

在文档内依次显示。返回值相同，另有两个选项：

| 选项         | 类型      | 说明                                             |
| ------------ | --------- | ------------------------------------------------ |
| `documentId` | `string`  | 依次显示时必填，外层还需要 `AIMarkdownDocuments` |
| `waiting`    | `boolean` | 等待输入时保留次序，默认 `false`                 |

<span id="context-composables"></span>

### `useAIMarkdown`

```ts
function useAIMarkdown<TMetadata>(): AIMarkdownAggregate<TMetadata>;
```

返回 `{ document, metadata, state, theme, behaviors }`，即以下五个函数的结果。这六个函数只能在 `AIMarkdown` 内部渲染的组件中使用。

`state`、`theme` 和 `behaviors` 是响应式对象。请使用 `toRef(state, 'streaming')`，不要解构。

### `useAIMarkdownState`

返回 `streaming` 和 `AIMarkdownStateProvider` 的分组。在 `AIMarkdownSmoothStream` 中，文字全部显示之前 `streaming` 保持为 `true`。

### `useAIMarkdownTheme`

返回 `fontSize`、`variant` 和 `colorScheme`。数字字号以像素形式返回，例如 `16px`。

### `useAIMarkdownMetadata`

```ts
function useAIMarkdownMetadata<TMetadata>(): ComputedRef<TMetadata | undefined>;
```

返回 `metadata` prop。运行时不会检查类型参数。

### `useAIMarkdownBehaviors`

返回 `math`、`blockMemo`、`incrementalParse`、`preserveOrphanReferences` 和 `AIMarkdownBehaviorsProvider` 的分组。

### `useAIMarkdownDocument`

返回四个计算属性：`documentId`、`documentIdExplicit`、`clobberPrefix`（锚点 ID 的前缀）和 `scope`（同一文档的分段共享同一对象）。

### `useDocumentRegistry`

```ts
function useDocumentRegistry(
  documentId: MaybeRefOrGetter<string | undefined>,
  documentIdExplicit?: MaybeRefOrGetter<boolean | undefined>
): ComputedRef<Registry | null>;
```

读取文档的[共享引用](../guides/api/document-registry.md)。没有外层容器、ID 为空或自动生成时返回 `null`。需要订阅才能跟随变化：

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

SSR 时没有值。URL 未经处理，渲染前请应用自己的 [URL 规则](../guides/url-sanitization.md)。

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
import { MarkdownCodeBlock } from '@ai-markdown/vue/components';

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

- 内层分组会整体替换外层的同名分组。
- `createMarkdownCodeBlock` 中设置的选项优先于 `codeBlock` 分组。
- `streaming`、`math`、`blockMemo`、`incrementalParse` 和 `preserveOrphanReferences` 是保留名称。

<span id="functions-constants-and-types"></span>
<span id="api-and-distribution"></span>
<span id="api-与分发产物"></span>

## 函数、常量与类型

- **Props 分组**：`defineTheme`、`defineBehaviors` 和 `definePipeline` 返回带类型的冻结对象，用于 `v-bind`。参见[配置](../guides/configuration.md)。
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
- **不包含**：Mantine 集成仅支持 React，Nuxt 未经测试。
- **测试**：参见[验证与实测](../guides/verification.md)和[开发命令](../guides/development-commands.md)。

其他包参见[包概览](../guides/getting-started.md)。
