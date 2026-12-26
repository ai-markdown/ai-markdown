# 样式

先导入默认样式表，再修改其中的 CSS 变量。只有需要改变 HTML 结构时，才替换排版组件。

- **CSS 变量**：字体、字号、间距和颜色来自同一套[设计变量](design-tokens.md)。
- **样式变体**：同一页面可以同时使用多种样式。
- **互不影响**：默认样式只在 Markdown 组件内部生效。
- **Mantine**：字体和颜色改由 Mantine 主题提供。

<span id="import-the-default-styles"></span>
<span id="choose-where-to-make-the-change"></span>
<span id="先确定在哪里修改"></span>

## 导入默认样式

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import './answer.css'; // your changes, shown below

export function Answer({ text, dark }: { text: string; dark: boolean }) {
  return <AIMarkdown content={text} fontSize={16} colorScheme={dark ? 'dark' : 'light'} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import './answer.css'; // your changes, shown below

defineProps<{ text: string; dark: boolean }>();
</script>

<template>
  <AIMarkdown :content="text" :font-size="16" :color-scheme="dark ? 'dark' : 'light'" />
</template>
```

**React + Mantine**

```tsx
import { MantineProvider } from '@mantine/core';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

export function Answer({ text }: { text: string }) {
  return (
    <MantineProvider>
      <MantineAIMarkdown content={text} fontSize={16} />
    </MantineProvider>
  );
}
```

应用已有 `MantineProvider` 时可以直接复用。字体和颜色在 [Mantine 主题](../../../../packages/styles/README.md#mantine-css)中设置。需要代码高亮时，保留[快速开始](quick-start.md?framework=mantine#render-markdown)中的配置。

<!-- /framework-tabs -->

- `fontSize` 设置正文字号，标题和间距随之缩放。数字表示像素，字符串请使用 `px` 或 `rem`，不要使用 `em`。
- 即使系统使用深色模式，React 和 Vue 也默认使用 `colorScheme="light"`。Mantine 跟随 `MantineProvider`。参见[深色模式](#dark-mode)。

样式缺失时，参见 [`@ai-markdown/styles`](../../../../packages/styles/README.md#missing-styles)。

<span id="sizes-spacing-and-colors"></span>

## 字号、间距与颜色

字号、间距和字体变量写在 `data-aimd-variant` 上，颜色变量写在 `data-aimd-color-scheme` 上：

```css
/* answer.css */
[data-aimd-variant='default'] {
  --aimd-line-height: 1.7;
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

这些选择器也能匹配可选组件。每个组件都会声明自己的变量，写在 `:root` 或父元素上不起作用。间距差异见[设计变量](design-tokens.md#spacing-scale)。

<span id="body-font"></span>

## 正文字体

内容沿用外层元素的字体。在自己的容器上设置 `font-family`：

```css
.answer {
  font-family: Inter, system-ui, sans-serif;
}
```

- 标题和代码有单独的变量：`--aimd-font-family-headings` 和 `--aimd-font-family-monospace`。
- 使用 Mantine 时，在主题中设置 `fontFamily`。

<span id="style-variants"></span>
<span id="multiple-variants-via-attributes"></span>
<span id="multiple-variants-via-class-names"></span>
<span id="通过属性实现多套排版变体"></span>

## 样式变体

为每个位置设置各自的 `variant` 名称：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';

export function Previews({ answer }: { answer: string }) {
  return (
    <>
      <AIMarkdown content={answer} variant="compact" fontSize={14} />
      <AIMarkdown content={answer} variant="report" fontSize={17} />
    </>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';

defineProps<{ answer: string }>();
</script>

<template>
  <AIMarkdown :content="answer" variant="compact" :font-size="14" />
  <AIMarkdown :content="answer" variant="report" :font-size="17" />
</template>
```

<!-- /framework-tabs -->

```css
[data-aimd-variant='compact'] {
  --aimd-line-height: 1.4;
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 0.75);
}
[data-aimd-variant='report'] {
  --aimd-line-height: 1.75;
}
.aimd-typography-root[data-aimd-variant='report'] {
  max-width: 70ch;
  margin-inline: auto;
}
```

- 名称可以任意取。新变体使用库的初始值，不会继承你对 `default` 的修改。
- `max-width` 这类针对根元素的规则，要加上类名 `aimd-typography-root`，因为代码块和表格也带有同样的属性。

<span id="dark-mode"></span>

## 深色模式

`colorScheme="dark"` 只改变内容的颜色，不会为页面添加背景。请在自己的容器上设置深色背景：

<!-- framework-tabs -->

**React**

```tsx
<div className="answer" data-theme={dark ? 'dark' : 'light'}>
  <AIMarkdown content={text} colorScheme={dark ? 'dark' : 'light'} />
</div>
```

**Vue**

```vue
<div class="answer" :data-theme="dark ? 'dark' : 'light'">
  <AIMarkdown :content="text" :color-scheme="dark ? 'dark' : 'light'" />
</div>
```

**React + Mantine**

文字和背景都跟随 `MantineProvider` 的配色，不需要额外的 CSS。

<!-- /framework-tabs -->

```css
.answer[data-theme='dark'] {
  background: #0d1117;
}
```

要为某个变体单独设置深色配色，请同时使用两个属性：

```css
[data-aimd-variant='report'][data-aimd-color-scheme='dark'] {
  --aimd-color-text: #e8e3d9;
  --aimd-color-anchor: #ffb86c;
}
```

配色名为 `dark` 时，高亮器和图表才会收到深色设置。使用 highlight.js 时还要单独切换样式表，见[浅色与深色主题](code-blocks.md#light-and-dark-themes)。

<span id="chat-bubbles"></span>
<span id="wrapping-inside-a-chat-bubble"></span>
<span id="在聊天气泡中换行"></span>

## 聊天气泡

从外层继承的 `white-space: pre-wrap` 等规则会被重置，长网址会自动换行。要避免宽表格撑开气泡，请允许所在的列收缩：

```css
.message-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
}
```

- 在 flex 行中，为气泡设置 `min-width: 0`。
- 韩文需要只在词间换行时，在样式表之后添加 `.aimd-typography-root { word-break: keep-all; }`。

<span id="custom-typography-component"></span>
<span id="the-typography-contract"></span>
<span id="reusing-the-default-stylesheet-with-a-custom-wrapper"></span>
<span id="mantine-extending-vs-replacing"></span>
<span id="typography-接口契约"></span>
<span id="mantine扩展与完全替换"></span>
<span id="mantine扩展与替换"></span>
<span id="在自定义包装器中复用官方默认样式表"></span>
<span id="在自定义包装器中复用默认样式表"></span>

## 自定义排版组件

`Typography` 替换排版组件，它输出内容外层的根元素。下面使用带无障碍名称的 `<article>`，并保留默认外观：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMarkdownTypographyComponent } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

const ArticleTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, variant, colorScheme, style }) => (
  <article
    ref={ref}
    className="aimd-typography-root"
    data-aimd-variant={variant}
    data-aimd-color-scheme={colorScheme}
    aria-label="Assistant message"
    style={{ fontSize, ...style }}
  >
    {children}
  </article>
);

export function Answer({ text }: { text: string }) {
  return <AIMarkdown content={text} Typography={ArticleTypography} />;
}
```

**Vue**

```vue
<!-- ArticleTypography.vue -->
<script setup lang="ts">
defineProps<{ fontSize: string; variant: string; colorScheme: string }>();
</script>

<template>
  <article
    class="aimd-typography-root"
    :data-aimd-variant="variant"
    :data-aimd-color-scheme="colorScheme"
    aria-label="Assistant message"
    :style="{ fontSize }"
  >
    <slot />
  </article>
</template>
```

```vue
<!-- Answer.vue -->
<script setup lang="ts">
import AIMarkdown, { defineTheme } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import ArticleTypography from './ArticleTypography.vue';

defineProps<{ text: string }>();
const theme = defineTheme({ Typography: ArticleTypography });
</script>

<template>
  <AIMarkdown v-bind="theme" :content="text" />
</template>
```

**React + Mantine**

```tsx
import { MantineProvider } from '@mantine/core';
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';
import MantineAIMarkdown, { MantineAIMarkdownTypography } from '@ai-markdown/react-mantine';

const ArticleTypography: AIMarkdownTypographyComponent = (props) => (
  <article aria-label="Assistant message">
    <MantineAIMarkdownTypography {...props} />
  </article>
);

export function Answer({ text }: { text: string }) {
  return (
    <MantineProvider>
      <MantineAIMarkdown content={text} Typography={ArticleTypography} />
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

<span id="component-requirements"></span>
<span id="footguns"></span>
<span id="recipes"></span>
<span id="forgetting-to-spread-style"></span>
<span id="changing-the-rendered-root-element-on-every-render"></span>
<span id="dont-spread-props-blindly-onto-the-root-if-you-also-override-children"></span>
<span id="theme-aware-wrapper-using-a-design-system"></span>
<span id="inject-a-context-provider-above-markdown-content"></span>
<span id="add-aria-landmarks-for-screen-readers"></span>
<span id="常见用法"></span>
<span id="接入设计系统的主题感知包装器"></span>
<span id="接入设计系统的主题"></span>
<span id="在-markdown-内容外层注入-context-provider"></span>
<span id="为屏幕朗读器添加-aria-地标"></span>
<span id="避坑指南"></span>
<span id="常见错误"></span>
<span id="遗漏展开-style-prop"></span>
<span id="在每次渲染中重新创建根组件定义"></span>
<span id="每次渲染都重新创建排版组件"></span>
<span id="如果同时覆盖了-children不要将-props-盲目展开到根元素上"></span>
<span id="不要把-props-整个展开到根元素上"></span>

### 组件要求

- 原样渲染全部 `children`，其中包含光标和一个隐藏标记。
- 应用带有字号的样式。React 中展开 `style`。Vue 会自动加到唯一的根元素上，有多个根元素或设置了 `inheritAttrs: false` 时，需要自行绑定 `$attrs`。
- 使用默认样式表时，保留类名 `aimd-typography-root` 和两个 `data-aimd-*` 属性。
- 组件在渲染之外定义一次，否则每次更新都会重新创建内容。
- `fontSize`、`variant` 和 `colorScheme` 不是 HTML 属性，不要展开到元素上。

组件中可以读取主题，也可以向内容提供 Context（React）或 `provide`（Vue）的值。消息数据请使用 [`metadata`](metadata-context.md)。

<span id="use-with-split-rendering"></span>

### 与分段渲染配合

- **React**：把 `ref` 绑定到内容外层的元素，它决定[各分段](documents-and-references.md)的顺序。组件自己也需要 ref 时，请合并两者。缺少时开发环境会给出警告。
- **Vue**：自动找到该元素。
- 使用 portal 或 `<Teleport>` 时，在每个分段上设置 `documentIndex`。

<span id="use-with-the-streaming-cursor"></span>
<span id="children-dom-structure-and-cursor-placement"></span>
<span id="add-a-display-contents-wrapper-for-grid-layout"></span>
<span id="用于-grid-网格布局的-display-contents-包装器"></span>
<span id="在网格布局中使用-display-contents-包装器"></span>
<span id="子节点dom-结构与光标定位"></span>

### 与流式光标配合

内容和[光标](streaming-cursor.md)要放在同一个普通元素中。使用 Fragment 或 `display: contents` 会导致光标位置错误。

<span id="extra-styles-component"></span>
<span id="the-extrastyles-slot"></span>
<span id="extrastyles-插槽"></span>

## 附加样式组件

`ExtraStyles` 在根元素和内容之间增加一层元素，例如用来限定 CSS 作用域：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMarkdownExtraStylesComponent } from '@ai-markdown/react';

const QuoteScope: AIMarkdownExtraStylesComponent = ({ children }) => <div className="quote-scope">{children}</div>;

export function Quote({ text }: { text: string }) {
  return <AIMarkdown content={text} ExtraStyles={QuoteScope} />;
}
```

**Vue**

```vue
<!-- QuoteScope.vue, passed as defineTheme({ ExtraStyles: QuoteScope }) -->
<template>
  <div class="quote-scope"><slot /></div>
</template>
```

**React + Mantine**

Mantine 在这里使用 `MantineAIMDefaultExtraStyles`，其中包含元素样式。请在自己的组件中包装它，以保留这些样式。

<!-- /framework-tabs -->

它只接收 `children`。
