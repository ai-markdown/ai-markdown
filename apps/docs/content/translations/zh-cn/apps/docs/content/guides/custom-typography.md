# 主题与样式

先使用默认样式表，再修改其中的变量。只有需要不同的标记结构时，才替换包住回答的元素。

<span id="load-the-default-look"></span>
<span id="choose-where-to-make-the-change"></span>
<span id="先确定在哪里修改"></span>

## 加载默认外观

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
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown content={text} fontSize={16} />;
}
```

Mantine 组件的字体和颜色来自你的 Mantine 主题，配色也跟随它。本页的变量对它的正文不起作用，各项在哪里修改见 [Mantine 的样式](../../../../packages/styles/README.md#mantine-css)。

<!-- /framework-tabs -->

- `fontSize` 设置正文字号，标题和间距随之缩放。数字表示像素。请使用 `px` 或 `rem`，不要用 `em`，因为 `em` 会在每个元素里重新计算。
- `colorScheme` 默认为 `light`，深色要传入 `dark`。React 和 Vue 不会自动跟随系统设置。

样式没有生效时，见 [Styles](../../../../packages/styles/README.md#missing-styles)。代码着色以及表格、图片的按钮属于[可选组件](optional-components.md)。

<span id="change-sizes-spacing-and-colors"></span>

## 调整字号、间距和颜色

渲染器会在元素上写入两个属性，变量就设置在它们上面：尺寸、间距和字体用 `data-aimd-variant`，颜色用 `data-aimd-color-scheme`。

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

新的值也会作用于回答中的代码块、表格和图片。写在 `:root` 或外层元素上不起作用，因为每条回答都声明了自己的值。全部变量见[设计变量](design-tokens.md)。

<span id="use-different-styles-in-different-places"></span>
<span id="multiple-variants-via-attributes"></span>
<span id="multiple-variants-via-class-names"></span>
<span id="通过属性实现多套排版变体"></span>

## 不同位置使用不同样式

给每个位置起一个 `variant` 名称。例如用紧凑的聊天消息和宽版报告显示同一条回答：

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

名称可以任意取。新名称从默认值开始，不会带上你对 `default` 的修改。宽度规则写明了包装元素的类名，因为回答中的代码块和表格也带有同样的属性。

<span id="inside-a-chat-bubble"></span>
<span id="wrapping-inside-a-chat-bubble"></span>
<span id="在聊天气泡中换行"></span>

## 放在聊天气泡中

聊天气泡常为纯文本设置换行规则，例如 `white-space: pre-wrap`。默认的包装元素会重置它们，所以回答里不会多出空行，单词也不会被拆开。过长的网址会自动换行。

较宽的表格仍可能撑宽弹性布局的气泡。请允许这一列收缩：

```css
.message-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
}
```

在 flex 布局中，给气泡设置 `min-width: 0`。韩文如果只想在词与词之间换行，请在样式表之后加上 `.aimd-typography-root { word-break: keep-all; }`。

<span id="replace-the-wrapper"></span>
<span id="the-typography-contract"></span>
<span id="reusing-the-default-stylesheet-with-a-custom-wrapper"></span>
<span id="mantine-extending-vs-replacing"></span>
<span id="typography-接口契约"></span>
<span id="mantine扩展与完全替换"></span>
<span id="mantine扩展与替换"></span>
<span id="在自定义包装器中复用官方默认样式表"></span>
<span id="在自定义包装器中复用默认样式表"></span>

## 替换包装元素

整条回答位于一个包装元素中。要换成别的元素、添加属性，或者为内部组件提供 Context，可以通过 `Typography` 替换它。下面的包装元素是带有朗读名称的 `<article>`，并保留默认外观：

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMarkdownTypographyComponent } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

const ArticleShell: AIMarkdownTypographyComponent = ({ children, ref, fontSize, variant, colorScheme, style }) => (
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
  return <AIMarkdown content={text} Typography={ArticleShell} />;
}
```

**Vue**

```vue
<!-- ArticleShell.vue -->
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
import ArticleShell from './ArticleShell.vue';

defineProps<{ text: string }>();
const theme = defineTheme({ Typography: ArticleShell });
</script>

<template>
  <AIMarkdown v-bind="theme" :content="text" />
</template>
```

**React + Mantine**

```tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';
import MantineAIMarkdown, { MantineAIMarkdownTypography } from '@ai-markdown/react-mantine';

const ArticleShell: AIMarkdownTypographyComponent = (props) => (
  <article aria-label="Assistant message">
    <MantineAIMarkdownTypography {...props} />
  </article>
);

export function Answer({ text }: { text: string }) {
  return <MantineAIMarkdown content={text} Typography={ArticleShell} />;
}
```

<!-- /framework-tabs -->

<span id="rules-for-a-wrapper"></span>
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

### 编写包装组件的规则

- **原样渲染全部子内容。** 除了文字，里面还可能有隐藏的标记和光标。
- **传递样式。** 标题和间距所用的字号就在其中。React 中要展开 `style`。Vue 会自动加到单个根元素上；有多个根元素或设置了 `inheritAttrs: false` 时，请把 `$attrs` 绑定到包住插槽的元素。
- **使用默认样式表时，保留类名和两个属性。** 没有这个类名，所有元素规则都不会生效，包括聊天气泡的换行规则。
- **组件只定义一次**，放在渲染之外。每次都新建组件会让整条回答重新创建，内部状态也会丢失。
- **不要把所有 props 都放到元素上。** `fontSize`、`variant` 和 `colorScheme` 不是 HTML 属性。

包装组件就是普通组件，可以读取设计系统的主题，也可以提供 Context。与消息有关的数据请使用 [`metadata`](metadata-context.md)。

<span id="wrappers-in-split-answers"></span>

### 多段回答中的包装组件

[同一条回答的各个分段](documents-and-references.md)按页面上的位置排序。React 通过包装组件收到的 `ref` 找到这个位置。请把它绑定到包住内容的元素上，并让该元素一直保持挂载。组件自己也需要 ref 时，把两个合并。某个分段没有对应元素时，React 会在开发环境给出警告。Vue 会自己找到元素。

如果包装组件用 portal 或 `<Teleport>` 把内容移到别处，请给每个分段设置 `documentIndex`。

<span id="wrappers-and-the-cursor"></span>
<span id="children-dom-structure-and-cursor-placement"></span>
<span id="add-a-display-contents-wrapper-for-grid-layout"></span>
<span id="用于-grid-网格布局的-display-contents-包装器"></span>
<span id="在网格布局中使用-display-contents-包装器"></span>
<span id="子节点dom-结构与光标定位"></span>

### 包装组件与光标

[流式光标](streaming-cursor.md)根据直接包含各个块的元素来定位。请让这些块和光标留在同一个普通元素中。`display: contents` 的元素没有自己的布局盒，光标无法在其中定位。

<span id="add-an-element-inside-the-wrapper"></span>
<span id="the-extrastyles-slot"></span>
<span id="extrastyles-插槽"></span>

## 在包装元素内再加一层

`ExtraStyles` 在包装元素和内容之间再加一个元素。如果某个 CSS 作用域在更换包装元素后仍要保留，就放在这里：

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

Mantine 组件在这里使用 `MantineAIMDefaultExtraStyles`，它的元素规则都在其中。传入自己的组件时，请把它包在里面，否则这些规则会失效。

<!-- /framework-tabs -->

它只接收内容，变量通过 CSS 继承传进来。
