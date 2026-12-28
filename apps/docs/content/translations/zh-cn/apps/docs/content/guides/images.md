# 图片

`MarkdownImage` 为图片添加加载和错误状态，以及全屏预览。不使用它时，图片是普通 HTML。

- **预览**：支持缩放、旋转、翻转和拖动。
- **图片组**：已加载且可预览的图片按页面顺序排列。
- **状态**：加载时显示占位，出错时显示提示和 `alt` 文字。
- **服务端渲染**：JavaScript 加载之前即可看到图片。

<span id="add-a-fullscreen-preview"></span>
<span id="image-preview"></span>
<span id="image-in-react"></span>
<span id="image-in-vue"></span>
<span id="preview-behavior"></span>
<span id="图片预览"></span>
<span id="react-图片"></span>
<span id="vue-图片"></span>
<span id="预览的行为"></span>

## 添加全屏预览

把组件注册到 `img`，将示例中的两个图片路径换成自己的。

已安装 `@ai-markdown/styles` 的项目可以跳过安装命令。补装时，请[选择与 React 或 Vue 适配器相同的版本](troubleshooting.md#the-build-cannot-find-ai-markdownstyles)。

<!-- framework-tabs -->

**React**

```bash
pnpm add @ai-markdown/styles
```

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

```bash
pnpm add @ai-markdown/styles
```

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

```bash
pnpm add @ai-markdown/styles
```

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

| 操作       | 鼠标和触摸                       | 键盘                            |
| ---------- | -------------------------------- | ------------------------------- |
| 打开       | 点击缩略图                       | 用 Tab 聚焦缩略图，再按 Enter   |
| 缩放       | 滚轮、双指捏合、双击或工具栏按钮 | 用 Tab 聚焦缩放按钮，再按 Enter |
| 旋转或翻转 | 工具栏按钮                       | 用 Tab 聚焦相应按钮，再按 Enter |
| 移动       | 拖动                             | -                               |
| 切换图片   | 预览两侧的按钮                   | 左右方向键                      |
| 关闭       | 点击关闭按钮或遮罩               | Escape                          |

- 关闭预览后，焦点回到打开预览的缩略图，即使中途切换过图片也是如此。
- 链接或按钮中的图片保留原有行为，不会打开预览。带有 `role="link"` 或 `role="button"` 的元素也遵循这条规则。

<span id="options"></span>

## 选项

在渲染之外用 `createMarkdownImage` 创建一次组件。

<span id="image-groups"></span>
<span id="image-icons-and-galleries"></span>
<span id="图片图标与分组预览"></span>

### 图片分组

默认情况下，每个 Markdown 组件中已加载且可预览的图片为一组。同一个 `AIMarkdownDocuments` 中，`documentId` 相同的[分段](documents-and-references.md)共用一个图片组。用 `group` 修改分组方式：

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownImage } from '@ai-markdown/react/components/image';

const components = { img: createMarkdownImage({ group: '[data-photo-album]' }) };
```

**Vue**

```ts
import { createMarkdownImage } from '@ai-markdown/vue/components/image';

export const AppImage = createMarkdownImage({ group: '[data-photo-album]' });
```

**React + Mantine**

使用 React 的示例，从 `@ai-markdown/react/components/image` 导入 `createMarkdownImage`。

<!-- /framework-tabs -->

| `group` | 结果                                           |
| ------- | ---------------------------------------------- |
| 不设置  | 每条消息一组                                   |
| `false` | 每张图片单独打开                               |
| 选择器  | 按最近的匹配父元素分组，没有匹配的图片单独打开 |

<span id="preview"></span>

### 预览

设置 `preview: false` 只保留加载和错误状态，也可以传入对象：

<!-- framework-tabs -->

**React**

```tsx
const components = { img: createMarkdownImage({ preview: { maxScale: 8, wheel: false } }) };
```

**Vue**

```ts
export const AppImage = createMarkdownImage({ preview: { maxScale: 8, wheel: false } });
```

**React + Mantine**

使用 React 的示例，从 `@ai-markdown/react/components/image` 导入 `createMarkdownImage`。

<!-- /framework-tabs -->

| 选项                                    | 默认值    | 说明                                                  |
| --------------------------------------- | --------- | ----------------------------------------------------- |
| `scaleStep`                             | `0.5`     | 缩放步长。`0.5` 表示每次放大到 1.5 倍，或缩小到 1/1.5 |
| `minScale`、`maxScale`                  | `1`、`50` | 最小和最大倍数                                        |
| `movable`                               | `true`    | 允许拖动和捏合                                        |
| `wheel`                                 | `true`    | 允许滚轮或触控板捏合缩放                              |
| `onOpenChange(open, { current, item })` | -         | 预览开始打开或关闭                                    |
| `afterOpenChange(open)`                 | -         | 打开或关闭完成，中途打断时不调用                      |
| `onChange(current, previous)`           | -         | 切换到其他图片                                        |
| `onTransform({ transform, action })`    | -         | 缩放、旋转、翻转或移动                                |

例如，用户从缩略图 A 打开预览，再切换到图片 B。

- 只从图片组中移除 B，保留 A，预览会正常关闭。开始关闭时调用 `onOpenChange(false, info)`，关闭完成后调用 `afterOpenChange(false)`。
- 如果 A 所在的组件被卸载、被 React 的 `Activity` 隐藏或被 Vue 的 `KeepAlive` 缓存，预览立即消失，不触发这两个关闭回调。

<span id="icons"></span>

### 图标

按名称替换图标，传入 `null` 则隐藏：

<!-- framework-tabs -->

**React**

```tsx
const components = {
  img: createMarkdownImage({ icons: { error: <span>Unavailable</span>, preview: null } }),
};
```

**Vue**

```ts
import { h } from 'vue';

export const AppImage = createMarkdownImage({ icons: { error: h('span', 'Unavailable'), preview: null } });
```

**React + Mantine**

使用 React 的示例，从 `@ai-markdown/react/components/image` 导入 `createMarkdownImage`。

<!-- /framework-tabs -->

- **缩略图**：`placeholder`、`error`、`preview`、`gallery`
- **工具栏**：`close`、`prev`、`next`、`flipX`、`flipY`、`rotateLeft`、`rotateRight`、`zoomIn`、`zoomOut`

React 接受组件或元素，Vue 接受组件或 VNode。图标仅作装饰，不能包含按钮。修改文字见[本地化](interface-text.md)。

<span id="loading-and-error-states"></span>

## 加载与错误状态

| 状态         | 显示                                                                   |
| ------------ | ---------------------------------------------------------------------- |
| 地址仍在输出 | 源码。启用[语法补全](incomplete-markdown.md#images)时显示“Generating…” |
| 正在加载     | 占位图标                                                               |
| 加载失败     | 错误提示和 `alt` 文字                                                  |
| 加载完成     | 图片，点击打开预览                                                     |

<span id="blocked-images"></span>

### 被拦截的图片

没有地址的图片不会发出请求，例如地址被[图片域名限制](url-sanitization.md#restrict-image-hosts)移除的图片，但 `MarkdownImage` 会一直显示“Loading image…”。改为显示 `alt` 文字：

<!-- framework-tabs -->

**React**

```tsx
// AppImage.tsx
import type { ComponentProps } from 'react';
import { MarkdownImage } from '@ai-markdown/react/components/image';

export function AppImage(props: ComponentProps<typeof MarkdownImage>) {
  // While its address is still streaming, an image has no `src` either.
  const blocked = !props.src && props['data-status'] !== 'generating';
  return blocked ? <span>{props.alt}</span> : <MarkdownImage {...props} />;
}
```

**Vue**

```vue
<!-- AppImage.vue -->
<script setup lang="ts">
import { MarkdownImage } from '@ai-markdown/vue/components/image';

defineOptions({ inheritAttrs: false });
</script>

<template>
  <!-- While its address is still streaming, an image has no `src` either. -->
  <span v-if="!$attrs.src && $attrs['data-status'] !== 'generating'">{{ $attrs.alt }}</span>
  <MarkdownImage v-else v-bind="$attrs" />
</template>
```

**React + Mantine**

使用 React 的示例。

<!-- /framework-tabs -->

把 `AppImage` 注册到 `img`，代替 `MarkdownImage`。

<span id="styles"></span>

## 样式

| 选择器                                  | 元素                                                         |
| --------------------------------------- | ------------------------------------------------------------ |
| `.aimd-image`                           | 图片及其状态，`data-status` 为 `loading`、`ready` 或 `error` |
| `.aimd-image-cover`、`.aimd-image-icon` | 悬停时的遮罩和图标                                           |
| `.aimd-image-feedback`                  | 加载或错误提示                                               |
| `.aimd-image-generating`                | “Generating…”提示，样式来自 `markdown.css`                   |
| `.aimd-image-preview-*`                 | 全屏预览                                                     |

- 不导入 `components/image.css` 时，需要自行编写 `.aimd-image-preview-*` 的样式，否则预览不会铺满屏幕。
- 动画持续 0.3 秒，系统开启“减少动态效果”时关闭。
- 预览使用浏览器选中的地址，因此支持响应式图片，但不能另外指定高清地址。

<span id="faq"></span>
<span id="fix-common-problems"></span>

## 常见问题

<span id="an-image-does-not-open"></span>

### 图片无法打开

图片尚未加载完成、位于链接或按钮中，或者 `preview` 为 `false`。

<span id="the-preview-is-not-fullscreen"></span>

### 预览没有铺满屏幕

导入 `@ai-markdown/styles/components/image.css`。

<span id="an-image-is-missing-from-the-gallery"></span>

### 图片组中缺少图片

只包含同一条消息或同一组中已加载的图片。

<span id="an-image-keeps-loading"></span>

### 图片一直显示加载中

地址被拦截。见[被拦截的图片](#blocked-images)。

<span id="an-error-message-appears-instead-of-the-image"></span>

### 显示错误提示而不是图片

单独打开图片地址，并检查 [URL 规则](url-sanitization.md)是否允许。

<span id="build-a-custom-preview"></span>

### 编写自定义预览

使用[组件开发工具](component-toolkit.md#an-image-preview)中的预览逻辑。
