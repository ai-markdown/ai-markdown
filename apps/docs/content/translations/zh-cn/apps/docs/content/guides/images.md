# 图片

显示加载和出错状态，并让读者全屏预览图片，支持缩放和旋转。不做任何设置时，图片是普通 HTML。

<span id="add-a-fullscreen-preview"></span>
<span id="image-preview"></span>
<span id="image-in-react"></span>
<span id="image-in-vue"></span>
<span id="preview-behavior"></span>
<span id="图片预览"></span>
<span id="图片预览-1"></span>
<span id="react-图片"></span>
<span id="vue-图片"></span>
<span id="预览的行为"></span>
<span id="an-image-preview"></span>

## 添加全屏预览

<!-- framework-tabs -->

**React**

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

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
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

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import '@ai-markdown/styles/components/image.css';

const components = { img: MarkdownImage };
const content = '![Lake](/images/lake.jpg)\n\n![Ridge](/images/ridge.jpg)';

export function Photos() {
  return <MantineAIMarkdown content={content} customComponents={components} />;
}
```

<!-- /framework-tabs -->

`@ai-markdown/styles` 要安装与框架包相同的版本。把两个地址换成应用里真实可访问的图片，打开第一张，再按右方向键，应当切换到第二张。

预览会占满页面，按 Escape 或点关闭按钮退出。工具栏可以缩放、旋转和翻转。滚轮、双指捏合和双击也能缩放，拖动可以移动图片，方向键切换图片。

<span id="while-images-are-arriving"></span>

## 图片还没到达时

| 状态                   | 读者看到什么                                                                     |
| ---------------------- | -------------------------------------------------------------------------------- |
| 地址还在生成           | “Generating…”提示，需要开启[尾部修复](content-preprocessors.md#streaming-images) |
| 回答结束，但地址不完整 | 错误提示                                                                         |
| 图片正在加载           | 占位图标                                                                         |
| 图片加载失败           | 错误提示和 `alt` 文字                                                            |
| 图片已就绪             | 图片，点击打开预览                                                               |

服务端渲染的图片在 JavaScript 加载之前就能看到，水合之后才可以预览。

<span id="group-images-into-a-gallery"></span>
<span id="image-icons-and-galleries"></span>
<span id="图片图标与分组预览"></span>

## 把图片分组

同一条回答里已加载的图片组成一个画廊，按页面顺序排列。共用同一个 `documentId` 的[多个分段](documents-and-references.md)也是如此。不同回答互不影响。链接或按钮里的图片保留原来的行为，不会打开预览。

用 `group` 选项改变分组：

| `group`                             | 结果                                                 |
| ----------------------------------- | ---------------------------------------------------- |
| 不设置                              | 每条回答一个画廊                                     |
| `false`                             | 每张图片单独打开                                     |
| 选择器，例如 `'[data-photo-album]'` | 按最近的匹配父元素分组，没有匹配父元素的图片单独打开 |

<span id="options"></span>

## 选项

用需要的选项创建一次组件，再注册到 `img` 下：

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownImage } from '@ai-markdown/react/components/image';

const AppImage = createMarkdownImage({
  group: '[data-photo-album]',
  preview: { maxScale: 8 },
  icons: { error: <span>Unavailable</span>, preview: null },
});
const components = { img: AppImage };
```

**Vue**

```ts
import { h } from 'vue';
import { createMarkdownImage } from '@ai-markdown/vue/components/image';

export const AppImage = createMarkdownImage({
  group: '[data-photo-album]',
  preview: { maxScale: 8 },
  icons: { error: h('span', 'Unavailable'), preview: null },
});
```

**React + Mantine**

与 React 相同，从 `@ai-markdown/react/components/image` 导入 `createMarkdownImage`。预览的效果一样。

<!-- /framework-tabs -->

`preview: false` 保留加载和出错状态，去掉预览。传入对象可以调整预览：

| `preview` 选项                          | 默认值    | 作用                                    |
| --------------------------------------- | --------- | --------------------------------------- |
| `scaleStep`                             | `0.5`     | 每缩放一步，尺寸乘以或除以 1 加上这个值 |
| `minScale`、`maxScale`                  | `1`、`50` | 最小和最大倍数                          |
| `movable`                               | `true`    | 允许拖动和捏合                          |
| `wheel`                                 | `true`    | 允许用滚轮或触控板捏合缩放              |
| `onOpenChange(open, { current, item })` | 无        | 预览开始打开或关闭时调用                |
| `afterOpenChange(open)`                 | 无        | 打开或关闭完成后调用                    |
| `onChange(current, previous)`           | 无        | 读者切换图片时调用                      |
| `onTransform({ transform, action })`    | 无        | 每次缩放、旋转、翻转或移动时调用        |

预览打开期间，如果图片或所在页面被移除，预览会直接消失，不调用 `onOpenChange` 和 `afterOpenChange`。

`icons` 按名称替换图标，设为 `null` 则隐藏。缩略图使用 `placeholder`、`error`、`preview` 和 `gallery`。工具栏使用 `close`、`prev`、`next`、`flipX`、`flipY`、`rotateLeft`、`rotateRight`、`zoomIn` 和 `zoomOut`。React 接受组件或元素，Vue 接受组件或 VNode。图标只是装饰，不要在里面放按钮。

修改文字请传入 [`labels`](interface-text.md)。

<span id="styles"></span>

## 样式

`components/image.css` 提供预览的样式。如果自己写 CSS，请为 `.aimd-image-preview-*` 提供样式，否则预览不会铺满屏幕。图片本身使用这些类名：

| 选择器                                  | 元素                                                         |
| --------------------------------------- | ------------------------------------------------------------ |
| `.aimd-image`                           | 图片及其状态，`data-status` 为 `loading`、`ready` 或 `error` |
| `.aimd-image-cover`、`.aimd-image-icon` | 指针移到图片上时显示的遮罩和图标                             |
| `.aimd-image-feedback`                  | 加载或出错提示                                               |
| `.aimd-image-generating`                | “Generating…”提示，样式包含在 `markdown.css` 中              |

预览的动画持续 0.3 秒，读者选择减少动态效果时没有动画。预览显示浏览器实际选用的地址，所以响应式图片照常工作，但不能另外指定高清地址。

<span id="fix-common-problems"></span>

## 常见问题

| 看到的现象             | 检查什么                                                     |
| ---------------------- | ------------------------------------------------------------ |
| 图片打不开             | 是否已加载完成、是否在链接或按钮里、`preview` 是否为 `false` |
| 预览没有铺满屏幕       | 是否导入了 `@ai-markdown/styles/components/image.css`        |
| 画廊里少了一张图片     | 它是否已加载完成，是否属于同一条回答或同一组                 |
| 显示错误提示而不是图片 | 地址单独能否打开，[URL 策略](url-sanitization.md)是否允许    |

要在同一套逻辑上编写自己的预览，见[组件开发工具](component-toolkit.md#an-image-preview)。
