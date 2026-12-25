# 自定义排版

每个 Markdown 实例都渲染在一个外壳里。外壳就是根元素，带有字号、类名和主题属性。需要换元素、加类名或在外围包一层 Provider 时，通过 `Typography` prop 替换它。许多外观调整并不需要新的外壳。

<span id="choose-where-to-make-the-change"></span>

## 先确定在哪里修改

| 要改什么                                    | 使用                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| 加载默认样式，或排查样式缺失                | [`@ai-markdown/styles`](../../../../packages/styles/README.md) 的样式导入 |
| 颜色、间距、字体或标题字号                  | [CSS 设计变量](design-tokens.md)，保留默认外壳                            |
| 聊天消息和报告使用不同的数值                | `variant` prop，保留默认外壳，见[下文](#multiple-variants-via-attributes) |
| 某种元素的渲染方式，如链接或表格            | 在 `customComponents` 中注册组件，见[自定义组件](custom-components.md)    |
| 根元素、根元素的属性，或正文外围的 Provider | `Typography`                                                              |
| 外壳内部的额外 CSS 作用域                   | [`ExtraStyles`](#the-extrastyles-slot)                                    |

React 和 Vue 都支持 `Typography` 和 `ExtraStyles`。React 把解析后的字号、排版变体和配色作为 prop 传给外壳，Vue 外壳只接收自己声明的那几项。

外壳（下文也称排版包装器）是渲染器布局契约的一部分。它接收解析后的主题值和注入的 CSS 变量，并且必须原样渲染子节点。子节点中可能有 Markdown 块、隐藏的尾部信号和可选的流式光标。丢弃样式或假定只有一个子节点的包装器，即使短段落看起来正常，也可能破坏公式字号或光标定位。

<span id="the-typography-contract"></span>

## Typography 接口契约

在 React 中，排版组件类型继承自 `PropsWithChildren`。除了 `children` 之外，它还提供了 `fontSize`、`variant`、`colorScheme`、`style` 和可选的 `ref`：

```ts
interface AIMarkdownTypographyProps {
  children?: React.ReactNode;
  ref?: React.RefCallback<Element>;
  fontSize: string; // 已解析的值（如 '0.9375rem'）
  variant: AIMarkdownVariant; // 'default' | string
  colorScheme: AIMarkdownColorScheme; // 'light' | 'dark' | string
  style?: React.CSSProperties; // React 渲染器注入的 CSS 自定义属性
}
```

如果正文复用共享尺寸变量，请将 `style` 合并到自定义根元素，使 `--aimd-font-size-root` 与当前实例的 `fontSize` 一致。排版组件也可以直接返回 `<>{children}</>`，由宿主负责正文样式。两种方式下，富组件都从上下文读取自己的主题。

在协调文档中，React 根据 `ref` 指向的元素确定分块注册时的位置。独立渲染或显式指定 `documentIndex` 时，无需绑定这个 ref。默认排版和 Mantine 排版都会将它绑定到根元素。

```tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';

const Article: AIMarkdownTypographyComponent = ({ children, ref, style }) => (
  <article ref={ref} style={style}>
    {children}
  </article>
);

const WithToolbar: AIMarkdownTypographyComponent = ({ children, ref, style }) => (
  <>
    <header>Answer</header>
    <div ref={ref} style={style}>
      {children}
    </div>
  </>
);
```

1. 优先选包住内容的元素，也可以选紧靠内容之前的元素。选在内容之后，可能会让嵌套分块排到外层分块前面。
2. 该元素要在分块的整个生命周期内保持挂载。按条件显示的标题可能在分块注册时还不存在。
3. 该元素应能代表内容在页面上的实际位置。排版组件通过 portal 把内容放到别处时，请给每个分块设置 `documentIndex`。

如果排版组件自己也需要 ref，请合并两个 ref，让两者在挂载时都拿到元素，并在解绑时都得到清理。React 19 的函数组件可以把 `ref` 作为 prop 读取；类组件上的 ref 指向组件实例。使用类组件时，可在外层包一个函数组件，将 ref 绑定到包住内容的 DOM 元素，也可以给每个分块设置索引。

在开发环境，如果协调文档中的分块没有显式索引，注册时也没有从 ref 拿到 DOM 节点，React 会对该排版组件警告一次。此时分块只能按注册先后定位，重新挂载后脚注编号或脚注区位置可能改变。

```tsx
import AIMarkdown, { type AIMarkdownTypographyComponent } from '@ai-markdown/react';

const MyTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, colorScheme, style }) => (
  <div
    ref={ref}
    className={`my-markdown ${colorScheme}`}
    style={{ fontSize, ...style }} // ← 在这里展开 style
  >
    {children}
  </div>
);

<AIMarkdown content={markdown} Typography={MyTypography} />;
```

`fontSize` 之所以还作为单独的 prop 提供（它同时也以 `--aimd-font-size-root` 的形式包含在 `style` 中），是因为多数外壳要直接在根元素上设置 `font-size`，在 React 中读取单独的 prop 比读取 CSS 自定义属性方便。

Vue 使用组件自身的 DOM 节点定位分块；多根组件使用 fragment 的起始节点。自定义排版无需传递 ref。如果通过 `<Teleport>` 把内容显示在别处，请为每个分块设置 `documentIndex`。

在 Vue 中可定义如下单根组件 `ArticleShell.vue`。声明外壳要用的主题 prop（`fontSize`、`variant`、`colorScheme`），渲染器只传入已声明的项；没有 `props` 选项的函数式组件会收到全部三项。传入的 `class`、`style` 和行内 `--aimd-font-size-root` 自动透传到 article。多根外壳或设置了 `inheritAttrs: false` 的外壳，可将 `$attrs` 绑定到选定的元素上。默认插槽保留全部内容。

```vue
<script setup lang="ts">
import type { AIMarkdownTypographyProps } from '@ai-markdown/vue';
const props = defineProps<AIMarkdownTypographyProps>();
</script>

<template>
  <article
    v-bind="{ 'data-aimd-variant': variant, 'data-aimd-color-scheme': colorScheme }"
    :style="{ fontSize, ...props.style }"
  >
    <slot />
  </article>
</template>
```

```vue
<script setup lang="ts">
import AIMarkdown, { defineTheme } from '@ai-markdown/vue';
import ArticleShell from './ArticleShell.vue';
import QuoteScope from './QuoteScope.vue';

defineProps<{ content: string }>();
const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope });
</script>

<template>
  <AIMarkdown v-bind="theme" :content="content" />
</template>
```

`QuoteScope` 在 article 内渲染默认插槽，也可以在 setup 中调用 `useAIMarkdownTheme()`。

---

<span id="recipes"></span>

## 常见用法

<span id="接入设计系统的主题感知包装器"></span>
<span id="theme-aware-wrapper-using-a-design-system"></span>

### 接入设计系统的主题

```tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';
import { useTheme } from 'my-design-system';

const ThemedTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, colorScheme, style }) => {
  const theme = useTheme();
  return (
    <div
      ref={ref}
      style={{
        fontSize,
        fontFamily: theme.fonts.body,
        color: colorScheme === 'dark' ? theme.colors.textDark : theme.colors.textLight,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
```

<span id="inject-a-context-provider-above-markdown-content"></span>

### 在 Markdown 内容外层注入 Context Provider

```tsx
const ChatContextTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <ChatToolbarContext.Provider value={{ showCopyButtons: true }}>
    <div ref={ref} style={{ fontSize, ...style }}>
      {children}
    </div>
  </ChatToolbarContext.Provider>
);
```

`<AIMarkdown>` 内的自定义组件都可以读取 `ChatToolbarContext`，也可以同时使用[元数据上下文](metadata-context.md)。尚未放进 Context 的业务数据，优先通过 `metadata` 传递。

<span id="add-aria-landmarks-for-screen-readers"></span>

### 为屏幕朗读器添加 ARIA 地标

```tsx
const A11yTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <article ref={ref} role="article" aria-label="Assistant message" style={{ fontSize, ...style }}>
    {children}
  </article>
);
```

<span id="用于-grid-网格布局的-display-contents-包装器"></span>
<span id="add-a-display-contents-wrapper-for-grid-layout"></span>

### 在网格布局中使用 `display: contents` 包装器

当 Markdown 位于父级网格中（例如聊天消息的行布局），默认的 `<div>` 包装器可能打乱网格排布。`display: contents` 可以让包装器不参与网格布局：

```tsx
const GridFriendlyTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <div ref={ref} style={{ display: 'contents', fontSize, ...style }}>
    {children}
  </div>
);
```

> `display: contents` 会移除包装器的布局盒。请检查目标浏览器的无障碍表现。内置光标的坐标依赖内容根元素，搭配光标时请使用有布局盒的普通元素。这种写法只适合不需要光标定位的布局。

---

<span id="multiple-variants-via-class-names"></span>

<span id="multiple-variants-via-attributes"></span>

## 通过属性实现多套排版变体

默认外壳会把 `variant` 和 `colorScheme` 作为数据属性写到根元素上：

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="--aimd-font-size-root: 0.9375rem"
>
  <!-- Markdown 内容 -->
</div>
```

要在紧凑的聊天气泡和宽屏报告中展示同一份回答，保留默认外壳，给两处各设一个变体即可。导入 `@ai-markdown/styles/markdown.css` 后，只覆盖不同的值：

```css
[data-aimd-variant='compact'] {
  --aimd-line-height: 1.4;
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 0.75);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.5);
}
[data-aimd-variant='report'] {
  --aimd-line-height: 1.75;
}
.aimd-typography-root[data-aimd-variant='report'] {
  max-width: 70ch;
  margin-inline: auto;
}
```

```tsx
<AIMarkdown content={answer} variant="compact" fontSize="0.875rem" />
<AIMarkdown content={answer} variant="report" fontSize="1.0625rem" colorScheme={scheme} />
```

```vue
<AIMarkdown :content="answer" variant="compact" font-size="0.875rem" />
<AIMarkdown :content="answer" variant="report" font-size="1.0625rem" :color-scheme="scheme" />
```

这些变量也会作用于该实例内的富组件，因为富组件的根元素带有同样的属性。`max-width` 规则写明了外壳的类名，所以不会影响富组件的根元素。自定义外壳需要自己输出这些属性，见[复用默认样式表](#reusing-the-default-stylesheet-with-a-custom-wrapper)。

`variant` prop 的类型是 `'default' | (string & {})`，即 `'default'` 加任意字符串。你可以传入自己的变体名称，IDE 仍会补全 `'default'`。

---

<span id="the-extrastyles-slot"></span>

## `ExtraStyles` 插槽

`ExtraStyles` 是第二个可选的包装器，位于排版包装器之内、Markdown 内容之外：

```text
<Typography>
  <ExtraStyles>            // ← 可选
    <AIMarkdownContent />
  </ExtraStyles>
</Typography>
```

它适合放置**紧跟 Markdown 内容**、又**独立于排版主题**的 CSS 作用域。Mantine 集成用它限定 `@mantine` CSS 变量的覆盖范围，不影响排版包装器。

```tsx
import type { AIMarkdownExtraStylesComponent } from '@ai-markdown/react';

const MyExtraStyles: AIMarkdownExtraStylesComponent = ({ children }) => (
  <div className="my-markdown-extra-scope">{children}</div>
);

<AIMarkdown content={c} ExtraStyles={MyExtraStyles} />;
```

在 Vue 中使用 `defineTheme({ ExtraStyles: QuoteScope })`。`QuoteScope.vue` 可以用一个元素包裹默认插槽，为内容提供 CSS 作用域。

```vue
<template>
  <div class="my-markdown-extra-scope"><slot /></div>
</template>
```

---

<span id="mantine扩展与完全替换"></span>
<span id="mantine-extending-vs-replacing"></span>

## Mantine：扩展与替换

`@ai-markdown/react-mantine` 导出了以下两个组件：

- `MantineAIMarkdownTypography`——带有 `w="100%"` 与 `fz={fontSize}` 的 Mantine `<Typography>` 容器
- `MantineAIMDefaultExtraStyles`——渲染 `<div className="aimd-mantine-extra-styles">`，用于激活该包基于 em 的 CSS 变量覆盖

两者都已导出，可以直接复用、在外面再包一层，或者替换：

```tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';
import MantineAIMarkdown, { MantineAIMarkdownTypography } from '@ai-markdown/react-mantine';

// 包装 Mantine 的排版组件（例如添加一个外层容器）
const WrappedTypography: AIMarkdownTypographyComponent = (props) => (
  <div className="my-outer">
    <MantineAIMarkdownTypography {...props} />
  </div>
);

<MantineAIMarkdown content={c} Typography={WrappedTypography} />;
```

---

<span id="避坑指南"></span>
<span id="footguns"></span>

## 常见错误

<span id="forgetting-to-spread-style"></span>

### 遗漏展开 `style` prop

只设置 CSS 的 `font-size` 时，依赖 `--aimd-font-size-root` 的正文规则会使用样式表或祖先提供的值。展开 `style` 可使这些规则使用当前实例的字号。

```tsx
// ⚠️ 缺少 style 展开——后代元素的 CSS 变量不会生效。
const Broken: AIMarkdownTypographyComponent = ({ children, ref, fontSize }) => (
  <div ref={ref} style={{ fontSize }}>
    {children}
  </div>
);

// ✅ 在自己的属性之后展开 style（之前也可以——这里顺序无关紧要）。
const Fixed: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <div ref={ref} style={{ fontSize, ...style }}>
    {children}
  </div>
);
```

<span id="在每次渲染中重新创建根组件定义"></span>
<span id="changing-the-rendered-root-element-on-every-render"></span>

### 每次渲染都重新创建排版组件

内置的排版组件已用 `memo` 包装，但 React 适配器不会自动包装你传入的组件。React 根据函数或类的引用识别组件类型。如果每次渲染都重新创建引用，组件类型就会改变，React 可能卸载旧子树并挂载新子树，其中的状态和缓存也会丢失。请在模块顶层定义插槽组件，只有确实能减少重渲染时才加 `memo`。

```tsx
// ⚠️ 每次渲染都产生新的 MyTypography 引用 = Markdown 树整体重新渲染。
function App() {
  const MyTypography: AIMarkdownTypographyComponent = ({ children }) => <div>{children}</div>;
  return <AIMarkdown content={c} Typography={MyTypography} />;
}

// ✅ 定义在模块作用域。
const MyTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <div ref={ref} style={{ fontSize, ...style }}>
    {children}
  </div>
);
function App() {
  return <AIMarkdown content={c} Typography={MyTypography} />;
}
```

<span id="如果同时覆盖了-children不要将-props-盲目展开到根元素上"></span>
<span id="dont-spread-props-blindly-onto-the-root-if-you-also-override-children"></span>

### 不要把 `...props` 整个展开到根元素上

只转发你打算暴露的 HTML 属性，不要展开整个 props 对象。`fontSize`、`variant` 和 `colorScheme` 是组件配置，并非 `<div>` 的原生属性。既通过展开传入 children，又写一次 JSX children 是多余的，但不会让包装器消失。

```tsx
// 避免把仅供组件使用的配置作为 DOM 属性转发。
const Broken: AIMarkdownTypographyComponent = (props) => <div {...props}>{props.children}</div>;

const Explicit: AIMarkdownTypographyComponent = ({ children, ref, fontSize, variant, colorScheme, style }) => (
  <div ref={ref} style={{ fontSize, ...style }} data-aimd-variant={variant} data-aimd-color-scheme={colorScheme}>
    {children}
  </div>
);
```

如果你的行内样式与注入的 `style` 有重叠，请留意展开顺序。`style={{ ...ownStyles, ...style }}` 保留 React 适配器注入的值。反过来写会用你的值取代它们，只有打算自己负责尺寸时才这样做。

<span id="children-dom-structure-and-cursor-placement"></span>

## 子节点、DOM 结构与光标定位

请原样渲染 `{children}`。不要调用 `Children.only`，不要假定子节点是 `<AIMarkdownContent>`，也不要为了绑定 ref 而克隆它。React 传入的是一个 Fragment，其中包含内容和光标插槽。提供了 `ExtraStyles` 时，它收到的也是这一组子节点。

内置光标通过 DOM 父节点找到内容根元素，因此光标和渲染出的块必须位于同一个真实元素之下。用一个 `<div>` 包住整组子节点没有问题，但把其中一部分移到别的容器或 portal 中，光标就可能检查错误的子树。`display: contents` 的根元素有助于网格布局，却没有可供光标计算坐标的布局盒。自定义排版搭配内置光标时，请使用普通的布局元素。

实际结构如下：

```text
Typography root
└─ ExtraStyles root, when supplied
   ├─ rendered Markdown blocks
   ├─ hidden source-tail signal, when needed
   └─ streamingCursor, while streaming is true
```

`ExtraStyles` 只接收 children，不会收到排版组件的 `style` 对象。需要主题数据时，可以调用只读取主题的 Hook。CSS 变量会从排版根元素继承下来。

<span id="在自定义包装器中复用官方默认样式表"></span>
<span id="reusing-the-default-stylesheet-with-a-custom-wrapper"></span>

## 在自定义包装器中复用默认样式表

导入 `@ai-markdown/styles/markdown.css`，再给根元素加上 `aimd-typography-root` 类，即可使用默认的元素规则。变体和配色属性选择共享变量，合并行内 `style` 即可传递字号。自定义排版可以使用自己的元素规则。React 和 Vue 的内置富组件始终各自从主题上下文读取这三项。

```tsx
const CompatibleTypography: AIMarkdownTypographyComponent = ({
  children,
  ref,
  fontSize,
  variant,
  colorScheme,
  style,
}) => (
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
```

在 Vue 中，给[上文](#the-typography-contract) `ArticleShell.vue` 的 `<article>` 加上 `class="aimd-typography-root"` 即可。它已经输出了两个属性，行内字号基准也会透传到这个元素上。

每个变体都使用共享的尺寸、间距和排版变量。在 `[data-aimd-variant='compact']` 或其他变体对应的选择器中，只需覆盖要调整的值。自定义配色以浅色为底，在 `[data-aimd-color-scheme='<name>']` 上覆盖不同的颜色即可。测试包装器时，请使用嵌套列表、含代码的引用块、标题中的公式和流式输出的结尾，它们能暴露普通段落看不出的继承和子节点布局问题。

实现参考：[`defs.ts`](../../../../packages/react/src/defs.ts)、[`Default.tsx`](../../../../packages/react/src/components/typography/Default.tsx) 以及 [`index.tsx`](../../../../packages/react/src/index.tsx) 中的 `contentBody`。

<span id="wrapping-inside-a-chat-bubble"></span>

## 在聊天气泡中换行

聊天宿主常为纯文本消息设置会继承的换行属性。默认排版根节点会重置它们，避免影响渲染出的 Markdown：

```css
.aimd-typography-root {
  white-space: normal;
  word-break: normal;
  overflow-wrap: anywhere;
}
.aimd-typography-root :where(table) {
  overflow-wrap: break-word;
}
```

- `white-space: normal`：继承来的 `pre-wrap` 会把渲染块之间的换行显示成空行。
- `word-break: normal`：继承来的 `break-all` 会在任意字符处拆开普通单词。
- `overflow-wrap: anywhere`：即使气泡是没有设置 `min-width: 0` 的 `flex: 1` 子项或 `1fr` 网格轨道，超长 URL 或行内代码标识符也会换行。`anywhere` 会降低最小内容宽度；`break-word` 则会让单个长词撑开整行。
- 表格使用 `break-word`，以保持列宽可读。较宽的表格仍可能超出狭窄的气泡。如果气泡绝不能被撑宽，请为它设置 `min-width: 0`（网格轨道可使用 `minmax(0, 1fr)`）。

依赖 `word-break: keep-all` 的韩文应用，可在样式表之后用 `.aimd-typography-root { word-break: keep-all; }` 恢复。Mantine 的 `ExtraStyles` 根节点也应用了同样的重置。不使用 `aimd-typography-root` 类的自定义外壳不会获得这些规则；如果你的宿主设置了这些属性，请自行复制。
