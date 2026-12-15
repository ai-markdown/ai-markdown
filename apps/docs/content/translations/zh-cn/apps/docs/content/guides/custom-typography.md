# 自定义排版

React 和 Vue 都使用 `Typography` 和 `ExtraStyles`。两个适配器都会传入解析后的字号、排版变体和配色，Vue 外壳接收其中自己声明的 prop。

`Typography` 插槽负责一个 Markdown 实例的外层呈现：根元素、字号、类名，以及外围的设计系统 Provider。当内置包装器无法表达你需要的结构时，可以替换它；如果只调整颜色、间距或标题字号，请先使用[设计 Token](design-tokens.md)，这样可以保留现有包装器和样式表。

包装器是渲染器布局契约的一部分。它接收解析后的主题值和注入的 CSS 变量，并且必须原样渲染其子节点。子节点中可能包含 Markdown 块、隐藏的尾部信号和可选的流式光标。丢弃样式或假定只有一个子节点的包装器，即使在短段落上看起来正常，也可能破坏公式字号或光标定位。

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

`fontSize` 之所以还作为单独的 prop 提供（它同时也以 `--aimd-font-size-root` 的形式包含在 `style` 中），是因为大多数使用方希望直接在根元素上设置 `font-size`——而在 React 层面，平铺的 prop 比读取 CSS 自定义属性更顺手。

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

<span id="theme-aware-wrapper-using-a-design-system"></span>

### 接入设计系统的主题感知包装器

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

在 `<AIMarkdown>` 内部渲染的任何自定义组件均可自由读取 `ChatToolbarContext`——该模式能够与 [元数据上下文](metadata-context.md) 完美配合，不过对于尚未包装为 Context 的常规业务数据，推荐直接使用 `metadata` 传递。

<span id="add-aria-landmarks-for-screen-readers"></span>

### 为屏幕朗读器添加 ARIA 地标

```tsx
const A11yTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <article ref={ref} role="article" aria-label="Assistant message" style={{ fontSize, ...style }}>
    {children}
  </article>
);
```

<span id="add-a-display-contents-wrapper-for-grid-layout"></span>

### 用于 Grid 网格布局的 `display: contents` 包装器

当 Markdown 位于父级 Grid 网格中（例如在聊天界面的单行消息布局中），默认的 `<div>` 包装器可能会打乱网格单元的排布。使用 `display: contents` 可以让包装器对网格布局完全透明：

```tsx
const GridFriendlyTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <div ref={ref} style={{ display: 'contents', fontSize, ...style }}>
    {children}
  </div>
);
```

> `display: contents` 会移除包装器的实际 CSS 布局盒（layout box）。请注意检查目标浏览器的可访问性支持，且当搭配依赖内容根容器物理坐标定位的内置流式光标时，请使用常规具有实体布局盒的容器。此模式专用于无需该光标几何测量的网格排版。

---

<span id="multiple-variants-via-class-names"></span>

<span id="multiple-variants-via-attributes"></span>

## 通过属性实现多套排版变体

`@ai-markdown/react` 导出的 `DefaultTypography` 将 `variant` 和 `colorScheme` 作为数据属性直接挂载在 `<div className="aimd-typography-root">` 上：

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

你可以编写一个输出主题属性的排版组件，并配合针对不同属性值的 CSS 规则，从而在应用中发布多套排版变体：

```tsx
const MultiVariantTypography: AIMarkdownTypographyComponent = ({
  children,
  ref,
  fontSize,
  variant,
  colorScheme,
  style,
}) => (
  <div
    ref={ref}
    className="my-typo"
    data-aimd-variant={variant}
    data-aimd-color-scheme={colorScheme}
    style={{ fontSize, ...style }}
  >
    {children}
  </div>
);
```

```css
.my-typo[data-aimd-variant='compact'] {
  line-height: 1.4;
}
.my-typo[data-aimd-variant='compact'] h1 {
  margin-block: 0.5em;
}
.my-typo[data-aimd-variant='prose'] {
  line-height: 1.7;
}
.my-typo[data-aimd-variant='prose'] h1 {
  margin-block: 1.2em;
}
```

```tsx
<AIMarkdown content={c} Typography={MultiVariantTypography} variant="compact" />
<AIMarkdown content={c} Typography={MultiVariantTypography} variant="prose" />
```

`variant` prop 的类型被定义为 `'default' | (string & {})`——即字面量 `'default'` 联合任意字符串。你可以传入任意自定义变体名称；这个类型让 IDE 仍能补全 `'default'`，又不会限制你使用自定义字符串。

---

<span id="the-extrastyles-slot"></span>

## `ExtraStyles` 插槽

`ExtraStyles` 是渲染在排版包装器内部、但在具体 Markdown 渲染内容外部的第二个可选包装插槽：

```text
<Typography>
  <ExtraStyles>            // ← 可选
    <AIMarkdownContent />
  </ExtraStyles>
</Typography>
```

它专用于**需要与渲染后的 Markdown 紧密就近放置**、但又**独立于全局排版主题**的 CSS 作用域。Mantine 适配包正是利用该插槽来挂载 `@mantine` 专属的 CSS 变量覆盖规则，从而避免污染排版包装器。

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

<span id="mantine-extending-vs-replacing"></span>

## Mantine：扩展与完全替换

`@ai-markdown/react-mantine` 导出了以下两个组件：

- `MantineAIMarkdownTypography`——带有 `w="100%"` 与 `fz={fontSize}` 的 Mantine `<Typography>` 容器
- `MantineAIMDefaultExtraStyles`——渲染 `<div className="aimd-mantine-extra-styles">`，用于激活该包基于 em 的 CSS 变量覆盖

两者均已公开导出。你可以直接复用它们、在其外层再次包装、或者彻底将其替换：

```tsx
import { MantineAIMarkdownTypography, MantineAIMDefaultExtraStyles } from '@ai-markdown/react-mantine';

// 包装 Mantine 的排版组件（例如添加一个外层容器）
const WrappedTypography: AIMarkdownTypographyComponent = (props) => (
  <div className="my-outer">
    <MantineAIMarkdownTypography {...props} />
  </div>
);

<MantineAIMarkdown content={c} Typography={WrappedTypography} />;
```

---

<span id="footguns"></span>

## 避坑指南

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

<span id="changing-the-rendered-root-element-on-every-render"></span>

### 在每次渲染中重新创建根组件定义

库内置的排版组件已经过 `memo` 优化，但 React 适配器不会自动将调用方传入的任意插槽强制包裹进 `memo`。React 依赖函数或类的引用一致性来识别组件类型。在函数组件内部每次重新定义 Typography 会导致引用发生变更，React 会判定组件类型改变，从而彻底卸载原有子树并重新挂载新子树，导致内部状态与所有渲染缓存全部丢失。请在模块顶层作用域定义插槽组件；仅在具体的 props 使用场景确实能带来重渲染收益时，再为其添加 `memo`。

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

<span id="dont-spread-props-blindly-onto-the-root-if-you-also-override-children"></span>

### 如果同时覆盖了 children，不要将 `...props` 盲目展开到根元素上

请明确仅透传你打算对外暴露的标准 HTML 属性，而不要把整个插槽 props 对象无脑展开。`fontSize`、`variant` 和 `colorScheme` 属于组件层面的配置项，并非原生 `<div>` 的合法标准属性。在 JSX 中既通过展开传递 children 又显式声明 JSX children 属于冗余操作；这并不会让包装器自行消失。

```tsx
// 避免把仅供组件使用的配置作为 DOM 属性转发。
const Broken: AIMarkdownTypographyComponent = (props) => <div {...props}>{props.children}</div>;

const Explicit: AIMarkdownTypographyComponent = ({ children, ref, fontSize, variant, colorScheme, style }) => (
  <div ref={ref} style={{ fontSize, ...style }} data-aimd-variant={variant} data-aimd-color-scheme={colorScheme}>
    {children}
  </div>
);
```

如果你添加的自定义行内样式与系统注入的 `style` 存在重叠属性，请审慎决定展开的前后顺序。`style={{ ...ownStyles, ...style }}` 能够完整保留 React 适配器注入的关键系统变量。颠倒顺序会让你的自定义值完全覆盖系统变量；只有当你明确打算完全接管并对尺寸度量契约承担全部责任时，才应这么做。

<span id="children-dom-structure-and-cursor-placement"></span>

## 子节点、DOM 结构与光标定位

请原样输出渲染 `{children}`。切勿调用 `Children.only`，切勿假设子节点必须是 `<AIMarkdownContent>`，也切勿克隆它来挂载 ref。React 传入的是一个包含渲染内容与光标插槽的完整 Fragment。当提供 `ExtraStyles` 时，它接收的也是同一组子节点。

内置的光标通过查找自身的 DOM 父节点来定位其内容根容器。必须保证光标与渲染出来的 Markdown 块级元素同处于一个真实的物理 DOM 元素之下。将整组节点统一包裹在单个 `<div>` 内能够正常工作；如果将选定的子节点移出到独立的容器或 React Portal 中，会导致光标定位检测进入错误的子树。`display: contents` 的根元素虽然对网格布局有帮助，但它缺乏常规的物理布局盒，无法为光标提供准确的几何坐标计算基准。当需要将自定义排版包装器与内置流式光标结合使用时，请使用常规的标准布局元素。

实际的 DOM 结构如下：

```text
Typography root
└─ ExtraStyles root, when supplied
   ├─ rendered Markdown blocks
   ├─ hidden source-tail signal, when needed
   └─ streamingCursor, while streaming is true
```

`ExtraStyles` 仅接收 children 作为参数。如果它需要读取主题数据，可以调用窄粒度的主题 Hook；它并不会通过 prop 接收排版容器的 `style` 对象。CSS 自定义变量通过 DOM 树层级从外层的 Typography 根节点自然继承向下传递。

<span id="reusing-the-default-stylesheet-with-a-custom-wrapper"></span>

## 在自定义包装器中复用官方默认样式表

保留 `aimd-typography-root` 类即可使用默认的元素规则。变体和配色属性选择共享变量，合并行内 `style` 即可传递字号。自定义排版可以使用自己的元素规则。React 和 Vue 的内置富组件始终各自从主题上下文读取这三项。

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

每个变体都使用共享的尺寸、间距和排版变量。在 `[data-aimd-variant='compact']` 或其他变体对应的选择器中，只需覆盖要调整的值。自定义配色方案字符串以浅色的颜色为底；在 `[data-aimd-color-scheme='<名称>']` 上覆盖不同的颜色即可。在验证自定义包装器时，请使用包含嵌套列表、内含代码块的引用块、标题内数学公式以及处于流式结尾阶段的综合测试用例；这些复杂场景能够精准暴露出纯文本测试中不易察觉的样式继承与子元素布局隐患。

底层实现代码参考：[`defs.ts`](../../../../packages/react/src/defs.ts)、[`Default.tsx`](../../../../packages/react/src/components/typography/Default.tsx) 以及 [`index.tsx`](../../../../packages/react/src/index.tsx) 中的 `contentBody` 组合逻辑。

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
