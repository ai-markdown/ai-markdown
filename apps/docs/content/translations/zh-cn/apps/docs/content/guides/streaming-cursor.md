# 流式光标

React 和 Vue 的流式光标都需要显式启用。向 `streamingCursor` prop 传入定位组件后，渲染器会在流式输出时挂载它。内置的 `AIMarkdownStreamingCursor` 在末尾受支持的文字旁显示指示器。

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

function StreamingMessage({ content, done }: { content: string; done: boolean }) {
  return (
    <div aria-busy={!done}>
      <AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
    </div>
  );
}
```

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
defineProps<{ content: string; done: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
</template>
```

请确保 `content` 始终为实际累积的 Markdown 源文本。光标完全独立于解析器的输入，因此用户复制文本、提取代码以及解析器的增量追加判定，获取到的都是最原始纯净的内容。React 与 Vue 共用同一个默认指示器。圆点和停顿圆环的动画由 `@ai-markdown/styles/cursor.css` 提供，未加载动画时两者仍然可见。`@ai-markdown/styles/markdown.css` 和 `@ai-markdown/react-mantine/styles.css` 都包含这些动画。当流式结束时，该插槽会自动卸载；当页面尾部不存在受支持的文本锚点时，即便流式仍处于活跃状态，光标也会保持隐藏。

对于平滑流式包装器，内层的流式状态会一直保持活跃直至排空动画结束。而对于尚未产生第一个字符的初始响应，请在 Markdown 组件外部渲染等待占位状态。

<span id="why-not-append-a-cursor-character"></span>

## 为什么不能直接追加光标字符？

在流式生成期间传入 `content={content + '▍'}` 会影响解析和渲染。

1. **它会在每一帧彻底破坏增量解析**。[前缀冻结引擎](streaming-and-performance.md#incremental-parse-prefix-freeze)的追加关卡要求每一帧的内容必须是上一帧的纯粹追加。`c1 + '▍'` 变为 `c1 + delta + '▍'` 绝不是纯追加（因为上一帧的 `▍` 被移除并在新位置重新添加），导致每一帧都静默回退为全量重新解析。
2. **光标字符会破坏对源文本敏感的语法结构**。在尚未闭合的 `$$` 数学公式块内部，它会导致 KaTeX 解析报错；在流式输出中的 mermaid 围栏内部，它会污染图表源码（文本提取渲染器会将其读入）。
3. **它会在每一帧使最后一个块的块级缓存失效**，即便实际正文内容根本没有变化。

`streamingCursor` 从架构设计上彻底杜绝了这三个问题：Markdown 源码、解析流水线和块级缓存完全不受干扰。光标纯粹存在于 DOM 渲染层。

<span id="how-it-works"></span>

## 运行机制

下面说明 React 渲染器、定位组件和指示器各自的职责。Vue 的定位机制见[光标行为](../reference/vue.md#cursor-behavior)。

1. **插槽层**（`<AIMarkdown>` 上的 `streamingCursor?: ComponentType` prop）：React 适配器仅在 `streaming === true` 时，将传入的组件渲染在内容之后——包裹在排版包装器以及两个 Context Provider 内部。该插槽不注入任何 props，仅控制组件挂载的**时机**与**位置**。与 `Typography` 类似，该 prop 按引用进行相等性比对：**请在模块作用域定义它**。

2. **定位外壳**（`<AIMarkdownStreamingCursor />`）：一个高度为 0 的浮层，负责在渲染后的内容中查找最后一个文本节点（通过白名单 DOM 遍历），使用 Range API 测量最后一个字符的物理尺寸（具备 UTF-16 代理对感知，能正确测量 Emoji 尾部），并通过命令式位移将绝对定位的容器直接放置在该字符正后方。重新定位由三个在绘制前触发的信号驱动：内容根节点上的 MutationObserver（监测 Token 到达、尾部块结构变形）、ResizeObserver（监测容器排版重排）以及 `document.fonts.ready`（监测字体加载替换）——这使得光标能够自适应内容与几何布局的变化，无需将 x/y 坐标存入 React 状态触发重渲染。具体的观察器与绘制时机取决于浏览器。移动的是像素而非 DOM 节点：光标永远不会进入文本流，全选复制不会抓取到它。

3. **指示器**（最终的视觉元素）：可通过外壳的 `indicator` prop 进行替换，遵循包含三个字段的契约接口（详见[自定义指示器](#custom-indicators)）。

<span id="the-default-indicator"></span>

### 默认指示器

一个闪烁的小圆点，尺寸与当前行高自适应（在标题行更大，在正文行更小）。在内容超过 **5 秒**没有发生任何 DOM 变动后，小圆点会平滑淡出并转为双色旋转圆环——提示“连接依然活跃，但当前流似乎停顿了”；一旦收到新 Token，圆环立即恢复为闪烁圆点。对于集成方而言的关键实现细节包括：

- 纯 CSS 动画（仅使用 opacity 与 transform，不触发布局重排），在网络停顿期间持续动画且**重渲染次数为 0**。
- 标记有 `aria-hidden="true"`——详见[可访问性](#accessibility)。
- 遵循 `prefers-reduced-motion: reduce`：禁用闪烁、旋转与平滑过渡；仅保留静态的圆点或圆环以明确区分两种状态。

<span id="when-the-cursor-hides"></span>

## 光标何时会隐藏

光标的展示判定极为克制：如果当前内容的尾部无法安全锚定光标，光标会在这些帧中主动隐去，并在尾部重新出现文本时恢复（下一次变动会重新触发探测）。以下情况会主动隐藏光标：

| 尾部所处状态                                              | 隐藏原因                                                                                                                     |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 代码块 / 行内代码（`pre`, `code`）                        | 这些元素被故意排除在锚点之外；代码渲染器可能自行接管滚动，或将源码替换为不同的展示结构。光标浮层本身不会向代码源码中注入文字 |
| KaTeX 数学公式（`.katex`）                                | 无确定文本位置的生成标记结构                                                                                                 |
| SVG 矢量图（已渲染的 Mermaid 图表）                       | 非普通文本节点                                                                                                               |
| 原始 HTML 解析产生的未知元素                              | 白名单遍历机制——遇到未知 DOM 结构不会深入探索                                                                                |
| 空元素（最后一个节点为 `hr`, `br`, `img`）                | 没有可以跟随其后的文本字符                                                                                                   |
| 未完成的图片（“Generating…”胶囊）                         | 胶囊声明了 `data-aimd-cursor="deny"`，因此图片位于尾部时，生成中与完成后一样隐藏光标                                         |
| 声明了 `data-aimd-cursor="deny"` 的元素                   | 它的组件表明其中的文本不是正文——参见[光标进入声明](#cursor-entry-for-your-own-elements-370)                                  |
| 内容为空（第一个 Token 到达之前）                         | 尚无任何文本——如需展示等待状态，请在 `<AIMarkdown>` 旁边渲染自定义占位组件                                                   |
| 竖排书写模式（Vertical writing modes）                    | 暂不支持                                                                                                                     |
| 尾部正处于链接引用定义中（如末尾正流式接收 `[label]: …`） | 该语法本身不渲染任何可见内容，没有可供吸附的字形                                                                             |
| 尾部处于脚注定义中，且该脚注的底部区域位于另一个 chunk 中 | 在跨 chunk 文档协调模式下，汇总的脚注区归属于最后一个 chunk；光标无法且不应当跨 DOM 跨组件定位到另一个 chunk 中              |

其他所有常规元素——段落、标题、列表项、表格单元格、引用块、定义列表及行内格式化文本——均可正常锚定。富组件 `MarkdownTable` 和 `MarkdownCodeBlock` 用光标不会进入的元素包住内容，尾部在其中时光标隐藏。

<span id="definition-aware-anchoring-221"></span>

### 定义感知锚定（2.2.1+）

内容尾部的判定基于 **mdast** 语法树，而非仅仅反向搜索 DOM。当流式接收的文本属于脚注定义（如 `[^n]: the body streams here…`）时，光标会跟随进入脚注区域：它会吸附在局部或全局汇总脚注区中该脚注对应的 `<li>` 内部，使闪烁字形准确出现在新字符实际渲染的位置。嵌套定义会解析为末位子节点链上最深的那一个——定义内部嵌套的另一个定义会在其独立的 `<li>` 中渲染。当脚注定义结束重新开始普通正文段落时，光标会自动返回正文尾部。

<span id="cursor-entry-for-your-own-elements-370"></span>

## 让自己的元素决定光标能否进入（3.7.0+）

在寻找最后一个文本节点的过程中，只有标签位于一份固定的正文容器名单上的元素才会被进入。标签名只是一种猜测；你提供的组件才知道自己的文本是不是正文。它用一个属性 `data-aimd-cursor` 来声明：

| 取值    | 含义                                   |
| ------- | -------------------------------------- |
| `allow` | 无论标签是什么，都可以进入该元素       |
| `deny`  | 不进入该元素。当它位于尾部时，光标隐藏 |

两者都没有声明的元素按标签判断，且 KaTeX 输出一律不进入。

```tsx
import { AIMarkdown, AIMarkdownStreamingCursor, type AIMarkdownCustomComponents } from '@ai-markdown/react';

const components: AIMarkdownCustomComponents = {
  // 按标签看，<aside> 不是正文容器，但这里装的是模型的正文：
  // 让光标跟着文本进入它。
  blockquote: ({ children }) => (
    <aside className="callout" data-aimd-cursor="allow">
      {children}
    </aside>
  ),
  // 按标签看，<span> 是正文容器，但这个徽章不是模型的文本：
  // 链接位于尾部时光标隐藏，而不是停在“external”之后。
  a: ({ children, href }) => (
    <a href={href}>
      {children}
      <span className="badge" data-aimd-cursor="deny">
        external
      </span>
    </a>
  ),
};

<AIMarkdown content={text} streaming streamingCursor={AIMarkdownStreamingCursor} customComponents={components} />;
```

规则很短：

- **声明只对该元素本身生效。** `allow` 内部的元素各自单独判断，因此提示框尾部的代码块、公式或图片仍然会隐藏光标。
- **`deny` 会终止遍历。** 它下面的内容不再查看，因此更内层的 `allow` 不起作用，光标也不会退回到前面的文本。其他所有导致隐藏的尾部遵循的都是这条规则。
- **已声明的取值最优先。** 它先于标签名单和 KaTeX 检查做出决定。`allow` 与 `deny` 之外的取值会被忽略；取值区分大小写。
- **内容根元素不参与判断。** 遍历从承载 Markdown 渲染结果的那个元素开始，因此写在它上面的属性不起作用。请在它下面的元素上声明。
- **属性在测量光标时读取。** 对一个已经渲染出来的元素只改这个属性，光标要到下一个 Token 到达时才会移动，与其他[只改属性的变化](#known-boundaries)一样。
- **属性必须落到真实的 DOM 元素上。** 如果 React 组件没有把这个 prop 传给它渲染的元素，属性就丢了。在 Vue 中，它会透传到组件唯一的根元素上；组件设置了 `inheritAttrs: false` 或渲染多个根节点时则不会。
- **Markdown 内容无法声明。** 默认的清洗 schema 会移除原始 HTML 中的 `data-*` 属性，因此只有你的组件能决定光标去哪里。如果自定义 schema 放行了 `data-aimd-cursor`，这个决定权就交给了内容。

内置的图片渲染器用的就是这个属性。未完成图片的“Generating…”胶囊是一个带文本的 `span`，它声明了 `deny`；`MarkdownImage` 用来显示加载与错误反馈的包装元素同样如此，所以图片位于尾部时，无论处于哪种状态，光标都会隐藏。你自己的 `img` 组件如果渲染文字占位，也应当在它上面声明 `deny`。

`CURSOR_ENTRY_ATTRIBUTE`（属性名）和 `CursorEntry` 类型（`'allow' | 'deny'`）从 `@ai-markdown/react` 与 `@ai-markdown/vue` 导出，供以编程方式设置该属性的代码使用。React 和 Vue 使用同一份标签名单。两者都会进入表格单元格，只有声明了 `data-aimd-cursor="allow"` 才会进入 `div`。基于 `@ai-markdown/core` 构建并自行实现光标的适配器，可以通过 `@ai-markdown/core/components` 的 `cursorMayEnter(element)` 应用同样的判断。这份名单以 `CURSOR_SAFE_TAGS` 导出；这类适配器也可以把自己的名单作为第二个参数传入。

<span id="custom-indicators"></span>

## 自定义指示器

定位外壳负责探测与绝对定位；指示器负责绘制像素。你可以在不重复实现任何定位逻辑的前提下替换视觉样式：

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '@ai-markdown/react';

function MyIndicator({ height, width, lastMutationAt }: AIMarkdownStreamingIndicatorProps) {
  // height/width：最后一个字符的渲染尺寸（px），用于匹配行高。
  // lastMutationAt：指示器出现或内容变动时的 performance.now() 时间戳——
  // 如需自定义停顿样式，可据此推导。
  return <span style={{ display: 'block', width: 3, height, backgroundColor: 'currentColor' }} />;
}

// 模块作用域：两个绑定都必须保持引用稳定。
const MyCursor = () => <AIMarkdownStreamingCursor indicator={MyIndicator} />;

<AIMarkdown content={content} streaming={!done} streamingCursor={MyCursor} />;
```

Vue 同样可以用 `indicator` prop 绑定自定义指示器：

```vue
<script setup lang="ts">
import { defineComponent, h } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '@ai-markdown/vue';

defineProps<{ content: string; streaming: boolean }>();
const Bar = defineComponent(
  (props: AIMarkdownStreamingIndicatorProps) => () =>
    h('span', {
      style: { display: 'block', width: '3px', height: `${props.height}px`, backgroundColor: 'currentColor' },
    }),
  { props: ['height', 'width', 'lastMutationAt'] }
);
const BarCursor = defineComponent({ setup: () => () => h(AIMarkdownStreamingCursor, { indicator: Bar }) });
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="BarCursor" />
</template>
```

props 契约规范：

- `height` / `width` — 锚点字符的测量尺寸，具备相等性短路：仅当测量尺寸发生变化时才会触发更新。即使字号相同，不同的字形、字体或布局也可能改变尺寸；相等性检查可以避免无谓的重复渲染。
- **垂直居中由指示器自身负责**。定位外壳将其持有器顶部与锚点字符的边框盒顶部对齐；如果指示器的高度小于 `height`，它默认会渲染在行顶，除非自身进行居中调整——例如对于高度为 `size` 的小圆点，可设置 `marginTop: Math.round((height - size) / 2)`（默认指示器正是如此处理的）。占满 `height` 的元素（如上方示例中的竖条）则无需任何额外偏移。
- `lastMutationAt` — 指示器出现时开始计时，每批相关的 DOM 变动都会刷新时间戳。DOM 变动批次与传输层 Token 并非严格的一对一关系。指示器属于叶子组件，此项开销微乎其微——正是借助这一 prop，普通的 `useEffect` 即可轻松实现停顿计时，无需复杂的订阅机制。
- 坐标位置（x/y）**不属于**该 props 契约。坐标随每个 Token 变化，且必须与内容更新呈现在同一帧内，因此由外壳通过命令式样式直接操作。自定义指示器本身无需关心自身的具体绝对坐标。

<span id="behavior-details"></span>

## 细节行为说明

- **RTL 文本方向**：锚定侧遵循锚点段落的计算 `direction` 样式——在 RTL（从右向左）文本中，光标会自动吸附在最后一个字形的视觉左侧，向远离文本的方向延伸。混排文本按段落独立判定。
- **祖先节点的 `transform: scale`**（如进入动画、缩放包装器）：外壳会自动计算并补偿缩放比；暂不支持祖先节点的旋转（rotate）与斜切（skew）变换（可能导致短暂停留偏差，在下一次变动时自愈）。
- **SSR 服务端渲染**：外壳在服务端仅输出一个无样式的不可见包装器——真实的测量必须依赖浏览器 DOM。不会引起水合不一致，也没有视觉跳动。
- **多 chunk 文档模式**（`<AIMarkdownDocuments>`）：通常只需将 `streamingCursor` 传给正在追加内容的活动 chunk（通常是最后一个）。插槽只要在 `streaming === true` 时就会挂载；如果将其传给非末尾 chunk，光标会出现在文档中间该 chunk 的尾部。除非正处于脚注定义流中（见上方定义感知锚定），探测器会自动跳过汇总脚注区，确保光标始终标记正文结尾而非附录；若正处于流式接收中的脚注定义由另一 chunk 呈现其底部列表，光标会在这些帧中安全隐藏。
- **停顿检测时钟**：内容根节点下的任何 DOM 变动（光标自身的变动除外）均计为活跃——Mermaid 图表重新绘制或跨 chunk 脚注区重渲染均会重置 5 秒停顿计时。该信号代表“当前消息仍在活动”，而非狭义的“收到了新 Token”。

<span id="accessibility"></span>

### 可访问性

两个框架都为光标设置 `aria-hidden`。在应用自己的消息容器上设置 `aria-busy`，向辅助技术传达流式状态。

```vue
<div :aria-busy="!done">
  <AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
</div>
```

```tsx
<div aria-busy={!done}>
  <AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
</div>
```

<span id="known-boundaries"></span>

## 已知边界限制

- **仅修改属性导致的排版重排盲区**：若仅修改 class 或 style 导致文本换行，而没有发生 childList 或 characterData 变动，此时不会触发 MutationObserver 回调——光标会短暂停留在旧位置，直到下一个 Token 到达时自愈。本库有意未开启 `attributes: true` 监听。
- **末行刚好占满整行宽度**：行内光标本身不占用任何排版空间；当最后一行文本恰好填满容器宽度时，真实的行内文字本该换行，而浮层光标会暂时被限制在容器边缘。此现象极为短暂（偏差 ≤ 几个像素，持续几帧），在下一次文本换行时自动恢复。

<span id="footguns"></span>

## 避坑指南

<span id="inline-slot-components"></span>

### 在 JSX 中内联定义插槽组件

```tsx
// ⚠️ 每次渲染都产生新的组件标识：插槽每次都会卸载并重新挂载，
// 探测状态和停顿计时随之重置。
<AIMarkdown streamingCursor={() => <AIMarkdownStreamingCursor indicator={MyIndicator} />} ... />

// ✅ 模块作用域。
const MyCursor = () => <AIMarkdownStreamingCursor indicator={MyIndicator} />;
<AIMarkdown streamingCursor={MyCursor} ... />
```

<span id="going-back-to-content---because-its-inline-in-code-blocks"></span>

### 因为“代码块内需要显示光标”而回退到 `content + '▍'`

直接向内容末尾追加字符确实可以在代码块内部强行显示光标（内置光标在代码块中会主动隐藏）。但如果这种视觉效果比解析流水线的完整性更重要，你必须清楚其中的代价：每一个流式输出帧都会退化为全量重新解析（增量解析被永久关死），且该字符很可能会在中途破坏数学公式和 Mermaid 图表。代码块内主动隐藏光标是经过深思熟虑的设计权衡，而非疏漏。

<span id="expecting-a-waiting-indicator-before-the-first-token"></span>

### 期望在首个 Token 产生前展示等待状态

内容为空时不存在任何可供锚定的文本，因此在首个字符到达前光标会保持隐藏。首个 Token 到达前的加载动画应在业务组件中通过简单的条件渲染实现——参见[端到端流式聊天示例](streaming-chat-example.md)——自行管理加载动画不仅逻辑清晰，还能自由控制其摆放位置（如头像旁、气泡内），这本身也是行内光标无法做到的。

<span id="wrapping-the-indicator-in-extra-text-flow-elements"></span>

### 在指示器中包裹过大的文本流元素

指示器渲染在一个高度为 0、带有 `pointer-events: none` 的浮层中。如果你在自定义指示器中渲染了较大尺寸的元素（如文本标签、工具栏），它会直接遮挡锚点行下方的文字——定位外壳**不会**预留排版占位空间。请保持指示器为字形大小；任何尺寸更大的组件都应放置在 `<AIMarkdown>` 外部。

<span id="integrating-a-custom-typography-wrapper"></span>

## 配合自定义排版包装器使用

外壳通过其 DOM 父节点来定位渲染出的正文内容。请确保在正文与光标兄弟节点外层保留一个真实的包装器；使用 Fragment 或设置 `display: contents` 会破坏几何尺寸计算的假设前提，即便普通 Markdown 看起来渲染正常。保持光标处于相同的内容作用域内，并避免在 Markdown 之后紧接着放置工具栏，以免尾部遍历时将其误认为是文档正文。

在验证光标定位时，建议测试以下用例：跨行折行段落、标题到段落的过渡、RTL 文本、末尾带有 Emoji 表情、异步字体加载以及流式接收中的脚注。同时应当验证设计上的主动隐藏状态：空文本、代码块内部、数学公式中以及末尾为图片（无论生成中还是已完成）的情形。在这些状态下光标隐藏并不代表请求已结束；消息的状态 UI 负责向用户传递连接状态。

在段落等内部容器中滚动时，光标会跟随末字移动。只要容器边界允许，间距为 4px。滚动和调整窗口大小不会重置停顿计时。环境无法测量文字位置时，指示器会暂时隐藏，正文仍可阅读。

内置的停顿计时器测量的是内容根节点下的 DOM 活动，而非传输层的物理连接健康状况。请用你的请求状态来处理错误、取消与重试；5 秒后出现的旋转圆环无法区分这些结果。
