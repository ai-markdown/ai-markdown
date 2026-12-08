# Vue 参考

基于框架无关的 `@ai-markdown/core` 与 `@ai-markdown/engine` 构建的 Vue 3 Markdown 渲染适配器。适配器渲染 Vue VNode，支持服务端渲染（SSR）与水合、共享主题令牌、可替换的排版组件、作用域文档引用、组件与插槽定制、平滑流式输出以及经过布局测量的流式光标。

Vue 与 React 适配器同步发布，共享引擎、核心包和样式包。

<span id="requirements-and-dependencies"></span>

## 环境要求与依赖

- Vue **3.5 或更高版本的 Vue 3**（`^3.5.0`）。适配器依赖 `useId()` 生成能够在服务端渲染与客户端水合之间保持一致的应用局部 ID。较早的 Vue 3 次版本不提供该 API。
- 服务端与构建环境要求 Node `>=22.12.0`；实际测试所用的 Node 版本以验证记录为准。
- 支持现代浏览器，需具备 `ResizeObserver`、`MutationObserver`、`requestAnimationFrame` 与 Web Crypto 的 `getRandomValues`。不强制要求安全上下文（Secure Context）：适配器不依赖 `crypto.randomUUID`，因此普通 `http://` 域名亦可正常渲染。如果环境完全缺乏 Web Crypto，跨 chunk 占位凭据将降级为普通非保密唯一值，且开发构建中每个挂载的 chunk 会输出一条 `console.error`。浏览器验收测试覆盖了 Chromium、Firefox 与 WebKit；这并不表示每个浏览器及其每个版本都经过了验证。
- `@ai-markdown/core` 与 `@ai-markdown/engine` 是常规依赖项，精确锁定为同一统一版本号，应用无需单独安装。Vue 本身作为对等依赖，在 ESM 与 CJS 产物中均作为外部依赖处理。
- KaTeX 是可选对等依赖（`^0.16 || ^0.17 || ^0.18.2`）。导入其样式表时，请在应用中直接声明该依赖，不要依赖包管理器的依赖提升。
- Mermaid 是可选对等依赖（`^11.17.2`）。注册默认的富代码块时请安装它，该代码块会渲染 Mermaid 图表。

安装稳定版本：

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.0 katex
```

关于包结构与 React/Vue API 差异，请参阅[入门指南](https://ai-markdown.github.io/docs/guides/getting-started/)。Vue 包直接从根入口导出辅助工具；它不提供 `/plugins` 子路径。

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

| prop                       | 默认值                | 契约与说明                                                                                                                                                 |
| -------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content`                  | 必填                  | 当前完整的 Markdown 源字符串                                                                                                                               |
| `documentId`               | Vue `useId()`         | 显式传入的 ID 仅在 `AIMarkdownDocuments` 内部参与跨 chunk 协调；自动生成的 ID 保持独立单组件渲染                                                           |
| `documentIndex`            | 挂载顺序              | 引用注册表的可选排序提示；当逻辑 chunk 存在乱序挂载或重新挂载时提供该序号                                                                                  |
| `fontSize`                 | `0.9375rem`           | CSS 长度或像素数值。空字符串和 null 使用默认值。                                                                                                           |
| `variant`                  | `default`             | 可自定义的排版变体名称                                                                                                                                     |
| `colorScheme`              | `light`               | 可自定义的配色名称，样式表内置 light 与 dark                                                                                                               |
| `typography`               | `DefaultTypography`   | 接收其声明的主题 prop 与默认插槽的容器组件                                                                                                                 |
| `extraStyles`              | —                     | 在排版容器内部包裹默认插槽的组件                                                                                                                           |
| `streaming`                | `false`               | 传递给自定义组件与元素插槽，控制光标显示                                                                                                                   |
| `incrementalParse`         | `true`                | 在浏览器端启用前缀冻结的增量解析；服务端渲染使用完整流水线。`'conservative'` 不使用乐观策略（见 React 的 `incrementalParse` prop）；`false` 则每帧全量解析 |
| `preserveOrphanReferences` | `false`（独立渲染时） | 保留未被引用的脚注定义；在 `AIMarkdownDocuments` 内，容器的策略优先于该 prop，见[下文](#multiple-chunks-in-one-document)                                   |
| `enginePlugins`            | 全部内置 5 个插件     | 封闭目录选择；可选择启用哪些插件，规范执行顺序固定不变                                                                                                     |
| `contentPreprocessors`     | `[]`                  | 在内置 LaTeX 预处理之后同步运行的字符串预处理函数数组                                                                                                      |
| `sanitizeSchema`           | 库内置 schema         | 视为不可变对象；若需扩展请使用 `extendSanitizeSchema`                                                                                                      |
| `urlTransform`             | 安全默认策略          | 清洗流程之后针对具体属性的最终 URL 策略                                                                                                                    |
| `components`               | `{}`                  | HTML 标签到 Vue 组件的映射表                                                                                                                               |
| `metadata`                 | `undefined`           | 传递给映射组件与具名元素插槽的应用层数据                                                                                                                   |
| `streamingCursor`          | —                     | 流式渲染时挂载的组件。传入 `AIMarkdownStreamingCursor` 或绑定了自定义指示器的定位组件。                                                                    |

默认的 `DefaultTypography` 渲染 `div.aimd-typography-root`。自定义排版组件只有把 `fontSize`、`variant`、`colorScheme` 声明为 prop，才会收到它们；没有 `props` 选项的函数式组件会收到全部三项。行内 `--aimd-font-size-root`、`class` 和 `style` 自动透传到单根排版组件。多根组件或设置 `inheritAttrs: false` 的组件可将 `$attrs` 绑定到指定元素。将渲染块和光标保留在同一个默认插槽中，光标自带定位容器。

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
  <AIMarkdown content="Use `const answer = 42` here." :components="components" :metadata="{ messageId: 'a' }" />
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

元素插槽的优先级高于匹配的 `components` 映射项。Markdown 文本不会被当作 Vue 模板进行二次解析。即使配置了宽松的清洗策略，适配器依然会剔除事件属性和 DOM 插入属性。自定义组件和插槽作为受信任的应用层代码，需自行保障输出内容的安全性。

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

引用可以先于其定义出现。共享注册表负责提供规范的链接/图片目标、全局统一的脚注编号与出现序号。注册表排序中的最后一个 chunk 负责渲染汇总脚注区；`documentIndex` 可以改变该顺序。更新或移除定义会同步更新读取方；切换 `documentId` 会释放旧的注册。不同的文档 ID 以及不同的 Provider 实例相互独立。

汇总脚注区遵循各 chunk 当前生效的孤立引用策略。`AIMarkdownDocuments` 接受 `preserveOrphanReferences`（默认 `true`），并将其应用于它之下的每个 chunk，因此引用始终没有到达的定义（流提前中止，或某个 chunk 始终没有挂载）仍会保留在脚注区中。容器的值优先于各 chunk 自身的 `preserveOrphanReferences`；两个适配器都先解析容器的值，因此这与 React 的 `<AIMarkdownDocuments>` 一致。在容器之外则使用 chunk 自身的 prop，其默认值为 `false`。

服务端渲染（SSR）会渲染每个 chunk 的局部内容和局部脚注，不向外部注册或发布协调数据。客户端水合的首帧也遵循相同路径。跨 chunk 协调解析在组件挂载并提交协调数据后生效。因此，完全由其他 chunk 提供的引用定义不会预先解析在服务端 HTML 中。如果服务端渲染必须完整解析所有引用，请将完整文档通过单一组件渲染。

<span id="smooth-streaming-and-turn-taking"></span>

## 平滑流式与轮流呈现

`AIMarkdownSmoothStream` 在基础 props 之外扩展了 `pacing`（`smooth`、`balanced`、`responsive`）与 `coordinate`（默认 `true`）。开始时直接显示已有内容，包括服务端渲染和重新挂载的内容。后续追加的文本才播放动画。生成端结束后，组件会继续排空剩余的展示队列，随后才会清除流式状态。直接替换文本会立即跳转更新，不会重放无关内容。

在 `AIMarkdownDocuments` 内部，显式指定相同文档 ID 的平滑 chunk 会共享一个轮流呈现协调器。挂载时内容为空的 chunk 会等待先注册的平滑 chunk 输出结束。挂载时已有内容的 chunk 不会隐藏已经可见的文本。完成状态在当前注册期间保持不变：之后恢复的流不会再次阻塞后继 chunk。呈现顺序依据挂载顺序；`documentIndex` 仅用于引用编号排序，不影响平滑流式输出轮次。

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
    pacing="responsive"
    document-id="answer-1"
  >
    <template #waiting><span>Waiting for the previous section…</span></template>
  </AIMarkdownSmoothStream>
</template>
```

`waiting` 插槽仅在组件位于 `AIMarkdownDocuments` 内部且前置平滑 chunk 仍在生成或排空时生效。上方展示的单组件示例不会进入等待状态。

组件通过模板引用导出 `flush()`。当数据源仍在活跃时，刷新操作遵循 engine 的字素保留规则，不会将尚未完整的复合字素强行截断展示。

编写自定义封装层时，可以在 setup 中调用 `useSmoothStream` 或 `useDocumentSmoothStream`，并传入一个返回最新字符串和布尔值的 getter 函数。在该 getter 内部读取应用响应式引用的 `.value`；参见[完整的封装层示例](../guides/vue-streaming.md#build-a-custom-wrapper-with-a-live-getter)。返回的 `content` 与 `streaming` 为只读的计算属性 ref；文档变体还会返回 `pending`。在渲染函数中请读取 `.value`，模板中则会自动解包。请始终传入响应式状态的 getter 函数，而不是捕获一次性的静态对象快照。

<span id="composable-reference"></span>

## 组合式函数参考

从 `@ai-markdown/vue` 导入组合式函数及其输入类型。请在组件 setup 期间调用；getter 提供的是实时配置，而不是一次性的快照。

| 输入字段     | 类型                 | 默认值 / 契约                                                                |
| ------------ | -------------------- | ---------------------------------------------------------------------------- |
| `content`    | `string`             | 必填项，当前累积的完整源文本                                                 |
| `streaming`  | `boolean`            | 省略时表示生成端未处于活跃状态                                               |
| `pacing`     | `SmoothStreamPacing` | `smooth`、`balanced` 或 `responsive`；省略时使用 engine 内置的 balanced 预设 |
| `documentId` | `string`             | 仅文档变体需要；在 `AIMarkdownDocuments` 内传入显式 ID 启用协调              |
| `coordinate` | `boolean`            | 仅文档变体需要；设为 `false` 可退出协调，否则符合条件的参与者共同协调        |

`SmoothStreamInput` 包含前三个字段。`DocumentSmoothStreamInput` 进一步扩展了文档标识与协调选项。两个函数均接受 `input: () => Input` 类型的参数。

| 返回成员                          | 契约与说明                                                         |
| --------------------------------- | ------------------------------------------------------------------ |
| `content: ComputedRef<string>`    | 只读的当前可见源文本；模板中自动解包，渲染函数中使用 `.value`      |
| `streaming: ComputedRef<boolean>` | 当生成端处于活跃状态或可见文本仍滞后于输入时为 true                |
| `flush(): void`                   | 立即排空展示可用文本；挂载前控制器尚未创建，活跃字素保留机制仍生效 |
| `pending: ComputedRef<boolean>`   | 仅文档变体提供；挂载时为空的参与者在排队等待自身轮次时为 true      |

控制器与监听器在挂载时创建并在卸载时自动释放。初始/SSR 内容展示完整。调整节奏（pacing）会动态更新现有控制器的选项。当文档标识或协调资格变化时，文档变体会自动释放旧协调器的订阅。

`AIMarkdownSmoothStream` 将上述结果应用于内部的 `AIMarkdown`。其扩展 props 为 `pacing`（默认 `balanced`）与 `coordinate`（默认 `true`），并通过模板引用暴露 `flush()`。组件本身不派发完成事件；若应用需监听展示排空完成，建议在自定义组合式函数中观察返回的计算状态。

`useAIMarkdownDocument()` 供 `AIMarkdown` 渲染出的组件使用，例如 `components` 里注册的组件，在它们的 setup 中调用。它返回 `{ documentId, scope }`，两者都是计算属性引用：解析后的文档 ID，以及标识这篇文档的对象。在 `AIMarkdownDocuments` 内共用同一个 `documentId` 的渲染器共享同一个 `scope`，其他渲染器各有自己的对象。在 `AIMarkdown` 之外调用会抛出错误。

<span id="slots-and-context-types"></span>

## 插槽与上下文类型

| 插槽                                   | 上下文与行为                                                           |
| -------------------------------------- | ---------------------------------------------------------------------- |
| 具体 HTML 标签名（如 `strong` 或 `a`） | 接收 `MarkdownElementContext`；优先级高于匹配的 `components` 映射项    |
| `waiting`                              | 仅平滑组件提供；无插槽参数；在文档轮流呈现排队等待期间替换原有渲染内容 |

`MarkdownElementContext` 包含 `node`（渲染拥有的 HAST 元素节点）、`properties`（清洗后的元素属性）、`children`（转换后的 Vue 子节点）、`streaming`（布尔值）与 `metadata`（应用层数据）。

`MarkdownComponents` 为只读的标签名到 Vue 组件的映射表。`components` prop 也接受值为 `undefined` 的条目，这类条目保留该标签的默认渲染。映射组件接收元素属性，以及 `node`、`streaming` 与 `metadata` 中它声明为 prop 的那些值，并在默认插槽中接收转换后的子节点。`MarkdownElementSlot` 是接收 `MarkdownElementContext` 并返回 Vue 子节点的函数类型。完整用法见[自定义渲染指南](../guides/vue-customization.md)。

`AIMarkdownDocuments` 接受默认插槽并渲染 fragment。它的唯一 prop `preserveOrphanReferences`（类型 `AIMarkdownDocumentsProps`，默认 `true`）是它之下所有 chunk 的孤立引用策略，并优先于各 chunk 自身的同名 prop；见[单文档多 chunk 协调](#multiple-chunks-in-one-document)。它负责建立文档作用域，而不是增加布局元素。

<span id="cursor-behavior"></span>

## 光标行为

React 和 Vue 的流式光标都需要显式启用。在 Vue 中传入 `:streaming-cursor="AIMarkdownStreamingCursor"`，即可在流式渲染期间显示默认指示器。默认光标是闪烁的圆点。内容连续五秒没有变动时，圆点会变为旋转的圆环，内容再次变动时恢复为圆点。即使不导入 `@ai-markdown/styles/markdown.css` 或 `@ai-markdown/styles/cursor.css`，圆点和停顿时的圆环也会静态显示。导入任一样式表即可启用动画。

光标通过 DOM Range 测量最终可见的正文文本位置，并跟随内容变更、尺寸调整与页面滚动。当遇到代码（行内代码或代码块）、数学公式、图片或不支持的元素末尾时会自动隐藏，不会错误定位到前置段落。未完成的图片与已完成的图片一样隐藏光标：它的“Generating…”胶囊声明了 `data-aimd-cursor="deny"`。共享的 `deriveTailSignal` 能够识别不可见的链接定义与脚注定义末尾；仅当脚注的实际尾部列表项位于当前组件内时才显示光标。监听器与动画帧在组件卸载时自动释放。默认动画遵循系统的减弱动态效果设置。

`components` 中的组件可以用 `data-aimd-cursor` 为自己渲染的元素推翻按标签做出的判断：`allow` 让光标跟随文本进入一个不属于正文容器的标签，`deny` 则让光标不进入一个属于正文容器的标签，并在该元素位于尾部时隐藏光标。该属性会透传到组件唯一的根元素上。React 和 Vue 共用一份标签名单。两者都会进入表格单元格，只有声明了 `allow` 才会进入 `div`。完整规则列在[让自己的元素决定光标能否进入](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370)一节；`CURSOR_ENTRY_ATTRIBUTE` 与 `CursorEntry` 类型从 `@ai-markdown/vue` 导出。

```ts
import { defineComponent, h } from 'vue';
import type { MarkdownComponents } from '@ai-markdown/vue';

const components: MarkdownComponents = {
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

根入口导出 `AIMarkdown`（同时为默认导出）、`AIMarkdownDocuments`、`AIMarkdownSmoothStream`、`AIMarkdownStreamingCursor`、`DefaultTypography`、`useSmoothStream`、`useDocumentSmoothStream`、`useAIMarkdownDocument`、`useAIMarkdownTheme`、`useAIMarkdownState` 与 `useAIMarkdownMetadata`，以及对应的 props、上下文和输入类型，另有 `CURSOR_ENTRY_ATTRIBUTE` 及其 `CursorEntry` 类型。同时重新导出了封闭的引擎插件目录、LaTeX 与 remend 预处理器工厂函数、schema 扩展工具与默认 URL 策略。确切的名称与签名请参阅[经过检查的公开声明](../../../../tooling/api-reports/vue.api.txt)。

ESM 与 CJS 产物均提供开发版与生产版入口，并配有对应的类型声明文件。Vue、core 与 engine 保持外部依赖。无 React 对等依赖、React Context 或 `use client` 指令。公开包暴露根入口、可选的 `components` 入口（见[代码块、图表、图片与表格](../guides/rich-components.md)）与 `package.json`；生命周期辅助函数与 HAST 转换器属于内部实现细节。适配器与 React 共享底层流水线会话与数据构建，但不共用 React 专属的块级规划器或块渲染缓存：每帧的 HAST 会全量转换为 VNode 树，由 Vue 的 patch 算法进行 diff 更新。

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

单元测试覆盖了服务端渲染、内容清洗、自定义渲染以及生命周期注册与释放。浏览器测试覆盖了三种核心集成路径：独立组件水合；跨 chunk 引用与文档切换；自定义渲染、平滑等待/排空与光标定位。打包使用测试在两种导出条件下加载 ESM/CJS，编译安装后的声明文件并在工作区外解析 CSS。

本实现不声明与 React/Mantine 的 UI 表现完全对齐：Mantine 仅针对 React。Vue 的基础 Markdown 渲染把代码围栏保留为代码文本；可选的 `@ai-markdown/vue/components` 入口提供带 Mermaid 的代码块、图片预览和表格。Nuxt 专属打包以及与 KeepAlive / Suspense 的组合在宣传前需建立独立的集成测试覆盖。解析正确性继续由仓库共享的 oracle 与发布 soak 测试门禁保障。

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

这些是边界明确的浏览器回归测试，并非 engine 层面的全量一致性 soak 测试，也不构成无限长会话内存稳定性的证明。强制垃圾回收所有权检查仅针对 Chromium；Firefox 与 WebKit 则通过 `pnpm test:vue-browser:compat` 运行功能水合、引用、定制、平滑流式与光标测试。这些检查不能证明与 Nuxt、KeepAlive 或 Suspense 的集成可用。engine 另行开展的六项测试也不能替代这些 Vue 生命周期检查。
