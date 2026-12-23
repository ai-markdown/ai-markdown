# Vue 参考

基于框架无关的 `@ai-markdown/core` 与 `@ai-markdown/engine` 构建的 Vue 3 Markdown 渲染适配器。适配器渲染 Vue VNode，支持服务端渲染（SSR）与水合、共享主题令牌、可替换的排版组件、作用域文档引用、组件与插槽定制、平滑流式输出以及经过布局测量的流式光标。

Vue 与 React 适配器同步发布，共享引擎、核心包和样式包。

**先确认适配器版本。** 本页使用 `3.11.0` 引入的 Vue API。用 `pnpm list @ai-markdown/vue` 查看项目安装的版本。若仍在使用 `3.10.0`，请继续从 `@ai-markdown/vue` 导入插件，升级前先阅读 [Vue 适配器迁移](../guides/framework-transition.md#vue-adapter-migration)。

<span id="requirements-and-dependencies"></span>

## 环境要求与依赖

- Vue **3.5.13 或更高版本的 Vue 3**（`^3.5.13`）。适配器依赖 `useId()` 生成能够在服务端渲染与客户端水合之间保持一致的应用局部 ID。较早的 Vue 3 次版本不提供该 API。
- 服务端与构建环境要求 Node `>=22.12.0`；实际测试所用的 Node 版本以验证记录为准。
- 支持现代浏览器，需具备 `ResizeObserver`、`MutationObserver`、`requestAnimationFrame` 与 Web Crypto 的 `getRandomValues`。不强制要求安全上下文（Secure Context）：适配器不依赖 `crypto.randomUUID`，因此普通 `http://` 域名亦可正常渲染。如果环境完全缺乏 Web Crypto，跨 chunk 占位凭据将降级为普通非保密唯一值，且开发构建中每个挂载的 chunk 会输出一条 `console.error`。浏览器验收测试覆盖了 Chromium、Firefox 与 WebKit；这并不表示每个浏览器及其每个版本都经过了验证。
- `@ai-markdown/core` 与 `@ai-markdown/engine` 是常规依赖项，精确锁定为同一统一版本号，应用无需单独安装。Vue 本身作为对等依赖，在 ESM 与 CJS 产物中均作为外部依赖处理。
- KaTeX 是必需的对等依赖（`^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`）。请在应用中直接安装 `katex`，仅在展示数学公式时引入它的样式表。
- Mermaid 是可选对等依赖（`^12.4.1`）。注册默认的富代码块时请安装它，该代码块会渲染 Mermaid 图表。

以下命令安装 npm 上标为 `latest` 的版本。

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

从 `@ai-markdown/vue` 导入组件和组合式函数，从 `@ai-markdown/vue/plugins` 导入插件。有关包结构与 React、Vue 的 API 差异，请参阅[入门指南](../guides/getting-started.md)。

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

| prop                       | 默认值               | 契约与说明                                                                                                                                                                                       |
| -------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `content`                  | 必填                 | 当前累积的完整字符串。运行时传入 `null` 会渲染为空。                                                                                                                                             |
| `documentId`               | Vue `useId()`        | 只有非空字符串才能标识共享文档。省略、传入 `null` 或空字符串时，使用自动生成的 ID，分块独立渲染。                                                                                                |
| `documentIndex`            | 注册时的 DOM 顺序    | 显式指定分块顺序，用于跨分块引用和脚注。                                                                                                                                                         |
| `fontSize`                 | `0.9375rem`          | CSS 长度或像素数值。空字符串和 null 使用默认值。                                                                                                                                                 |
| `variant`                  | `default`            | 可自定义的排版变体名称                                                                                                                                                                           |
| `colorScheme`              | `light`              | 可自定义的配色名称，样式表内置 light 与 dark                                                                                                                                                     |
| `Typography`               | `DefaultTypography`  | 接收其声明的主题 prop 与默认插槽的容器组件                                                                                                                                                       |
| `ExtraStyles`              | —                    | 在排版容器内部包裹默认插槽的组件                                                                                                                                                                 |
| `streaming`                | `false`              | 传递给自定义组件与元素插槽，控制光标显示                                                                                                                                                         |
| `math`                     | `true`               | 开启数学和化学公式渲染，`streaming` 为真时支持[渐进排版](../guides/markdown-features.md#math-and-incomplete-input)。                                                                             |
| `blockMemo`                | `true`               | 复用已完成的块。设为 `false` 时每帧全量解析并转换整个分块，引用与脚注均在当前分块内解析。                                                                                                        |
| `incrementalParse`         | `true`               | 当 `blockMemo` 为 `false` 时忽略此项。在浏览器端启用前缀冻结的增量解析，服务端渲染使用完整流水线。`'conservative'` 不使用乐观策略（见 React 的 `incrementalParse` prop）；`false` 则每帧全量解析 |
| `preserveOrphanReferences` | `true`（独立渲染时） | 保留未被引用的脚注定义；在 `AIMarkdownDocuments` 内，容器的策略优先于该 prop，见[下文](#multiple-chunks-in-one-document)                                                                         |
| `enginePlugins`            | 全部内置 5 个插件    | 封闭目录选择；可选择启用哪些插件，规范执行顺序固定不变                                                                                                                                           |
| `contentPreprocessors`     | `[]`                 | 在内置 LaTeX 预处理之后同步运行的字符串预处理函数数组                                                                                                                                            |
| `sanitizeSchema`           | 库内置 schema        | 视为不可变对象；若需扩展请使用 `extendSanitizeSchema`                                                                                                                                            |
| `accessibilityLabels`      | 英文                 | 自定义脚注与无文字任务框的[无障碍名称](../guides/documents-and-references.md#accessible-names)。                                                                                                 |
| `urlTransform`             | 安全默认策略         | 清洗流程之后针对具体属性的最终 URL 策略                                                                                                                                                          |
| `customComponents`         | `{}`                 | HTML 标签到 Vue 组件的映射表                                                                                                                                                                     |
| `metadata`                 | `undefined`          | 应用提供的 `AIMarkdownMetadata` 对象，传给自定义组件和作用域插槽。                                                                                                                               |
| `streamingCursor`          | —                    | 流式渲染时挂载的组件。可传入 `AIMarkdownStreamingCursor` 或已绑定定位容器的自定义指示器。                                                                                                        |

用 `const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope })` 组合主题，再通过 `<AIMarkdown v-bind="theme" :content="text" />` 传入。若使用 DOM 模板，请显式注册 `ai-markdown`，沿用对象绑定并写出结束标签。有关组件键、导入和组合式函数的调整，见[迁移指南](../guides/framework-transition.md#vue-adapter-migration)。`         | 传递给组件与作用域插槽的`AIMarkdownMetadata`对象 |

普通 `customComponents` 映射与 React 一样按内容比较：传入内容相同的新对象时，已完成的块和组件实例都会保留。要更换映射，请传入新对象或使用响应式对象；就地修改普通对象不会触发更新。只要插槽和 `urlTransform` 没有更换，已完成的块就不会再次调用它们。模板插槽如果带有 `v-if`、使用动态名称或读取 `v-for` 变量，父组件每次渲染时 Vue 都会传入新的插槽。如果渲染器放在另一个组件里，而该组件用渲染函数或 JSX 调用自己的插槽，没有使用 `<slot />`，那么渲染器的所有模板插槽也会这样；`h()` 中的内联函数同理。这时，用到该插槽的块会重新渲染。每个块在转换时会追踪它们读取的响应式数据，数据变化后只更新用到它的块。普通变量无法追踪，请改用 `ref`，或传入新的函数。`streaming` 与 `metadata` 变化时，只重新渲染声明了它们的组件，并更新读取它们的插槽。切换 `blockMemo` 会重新挂载块内的组件。流式输出期间，开启块缓存时，定义结尾会产生隐藏标记，即使未配置光标也如此；关闭时光标使用正文末尾。

开发环境会在以下情况给出警告：反复创建相同配置或更换组件和回调引用、传入未封装或重复的 `enginePlugins` 条目、`documentId` 含未配对的 UTF-16 代理码元，或排在前面的分块约十秒都没有显示进展。请复用配置和组件引用，每个导出的插件只传一次，检查 ID 的来源，并在生成结束时将 `streaming` 设为 `false`。

默认的 `DefaultTypography` 渲染 `div.aimd-typography-root`。自定义排版组件只有把 `fontSize`、`variant`、`colorScheme` 声明为 prop，才会收到它们；没有 `props` 选项的函数式组件会收到全部三项。使用 `defineAsyncComponent` 时，加载完成的组件首次渲染即可收到已声明的主题属性，服务端渲染也遵循这一规则。行内 `--aimd-font-size-root`、`class` 和 `style` 自动透传到单根排版组件。多根组件或设置 `inheritAttrs: false` 的组件可将 `$attrs` 绑定到指定元素。将渲染块和光标保留在同一个默认插槽中，光标自带定位容器。

在后代组件的 setup 中调用 `useAIMarkdownTheme()` 和 `useAIMarkdownState()`，即可从返回的只读对象读取 `theme.fontSize`、`theme.variant`、`theme.colorScheme` 和 `state.streaming`。`useAIMarkdownMetadata<T>()` 返回当前 metadata prop 的只读计算属性 ref，未传入时值为 `undefined`。脚本中使用 `metadata.value`。这三个组合式函数在 `AIMarkdown` 实例外调用时都会抛出异常。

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
    { content: '**Hello**' },
    {
      strong: ({ children, metadata }: MarkdownElementContext) =>
        h('strong', { title: String(metadata ?? '') }, children),
    }
  );
```

元素插槽的优先级高于匹配的 `customComponents` 映射项。Markdown 文本不会被当作 Vue 模板进行二次解析。即使配置了宽松的清洗策略，适配器依然会剔除事件属性和 DOM 插入属性。自定义组件和插槽作为受信任的应用层代码，需自行保障输出内容的安全性。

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

每个 chunk 应当是结构完整的逻辑 Markdown 片段。被网络 chunk 从中间切断的代码围栏、表格行或其他语法结构，不会被注册表自动拼合。除非业务场景确实需要独立挂载各个区域，否则请优先传入单个累积的 `content`。

默认按分块注册时已连接的 DOM 节点顺序排列。即使虚拟列表中的行先后乱序挂载，重新挂载的行也会回到页面上的对应位置。如果各分块所在的根节点无法比较先后、只按 key 移动章节而不重新挂载、注册时排版节点尚不存在，或通过 `<Teleport>` 把内容显示在别处，请给每个分块设置 `documentIndex`。

引用可以先于其定义出现。共享注册表负责提供规范的链接/图片目标、全局统一的脚注编号与出现序号。注册表排序中的最后一个 chunk 负责渲染汇总脚注区；`documentIndex` 可以改变该顺序。更新或移除定义会同步更新读取方；切换 `documentId` 会释放旧的注册。不同的文档 ID 以及不同的 Provider 实例相互独立。

嵌套 `AIMarkdownDocuments` 会在开发环境抛出异常。在生产环境会记录错误，内层容器不起作用，分块仍归外层管理。需要隔离文档时，可使用并列的容器，也可以在同一容器内使用不同的文档 ID。脚注 ID 由文档 ID 生成，因此同一页面上显示的文档即使位于不同容器，也需要使用不同的 ID。

脚注及其回链的 ID 都以 `${id}-user-content-` 开头，其中 `id` 是经过缩短处理和 URL 编码的文档 ID。

汇总脚注区遵循各 chunk 当前生效的孤立引用策略。`AIMarkdownDocuments` 接受 `preserveOrphanReferences`（默认 `true`），并将其应用于它之下的每个 chunk，因此引用始终没有到达的定义（流提前中止，或某个 chunk 始终没有挂载）仍会保留在脚注区中。容器的值优先于各 chunk 自身的 `preserveOrphanReferences`；两个适配器都先解析容器的值，因此这与 React 的 `<AIMarkdownDocuments>` 一致。在容器之外则使用 chunk 自身的 prop，其默认值为 `true`。

服务端渲染（SSR）会渲染每个 chunk 的局部内容和局部脚注，不向外部注册或发布协调数据。客户端水合的首帧也遵循相同路径。跨 chunk 协调解析在组件挂载并提交协调数据后生效。因此，完全由其他 chunk 提供的引用定义不会预先解析在服务端 HTML 中。如果服务端渲染必须完整解析所有引用，请将完整文档通过单一组件渲染。

<span id="smooth-streaming-and-turn-taking"></span>

## 平滑流式与轮流呈现

`AIMarkdownSmoothStream` 在基础 props 之外扩展了 `smoothPacing`（`smooth`、`balanced`、`responsive`）、`smoothCoordination`（默认 `true`）和 `smoothWaiting`（默认 `false`）。开始时直接显示已有内容，包括服务端渲染和重新挂载的内容。后续追加的文本才播放动画。生成端结束后，组件会继续排空剩余的展示队列，随后才会清除流式状态。直接替换文本会立即跳转更新，不会重放无关内容。

在 `AIMarkdownDocuments` 内部，显式指定相同文档 ID 的平滑 chunk 会共享一个轮流呈现协调器。挂载时内容为空的 chunk 会等待先注册的平滑 chunk 输出结束。挂载时已有内容的 chunk 不会隐藏已经可见的文本。完成状态在当前注册期间保持不变：之后恢复的流不会再次阻塞后继 chunk。同一次更新中挂载或重新激活的分块会一起排在先前注册的分块之后。在这一批分块中，已连接到文档的锚点按页面顺序排列，缺少锚点或锚点未连接的分块排在最后。`documentIndex` 只控制引用顺序。

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';

const content = ref('');
const finished = ref(false);
// 将解码后的传输数据追加到 content.value；完成时设置 finished.value。
</script>

<template>
  <AIMarkdownSmoothStream
    :content="content"
    :streaming="!finished"
    :streaming-cursor="AIMarkdownStreamingCursor"
    smooth-pacing="responsive"
    document-id="answer-1"
  />
</template>
```

输入到达前，可设置 `smoothWaiting` 预留当前分块的轮次。开始接收输入或确认结果为空时，将其设回 `false`。排队中的分块渲染为空，在文档中保留自己的位置，直到轮到它显示。

每次积压的文本显示完毕时，组件发出一次 `smoothDrained` 事件（模板中写作 `@smooth-drained`）。两个平滑流式组合式函数都接受 `onDrained` 回调。

在 setup 中调用 `useSmoothStream` 或 `useDocumentSmoothStream`。固定输入可直接传对象，动态输入可传响应式对象、ref 或[读取实时状态的 getter](../guides/vue-streaming.md#build-a-custom-wrapper-with-a-live-getter)。只在创建普通对象时读取一次 `props.content` 会保留初始值。返回的 `content` 和 `streaming` 是只读计算属性，渲染函数中使用 `.value`，模板会自动解包顶层 ref。

<span id="composable-reference"></span>

## 组合式函数参考

从 `@ai-markdown/vue` 导入组合式函数及其输入类型。

| 输入字段     | 类型                 | 默认值 / 契约                                                                                              |
| ------------ | -------------------- | ---------------------------------------------------------------------------------------------------------- |
| `content`    | `string`             | 必填项，当前累积的完整源文本                                                                               |
| `streaming`  | `boolean`            | 省略时表示生成端未处于活跃状态                                                                             |
| `pacing`     | `SmoothStreamPacing` | `smooth`、`balanced` 或 `responsive`；省略时使用 engine 内置的 balanced 预设                               |
| `onDrained`  | `() => void`         | 每次积压文本显示完毕时调用。                                                                               |
| `documentId` | `string`             | 仅文档变体使用。轮流显示需要显式 ID，并要求 `AIMarkdownDocuments` 启用 `smoothTurnTaking`（默认 `true`）。 |
| `waiting`    | `boolean`            | 仅文档变体使用。等待输入期间保留轮次，默认 `false`。                                                       |

`UseSmoothStreamOptions` 包含前四个字段。`UseDocumentSmoothStreamOptions` 新增 `documentId` 和 `waiting`；后者用于在输入到达前预留轮次。两个函数均接受 `MaybeRefOrGetter<Input>`。

| 返回成员                          | 契约与说明                                                                                            |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `content: ComputedRef<string>`    | 只读的当前可见源文本；模板中自动解包，渲染函数中使用 `.value`                                         |
| `streaming: ComputedRef<boolean>` | 排队期间为 false；轮到此 chunk 后，生成端仍活跃或展示队列尚未排空时为 true                            |
| `flush(): void`                   | 立即显示可释放的文本，仍会保留尚未确认的末尾字素。挂载前、排队期间或被 `KeepAlive` 停用时，调用无效。 |

控制器与监听器在挂载时创建并在卸载时自动释放。初始/SSR 内容展示完整。调整节奏（pacing）会动态更新现有控制器的选项。当文档标识或协调资格变化时，文档变体会自动释放旧协调器的订阅。

组合式函数的输入省略 `documentId` 即可独立显示。使用组件时，设置 `:smooth-coordination="false"` 可以退出轮流显示，底层渲染器仍使用原文档 ID 协调引用。

在 `AIMarkdown` 内调用 `useAIMarkdownDocument()`。返回的四个计算属性分别是解析后的 `documentId`、是否显式指定 ID 的 `documentIdExplicit`、锚点前缀 `clobberPrefix` 和文档身份对象 `scope`。同一 `AIMarkdownDocuments` 下显式 ID 相同的分块共享一个作用域，其他渲染器各自独立。

把 `document.documentId` 和 `document.documentIdExplicit` 传给 `useDocumentRegistry`。它返回的计算属性在 ID 自动生成、为空或缺少外层容器时为 `null`，其余情况指向注册表。也可在容器下直接传入已知 ID。用 watch 跟踪注册表切换，用 `subscribe` 或 `subscribeLabel` 订阅表内变更，并在 watch 清理函数中退订。各分块在客户端发布贡献。

<span id="slots-and-context-types"></span>

## 插槽与上下文类型

| 插槽                                   | 上下文与行为                                                              |
| -------------------------------------- | ------------------------------------------------------------------------- |
| 具体 HTML 标签名（如 `strong` 或 `a`） | 接收 `MarkdownElementContext`；优先级高于匹配的 `customComponents` 映射项 |

`MarkdownElementContext` 包含 `node`（渲染拥有的 HAST 元素节点）、`properties`（清洗后的元素属性）、`children`（转换后的 Vue 子节点）、`streaming`（布尔值）与 `metadata`（应用层数据）。

`customComponents` 还可以指定原生标签，如 `{ h1: "h2" }`，或用 Vue 的 `Fragment` 仅保留子内容。将 `Fragment` 传给 `Typography` 或 `ExtraStyles` 也会保留内容并省去对应的外层元素。当排版外壳是 `Fragment` 时，没有根元素可承接 `class`、`style` 和事件监听器，请把这些属性绑定到外部元素。

`AIMarkdownCustomComponents` 将 Vue 原生元素名映射到组件、原生标签或 `Fragment`。`customComponents` prop 也接受值为 `undefined` 的条目，这类条目保留该标签的默认渲染。映射组件接收元素属性，以及 `node`、`streaming` 与 `metadata` 中它声明为 prop 的那些值，并在默认插槽中接收转换后的子节点。`MarkdownElementSlot` 是接收 `MarkdownElementContext` 并返回 Vue 子节点的函数类型。完整用法见[自定义渲染指南](../guides/vue-customization.md)。

`AIMarkdownDocuments` 接受默认插槽并渲染 fragment。`AIMarkdownDocumentsProps` 的两个 prop 均默认为 `true`。将 `smoothTurnTaking` 设为 `false` 会放行排队中的 chunk，让各 chunk 独立展示。`preserveOrphanReferences` 控制容器内所有 chunk 的孤立引用策略，并优先于各 chunk 自身的同名 prop；见[单文档多 chunk 协调](#multiple-chunks-in-one-document)。它负责建立文档作用域，而不是增加布局元素。

<span id="application-state-and-shared-configuration"></span>

## 应用状态与共享配置

把 `AIMarkdownStateProvider` 和 `AIMarkdownBehaviorsProvider` 放在 `AIMarkdown` 外层，前者提供应用状态，后者提供封装层配置。两者的 `value` 都是按组名组织的对象。内层同名组会整体替换外层组，移除内层组后恢复继承。`streaming`、`blockMemo`、`incrementalParse` 和 `preserveOrphanReferences` 由渲染器决定。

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

在后代组件的 setup 中调用 `useAIMarkdown()`，即可获得 `{ document, metadata, state, theme, behaviors }`。只需一个通道时，可单独调用 `useAIMarkdownState()` 或 `useAIMarkdownBehaviors()`。读取 `state.chat` 等应用分组时，按封装层提供的类型缩窄。若要跟踪基本类型的变化，请在渲染函数中读取字段，或使用 `toRef(state, 'streaming')`。在 setup 中直接解构基本类型只能得到当时的值。

`defineTheme`、`defineBehaviors` 和 `definePipeline` 检查字段名并浅冻结可复用的 props 对象。`defineBehaviors` 配置渲染器的行为开关，额外的分组由 Provider 传递。`useStableValue` 接受值或 ref，返回复用等值引用的计算属性。函数本身会被当作值，需要响应式计算时请传 computed ref。`useStableRecord` 接受对象、ref 或 getter，并按固定的 `AIMarkdownStabilityPolicy` 逐字段处理。`DEEP_EQUAL` 复用等值快照，`WARN_ONLY` 在开发时提示引用频繁变化，`PASS_THROUGH` 直接传递原值。

<span id="cursor-behavior"></span>

## 光标行为

React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。默认光标是闪烁的圆点。内容连续五秒没有变动时，圆点会变为旋转的圆环，内容再次变动时恢复为圆点。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。

光标通过 DOM Range 测量最终可见的正文文本位置，并跟随内容变更、尺寸调整与页面滚动。当遇到代码（行内代码或代码块）、数学公式、图片或不支持的元素末尾时会自动隐藏，不会错误定位到前置段落。未完成的图片与已完成的图片一样隐藏光标：它的“Generating…”胶囊声明了 `data-aimd-cursor="deny"`。共享的 `deriveTailSignal` 能够识别不可见的链接定义与脚注定义末尾；仅当脚注的实际尾部列表项位于当前组件内时才显示光标。监听器与动画帧在组件卸载时自动释放。默认动画遵循系统的减弱动态效果设置。

`customComponents` 中的组件可以用 `data-aimd-cursor` 为自己渲染的元素推翻按标签做出的判断：`allow` 让光标跟随文本进入一个不属于正文容器的标签，`deny` 则让光标不进入一个属于正文容器的标签，并在该元素位于尾部时隐藏光标。该属性会透传到组件唯一的根元素上。React 和 Vue 共用一份标签名单。两者都会进入表格单元格，只有声明了 `allow` 才会进入 `div`。完整规则列在[让自己的元素决定光标能否进入](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370)一节；`CURSOR_ENTRY_ATTRIBUTE` 与 `CursorEntry` 类型从 `@ai-markdown/vue` 导出。

```ts
import { defineComponent, h } from 'vue';
import type { AIMarkdownCustomComponents } from '@ai-markdown/vue';

const components: AIMarkdownCustomComponents = {
  // 按标签看，<aside> 不是正文容器；这里装的是正文。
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

从 `@ai-markdown/vue` 导入 `AIMarkdown`（同时为默认导出）、文档与流式组件、Provider、组合式函数、配置工具和类型。从 `@ai-markdown/vue/plugins` 导入插件目录。若要单独调用 `preprocessLaTeX`，请声明 `@ai-markdown/engine` 依赖并从中导入。渲染器已执行 LaTeX 预处理。完整签名见[经过检查的公开声明](../../../../tooling/api-reports/vue.api.txt)。

ESM 与 CJS 产物均提供开发版与生产版入口，并配有对应的类型声明文件。Vue、core 与 engine 保持外部依赖。无 React 对等依赖、React Context 或 `use client` 指令。公开包暴露根入口、`plugins`、可选的 `components` 入口（见[代码块、图表、图片与表格](../guides/rich-components.md)）与 `package.json`；生命周期辅助函数与 HAST 转换器属于内部实现细节。适配器与 React 共享 core 流水线与贡献会话。两者按 core 中的同一套规则判断哪些块可以复用。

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

Vue 支持 `<KeepAlive>` 和 `<Suspense>`。分块被缓存时会暂时退出文档，不占用脚注编号、不渲染汇总脚注区，并让出平滑流式输出的轮次。重新激活后，分块回到页面上的对应位置。已经轮到的分块若输入未变，会从上次显示的位置继续，并保留剩余的排空时间。若已结束的流在缓存期间收到静态编辑，重新激活时会立即显示全文，且不会触发 `smoothDrained`。仍在排队的分块继续等待。`<Suspense>` 中的异步分块在分支就绪后按页面位置加入文档。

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

这些是边界明确的浏览器回归测试，并非 engine 层面的全量一致性 soak 测试，也不构成无限长会话内存稳定性的证明。强制垃圾回收所有权检查仅针对 Chromium；Firefox 与 WebKit 则通过 `pnpm test:vue-browser:compat` 运行功能水合、引用、定制、平滑流式与光标测试。浏览器测试也覆盖了 `<KeepAlive>` 的失活与 `<Suspense>` 的水合。engine 另行开展的七项测试也不能替代这些 Vue 生命周期检查。
