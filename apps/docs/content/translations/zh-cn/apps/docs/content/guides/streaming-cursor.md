# 流式光标

流式光标跟随消息中最后一个可见字符。默认关闭，通过 `AIMarkdownStreamingCursor` 启用。

- **自动定位**：跟随最后的可见文字，包括标题、列表和表格单元格。
- **不属于内容**：绘制在页面上层，选中和复制文字时不会带上它。
- **仅在流式输出时显示**：`streaming` 变为 `false` 后移除。
- **停顿状态**：内容区连续五秒没有变化时，圆点变为圆环。

<span id="usage"></span>
<span id="enable-the-cursor"></span>
<span id="react"></span>
<span id="vue"></span>
<span id="accessibility"></span>
<span id="expecting-a-waiting-indicator-before-the-first-token"></span>
<span id="启用光标"></span>
<span id="可访问性"></span>
<span id="期望在首个-token-产生前展示等待状态"></span>

## 用法

把组件传给 `streamingCursor`：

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

先按[渲染 Markdown](quick-start.md?framework=mantine#render-markdown)配置 Mantine 的 Provider 和样式。

```tsx
import { AIMarkdownStreamingCursor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@ai-markdown/react-mantine/styles.css';

export function StreamingMessage({ content, done }: { content: string; done: boolean }) {
  return (
    <div aria-busy={!done}>
      <MantineAIMarkdown content={content} streaming={!done} streamingCursor={AIMarkdownStreamingCursor} />
    </div>
  );
}
```

<!-- /framework-tabs -->

读屏软件不会读出光标。请像上面那样在消息容器上设置 `aria-busy`，告知内容仍在变化。

<span id="default-animation"></span>
<span id="choose-the-default-animation-styles"></span>
<span id="the-default-indicator"></span>
<span id="check-reduced-motion"></span>
<span id="默认指示器"></span>
<span id="选择默认动画样式"></span>

## 默认动画

动画包含在默认样式表中：

| 样式表                                  | 内容                   |
| --------------------------------------- | ---------------------- |
| `@ai-markdown/styles/markdown.css`      | 默认排版和光标动画     |
| `@ai-markdown/styles/cursor.css`        | 仅光标动画             |
| `@ai-markdown/react-mantine/styles.css` | Mantine 样式和光标动画 |

没有导入其中任何一个时，圆点和圆环仍会显示，但没有动画。系统开启“减少动态效果”后，闪烁和旋转会停止。

指示符出现时开始计时。内容区的文字或子节点变化会重新计时，例如图表重绘或脚注更新。光标自身的变化、滚动和调整窗口大小都不会重置计时。

判断请求是否中断，请看请求状态。

<span id="custom-indicator"></span>
<span id="custom-indicators"></span>
<span id="wrapping-the-indicator-in-extra-text-flow-elements"></span>
<span id="自定义指示器"></span>
<span id="在指示器中包裹过大的文本流元素"></span>
<span id="在指示器中放入过大的元素"></span>

## 自定义指示符

把自己的组件传给 `indicator`：

<!-- framework-tabs -->

**React**

```tsx
import { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '@ai-markdown/react';

function Bar({ height }: AIMarkdownStreamingIndicatorProps) {
  return <span style={{ display: 'block', width: 3, height, backgroundColor: 'currentColor' }} />;
}

// Define it once, outside the component that renders the message.
export const BarCursor = () => <AIMarkdownStreamingCursor indicator={Bar} />;
```

```tsx
<AIMarkdown content={content} streaming={!done} streamingCursor={BarCursor} />
```

**Vue**

```ts
import { defineComponent, h } from 'vue';
import { AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from '@ai-markdown/vue';

const Bar = defineComponent(
  (props: AIMarkdownStreamingIndicatorProps) => () =>
    h('span', {
      style: { display: 'block', width: '3px', height: `${props.height}px`, backgroundColor: 'currentColor' },
    }),
  { props: ['height', 'width', 'lastMutationAt'] }
);

// Define it once, outside the component that renders the message.
export const BarCursor = defineComponent({ setup: () => () => h(AIMarkdownStreamingCursor, { indicator: Bar }) });
```

```vue
<AIMarkdown :content="content" :streaming="!done" :streaming-cursor="BarCursor" />
```

<!-- /framework-tabs -->

指示符接收三个 props：

| 名称             | 类型     | 说明                                            |
| ---------------- | -------- | ----------------------------------------------- |
| `height`         | `number` | 最后一个字的高度，单位为像素                    |
| `width`          | `number` | 最后一个字的宽度，单位为像素                    |
| `lastMutationAt` | `number` | 指示符开始或重新计时时的 `performance.now()` 值 |

- 指示符与文字顶部对齐。尺寸较小时需要自行居中，例如 `marginTop: (height - size) / 2`。
- 大小与一个字相当即可。页面不会为它预留空间，过大会盖住其他文字。
- 带有动画时，请遵循 `prefers-reduced-motion`。

<span id="cursor-position"></span>
<span id="where-the-cursor-stops"></span>
<span id="when-the-cursor-hides"></span>
<span id="光标停在哪里"></span>
<span id="光标何时会隐藏"></span>

## 光标位置

内容以非文字结尾时，光标隐藏：

- 还没有内容
- 代码、公式和图表
- 图片和图片占位
- 分隔线和渲染出的 `<br>`。文本末尾的普通换行不会隐藏光标。
- 链接引用定义，例如 `[ref]: /link`
- [表格](tables.md)和[代码块](code-blocks.md)组件。普通 Markdown 表格中，光标会留在单元格里。

光标不会退回前面的段落。第一个字到达之前，请显示自己的等待提示，参见[流式聊天](chat.md)。

<span id="footnotes"></span>
<span id="definition-aware-anchoring-221"></span>
<span id="定义感知锚定221"></span>

### 脚注

`[^1]: text` 这样的脚注正在输出时，光标会跟随到脚注列表中。使用[分段渲染](documents-and-references.md)时，如果脚注列表由另一个分段显示，光标隐藏。

<span id="custom-elements"></span>
<span id="cursor-entry-for-your-own-elements-370"></span>
<span id="让自己的元素决定光标能否进入370"></span>

### 自定义元素

光标只进入常见的文字元素。在自定义组件的根元素上设置 `data-aimd-cursor` 可以改变这一行为：

<!-- framework-tabs -->

**React**

```tsx
const components: AIMarkdownCustomComponents = {
  blockquote: ({ children }) => <aside data-aimd-cursor="allow">{children}</aside>,
};
```

**Vue**

```vue
<template>
  <aside data-aimd-cursor="allow"><slot /></aside>
</template>
```

<!-- /framework-tabs -->

| 值      | 效果                         |
| ------- | ---------------------------- |
| `allow` | 光标可以进入该元素           |
| `deny`  | 内容以该元素结尾时，光标隐藏 |

- `allow` 只对该元素生效，子元素单独判断。`deny` 会让光标停止查找，内部的 `allow` 无效。
- 内容中的原始 HTML 无法设置它，因为默认的清洗规则会移除 `data-*` 属性。
- `@ai-markdown/react` 和 `@ai-markdown/vue` 导出 `CURSOR_ENTRY_ATTRIBUTE` 和 `CursorEntry` 类型。

<span id="limitations"></span>
<span id="check-your-layout"></span>
<span id="known-boundaries"></span>
<span id="behavior-details"></span>
<span id="integrating-a-custom-typography-wrapper"></span>
<span id="细节行为说明"></span>
<span id="配合自定义排版包装器使用"></span>
<span id="在自己的布局中检查"></span>
<span id="已知边界限制"></span>

## 限制

- [自定义排版组件](custom-typography.md#use-with-the-streaming-cursor)必须把内容和光标放在同一个真实元素中。使用 Fragment 或 `display: contents` 会导致位置错误。
- 样式变化移动了文字但没有改变内容尺寸时，光标在下一次更新时才会移动。
- 支持祖先元素等比缩放，不支持旋转、倾斜和竖排文字。
- 服务端渲染时，浏览器完成首次测量后才显示指示符。

<span id="faq"></span>
<span id="footguns"></span>
<span id="how-it-works"></span>
<span id="运行机制"></span>
<span id="工作原理"></span>
<span id="避坑指南"></span>
<span id="注意事项"></span>

## 常见问题

<span id="do-not-append-a-cursor-character"></span>
<span id="append-a-cursor-character"></span>
<span id="why-not-append-a-cursor-character"></span>
<span id="going-back-to-content---because-its-inline-in-code-blocks"></span>
<span id="为什么不能直接追加光标字符"></span>
<span id="因为代码块内需要显示光标而回退到-content--"></span>
<span id="直接追加光标字符"></span>

### 不要在内容末尾追加光标字符

使用 `content + '▍'` 时，这个字符会进入公式、图表和代码，而且每次更新都要重新解析整条消息。

<span id="the-cursor-restarts-on-every-update"></span>
<span id="inline-slot-components"></span>
<span id="在-jsx-中内联定义插槽组件"></span>

### 光标在每次更新时重新开始

传给 `streamingCursor` 的组件是在渲染过程中创建的。请在模块顶层定义一次。

<span id="the-cursor-stays-after-the-message-ended"></span>
<span id="the-cursor-stays-after-the-response-ended"></span>
<span id="响应结束后光标仍然显示"></span>

### 消息结束后光标仍然显示

`streaming` 仍为 `true`。完成、出错和停止时都要设为 `false`。使用[平滑输出](smooth-streaming.md)时，光标会保留到文字全部显示完。
