# 代码块、图表、图片与表格

AI Markdown 默认就能把表格、图片和代码围栏渲染成普通 HTML。这里的可选组件为它们加上交互：复制和下载表格、预览图片、给代码上色、画出图表。通过 `customComponents` 注册需要的那几个即可，不用增加 Provider。

下面的例子假定页面已经按 [React](react-quick-start.md) 或 [Vue](vue-quick-start.md) 快速开始显示出 Markdown。

<span id="choose-by-effect"></span>

## 按效果选择

表中的导入路径省略了适配器包名：`components/table` 在 React 中是 `@ai-markdown/react/components/table`，在 Vue 中是 `@ai-markdown/vue/components/table`。

| 想要的效果                                                 | 元素     | 导入路径                      | 另外安装                            |
| ---------------------------------------------------------- | -------- | ----------------------------- | ----------------------------------- |
| [复制表格或下载 CSV](#table-export)                        | `table`  | `components/table`            | 无                                  |
| [全屏预览图片](#image-preview)                             | `img`    | `components/image`            | `@ai-markdown/styles`，提供预览布局 |
| [复制、折叠代码并高亮](#code-blocks)                       | `pre`    | `components/code/plain`       | 需要颜色时，自选一个高亮器          |
| [画出 Mermaid 图表](#mermaid-pele-and-ondine)              | `pre`    | `components/code`             | `mermaid`                           |
| [换用其他图表引擎，不装 Mermaid](#no-mermaid-dependency)   | `pre`    | `components/code/independent` | 所选的引擎                          |
| [同时启用代码、图表、图片和表格](#register-all-components) | 三者都要 | `components`                  | `mermaid`                           |

**高亮和图表是两个独立的选择。** 导入路径决定代码块是否自带图表引擎。颜色来自 `highlighter` 选项，三个代码路径都接受它，但都不内置高亮器。

样式表是可选的，也不会自动导入。示例使用 `@ai-markdown/styles`，请安装与适配器相同的版本：

```bash
pnpm add @ai-markdown/styles
```

使用 `@ai-markdown/react-mantine` 时，代码高亮和图表已经接好。请先看 [Mantine 代码块与图表](mantine-code-blocks.md)，需要[图片和表格](#mantine-and-styling)时再回到这里。

这些组件从 3.3.0 起提供，其中 `components/diagram` 和 `components/code/independent` 从 3.5.0 起提供。

<span id="table-export"></span>

## 表格导出

`MarkdownTable` 在每张表格上方加上 **Copy table**（复制表格）和 **Download CSV**（下载 CSV）按钮。

<span id="table-in-react"></span>

### React 表格

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function RouteTable() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

<span id="table-in-vue"></span>

### Vue 表格

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

两种写法都显示两行数据，下载得到的 `table.csv` 依次是 `Route,Minutes`、`A,15` 和 `B,24` 三行。

<span id="what-is-exported"></span>

### 导出的内容

表格保留原有子内容以及自定义 `th`/`td`，外层提供可键盘聚焦的横向滚动、复制表格（TSV）和下载 CSV（带 BOM 的 UTF-8）。点击时同步取得当前已提交表格的快照，后续流式更新不会修改已经启动的导出。

表格只显示最近一次复制的结果。切换文档或可复制的 TSV 发生变化后，旧提示会清除，稍后才返回的旧结果也会被忽略。仅改变显示格式且 TSV 不变时，提示会保留。

导出使用处理和清洗后的 Markdown 语义：链接标签、行内代码文本、图片 alt、换行以及只出现一次的 TeX 数学注解。自定义单元格额外插入的按钮等 UI 不会进入导出；文本可能已经经过所配置的排版转换。公式形态的文本会加前导单引号以供电子表格按文字处理，负数仍保留数值。这个策略与分隔符、引号和换行的转义分别执行。

仅支持没有合并单元格的矩形表格导出；不支持的结构仍可正常显示和滚动，导出按钮禁用并显示原因。`projectTable` 以代码报告原因（`mergedCells`、`notRectangular`、`unsupportedStructure`、`unsupportedContent` 或 `unavailable`），每个代码对应的句子在表格的文案里。本组件不提供排序、编辑、分页或虚拟化。

<span id="image-preview"></span>

## 图片预览

`MarkdownImage` 会显示加载和出错状态。图片加载完成后可以全屏预览，支持缩放、旋转和翻转。同一文档里的多张图片组成画廊。

<span id="image-in-react"></span>

### React 图片

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/image.css';

const components = { img: MarkdownImage };
const content = '![Lake](/images/lake.jpg)\n\n![Ridge](/images/ridge.jpg)';

export function Photos() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

<span id="image-in-vue"></span>

### Vue 图片

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownImage } from '@ai-markdown/vue/components/image';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/image.css';

const components = { img: MarkdownImage };
const content = '![Lake](/images/lake.jpg)\n\n![Ridge](/images/ridge.jpg)';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

把两个地址换成应用里真实可访问的图片。打开第一张后，按右方向键应当切换到第二张。

<span id="preview-behavior"></span>

### 预览的行为

- **JavaScript 加载之前，** 服务端渲染的图片已经可见。水合之后才开始显示加载和错误反馈，加载完成的图片变成预览按钮。
- **打开和关闭。** Enter 打开预览，Escape 或关闭按钮退出并恢复焦点。预览从被点击的缩略图放大出来，关闭时缩回当时显示的那张图片的缩略图，各用 0.3 秒。那张缩略图不在视口内时，改为以视口中心为准。用户设置了“减少动画”时没有动画。
- **操作。** 工具栏提供翻转、旋转和缩放，缩放范围为 1–50 倍，每步乘/除 1.5。滚轮、触控板捏合和双击围绕指针缩放。鼠标、手写笔和触摸的处理方式相同：一个指针拖拽，两个指针捏合。图片拖出视口边界后会回弹，切图会重置变换。
- **背后的页面** 在预览打开期间无法滚动，滚动条消失时页面宽度保持不变。预览是挂到 document body 上的原生模态 `<dialog>`，所以行内图片不会产生不合法的段落结构。
- **链接、按钮以及对应交互 role 内的图片** 保留原有行为，role 后来才改变时也一样。

React、Vue 和 Mantine 共用一份实现，即 `@ai-markdown/core/components` 的 `createImagePreviewController`。交互规则改编自 [rc-image](https://github.com/react-component/image) 1.10.0，但没有任何包依赖它。

预览使用浏览器实际选中的 `currentSrc`，没有时才用已清洗的 `src`，响应式图片因此得以保留。`src`/`srcSet` 变化会关闭预览；图片属性和事件仍落在实际 img 上。没有单独的高清地址解析器，也没有第二次 URL 策略处理。

<span id="image-icons-and-galleries"></span>

### 图片图标与分组预览

缩略图在加载时显示占位，加载失败时显示错误界面，`alt` 文本始终可用。加载完成的图片在悬浮或键盘聚焦时显示预览图标：单图使用 Lucide 的 `image-play`，画廊使用 `gallery-thumbnails`。生成和加载阶段使用 Lucide 的 `image` 图标（即 `placeholder` 选项），出错时使用 `image-off`。

语义图标只需配置一次，返回的组件可以直接注册：

```tsx
import { createMarkdownImage } from '@ai-markdown/react/components/image';

const AppImage = createMarkdownImage({
  icons: {
    placeholder: <span>Loading</span>, // React 节点
    error: AssetUnavailableIcon, // React 组件
    preview: ViewPhotoIcon,
    gallery: OpenAlbumIcon,
  },
});
// customComponents={{ img: AppImage }}
```

Vue 的 `createMarkdownImage` 从 `@ai-markdown/vue/components/image` 导出，同样的键接受 Vue 组件或 `h(AssetUnavailableIcon)` 这样的 VNode。Mantine 从 `@ai-markdown/react-mantine/components` 导出工厂，预览与 React 相同。未配置的键保留默认值，`null` 可以隐藏图标。图标仅作装饰，预览按钮保留无障碍名称；自定义图标内不要放交互控件。

工具栏图标通过同一个 `icons` 选项配置：`close`、`prev`、`next`、`flipX`、`flipY`、`rotateLeft`、`rotateRight`、`zoomIn`、`zoomOut`。

默认将同一文档内已加载、可预览的图片按 DOM 顺序组成画廊。单独使用的 Markdown 实例是一篇文档；在 `AIMarkdownDocuments` 内共用同一个显式 `documentId` 的实例也是一篇文档，所以协调输出的各个分段共用一个画廊。链接中的图片、加载失败的图片和尚未加载完的图片不会加入。对话框提供上一张/下一张按钮和左右方向键，选中的图片消失时关闭。移动缩略图时，序号和导航按钮会随之更新，选中的图片和缩放状态保持不变。只有切换图片时才会触发 `onChange`。Escape 关闭后焦点回到打开画廊的那张图片。不同文档互不混组。

`group: false` 让每张图片独立预览；`group: '[data-photo-album]'` 可按最近的、匹配业务选择器的祖先元素分组，找不到匹配祖先的图片独立预览。排版根节点不参与分组，自定义 `Typography` 组件不需要任何标记。`preview: false` 保留加载/错误反馈，但不添加预览按钮。

`preview` 也可以是一个对象，用来配置预览：

```tsx
const AppImage = createMarkdownImage({
  preview: {
    scaleStep: 0.5, // 每一步把缩放倍数乘以或除以 1 + scaleStep
    minScale: 1,
    maxScale: 50,
    movable: true, // false：不能拖拽，也不能捏合
    wheel: true, // false：滚轮和触控板捏合都不缩放
    onOpenChange: (open, { current, item }) => track('preview', { open, src: item?.src }),
    afterOpenChange: (open) => {},
    onChange: (current, previous) => {},
    onTransform: ({ transform, action }) => {},
  },
});
```

示例里的值就是默认值，每一项都可以省略。`onOpenChange` 在预览开始打开或开始关闭时调用，`afterOpenChange` 在一次打开或关闭完整结束后调用；被打断的过程（关闭途中重新打开，或图片组件被卸载）不会报告结束。图片组件被卸载、所在页面被 Vue 的 `KeepAlive` 缓存，或被 React 的 `Activity` 隐藏时，打开着的预览会立即消失，两个回调都不会调用。`minScale` 大于 1 或 `maxScale` 小于 1 时，图片从允许范围内最接近原始大小的倍数开始。`onChange` 在用户切换到图片组里的另一张图片时调用。`onTransform` 报告每一次缩放、旋转、翻转、拖拽和回弹，以及引起它的动作（`zoomIn`、`zoomOut`、`rotateLeft`、`rotateRight`、`flipX`、`flipY`、`wheel`、`doubleClick`、`move`、`pinch`、`rebound`、`prev`、`next`）；拖拽或连续滚轮每帧只报告一次。Vue 和 Mantine 的工厂接受同样的对象。

导入可选的组件样式表（`@ai-markdown/styles/components/image.css` 或 `components.css`）即可使用自带的全屏预览布局，也可以为 `.aimd-image-preview-*` 提供等效样式。

可选样式表提供 `.aimd-image`、`.aimd-image-cover`、`.aimd-image-feedback` 和 `.aimd-image-icon`。消息流式期间，地址尚未完整的图片渲染为胶囊 `.aimd-image-generating`，主题属性直接标在胶囊上，外面不包 `.aimd-image`。消息不再流式之后，这张图片已经失败，渲染为 `.aimd-image[data-status="error"]`，其中的 `.aimd-image-feedback` 与加载失败的图片相同。两者在 SSR 时就会输出。胶囊的规则随默认排版 `@ai-markdown/styles/markdown.css` 和 Mantine 的 `styles.css` 一起提供，所以不导入可选样式表也有样式，并且它读取 `--aimd-color-border`、`--aimd-color-surface` 和 `--aimd-color-surface-text`，回退值由文字颜色推导。地址完整后，已挂载的缩略图在 `.aimd-image` 上标记 `loading`、`ready` 或 `error`。业务样式可以直接覆盖这些选择器，不需要包裹 Markdown 组件。

<span id="code-blocks"></span>

## 代码块

代码组件加上一条工具栏，包含语言名、复制按钮和折叠按钮。下面的例子使用不带图表引擎的 `components/code/plain`。需要图表时，把导入路径换成 [`components/code`](#mermaid-pele-and-ondine)，其余写法不变。

颜色由应用自选的高亮器提供，这里用 highlight.js：

```bash
pnpm add highlight.js
```

<span id="code-in-react"></span>

### React 代码

````tsx
import AIMarkdown from '@ai-markdown/react';
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/react/components/code/plain';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
const components = { pre: createMarkdownCodeBlock({ highlighter }) };
const content = '```js\nconst answer = 42;\n```';

export function CodeAnswer() {
  return <AIMarkdown content={content} customComponents={components} />;
}
````

<span id="code-in-vue"></span>

### Vue 代码

请在单独的模块里创建组件。`<script setup>` 会随每个实例执行，放在里面每次都会得到新的组件类型。

```ts
// markdown-code.ts
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/vue/components/code/plain';
import hljs from 'highlight.js/lib/common';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter });
```

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: AppCodeBlock };
const content = '```js\nconst answer = 42;\n```';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
````

`const` 应当显示为关键字的颜色。不需要高亮时，从同一路径导入现成的 `MarkdownCodeBlock`：代码仍是可以选择的纯文本，工具栏不变。`github.css` 是浅色主题，请按页面配色加载对应的 highlight.js 主题。使用 Shiki 或 Pierre 见[共享的代码高亮](#shared-code-highlighting)。

<span id="defaults-and-shared-options"></span>

### 默认值与共用配置

| 选项                          | 默认值  | 作用                                                                       |
| ----------------------------- | ------- | -------------------------------------------------------------------------- |
| `defaultExpanded`             | `true`  | 代码块初始是否展开                                                         |
| `autoDetectUnknownLanguage`   | `true`  | 为没有写语言的围栏检测语言，用于标签和高亮                                 |
| `formatJson`                  | `false` | 格式化完整的 JSON 代码块                                                   |
| `expandNestedJson`            | `false` | 同时展开字符串里的 JSON 对象和数组                                         |
| `highlightIntervalMs`         | `50`    | 追加代码时，合并这段时间内的显示更新                                       |
| `mermaidIntervalMs`           | `300`   | 追加图表源码时，两次绘制尝试的最短间隔                                     |
| `mermaidTheme`、`mermaidLook` | 不设置  | 保留 Mermaid 按图表类型给出的外观，见[主题与画法](#mermaid-theme-and-look) |

工厂函数只调用一次，放在 render 或 setup 之外。选项属于它返回的那个组件，所以两个 Markdown 实例可以使用不同的选项。

要让整个应用共用选项，把它们放进 `AIMarkdownBehaviorsProvider` 的 `codeBlock` 组。组件选取最近的一组，内层的组整体替换外层的组。工厂上写明的每个选项优先于该组，其余使用默认值。参见 [Vue Provider 示例](../reference/vue.md#application-state-and-shared-configuration)。

配色从外层 `AIMarkdown` 读取，工厂没有 `colorScheme` 选项。仅修改 CSS 颜色不会改变 Mermaid 的主题。

<span id="copying-and-language-detection"></span>

### 复制与语言检测

复制按钮始终使用最新的原始源码，流式输出期间也一样，不受代码块当前显示内容的影响。

React、Vue 和 Mantine 只显示当前代码块最近一次复制的结果。流式追加会保留提示，复制的内容仍以点击时为准。改写源码、更换围栏语言或切换文档后，旧提示会清除，尚未完成的复制也不会再更新提示。Mantine 的 Mermaid 预览复制原始源码，源码视图按 Mantine 的规则处理首尾空白。切换视图会清除提示。

没有标注语言的代码块在流式输出过程中就会检测语言。`streaming` 描述的是整个文档，并不表示某个围栏已经闭合，所以代码块的文本连续 300 毫秒没有变化时，就按已完成判定并显示语言，即使文档的其余部分还在输出。文本被替换后检测重新开始。

<span id="shared-code-highlighting"></span>

## 共享的代码高亮

`highlighter` 是一个适配器对象，核心是同步的 `highlight` 函数，[highlight.js 示例](#code-blocks)就是最小的写法。它适用于 React 和 Vue 的每个代码路径，Mantine 也接受同一个对象。

`CodeHighlightAdapter` 类型和 `CodeLanguageFormat` 可以从适配器的 `components/code/plain`、`components/code` 或 `components` 导入。应用自己安装了 core 时，也可以从 `@ai-markdown/core/components` 导入。

围栏名称、检测到的语言和引擎的语言名称是三回事。渲染器只由显式的围栏选择；标签保留围栏语言或检测到的语言。引擎名称的转换放在最后，所以 Shiki 和 Pierre 收到的是 `tsx` 和 `vue`，highlight.js 收到的是 `typescript` 和 `xml`。

只能返回由可信的、会转义源码的高亮器生成的 HTML。也可以返回 `{ tokens: [{ text, color?, backgroundColor?, fontStyle? }] }`；文本 token 会渲染成框架的文本节点。`fontStyle` 使用 Shiki 的标志位（斜体 1、粗体 2、下划线 4）。token 必须保留完整的源码，包括换行。

<span id="shiki"></span>

### 使用 Shiki

使用预先加载好的 Shiki 实例：

```ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/core/components';

const shiki = await createHighlighter({
  langs: ['tsx', 'typescript', 'vue'],
  themes: ['github-light-high-contrast', 'github-dark-high-contrast'],
});
const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.Shiki,
  supports: (language) => shiki.getLoadedLanguages().includes(language),
  highlight: ({ code, language, colorScheme }) => ({
    tokens: shiki
      .codeToTokens(code, {
        lang: language as 'tsx' | 'typescript' | 'vue',
        theme: colorScheme === 'dark' ? 'github-dark-high-contrast' : 'github-light-high-contrast',
      })
      .tokens.flatMap((line, index) => [
        ...(index ? [{ text: '\n' }] : []),
        ...line.map(({ content, color, fontStyle }) => ({ text: content, color, fontStyle })),
      ]),
  }),
};
```

### Pierre Highlights

在应用中安装 `@pierre/highlights`。共享适配器支持它 0.2 版的 token API；core 在运行时不依赖它。React 和 Vue 也从各自的组件入口再导出 `createPierreHighlightAdapter`。

```ts
import { createPierreHighlightAdapter } from '@ai-markdown/core/components';

// 保持这个实例稳定，并在各个代码块之间共享。
const highlighter = createPierreHighlightAdapter({
  load: async () => {
    const [runtime, light, dark] = await Promise.all([
      import('@pierre/highlights'),
      import('@pierre/highlights/themes/github-light-high-contrast'),
      import('@pierre/highlights/themes/github-dark-high-contrast'),
    ]);
    return { ...runtime, themes: { light: light.default, dark: dark.default } };
  },
});
// React / Vue：createMarkdownCodeBlock({ highlighter })
```

适配器会让多个代码块共用一次初始化，导入失败后可以重试，按明暗配色选用所提供的主题，并检查运行时是否支持该语言。不支持的语言显示纯源码。token 使用 UTF-16 偏移量，以保留原有的换行和 Unicode 文本，并渲染成转义后的文本节点。初始化在挂载后开始，所以 SSR 显示源码，不会初始化 WASM。`streaming` 为 true 时，适配器使用 Pierre 原生的 `LiveTokenizer`：它只更新追加的后缀，保留词法分析器状态，并缓存未变化行的带主题 token。Markdown 合成的末尾换行会作为这次后缀编辑的一部分被替换，所以 `ab\n → abc\n` 这样落在行中间的帧仍使用同一个原生实例。最后一行即使不完整也会立即高亮。源码替换、语言或主题变化以及文档代次变化都会重置实例。流式完成、从源码切换到自定义预览以及卸载会释放它的 WASM 状态。静态代码块使用整帧分词，不分配实时实例。`streaming` 是文档级的流式标志：即使围栏已经闭合，代码块也可能一直保留它的实时实例，直到文档结束，或者该代码块被挂起/卸载。生成结束时请把这个标志设为 false。共享的显示节流仍然生效。

在 Mantine 中，以 `<MantineAIMarkdown codeBlock={{ highlighter }} ... />` 或 `createMarkdownCodeBlock({ highlighter })` 传入同一个适配器。它用 React 的高亮 Hook 让每个代码块各自持有高亮状态，并用 Mantine 的控件绘制结果。语言映射自动跟随注入的适配器。没有提供中性适配器时，原有的 Mantine Provider 集成仍然受支持。

流式状态目前是文档级的：每个已挂载的代码块都可能保留自己的实时 WASM 实例，直到文档结束或该代码块被释放。代码块很多的文档请使用整帧模式，避免保留这些实例。

在 `createPierreHighlightAdapter` 中设置 `incremental: false` 即使用整帧高亮。加载器没有提供 `LiveTokenizer` 时也会回退到整帧高亮。自定义的 headless 使用方必须在 `CodeHighlightInput` 中传入 `streaming: true` 才能启用增量更新，并在完成时把它设为 false。

可复现的基准测试 `node scripts/bench-pierre-highlight.mjs` 在构建 core 之后比较反复追加 40 个字符的情形，其中包含真实 Markdown 代码帧里的合成换行。它断言每次增量运行恰好创建一个原生实例。它计入词法分析和 token 转换的开销，不含框架和 DOM 的工作。整体渲染仍要遍历所显示的 token；向一个很长的行追加内容时，这一行必须重新分词。Storybook 的引擎选择器包含 **Pierre (full frame)**，可用于对比。

<span id="preparation-and-lifecycle"></span>

### 准备与生命周期

| 适配器成员           | 约定                                                                            |
| -------------------- | ------------------------------------------------------------------------------- |
| `languageFormat`     | `CodeLanguageFormat.HighlightJs`、`.Shiki`、`.Pierre`，或自定义的名称解析函数   |
| `supports(language)` | 可选；对不支持的语言返回 false，仅仅是尚未加载的语言不算                        |
| `isReady(request)`   | 可选的同步就绪检查，包括语言和主题                                              |
| `prepare(request)`   | 可选的异步初始化、语言和主题加载，在提交之后开始                                |
| `createSession()`    | 可选的、每个代码块一个的可变后端，带 `highlight` 和 `dispose`；只在提交之后使用 |
| `highlight(request)` | 就绪之后同步、无副作用的高亮；返回 undefined 表示按纯文本显示                   |

异步适配器在服务端和首次水合渲染时输出加载中/纯源码的快照，即使另一个代码块已经预加载了共享的运行时也是如此。高亮在该代码块提交之后开始。

解析得到的 `highlighter` 优先于旧的 `highlight` 回调，从文档的 behavior group 继承来的也一样。

如果适配器实现了 `isReady`，以当前检查结果为准。资源被回收后，下一次检测到资源缺失的提交会丢弃缓存结果并释放代码块后端。会话只为该目标启动一次 `prepare`，完成后使用最新代码。如果 `prepare` 完成时 `isReady` 仍返回 false，本次准备按失败处理，等待显式重试或切换目标。未提供 `prepare` 时，应用需要自行准备资源并触发更新。渲染器不会轮询资源状态。

请保持适配器的引用稳定。更改引擎或主题配置时应替换适配器，不要原地修改已缓存的配置。准备过程以适配器、目标语言和明暗配色为键，不能依赖代码文本。多个代码块使用同一个适配器时，请在适配器内部共享昂贵的引擎初始化并去重。共享引擎的初始化和销毁由应用负责。每个代码块会话拥有 `createSession()` 返回的后端，并在失效、挂起、重试或卸载时调用它的 `dispose()`。后端不能在代码块之间共享可变的词法分析器状态，`dispose()` 必须同步释放资源。清理时的错误会被隔离，有问题的后端不会打断替换或框架的卸载。

准备尚未完成或失败时显示转义后的源码。错误会被隔离；失败的准备不会在每次渲染时重试。提交阶段的语言解析或就绪检查抛出异常时，同样会使未完成的工作失效，释放旧的后端，并发布一个错误快照。同一个失败的输入不会引发渲染循环；显式重试或新的输入可以恢复。自定义集成可以使用 `components/code/plain` 导出的 `useCodeHighlight`（React Hook / Vue 组合式函数）及其 `retry` 方法；替换适配器也会触发重试。迟到的准备结果绝不会发布更旧文本的结果。主题变化和代码块代次变化会使高亮输出失效。自定义预览可见期间，`active: false` 会挂起 headless 高亮器。

Vue 可解构 `const { language, status, result, error, retry } = useCodeHighlight(input)`。前四项都是只读计算属性。通过 `result.value` 读取高亮结果，失败时调用 `retry()`。

SSR 不运行准备过程，也不启动定时器：同步的或已预加载的适配器可以在服务端高亮；仍需准备的适配器先输出源码，挂载后再加载。框架提交的是完整的显示帧，增量后端从这些帧推导出编辑。后端只在提交时创建和修改（包括 React 的 layout effect），所以被丢弃的渲染不会分配 WASM 实例。SSR 期间，带可变后端的适配器输出纯源码。

<span id="compatibility-and-mantine"></span>

### 兼容性与 Mantine

早期版本的 `highlight(code, language)` 回调仍然受支持，它返回 React 节点或 Vue VNode：

```tsx
const HighlightedCode = createMarkdownCodeBlock({
  highlight(code, language) {
    if (!hljs.getLanguage(language)) return code;
    const html = hljs.highlight(code, { language }).value;
    return <span dangerouslySetInnerHTML={{ __html: html }} />;
  },
});
```

Vue 可返回 `h('span', { innerHTML: html })`。这里只能传可信高亮器的输出，不能传原始 Markdown。回调默认收到 highlight.js 的语言名称。设置 `languageFormat: CodeLanguageFormat.Shiki` 可以收到 Shiki 的名称，也可以传入自定义解析函数。同时配置 `highlighter` 时以它为准。回调抛出异常或返回 undefined 时，代码块显示源码。

Mantine 仍由 `CodeHighlightAdapterProvider` 负责引擎和语法的加载。请把 `codeBlock.languageFormat` 设为与它的适配器一致：`MantineLanguageFormat` 是共享的 `CodeLanguageFormat` 的别名，也可以传自定义解析函数。显式提供的 `highlighter` 优先于 Provider，普通代码块和自定义语言渲染器的源码视图都是如此。

<span id="storybook-coverage"></span>
<span id="storybook-覆盖范围"></span>

### Storybook 演示

React 和 Vue 的 Storybook 中有 **Customization / Code Highlighting**，Mantine 中有 **Mantine / Code Highlighting**。可以在那里切换 highlight.js、Shiki 和 Pierre，并试用流式输出、慢速加载、失败重试和主题切换。Mantine 还在 **Native Shiki Provider** 中演示了自己的 `createShikiAdapter`。[交互示例](../examples.md)页列出了各个入口。

<span id="mermaid-pele-and-ondine"></span>

## Mermaid、Pele 与 Ondine

默认代码组件会把标为 `mermaid` 的围栏画成图表。先安装引擎：

```bash
pnpm add mermaid@^12.4.1
```

<span id="diagram-in-react"></span>

### React 图表

````tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock } from '@ai-markdown/react/components/code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: MarkdownCodeBlock };
const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';

export function DiagramAnswer() {
  return <AIMarkdown content={content} customComponents={components} />;
}
````

<span id="diagram-in-vue"></span>

### Vue 图表

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownCodeBlock } from '@ai-markdown/vue/components/code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: MarkdownCodeBlock };
const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
````

回答中应当出现两个相连的方框，点击 **Show source**（显示源码）可以切换到文字。`code.css` 已经包含图表样式。同时需要图表和代码高亮时，把 `highlighter` 传给从同一路径导入的 `createMarkdownCodeBlock`。

<span id="how-a-diagram-updates"></span>

### 图表如何更新

引擎在客户端加载，服务端和首次水合都输出源码。

流式生成时（`streaming` 为 `true`），图表源码可能还不完整。首次渲染成功前，React 和 Vue 显示“Waiting for diagram…”（可通过 `diagramLabels` 改写），Mantine 显示源码。之后如果追加的内容暂时无法渲染，组件会保留上次成功的图。`mermaidIntervalMs` 控制追加期间的渲染间隔。

流式结束时，组件会立即检查最终源码。如果已有预览与源码和外观设置都一致，就直接复用。无论是流式结束时的最终源码，还是直接传入的静态源码，只要内容有变且渲染失败，组件就会移除旧图并显示错误。仅更改外观时，重绘失败仍可保留同一份源码的预览。

图表引擎下载失败时，组件每隔 1.5 秒重试一次，最多重试三次。重试用尽后，组件会显示“Diagram engine could not load.”和重试按钮。

<span id="choose-an-engine"></span>

### 选择引擎

默认代码路径用 Mermaid 绘制。要让同样的 `mermaid` 围栏改用 Pele 或 Ondine，安装对应的包并传入加载器：

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code';

const pele = createPeleLoader(() => import('pele'), {
  renderOptions: { fontSize: 16, padding: 12 },
});
const CodeBlock = createMarkdownCodeBlock({
  mermaidEngine: pele,
  mermaidFallback: true,
  mermaidIntervalMs: 300,
});
```

把 `CodeBlock` 注册为 `pre` 组件。Vue 在 `@ai-markdown/vue/components/code` 提供同样的工厂。Mantine 通过 `codeBlock={{ mermaidEngine: pele }}` 或它的代码块工厂接受同样的字段。这条路径的默认引擎和回退都用到 `mermaid`，请保留安装；[独立路径](#no-mermaid-dependency)可以不装。

- 不写 `mermaidEngine` 即继续使用 Mermaid。
- 设置 `mermaidEngine: false` 时显示源码和普通的代码控件，不加载任何图表引擎。
- `mermaidFallback` 在普通入口中默认为 `true`。只有**已识别出类型、但该类型不可用的图表**才会尝试 Mermaid。未知或不完整的前缀、语法错误、超出上限、下载错误和内部异常都不会触发回退。库不维护图表支持表，也没有多引擎的重试链。
- 引擎专用的参数留在各自的适配器里，不会传给回退引擎。
- 加载器在渲染之外创建一次。它们共用成功的导入；失败的导入可以重试。需要在多次渲染尝试之间共用初始化时，用 `createCachedDiagramLoader` 包装自定义加载器。`preloadCodeAssets(loader)` 只加载，不渲染，也不改变主题。Mantine 旧有的 `preloadMantineCodeAssets` 仍会吞掉加载失败。
- 自定义的 Mermaid `DiagramEngine` 的 `render` 会收到第三个参数 `container`。请把它原样作为 `mermaid.render` 的第三个参数传下去，例如 `render(id, code, container) { return mermaid.render(id, code, container as Element | undefined); }`。不传也能工作，但 Mermaid 会在 `document.body` 末尾量算。包装 Mermaid 的引擎还要把 `mermaidAPI` 原样转发，本库要从中读取 `getSiteConfig` 和 `defaultConfig`，缺任何一个都不会保留 `mermaid.initialize` 设置的配置。本库还会调用其中的 `reset`，清掉图表 frontmatter 留下的 directive；没有它时，只在解析之后才写入 Mermaid 配置。

使用 Ondine 时，WASM 的部署由应用负责：

```ts
const ondine = createOndineLoader(async () => {
  const [{ create }, { wasm }] = await Promise.all([
    import('ondine/compiler/wasm'),
    import('ondine/compiler/wasm/all'),
  ]);
  return create({ modules: { all: wasm } });
});
```

也可以加载外部的 WASM 资源，或只加载选定的图表模块。缺少模块可以产生“已知类型不受支持”的信号，WASM 下载失败则不能。Pele 懒加载时，必须先运行它自己的类型加载器，才能判定某个类型不可用；仅凭 `supports() === false` 不足以请求回退。

<span id="custom-ui-and-lifecycle"></span>

### 自定义 UI 与生命周期

`components/diagram` 导出 `useDiagram` 和 `DiagramViewport`，不导入任何引擎。用它们可以自己设计图表的控件，再把结果注册为[语言渲染器](#extend-a-code-language)。

React：

```tsx
import { useRef } from 'react';
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components/code/plain';
import { createPeleLoader, DiagramViewport, useDiagram } from '@ai-markdown/react/components/diagram';

const load = createPeleLoader(() => import('pele'));

function Diagram({ code, colorScheme, streaming, active, resetKey }: CodeRendererInput) {
  const wrapper = useRef<HTMLDivElement>(null);
  const { state, retry } = useDiagram({
    code,
    colorScheme,
    streaming,
    active,
    resetKey,
    load,
    anchor: () => wrapper.current,
  });
  const failed = state.loadFailed || state.view.kind === 'error';
  return (
    <div ref={wrapper}>
      <DiagramViewport view={state.view} />
      {failed && (
        <button type="button" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}

export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { mermaid: Diagram } });
```

Vue 的 `useDiagram` 接受 getter、ref 或普通对象，返回 computed 的 `state`：

```vue
<!-- AppDiagram.vue -->
<script lang="ts">
import { createPeleLoader } from '@ai-markdown/vue/components/diagram';

const load = createPeleLoader(() => import('pele'));
</script>

<script setup lang="ts">
import { ref } from 'vue';
import { DiagramViewport, useDiagram } from '@ai-markdown/vue/components/diagram';

const props = defineProps<{
  code: string;
  language: string;
  colorScheme: 'light' | 'dark';
  streaming: boolean;
  active: boolean;
  resetKey: string;
}>();
const wrapper = ref<HTMLElement | null>(null);
const { state, retry } = useDiagram(() => ({
  code: props.code,
  colorScheme: props.colorScheme,
  streaming: props.streaming,
  active: props.active,
  resetKey: props.resetKey,
  load,
  anchor: () => wrapper.value,
}));
</script>

<template>
  <div ref="wrapper">
    <DiagramViewport :view="state.view" />
    <button v-if="state.loadFailed || state.view.kind === 'error'" type="button" @click="retry">Retry</button>
  </div>
</template>
```

```ts
// markdown-code.ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';
import AppDiagram from './AppDiagram.vue';

export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { mermaid: AppDiagram } });
```

`anchor` 返回包住视口、在图表隐藏时也保持布局的元素，Mermaid 在其中量算尺寸。不传时 Mermaid 在页面 body 顶部量算，甘特图的宽度和标签字体可能对不上。`theme` 和 `look` 的取值与 `mermaidTheme`、`mermaidLook` 相同。

`resetKey`、加载器或回退加载器的引用变化时会创建新的会话。新会话的第一个状态是源码，所以旧文档不会闪现。追加、主题变化和源码视图的切换只更新当前会话。SSR 不加载引擎。React 中被丢弃的渲染不做任何工作；StrictMode 的清理之后可以恢复。卸载释放的是会话，不是共享的引擎。

视口拥有它的子 SVG，外层容器归应用所有。替换或卸载时，如果绑定返回了清理函数，会先运行它，再移除内容。原有的无返回值绑定仍然有效。绑定抛出异常时，会清除不完整的标记，并通过控制器报告图表失败，流式期间的失败策略保持不变。

<span id="mermaid-theme-and-look"></span>

### Mermaid 主题与画法

`mermaidTheme` 和 `mermaidLook` 决定 Mermaid 图表的外观。在 React 或 Vue 中传给 `createMarkdownCodeBlock`，或者放进任一适配器的 `codeBlock` 行为分组；Mantine 则放进 `codeBlock` 分组或传给它的代码块工厂。Pele 和 Ondine 忽略这两个选项。

```tsx
const CodeBlock = createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' });
```

`mermaidTheme` 可以写主题系列，亮暗跟随配色：

| 系列          | 亮色          | 暗色               |
| ------------- | ------------- | ------------------ |
| `redux-color` | `redux-color` | `redux-dark-color` |
| `redux`       | `redux`       | `redux-dark`       |
| `neo`         | `neo`         | `neo-dark`         |
| `base`        | `base`        | `dark`             |

也可以写 `{ light, dark }`，分别指定亮、暗两边。每一边写主题名（`default`、`base`、`dark`、`forest`、`neutral`、`neo`、`neo-dark`、`redux`、`redux-dark`、`redux-color`、`redux-dark-color`），或者写 `{ theme, themeVariables }` 自定义配色：

```ts
const mermaidTheme = {
  light: { theme: 'base', themeVariables: { primaryColor: '#e8f0fe' } },
  dark: { theme: 'base', themeVariables: { darkMode: true, primaryColor: '#1e3a5f' } },
} as const;
```

`base` 主题计算派生色时只读 `themeVariables.darkMode`，所以基于 `base` 的暗色一边需要写 `darkMode: true`，否则节点文字是 `#333`，在暗底上很难看清。`mermaidTheme` 解析为 `dark` 时，边标签背景改用 `#444444`：在 Mermaid 自带的 `#585858` 上，标签文字的对比度不到 4.5:1。想用别的颜色，在 `themeVariables` 里设 `edgeLabelBackground`。不认识的主题名按未设置处理。

`mermaidLook` 可选 `classic`、`handDrawn` 或 `neo`，亮暗两种配色下都原样写入。两个选项里都有 `neo`：作为主题它是一套配色，作为画法它是一种绘制风格。

- 不设置 `mermaidTheme` 时，亮色下保留 Mermaid 12 按图表类型的默认值：flowchart、sequence、class、state、ER、requirement、usecase、venn、swimlane 和 agentflow 图使用 `redux-color`，其余使用 `default`。暗色下 `redux-color` 配对为 `redux-dark-color`，其余类型使用 `dark`。
- 设置了 `mermaidTheme` 时，它的主题作用于所有图表类型。`mermaidLook` 同样为所有类型设置同一种画法；不设置时，各类型保留 Mermaid 的默认画法。
- 两个选项分开结算。只设置 `mermaidLook: 'classic'` 时，暗色下的流程图仍使用 `redux-dark-color`。
- 优先级从高到低：图表自身的 frontmatter 或 `%%{init}%%` 指令，然后是 `mermaidTheme` / `mermaidLook`，最后是 Mermaid 按图表类型的默认值。被 Mermaid `secure` 列表锁定的配置项不能在图表里设置。
- 修改任一选项或配色都会重新渲染图表。内容相同的新对象不会。

通过 `mermaid.initialize` 设置的 `theme`、`look`、`darkMode` 和 `themeVariables`，包括 `flowchart.theme` 这样按类型设置的键，不作用于 Markdown 中的图表。请改用 `mermaidTheme` 和 `mermaidLook`，只想调整某一张图时写在那张图的 frontmatter 里。字体请写在顶层 `fontFamily`，`themeVariables.fontFamily` 不会保留。其他配置仍来自 `mermaid.initialize`：`fontFamily`、`flowchart.curve`、`layout`、`maxTextSize`、`securityLevel: 'sandbox'` 等。值等于 Mermaid 默认值的设置会被丢掉，所以在非默认的全局 `layout` 下，把某类图的 `layout` 单独设回默认值不会生效；请改写在那张图 frontmatter 的 `config.layout` 里。同样，`fontFamily` 设为 Mermaid 的默认字体时，不会替换某类图默认主题自带的字体。

打包器把组件和应用解析到同一份 `mermaid` 时，两者共用这个模块。组件在每次渲染前写入 Mermaid 的主题、画法和安全设置。因此，应用如果用 `mermaid.initialize` 选了自己的主题（如 `forest`），它在别处渲染的图表也会换成组件的主题。要保留自己的外观，应用需要在自己的每次渲染之前调用 `initialize`，并通过 `mermaidRenderQueue` 排队，见 [自己调用 Mermaid](#calling-mermaid-yourself)。

<span id="theme-and-support-boundaries"></span>

### 主题与支持范围

Mermaid 保持 `strict` 或 `sandbox` 安全级别，主题和画法取自上面的选项。Pele/Ondine 在视口中得到基本的明暗调色板；SVG 或其祖先元素上设置了原生的 `--pele-*` / `--ondine-*` 变量时，以这些变量为准。Mantine 在单独的窗口中打开 SVG 时，解析后的调色板值会随 SVG 一起带过去。主题变化会重新应用调色板；安装之后仅由外部 CSS 引起的变化可能需要重新渲染。字体变化可能需要重新计算布局，不只是替换 CSS。

三个引擎的布局和语法细节各不相同。这套集成使用它们的 SVG 渲染器，不使用 Pele 的 mount/zoom API，也不使用 Ondine 的构建时编译器。它不在 SSR 期间渲染 SVG，也不启用 JavaScript 点击回调。不保证各引擎的图表外观完全一致，也不保证功能完全对等。

React、Vue 和 Mantine 的 Storybook 中都有 **Diagram Engines** 分组，演示真实的引擎、流式输出、限定图表类型的 WASM 回退、失败与重试、禁用、主题变化和文档切换。测试把生命周期和绑定行为与引擎布局分开覆盖。

<span id="register-all-components"></span>

## 一次注册全部组件

回答里可能同时出现这几种内容时，使用聚合入口。先安装 `mermaid@^12.4.1` 和 `@ai-markdown/styles`，再注册三个 HTML 元素渲染器。即使只从这个入口取用表格或图片，打包工具也需要能解析 `mermaid`，改用单个组件的路径就没有这个要求。

### React

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/react/components';
import '@ai-markdown/styles/components.css'; // 可选的中性样式

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };

<AIMarkdown content={content} streaming={streaming} customComponents={components} />;
```

### Vue

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/vue/components';
import '@ai-markdown/styles/components.css';

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :custom-components="components" />
</template>
```

组件本身是同步声明的普通 Vue 组件。它们从外层 `AIMarkdown` 读取主题和流式状态，元素属性走 attrs，已渲染的子内容走默认 slot，无需额外适配 scoped slot。`MarkdownCodeBlock` 和 `MarkdownTable` 还声明了 `node` 属性；`MarkdownImage` 不声明任何属性。

<span id="imports-without-mermaid"></span>

## 不安装 Mermaid

`renderers` 里的 `mermaid: false` 和 `mermaidEngine: false` 都是运行时选项。它们让图表不再绘制，但默认代码路径里仍有对 Mermaid 的动态 import，打包工具可能要解析它。要在没有这个包的情况下构建，请选择导入路径：

| 导入路径                               | 图表引擎                               | 是否需要 `mermaid` 包  |
| -------------------------------------- | -------------------------------------- | ---------------------- |
| `components`                           | 默认 Mermaid                           | 需要                   |
| `components/code`                      | 默认 Mermaid                           | 需要                   |
| `components/code/plain`                | 无，可以注册自己的渲染器               | 不需要                 |
| `components/code/independent`          | `mermaidEngine` 传入的加载器或 `false` | 仅当加载器导入它时需要 |
| `components/diagram`                   | 传给 `useDiagram` 的加载器             | 仅当加载器导入它时需要 |
| `components/image`、`components/table` | 无                                     | 不需要                 |

`components/code/plain` 提供现成的 `MarkdownCodeBlock` 和工厂函数。`mermaid` 围栏可以一直显示源码时，选它最简单。React 中的完整导入路径：

```ts
import { MarkdownCodeBlock, createMarkdownCodeBlock } from '@ai-markdown/react/components/code/plain';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
```

`@ai-markdown/vue` 下有相同的路径。页面必然会显示图表时，可以调用默认代码路径的 `preloadCodeAssets()` 提前加载引擎，并处理加载失败时的 Promise 拒绝。

<span id="no-mermaid-dependency"></span>

### 不依赖 Mermaid

要换用其他引擎，并完全去掉 Mermaid，请使用 `components/code/independent`。它的 `createMarkdownCodeBlock` 必须传入 `mermaidEngine`，取值为加载器或 `false`，并且绝不会自行回退到 Mermaid。

React：

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code/independent';

const CodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
// customComponents={{ pre: CodeBlock }}
```

Vue：

```ts
// markdown-code.ts
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/vue/components/code/independent';

export const AppCodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

Mantine 提供创建整个渲染器的工厂：

```tsx
import { createMantineAIMarkdown, createPeleLoader } from '@ai-markdown/react-mantine/independent';
const Markdown = createMantineAIMarkdown({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
// <Markdown content={content} />
```

它需要的 Provider，以及只创建代码块的路径，见[选择 Mantine 入口](mantine-code-blocks.md#choose-an-entry)。这些路径共用同一份实现。这里没有默认引擎可供回退，所以 `mermaidFallback` 不起作用；自定义集成可以向 `useDiagram` 显式传入 `fallback` 加载器。

<span id="extend-a-code-language"></span>

## 扩展代码语言

用 `renderers` 把一种围栏语言交给自己的组件：

```tsx
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components/code/plain';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const AppCode = createMarkdownCodeBlock({
  renderers: { status: StatusPreview },
  formatJson: true,
  expandNestedJson: false,
});
// customComponents={{ pre: AppCode }}
```

React 和 Vue 的每个代码路径都有这个选项。Vue 的渲染器是声明了相应输入 props 的组件。语言键会去除首尾空格并转小写。自定义项覆盖内置项，`false` 禁用指定语言的渲染器，`undefined` 保留内置渲染器，未知语言显示为普通代码。`mermaidEngine: false` 也会停用为 `mermaid` 注册的自定义渲染器。自动语言检测只用于高亮和格式化，绝不会用来选择专用渲染器。

渲染器接收 `code`、`language`、文档级 `streaming`、`colorScheme`、`active` 和不透明的 `resetKey`。追加源码保留组件实例，替换源码会切换代次。自定义异步渲染器需要在停用、代次变化和卸载时取消或使旧任务失效；组件渲染异常会回退源码，但自行启动的 Promise 仍需自行处理错误。`documentId` 变化时，自带的代码块也会开始新的代次，所以同一位置上的另一篇文档不会被当成追加。两篇文档的 id 和内容都完全相同时，请用不同的 Markdown key 重建生命周期。

<span id="text-and-translation"></span>

## 文案与翻译

这些组件显示的每一段文字，都是显示它的那个组件的选项。默认值是英语。库不内置任何翻译：传入你自己的字符串，或者传入一个调用你的 i18n 库的函数。

每个组件有自己的文案，没有共用的字典，也没有全局设置：

| 组件         | 工厂                      | 选项            | 类型和默认值                                |
| ------------ | ------------------------- | --------------- | ------------------------------------------- |
| 代码块       | `createMarkdownCodeBlock` | `labels`        | `CodeBlockLabels`、`defaultCodeBlockLabels` |
| Mermaid 渲染 | `createMarkdownCodeBlock` | `diagramLabels` | `DiagramLabels`、`defaultDiagramLabels`     |
| 图片         | `createMarkdownImage`     | `labels`        | `ImageLabels`、`defaultImageLabels`         |
| 表格         | `createMarkdownTable`     | `labels`        | `TableLabels`、`defaultTableLabels`         |

类型和默认值从 `@ai-markdown/core/components` 导出，类型也随各个工厂一起导出。`diagramLabels` 属于带图表渲染器的默认路径和独立路径，plain 路径没有这个选项。`createMarkdownTable` 只是为了承载这个选项：`MarkdownTable` 就是 `createMarkdownTable()`。

选项是一个部分对象，没有写的条目保留默认值：

```tsx
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/react/components';

const Code = createMarkdownCodeBlock({
  labels: { copy: '复制代码', copied: '已复制', copyFailed: '复制失败', expand: '展开', collapse: '收起' },
  diagramLabels: { waiting: '等待图表…', retry: '重试' },
});
const Image = createMarkdownImage({
  labels: { generating: '生成中…', loading: '图片加载中…', open: (alt) => `预览图片：${alt}` },
});
const Table = createMarkdownTable({ labels: { copy: '复制表格', download: '下载 CSV' } });
```

大多数条目是字符串。有两种带参数，是函数：`ImageLabels.open(alt)`，以及图表文案里的 `tooLarge(length, limit)`。

如果语言会在运行时切换，请传入一个返回部分对象的函数。组件每次渲染都会调用它。

- 在 React 中，它在渲染过程的固定位置被调用，所以可以调用 Hook。在里面读取你的 i18n 上下文，语言变化时组件就会重新渲染，包括那些本来会被 Markdown 的 memo 跳过的代码块：

  ```tsx
  function useCodeLabels() {
    const { t } = useTranslation();
    return { copy: t('markdown.copy'), copied: t('markdown.copied') };
  }
  const Code = createMarkdownCodeBlock({ labels: useCodeLabels });
  ```

- 在 Vue 中，它在渲染函数内被调用，所以它读取的响应式状态都会成为依赖：

  ```ts
  const Code = createMarkdownCodeBlock({ labels: () => ({ copy: t('markdown.copy'), copied: t('markdown.copied') }) });
  ```

有两种文字来自别处，不属于文案。Mermaid 的解析错误是 Mermaid 自己的信息，它指出出错的行，按原文显示。代码块工具栏里的语言名是围栏语言或检测到的语言，只有没有语言时的 `plainText` 是文案。

<span id="mantine-and-styling"></span>

## Mantine 与默认样式

Mantine 已经接管 `pre`，它的代码块和图表不用再注册。表格和图片从 React 的路径加入，这些路径不会导入 Mermaid：

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/image.css';
import '@ai-markdown/styles/components/table.css';

const components = { img: MarkdownImage, table: MarkdownTable };

<MantineAIMarkdown content={content} customComponents={components} />;
```

`@ai-markdown/react-mantine/components` 也导出同样的图片和表格组件，外加 Mantine 自己的 `MarkdownCodeBlock`。它和 Mantine 默认入口一样需要 `mermaid`。Mantine 的代码块和 Mermaid 图表块有自己的文案，即 `codeBlock` 选项里的 `labels` 和 `mermaidLabels`，见 [Mantine 代码块](mantine-code-blocks.md#text-and-translation)。自定义语言渲染器显示在中性的源码和复制外框里，外框样式来自 `components/code.css`。

`components.css` 为每个组件路径各引入一份样式表，每一份也都可以单独使用。完整列表见 [styles 包](../../../../packages/styles/README.md)：

| 样式表                                       | JavaScript 入口                                            | 内容                                                   |
| -------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------ |
| `@ai-markdown/styles/components/code.css`    | `components/code`，包括 `code/plain` 和 `code/independent` | 代码块及其工具栏，另含图表样式，因为图表渲染在代码块内 |
| `@ai-markdown/styles/components/table.css`   | `components/table`                                         | 表格及其工具栏                                         |
| `@ai-markdown/styles/components/image.css`   | `components/image`                                         | 图片、加载中和加载失败反馈、全屏预览、生成中胶囊       |
| `@ai-markdown/styles/components/diagram.css` | `components/diagram`                                       | 图表视口和控件                                         |

每份组件样式表都导入共享的 `tokens.css`。代码、表格和图片面板使用 `--aimd-color-border`、`--aimd-color-surface` 和 `--aimd-color-surface-text`。React 和 Vue 富组件在根元素上设置主题上下文中的 `data-aimd-color-scheme`、`data-aimd-variant` 和行内 `--aimd-font-size-root`，在自定义排版中也是如此。每个变体都使用共享的尺寸、间距和排版变量。在 `[data-aimd-variant='compact']` 或其他变体对应的选择器中，只需覆盖要调整的值。默认排版规则同样作用于富组件内部的元素；各组件样式表在自己的根元素上覆盖所需的部分。Mantine 复用的组件读取解析后的 React 主题。组件内的尺寸随根字号缩放，全屏图片预览使用固定的界面尺寸。

`pre` 注册项负责普通围栏代码；单独的 `code` 注册项仍用于行内代码和回退的非标准 pre 结构，不会自动组合进增强代码块。带额外节点属性或非标准子结构的 pre 保留原来的渲染结果。

<span id="check-the-result"></span>

## 检查结果

| 现象                                 | 检查项                                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------------------------- |
| 没有按钮或工具栏                     | 组件是否注册在 `table`、`img` 或 `pre` 上。只导入样式表不会增加控件                          |
| 有按钮但没有样式，或预览没有铺满屏幕 | 是否导入了对应的组件样式表                                                                   |
| 构建时无法解析 `mermaid`             | 安装它，或改用[不含 Mermaid 的路径](#imports-without-mermaid)。运行时选项不会去掉这个 import |
| 代码没有颜色                         | 是否设置了 `highlighter`、它是否支持该语言、高亮器自己的主题 CSS 是否已加载                  |
| 一直显示“Waiting for diagram…”       | 回答结束时 `streaming` 是否变为 `false`                                                      |
| 显示“Diagram engine could not load.” | 引擎 chunk 的网络请求是否成功，然后点击重试按钮                                              |
| 每次更新后代码块的状态都丢失         | 工厂函数是否只在模块顶层执行一次，没有放进 render 或 `<script setup>`                        |

<span id="build-a-renderer-or-an-adapter"></span>

## 自己写渲染器或适配器

`@ai-markdown/core/components` 包含 React、Vue 和 Mantine 组件共用的逻辑，不含任何框架或 DOM 类型。编写自定义语言渲染器、替换某个自带组件，或者为其他框架编写组件时，都可以使用它。`@ai-markdown/core` 因语言检测函数而依赖 `@ai-markdown/code-language-detector`。

| 用途                       | 导出                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| 读取 `pre` 节点            | `extractCode`、`normalizeRenderers`                                                           |
| 区分追加和替换             | `extendsCode`                                                                                 |
| 编写代码块                 | `createCodeBlockSession`                                                                      |
| 对显示的代码节流           | `nextCodeFrame`、`createCodeFrame`                                                            |
| 检测未标注的语言           | `createCodeLanguageTracker`                                                                   |
| 格式化 JSON                | `createJsonCompletenessScanner`、`jsonLooksComplete`、`prettyPrintJson`                       |
| 渲染 Mermaid 图表          | `createDiagramController`                                                                     |
| 在内置图表之外调用 Mermaid | `mermaidRenderQueue`、`ensureMermaidInitialized`、`getMermaidMaxTextSize`、`openDiagramStage` |
| 比较 Mermaid 外观          | `mermaidAppearanceKey`、`resolveMermaidAppearance`                                            |
| 导出表格                   | `projectTable`、`serializeTable`                                                              |
| 渲染图片状态               | `ImageStatus`、`isGeneratingImage`、`imageStatusIcon`、`imageStatusText`                      |
| 图片分组                   | `getImageGallery`                                                                             |
| 合并调用方的组件映射       | `omitUndefined`                                                                               |
| 预览图片                   | `createImagePreviewController`、`imageTransformStyle`、`lockImagePreviewScroll`               |

图片适配器在渲染缩略图前调用 `isGeneratingImage(attrs)`。返回 true 时，读取消息的 `streaming` 状态。流式期间渲染生成中的胶囊，消息结束后渲染适配器用于加载失败的图片状态。两种情况都加上 `data-aimd-cursor="deny"`（`CURSOR_ENTRY_ATTRIBUTE`），让[流式光标](streaming-cursor.md#cursor-entry-for-your-own-elements-370)不会停在其文案之后。地址到达后开始加载图片。给胶囊加上 `aimd-image-generating` 类，并在适配器的样式表中引入 `@ai-markdown/styles/image-generating.css`，即可得到自带的外观。`@ai-markdown/styles/markdown.css`、`@ai-markdown/styles/components/image.css`（因而也包括 `components.css`） 和 Mantine 的 `styles.css` 已经包含它。

<span id="append-or-rewrite"></span>

### 追加还是替换

渲染器收到的 `code` 是代码块的 hast 文本，它的末尾总有一个 Markdown 源码里没有的换行。因此落在一行中间的 chunk 会把 `ab\n` 变成 `abc\n`，直接做前缀判断时，几乎每个 chunk 都会被当成替换。`extendsCode` 比较时不计这个换行：

```ts
import { extendsCode } from '@ai-markdown/core/components';

extendsCode('abc\n', 'ab\n'); // true：追加
'abc\n'.startsWith('ab\n'); // false
extendsCode('ax\n', 'ab\n'); // false：替换
```

渲染器在两次更新之间保留了工作成果（例如增量解析器或定时器）时，都应该用它来判断。自带的代码块已经用它决定 `resetKey`，只需要知道何时重新开始的渲染器观察 `resetKey` 即可。

<span id="a-code-block-of-your-own"></span>

### 自己写代码块

自带的代码块都建立在 `createCodeBlockSession` 之上。每个代码块一个会话，它把代码块的源码变成要显示的内容：交给高亮器的文本、语言，以及代码块被替换时会变化的代次。

```ts
import { createCodeBlockSession } from '@ai-markdown/core/components';

const session = createCodeBlockSession(() => rerender());

// 渲染期间（包括服务端渲染）：
const input = {
  code, // 来自 extractCode(node)
  language, // 围栏语言，没有时为 ''
  streaming,
  autoDetect: true,
  formatJson: false,
  expandNestedJson: false,
  highlightIntervalMs: 50,
};
const { text, language: shownLanguage, generation } = session.read(input);

// 这次渲染显示到屏幕上之后：
session.commit(input);

// 卸载时：
session.dispose();
```

- `text` 是当前源码，有两种例外。文档流式输出期间，`highlightIntervalMs` 之内的多次追加共用一帧，所以 `text` 可能是较早的前缀；替换、语言变化和流式结束会立即显示当前源码。设置了 `formatJson` 且代码块完整时，JSON 会被格式化。
- `language` 是围栏语言；围栏没有语言且设置了 `autoDetect` 时是检测到的语言。较短的代码块在文本连续 300 毫秒没有变化后得到语言。
- 源码被替换、围栏语言变化，或可选的 `identity` 字段变化时，`generation` 加一；追加不改变它。它变化时应重置代码块自己的状态，例如“已复制”提示。
- 相同的输入 `read` 给出相同的结果，并且不记录任何东西，所以被丢弃的渲染没有影响。`commit` 记录源码，让语言检测器查看它，并启动计时器；提交或计时器改变结果时，传给 `createCodeBlockSession` 的回调会执行。从不调用 `commit` 的宿主总是读到当前源码。
- 复制时请使用原始的 `code`，不要用 `text`。

React 应用从 `@ai-markdown/react/components/code/plain` 引入 `useCodeBlock(input)`。Vue 应用从 `@ai-markdown/vue/components/code/plain` 引入同名函数，传入普通对象、ref 或 getter。Vue 在挂载后提交，在卸载时释放会话。可直接解构 `const { text, language, generation } = useCodeBlock(input)`，在脚本中通过 `text.value` 等读取最新值。组成会话的零件也单独导出，供只需要其中一项的宿主使用：`nextCodeFrame` 和 `createCodeFrame`（显示节流）、`createCodeLanguageTracker`（检测和静止计时）、`createJsonCompletenessScanner` 和 `prettyPrintJson`。

Vue 的 `KeepAlive` 停用视图或 React 的 `Activity` 隐藏视图时，代码块会停止计时、释放增量高亮会话，并忽略旧的异步准备结果。恢复后按原有节流设置处理当前输入。Vue 缓存期间还会跳过同步高亮。React 仍可能在后台渲染时调用同步高亮函数，请保持函数纯净，把资源加载放进 `prepare`。

<span id="a-diagram-renderer"></span>

### 图表渲染器

`createDiagramController` 实现了[图表如何更新](#how-a-diagram-updates)一节描述的渲染策略：流式期间不报错，结束后做一次纠正渲染，下载重试次数有上限，输入不变时不重复渲染。宿主把输入的每次变化传给 `update`，并按收到的状态绘制。

```ts
import { createDiagramController, defaultDiagramLabels, diagramErrorText } from '@ai-markdown/core/components';

let unbind: void | (() => void);
const release = () => {
  unbind?.();
  unbind = undefined;
};
const controller = createDiagramController(
  () => import('mermaid').then((module) => module.default),
  ({ view, loadFailed }) => {
    release();
    if (view.kind === 'diagram') {
      host.innerHTML = view.svg;
      unbind = view.bind?.(host);
    } else if (view.kind === 'error') {
      showError(diagramErrorText(view, defaultDiagramLabels)); // 纯文本
    } else {
      showSource(); // 尚未渲染出任何内容
    }
    showRetry(loadFailed || view.kind === 'error');
  }
);

controller.update({ code, dark, streaming, active, interval: 300, anchor: () => wrapper });
controller.retry(); // 来自“重试”按钮
controller.dispose(); // 卸载时
release();
```

内置 `DiagramViewport` 会在替换视图、卸载、`KeepAlive` 停用或 `Activity` 隐藏时调用 `view.bind` 返回的清理函数。恢复时只绑定当前视图。图表输入未变时会复用已有 SVG。

`view.svg` 是 Mermaid 在 `strict` 或 `sandbox` 安全级别下的输出，应作为 HTML 插入。错误状态带有 `reason`，不带库自己写的句子：`tooLarge` 带 `length` 和 `limit`，`parse` 和 `render` 带 Mermaid 的 `message`（可能为空）。`diagramErrorText(view, labels)` 用你的文案把它变成文字，结果应作为文本节点插入。`active: false` 表示宿主正在显示别的内容，期间不进行渲染尝试。下载重试用尽后 `loadFailed` 为 true，`retry()` 会以新的重试次数重新开始。

`anchor` 返回显示图表的元素，这个元素在图表隐藏或失败时也保持布局（这里是包住 `host` 的 `wrapper`）；每次渲染尝试时 Mermaid 在其中量算尺寸，不传时则在页面 body 顶部量算，甘特图的宽度和标签字体可能对不上。`theme` 和 `look` 的取值与 `mermaidTheme`、`mermaidLook` 相同。

<span id="an-image-preview"></span>

### 图片预览

`createImagePreviewController` 是不依赖框架和 DOM 的预览：显示图片组里的哪一张、它如何变换、处在打开和关闭的哪个阶段。宿主把事件以数字的形式传给它，并按收到的状态绘制。

```ts
import {
  createImagePreviewController,
  getImageGallery,
  imageTransformStyle,
  lockImagePreviewScroll,
  observeImageOrder,
} from '@ai-markdown/core/components';

const controller = createImagePreviewController(
  {
    // 被预览图片在变换之前的布局框，以及视口。
    geometry: () => ({
      width: img.width,
      height: img.height,
      left: img.offsetLeft,
      top: img.offsetTop,
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: document.documentElement.clientHeight,
    }),
    observeOrder: observeImageOrder,
    frame: (callback) => {
      const id = requestAnimationFrame(callback);
      return () => cancelAnimationFrame(id);
    },
  },
  (state) => draw(state),
  { closeDuration: () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300) }
);

controller.open(getImageGallery(scope), thumbnail); // 缩略图注册时使用的 id
img.addEventListener('pointerdown', (event) => {
  if (controller.pointerDown({ id: event.pointerId, x: event.clientX, y: event.clientY, button: event.button })) {
    event.preventDefault();
    img.setPointerCapture(event.pointerId);
  }
});
img.addEventListener('pointermove', (event) =>
  controller.pointerMove({ id: event.pointerId, x: event.clientX, y: event.clientY })
);
img.addEventListener('pointerup', (event) => controller.pointerUp(event.pointerId));
```

- `state.phase` 为 `closed`、`opening`、`open` 或 `closing`。不是 `closed` 时渲染；`opening` 和 `closing` 是过渡动画的起点和终点状态。`closeDuration` 决定 `closing` 持续多久。宿主可以提供可选的 `anchor(id)`，返回某张图片缩略图的中心（视口坐标）；控制器在预览打开时和关闭时各问一次，并把结果作为 `state.origin` 发布，用作缩放元素的 `transform-origin`。
- 用缩略图的 DOM 节点作为图片 ID 时，`observeImageOrder` 只在打开多图预览期间监听节点移动。其他宿主可以提供自己的 `observeOrder(items, moved)` 并返回清理函数。省略监听器时，控制器仍会在打开和切换图片时检查顺序。
- 预览打开期间，`state.items`、`state.current` 和 `state.item` 跟随图片组变化。正在显示的图片离开图片组时预览关闭。
- `state.transform` 交给 `imageTransformStyle`；拖拽或捏合期间 `state.moving` 为 true，此时图片应当不带过渡地跟随指针；`state.status` 是加载状态，由你通过 `loaded()` 和 `failed()` 报告。
- `pointerDown`、`wheel` 和 `key` 在使用了事件时返回 true，此时应阻止事件的默认行为。监听滚轮时要传 `{ passive: false }`。
- `action(name)` 执行一个工具栏动作；`canPrevious`、`canNext`、`canZoomIn` 和 `canZoomOut` 表示哪些按钮应当禁用。
- `lockImagePreviewScroll(document.body, window.innerWidth - document.documentElement.clientWidth)` 阻止 body 滚动，并按消失的滚动条宽度给它加内边距。`document.documentElement` 也要锁定（不需要传宽度），因为两者都可能是页面的滚动容器。预览关闭后调用它们返回的函数。
- `createImagePreviewController` 的第三个参数还接受 `scaleStep`、`minScale`、`maxScale`、`movable`、`wheel`，以及[图片图标与分组预览](#image-icons-and-galleries)一节介绍的 `onOpenChange`、`afterOpenChange`、`onChange` 和 `onTransform` 回调。

自带的 React 和 Vue 预览就是把这个控制器放在原生模态 `<dialog>` 里。`zoomImage`、`reboundImage`、`imagePinchCenter` 和 `imageWheelRatio` 是它使用的计算函数，单独导出，供只需要其中一项的宿主使用。

<span id="calling-mermaid-yourself"></span>

### 自己调用 Mermaid

Mermaid 只有一份全局配置和一个全局渲染器。如果页面在这些组件之外也渲染 Mermaid，请把那部分工作放进同一个队列，否则它的 `initialize` 可能在我们的初始化和渲染之间改掉主题：

```ts
import mermaid from 'mermaid';
import {
  ensureMermaidInitialized,
  getMermaidMaxTextSize,
  mermaidRenderQueue,
  openDiagramStage,
} from '@ai-markdown/core/components';

const owner = {}; // 每个图表实例一个
await mermaidRenderQueue.enqueue(owner, async () => {
  ensureMermaidInitialized(mermaid, { dark });
  if (code.length > getMermaidMaxTextSize(mermaid)) throw new Error('Diagram source is too large.');
  const render = async (anchor: Element | null) => {
    const stage = openDiagramStage(anchor);
    let result: { svg: string } | { error: unknown };
    try {
      result = await mermaid.render(id, code, stage?.element as Element | undefined);
    } catch (error) {
      result = { error };
    }
    if (stage?.close()) return undefined; // 渲染期间图层被隐藏：尺寸都是零，报错也作废
    if ('error' in result) throw result.error;
    return result.svg;
  };
  // `wrapper` 是显示图表的元素；唯一一次重试改在 body 上量算。
  draw((await render(wrapper)) ?? (await render(null))!);
});
// 卸载时：
mermaidRenderQueue.cancel(owner);
```

- 通过 `mermaidRenderQueue` 提交的宿主任务独占队列。每个 owner 最多保留一个等待任务，再次入队会替换它，原调用直接完成。组件按 Mermaid 实例串行执行。包装同一实例的适配器应保留同一个 `mermaidAPI` 对象，缺少该对象时应保留同一个 `initialize` 函数。
- 组件每次加载和绘制各最多等待 30 秒，绘制时间包含排队和解析。超时后组件会清理测量节点并丢弃迟到的结果。正在执行的 Mermaid 调用仍要等到真正结束后才能安全重用该实例。加载器和无状态 SVG 渲染器不会占用 Mermaid 队列。
- `ensureMermaidInitialized(mermaid, { dark, theme, look })` 每次调用都会先清掉上一张图留下的 directive，再写入 Mermaid 配置，所以请在队列中、紧挨着 `mermaid.render` 之前调用。它保留应用传给 `mermaid.initialize` 的配置项，外观相关的除外（`theme`、`look`、`darkMode`、`themeVariables`，以及各图表分节下的 `theme` 或 `look`）；把 `loose`、`antiscript` 或未设置的 `securityLevel` 提升为 `strict`，不改动 `sandbox`。主题和画法取自它的 `theme` 和 `look` 选项，取值与 `mermaidTheme`、`mermaidLook` 相同；省略时按 [Mermaid 主题与画法](#mermaid-theme-and-look) 中的规则处理。
- `openDiagramStage(anchor)` 在 `anchor` 内打开一个隐藏、高度为零的图层，供 Mermaid 量算尺寸。把它的 `element` 作为 `mermaid.render` 的第三个参数传入：不传容器时，Mermaid 会在 `document.body` 末尾追加一个块来量算，可能让页面溢出、内容左右移动。锚点缺失、已脱离文档、被隐藏、宽度为零，或位于 shadow root 或另一个文档中时，图层改为开在全局文档的 body 顶部；没有 DOM 时函数返回 `undefined`。`close()` 移除图层。锚点内的图层如果在渲染期间离开了页面或被隐藏，`close()` 返回 true，此时量出的尺寸都是零，应当重新渲染一次。开在 body 上的图层本身就是兜底，永远不会返回 true。
- `mermaidAppearanceKey(theme, look, dark)` 返回一个字符串，只在实际写入的外观或明暗变化时才变化，因此选项每次渲染都重新创建时，可以单独用它作为 memo 的键。`resolveMermaidAppearance` 返回外观本身。
- `getMermaidMaxTextSize` 返回实际生效的 `maxTextSize`。渲染前请先检查：超过上限时 `mermaid.render` 会返回一张占位图，不会抛出错误。
- 队列属于一份 `@ai-markdown/core`。只有打包器把组件和应用解析到同一份 core 时，它才能让两边的工作串行执行。
