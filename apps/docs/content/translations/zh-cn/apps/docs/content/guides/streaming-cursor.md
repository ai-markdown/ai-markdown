# 流式光标

回答生成期间，光标标出新文字将要出现的位置。React 和 Vue 默认都不显示光标，把 `AIMarkdownStreamingCursor` 传给 `streamingCursor` 即可启用。

<span id="enable-the-cursor"></span>

## 启用光标

<span id="react"></span>
<span id="vue"></span>

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function StreamingMessage({ content, done }: { content: string; done: boolean }) {
  return (
    <div aria-busy={!done}>
      <AIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
    </div>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
defineProps<{ content: string; done: boolean }>();
</script>

<template>
  <div :aria-busy="!done">
    <AIMarkdown :content="content" :streaming="!done" :streaming-cursor="AIMarkdownStreamingCursor" />
  </div>
</template>
```

**React + Mantine**

同 React 的写法，把 `AIMarkdown` 换成 `MantineAIMarkdown`。光标样式已包含在 Mantine 的样式表中。

<!-- /framework-tabs -->

`content` 应始终等于实际收到的 Markdown。光标画在页面上层，不属于正文，选中和复制回答时都不会带上它。`streaming` 变为 false 后，光标随即移除。使用 [平滑输出](smooth-streaming.md)时，它会保留到最后的文字显示完。

<span id="accessibility"></span>
<span id="可访问性"></span>

光标带有 `aria-hidden`，不会被辅助技术读出。请像上面那样在自己的消息容器上设置 `aria-busy`，说明回答仍在变化。

<span id="expecting-a-waiting-indicator-before-the-first-token"></span>
<span id="期望在首个-token-产生前展示等待状态"></span>

第一个字到达之前没有可以跟随的文字，因此光标不显示。请在 Markdown 组件旁边显示自己的等待提示，或者先用它代替组件。[聊天示例](chat.md)中有现成的写法。

<span id="the-default-indicator"></span>
<span id="默认指示器"></span>
<span id="choose-the-default-animation-styles"></span>
<span id="default-animation"></span>
<span id="选择默认动画样式"></span>

## 默认动画

内置指示器是一个圆点，大小与当前行匹配。渲染内容五秒没有变化时，它会变成圆环，内容再次变化后恢复为圆点。

| 导入                                    | 得到什么                             |
| --------------------------------------- | ------------------------------------ |
| `@ai-markdown/styles/markdown.css`      | 默认排版和光标动画                   |
| `@ai-markdown/styles/cursor.css`        | 只有光标动画，适合已有自己排版的页面 |
| `@ai-markdown/react-mantine/styles.css` | Mantine 集成样式，其中包含光标动画   |
| 都不导入                                | 圆点和圆环仍然可见，但不会动         |

选其中一个导入即可，全部入口见 [Styles](../../../../packages/styles/README.md)。动画只改变透明度和变换，不会让 Markdown 重新渲染。

圆环只说明内容有一段时间没变，分不清是模型较慢还是连接已断。出错、重试和取消请以你自己的请求状态为准。

<span id="check-reduced-motion"></span>

系统设置了减少动态效果时，默认指示器不再闪烁和旋转，圆点与圆环仍可从形状上区分。

<span id="where-the-cursor-stops"></span>
<span id="cursor-position"></span>
<span id="光标停在哪里"></span>

## 光标位置

末尾是正文时，光标跟在最后一个可见的字后面。段落、标题、列表项、表格单元格、引用块、定义列表和行内格式都算正文。末尾是其他内容时，光标会隐藏，不会退回前面的段落。

流式显示下面这段回答，两种状态都能看到：

````md
Run this command:

```sh
pnpm build
```

Then open the page.
````

| 目前收到                 | 光标           |
| ------------------------ | -------------- |
| `Run this command:`      | 在冒号后面     |
| 围栏尚未闭合，或刚刚闭合 | 隐藏           |
| `Then open`              | 在 `open` 后面 |

光标隐藏不代表请求已经结束。

<span id="definition-aware-anchoring-221"></span>
<span id="定义感知锚定221"></span>
<span id="footnotes"></span>

### 脚注

正在输出 `[^n]: text` 这样的脚注定义时，光标会跟着新文字进入脚注列表，嵌套在其他脚注中的定义也一样。其他时候，光标会跳过末尾的脚注列表，留在正文结尾。如果共享脚注列表由另一个分段显示，光标会先隐藏，等自己这一段又有可跟随的文字时再出现。

<span id="when-the-cursor-hides"></span>
<span id="hide-conditions"></span>
<span id="光标何时会隐藏"></span>

### 隐藏条件

| 回答末尾是                                     | 光标隐藏的原因                                                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- |
| 还没有内容                                     | 没有可以跟随的文字                                                                      |
| 代码块或行内代码（`pre`、`code`）              | 代码组件可能自行滚动，或替换其中的内容                                                  |
| 公式（`.katex`）                               | 输出是定位排列的标记，不是连续文字                                                      |
| SVG，例如 Mermaid 图表                         | 不是文字                                                                                |
| 最后一个元素是 `hr`、`br` 或 `img`             | 其中没有可以跟随的文字                                                                  |
| 未完成的图片，显示为 “Generating…”             | 它的标签声明了 `data-aimd-cursor="deny"`。图片完成后光标同样隐藏                        |
| 声明了 `data-aimd-cursor="deny"` 的元素        | 组件说明其中的文字不是正文，参见[光标进入声明](#cursor-entry-for-your-own-elements-370) |
| 原始 HTML 产生的未知元素                       | 光标只进入已知的正文元素                                                                |
| 正在输出的链接定义 `[label]: …`                | 它不产生任何可见内容                                                                    |
| 正在输出的脚注定义，但脚注列表由另一个分段显示 | 新文字出现在这个组件之外                                                                |

`MarkdownTable` 和 `MarkdownCodeBlock` 把内容放在光标不会进入的元素里，所以回答末尾位于其中时，光标隐藏。普通 Markdown 表格的单元格可以显示光标。

<span id="cursor-entry-for-your-own-elements-370"></span>
<span id="control-cursor-entry-370"></span>
<span id="让自己的元素决定光标能否进入370"></span>

## 控制光标进入元素（3.7.0+）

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

把组件传给 `indicator`，就能换掉读者看到的图形，寻找和跟随文字仍由外壳完成。两个组件都要定义在渲染消息的组件之外，并且只定义一次。

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '@ai-markdown/react';

function MyIndicator({ height, width, lastMutationAt }: AIMarkdownStreamingIndicatorProps) {
  // height/width：最后一个字符的渲染尺寸（px），用于匹配行高。
  // lastMutationAt：指示器出现或内容变动时的 performance.now() 时间戳，
  // 可据此实现自己的停顿样式。
  return <span style={{ display: 'block', width: 3, height, backgroundColor: 'currentColor' }} />;
}

// 模块作用域：两个绑定都必须保持引用稳定。
const MyCursor = () => <AIMarkdownStreamingCursor indicator={MyIndicator} />;

<AIMarkdown content={content} streaming={!done} streamingCursor={MyCursor} />;
```

**Vue**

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

<!-- /framework-tabs -->

外壳会传入三个值：

- `height` 和 `width` 是最后一个字的像素尺寸，只在测量结果变化时更新。字号不变时，换一个字也可能改变尺寸。
- `lastMutationAt` 是指示器出现或内容最近一次变化时的 `performance.now()`。几个 token 可能合并为一次更新。可以在 effect 中用它实现自己的停顿状态。

外壳让指示器与文字顶部对齐。高度小于 `height` 的指示器需要自行居中，默认圆点用的是 `marginTop: Math.round((height - size) / 2)`。像上面那样与文字等高的竖条无需处理。

位置由外壳直接设置，因此不会传给指示器。如果你的指示器带有动画，请遵循 `prefers-reduced-motion`。

<span id="behavior-details"></span>
<span id="细节行为说明"></span>
<span id="integrating-a-custom-typography-wrapper"></span>
<span id="配合自定义排版包装器使用"></span>
<span id="check-your-layout"></span>
<span id="layout-checks"></span>
<span id="在自己的布局中检查"></span>

## 布局检查

光标通过父元素找到正文。[自定义排版组件](custom-typography.md#children-dom-structure-and-cursor-placement)必须把正文和光标放在同一个真实元素里。Fragment 或 `display: contents` 没有自己的盒子，无法作为定位基准。工具栏请放在 Markdown 之外，以免其中的文字被当成回答的结尾。

用你自己的样式试一遍：

- 会换行的段落，以及标题后接段落
- 末尾的 emoji，以及从右到左的文字，此时光标位于最后一个字的左侧
- 较晚加载的字体、调整窗口大小、滚动内容
- 正在输出的脚注
- 各种隐藏状态：没有文字、代码、公式和图片

还要了解这些限制：

<span id="known-boundaries"></span>
<span id="已知边界限制"></span>

- **只改样式。** 类名或样式变化移动了文字，但内容区大小和文字都没变时，光标会留在原处，直到下一次更新。
- **末行刚好写满。** 光标不占行内空间。文字到达边缘时，光标会停在容器内侧，直到下一次换行。
- **变换。** 祖先元素的缩放会自动换算，不支持旋转和倾斜。
- **竖排文字。** 不支持竖排。光标仍会显示，但位置可能不对。
- **服务端渲染。** 服务端只输出不可见的包装元素，浏览器测量文字之后才显示指示器。
- **同一文档的多个分段。** 每个正在输出且设置了插槽的分段都会显示光标。请只把 `streamingCursor` 传给正在接收文字的分段，或者改用会轮流显示的[平滑分段](smooth-streaming.md#multi-chunk-documents-turn-taking)。
- **无法测量文字。** 浏览器测不到文字位置时，指示器隐藏，正文仍可阅读。

<span id="why-not-append-a-cursor-character"></span>

## 为什么不能直接追加光标字符？

传入 `content + '▍'` 会把光标写进源文本，带来三个问题：

1. **每次更新都要解析整条消息。** [增量解析](incremental-rendering.md#incremental-parse-prefix-freeze)要求新内容是在旧内容后面追加的。删掉光标字符，再加到更后面，就不再是追加。
2. **字符会混进公式、图表和代码。** 未写完的 `$$` 公式可能解析失败，Mermaid 也会把它当作图表源码。
3. **结束时内容还要再变一次。** 去掉这个字符会更新最后一块，尽管回答本身没有变化。

<span id="going-back-to-content---because-its-inline-in-code-blocks"></span>
<span id="因为代码块内需要显示光标而回退到-content--"></span>

追加的字符确实能显示在代码块里，内置光标则会在那里隐藏。如果一定要这种效果，就要接受上述代价，并且不要把这个字符保存或复制出去。

<span id="how-it-works"></span>
<span id="运行机制"></span>

## 工作原理

1. **插槽。** `streaming` 为 true 时，渲染器在正文之后挂载 `streamingCursor` 组件，不传任何 props。组件按引用比较。
2. **外壳。** `AIMarkdownStreamingCursor` 找到最后一个文本节点，用 Range API 测量最后一个字，再把绝对定位的容器移到旁边。内容、尺寸、滚动位置或字体变化时会重新测量。位置直接写入 DOM，不会引起框架重新渲染。
3. **指示器。** 也就是你看到的图形，可以通过 `indicator` prop 替换。

正文 DOM 的任何变化都会重新开始停顿计时，包括图表重绘和共享脚注更新。滚动和调整窗口大小不会。

Vue 的细节见[光标行为](../reference/vue.md#cursor-behavior)。

<span id="footguns"></span>
<span id="common-mistakes"></span>
<span id="避坑指南"></span>

## 注意事项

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

<span id="wrapping-the-indicator-in-extra-text-flow-elements"></span>
<span id="在指示器中包裹过大的文本流元素"></span>

### 在指示器中放入过大的元素

指示器位于高度为零、不响应指针事件的一层。它不预留空间，所以文字标签或工具栏会盖住下面的正文。请让指示器与一个字差不多大，更大的内容放在 Markdown 组件之外。
