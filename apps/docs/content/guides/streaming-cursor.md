# Streaming cursor

`AIMarkdownStreamingCursor` shows an indicator after the last character while content is streaming. It is off by default.

- **Automatic positioning** - follows the last visible text, including headings, lists and table cells.
- **Never part of the content** - drawn over the page, so selecting and copying text leaves it out.
- **Streaming only** - removed when `streaming` becomes `false`.
- **Stall state** - the dot becomes a ring after five seconds without new content.

<span id="enable-the-cursor"></span>
<span id="react"></span>
<span id="vue"></span>
<span id="accessibility"></span>
<span id="expecting-a-waiting-indicator-before-the-first-token"></span>

## Usage

Pass the component to `streamingCursor`:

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

The cursor is hidden from assistive technology. Set `aria-busy` on the message container, as above, to announce that content is still changing.

<span id="choose-the-default-animation-styles"></span>
<span id="the-default-indicator"></span>
<span id="check-reduced-motion"></span>

## Default animation

The animation is part of the default stylesheets:

| Stylesheet                              | Contents                                    |
| --------------------------------------- | ------------------------------------------- |
| `@ai-markdown/styles/markdown.css`      | Default typography and the cursor animation |
| `@ai-markdown/styles/cursor.css`        | The cursor animation only                   |
| `@ai-markdown/react-mantine/styles.css` | Mantine styles and the cursor animation     |

Without one of them, the dot and the ring appear but do not move. With reduced motion enabled in the system, blinking and spinning stop.

<span id="custom-indicators"></span>
<span id="wrapping-the-indicator-in-extra-text-flow-elements"></span>

## Custom indicator

Pass your own component to `indicator`:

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

The indicator receives three props:

| Prop             | Type     | Description                                         |
| ---------------- | -------- | --------------------------------------------------- |
| `height`         | `number` | Height of the last character in pixels              |
| `width`          | `number` | Width of the last character in pixels               |
| `lastMutationAt` | `number` | `performance.now()` time of the last content change |

- The indicator starts at the top of the character. Center a smaller one yourself, for example with `marginTop: (height - size) / 2`.
- Keep it about as large as a character. No space is reserved for it, so a larger one covers other text.
- Respect `prefers-reduced-motion` if it moves.

<span id="where-the-cursor-stops"></span>
<span id="when-the-cursor-hides"></span>
<span id="hide-conditions"></span>

## Cursor position

The cursor stays hidden when the content ends in something other than text:

- No content yet
- Code, formulas and diagrams
- Images and image placeholders
- Horizontal rules and line breaks
- [Table](tables.md) and [code block](code-blocks.md) components. A plain Markdown table keeps the cursor in its cells.

It does not move back to an earlier paragraph. Before the first character arrives, show your own waiting indicator, as in the [chat example](chat.md).

<span id="definition-aware-anchoring-221"></span>

### Footnotes

While a footnote such as `[^1]: text` is streaming, the cursor follows it into the footnote list. In [split rendering](documents-and-references.md), it hides if another section shows that list.

<span id="cursor-entry-for-your-own-elements-370"></span>
<span id="control-cursor-entry-370"></span>

### Custom elements

The cursor enters common text elements only. Set `data-aimd-cursor` on the root element of a custom component to change that:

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

| Value   | Effect                                                 |
| ------- | ------------------------------------------------------ |
| `allow` | The cursor may enter this element                      |
| `deny`  | The cursor hides when the content ends in this element |

- The value covers that element only. Its children are checked separately.
- Raw HTML in the content cannot set it, because the default sanitizer removes `data-*` attributes.
- `CURSOR_ENTRY_ATTRIBUTE` and the `CursorEntry` type are exported from `@ai-markdown/react` and `@ai-markdown/vue`.

<span id="check-your-layout"></span>
<span id="layout-checks"></span>
<span id="known-boundaries"></span>
<span id="behavior-details"></span>
<span id="integrating-a-custom-typography-wrapper"></span>

## Limitations

- A [custom typography component](custom-typography.md#use-with-the-streaming-cursor) must keep the content and the cursor in one real element. A fragment or `display: contents` breaks the position.
- A style change that moves text without resizing the content is noticed on the next update.
- Scaled ancestors are supported. Rotated, skewed and vertical text is not.
- With server rendering, the indicator appears after the first measurement in the browser.

<span id="footguns"></span>
<span id="common-mistakes"></span>
<span id="how-it-works"></span>

## FAQ

<span id="why-not-append-a-cursor-character"></span>
<span id="going-back-to-content---because-its-inline-in-code-blocks"></span>

### Append a cursor character

Do not pass `content + '▍'`. The character ends up in formulas, diagrams and code, and every update parses the whole message again.

<span id="inline-slot-components"></span>

### The cursor restarts on every update

The component passed to `streamingCursor` is created during render. Define it once at module level.

### The cursor stays after the response ended

`streaming` is still `true`. Set it to `false` on completion, errors and stop. With [smooth output](smooth-streaming.md), the cursor stays until the last text is visible.
