# Images

Show loading and error states, and let readers open an image in a fullscreen preview with zoom and rotation. Without any setup, images are plain HTML.

<span id="image-preview"></span>
<span id="image-in-react"></span>
<span id="image-in-vue"></span>
<span id="preview-behavior"></span>

## Add a fullscreen preview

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

Install `@ai-markdown/styles` at the same version as your framework package, and point the two addresses at images that your application serves. Open the first image, then press the right arrow key to reach the second.

The preview takes over the page until the reader closes it with Escape or the Close button. The toolbar zooms, rotates and flips. The wheel, a pinch and a double click also zoom, and dragging moves the image. The arrow keys change the image.

## While images are arriving

| State                                       | What the reader sees                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| The address is still being generated        | A "Generating…" indicator, if [tail repair](content-preprocessors.md#streaming-images) is on |
| The answer ended without a complete address | An error message                                                                             |
| The image is loading                        | A placeholder                                                                                |
| The image failed to load                    | An error message with the `alt` text                                                         |
| The image is ready                          | The image, which opens the preview                                                           |

Images rendered on the server are visible before JavaScript loads. The preview becomes available after hydration.

<span id="image-icons-and-galleries"></span>

## Group images into a gallery

All loaded images of one answer form a gallery, in page order. So do the images of [several sections](documents-and-references.md) that share a `documentId`. Different answers stay separate. An image inside a link or a button keeps that behavior and does not open the preview.

Change the grouping with the `group` option:

| `group`                                    | Result                                                                                 |
| ------------------------------------------ | -------------------------------------------------------------------------------------- |
| Not set                                    | One gallery for each answer                                                            |
| `false`                                    | Every image opens on its own                                                           |
| A selector, such as `'[data-photo-album]'` | One gallery for each closest parent that matches. Images without one open on their own |

## Options

Create the component once with the options you want, and register it under `img`:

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

Import `createMarkdownImage` from `@ai-markdown/react/components/image` as in React. The preview is the same.

<!-- /framework-tabs -->

`preview: false` keeps the loading and error states and removes the preview. An object adjusts it:

| `preview` option                        | Default   | Effect                                                            |
| --------------------------------------- | --------- | ----------------------------------------------------------------- |
| `scaleStep`                             | `0.5`     | One zoom step multiplies or divides the size by 1 plus this value |
| `minScale`, `maxScale`                  | `1`, `50` | Smallest and largest zoom                                         |
| `movable`                               | `true`    | Allow dragging and pinching                                       |
| `wheel`                                 | `true`    | Zoom with the wheel or a trackpad pinch                           |
| `onOpenChange(open, { current, item })` | None      | Runs when the preview starts to open or close                     |
| `afterOpenChange(open)`                 | None      | Runs when opening or closing has finished                         |
| `onChange(current, previous)`           | None      | Runs when the reader moves to another image                       |
| `onTransform({ transform, action })`    | None      | Runs on every zoom, rotation, flip and move                       |

If the image or its page is removed while the preview is open, the preview disappears without calling `onOpenChange` or `afterOpenChange`.

`icons` replaces an icon by name, and `null` hides it. The thumbnail uses `placeholder`, `error`, `preview` and `gallery`. The toolbar uses `close`, `prev`, `next`, `flipX`, `flipY`, `rotateLeft`, `rotateRight`, `zoomIn` and `zoomOut`. React accepts a component or an element, and Vue a component or a VNode. Icons are decoration, so don't put buttons in them.

To change the text, pass [`labels`](interface-text.md).

## Styles

`components/image.css` styles the preview. If you write your own CSS instead, style `.aimd-image-preview-*`, or the preview will not fill the screen. The image itself uses these classes:

| Selector                                | Element                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `.aimd-image`                           | The image with its states. `data-status` is `loading`, `ready` or `error` |
| `.aimd-image-cover`, `.aimd-image-icon` | The layer and icon shown when the reader points at the image              |
| `.aimd-image-feedback`                  | The loading or error message                                              |
| `.aimd-image-generating`                | The "Generating…" indicator. Its styles are part of `markdown.css`        |

The preview animates for 0.3 seconds, and not at all for readers who prefer reduced motion. It shows the address that the browser selected, so responsive images keep working. It has no separate high-resolution address.

## Fix common problems

| What you see                          | What to check                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| The image does not open               | It has loaded, it is not inside a link or button, and `preview` is not `false`     |
| The preview is not fullscreen         | `@ai-markdown/styles/components/image.css` is imported                             |
| An image is missing from the gallery  | It has loaded, and it belongs to the same answer or group                          |
| An error message instead of the image | The address works on its own, and your [URL policy](url-sanitization.md) allows it |

To build your own preview on the same logic, see the [component toolkit](component-toolkit.md#an-image-preview).
