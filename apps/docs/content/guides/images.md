# Images

`MarkdownImage` adds loading and error states and a fullscreen preview to images. Without it, images are plain HTML.

- **Preview** - zoom, rotate, flip and drag.
- **Gallery** - loaded, previewable images in page order.
- **States** - placeholder while loading, message with the `alt` text on errors.
- **Server rendering** - images are visible before JavaScript loads.

<span id="image-preview"></span>
<span id="image-in-react"></span>
<span id="image-in-vue"></span>
<span id="preview-behavior"></span>

## Add a fullscreen preview

Register the component under `img` and replace the two image paths with your own.

Skip the install command if you already have `@ai-markdown/styles`. When adding it to an existing app, [match your React or Vue adapter version](troubleshooting.md#the-build-cannot-find-ai-markdownstyles).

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

| Action         | Mouse and touch                       | Keyboard                         |
| -------------- | ------------------------------------- | -------------------------------- |
| Open           | Click or tap a thumbnail              | Tab to the thumbnail, then Enter |
| Zoom           | Wheel, pinch, double-click or toolbar | Tab to a zoom button, then Enter |
| Rotate or flip | Toolbar buttons                       | Tab to a button, then Enter      |
| Move           | Drag                                  | -                                |
| Change image   | Buttons on the sides of the preview   | Left and right arrow keys        |
| Close          | Close button or backdrop              | Escape                           |

- Closing the preview returns focus to the thumbnail that opened it, even after switching images.
- Images inside a link or button, including elements with `role="link"` or `role="button"`, keep their original behavior and do not open the preview.

## Options

Create the component once with `createMarkdownImage`, outside render.

<span id="image-icons-and-galleries"></span>

### Image groups

By default, each Markdown component groups its loaded, previewable images into one gallery. [Sections](documents-and-references.md) with the same `documentId` inside one `AIMarkdownDocuments` share a gallery. Use `group` to change this:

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

Use the React example. Import `createMarkdownImage` from `@ai-markdown/react/components/image`.

<!-- /framework-tabs -->

| `group`    | Result                                                                        |
| ---------- | ----------------------------------------------------------------------------- |
| Not set    | One gallery per message                                                       |
| `false`    | Every image opens on its own                                                  |
| A selector | One gallery per closest matching parent. Images without one open on their own |

### Preview

Set `preview: false` to keep only the loading and error states, or pass an object:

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

Use the React example. Import `createMarkdownImage` from `@ai-markdown/react/components/image`.

<!-- /framework-tabs -->

| Option                                  | Default   | Description                                                      |
| --------------------------------------- | --------- | ---------------------------------------------------------------- |
| `scaleStep`                             | `0.5`     | Zoom step. `0.5` zooms in to 1.5 times the size, or out to 1/1.5 |
| `minScale`, `maxScale`                  | `1`, `50` | Smallest and largest zoom                                        |
| `movable`                               | `true`    | Allow dragging and pinching                                      |
| `wheel`                                 | `true`    | Zoom with the wheel or a trackpad pinch                          |
| `onOpenChange(open, { current, item })` | -         | The preview starts to open or close                              |
| `afterOpenChange(open)`                 | -         | Opening or closing finishes without interruption                 |
| `onChange(current, previous)`           | -         | Another image is shown                                           |
| `onTransform({ transform, action })`    | -         | The image is zoomed, rotated, flipped or moved                   |

For example, a user opens the preview from thumbnail A and switches to image B.

- If B leaves the gallery while A stays mounted, the preview calls `onOpenChange(false, info)` when it starts closing and `afterOpenChange(false)` when it finishes.
- If the component for A unmounts, React's `Activity` hides it or Vue's `KeepAlive` deactivates it, the preview disappears immediately without either callback.

### Icons

Replace an icon by name, or hide it with `null`:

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

Use the React example. Import `createMarkdownImage` from `@ai-markdown/react/components/image`.

<!-- /framework-tabs -->

- **Thumbnail** - `placeholder`, `error`, `preview`, `gallery`
- **Toolbar** - `close`, `prev`, `next`, `flipX`, `flipY`, `rotateLeft`, `rotateRight`, `zoomIn`, `zoomOut`

React accepts a component or an element, Vue a component or a VNode. Icons are decorative and must not contain buttons. For the text, see [Localization](interface-text.md).

## Loading and error states

| State                          | Display                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| The address is still streaming | The source text, or "Generating…" with [syntax repair](incomplete-markdown.md#images) |
| Loading                        | A placeholder                                                                         |
| Failed                         | An error message with the `alt` text                                                  |
| Ready                          | The image, which opens the preview                                                    |

### Blocked images

An image without an address, for example one removed by an [image host limit](url-sanitization.md#restrict-image-hosts), is not requested, but `MarkdownImage` keeps showing "Loading image…". Show its `alt` text instead:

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

Use the React example.

<!-- /framework-tabs -->

Register `AppImage` under `img` in place of `MarkdownImage`.

## Styles

| Selector                                | Element                                                              |
| --------------------------------------- | -------------------------------------------------------------------- |
| `.aimd-image`                           | Image and its states. `data-status` is `loading`, `ready` or `error` |
| `.aimd-image-cover`, `.aimd-image-icon` | Layer and icon shown on hover                                        |
| `.aimd-image-feedback`                  | Loading or error message                                             |
| `.aimd-image-generating`                | "Generating…" indicator, styled by `markdown.css`                    |
| `.aimd-image-preview-*`                 | Fullscreen preview                                                   |

- Without `components/image.css`, style `.aimd-image-preview-*` yourself. Otherwise the preview does not fill the screen.
- The animation takes 0.3 seconds and is off with reduced motion.
- The preview shows the address chosen by the browser, so responsive images work. A separate high-resolution address is not supported.

<span id="fix-common-problems"></span>

## FAQ

### An image does not open

It has not loaded, it is inside a link or button, or `preview` is `false`.

### The preview is not fullscreen

Import `@ai-markdown/styles/components/image.css`.

### An image is missing from the gallery

Only loaded images of the same message or group are included.

### An image keeps loading

Its address was blocked. See [Blocked images](#blocked-images).

### An error message appears instead of the image

Open the address on its own, and check whether the [URL rules](url-sanitization.md) allow it.

### Build a custom preview

Use the preview logic in the [component toolkit](component-toolkit.md#an-image-preview).
