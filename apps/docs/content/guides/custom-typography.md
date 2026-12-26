# Styling

Load the default stylesheet, then change its CSS variables. Replace the typography component only to change the HTML structure.

- **CSS variables** - fonts, sizes, spacing and colors come from one set of [design tokens](design-tokens.md).
- **Variants** - several styles can exist on one page.
- **Isolated** - the default styles apply only inside the Markdown component.
- **Mantine** - fonts and colors come from the Mantine theme instead.

<span id="choose-where-to-make-the-change"></span>

## Import the default styles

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

If your app already has a `MantineProvider`, reuse it. Set fonts and colors in the [Mantine theme](../../../../packages/styles/README.md#mantine-css). For code highlighting, keep the setup from [Quick start](quick-start.md?framework=mantine#render-markdown).

<!-- /framework-tabs -->

- `fontSize` sets the body size. Headings and spacing scale with it. A number means pixels. Use `px` or `rem` in a string, not `em`.
- React and Vue default to `colorScheme="light"` even on a dark system theme. Mantine follows its provider. See [Dark mode](#dark-mode).

If styles are missing, see [`@ai-markdown/styles`](../../../../packages/styles/README.md#missing-styles).

## Sizes, spacing and colors

Set variables on `data-aimd-variant` for sizes, spacing and fonts, and on `data-aimd-color-scheme` for colors:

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

These selectors also match optional components. Each component declares its own variables, so values on `:root` or a parent element have no effect. See [Design tokens](design-tokens.md#spacing-scale) for differences in spacing.

## Body font

The content uses the font of the element around it. Set `font-family` on your container:

```css
.answer {
  font-family: Inter, system-ui, sans-serif;
}
```

- Headings and code have their own variables, `--aimd-font-family-headings` and `--aimd-font-family-monospace`.
- With Mantine, set `fontFamily` in the theme.

<span id="multiple-variants-via-attributes"></span>
<span id="multiple-variants-via-class-names"></span>

## Style variants

Give each place its own `variant` name:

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

- Any name works. A new variant starts from the library's values, not from your changes to `default`.
- For rules on the root element, such as `max-width`, add the class `aimd-typography-root`. Code blocks and tables carry the same attribute.

## Dark mode

`colorScheme="dark"` changes the colors of the content, but adds no background to the page. Set a dark background on your container:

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

Text and background follow the color scheme of `MantineProvider`. No extra CSS is needed.

<!-- /framework-tabs -->

```css
.answer[data-theme='dark'] {
  background: #0d1117;
}
```

To give one variant its own dark colors, combine both attributes:

```css
[data-aimd-variant='report'][data-aimd-color-scheme='dark'] {
  --aimd-color-text: #e8e3d9;
  --aimd-color-anchor: #ffb86c;
}
```

Keep the name `dark` so highlighters and diagrams receive the dark color scheme. For highlight.js, switch the stylesheet separately. See [Light and dark themes](code-blocks.md#light-and-dark-themes).

<span id="wrapping-inside-a-chat-bubble"></span>

## Chat bubbles

Inherited rules such as `white-space: pre-wrap` are reset, and long URLs wrap. To keep a wide table from stretching the bubble, let its column shrink:

```css
.message-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
}
```

- In a flex row, set `min-width: 0` on the bubble.
- For Korean text that breaks only between words, add `.aimd-typography-root { word-break: keep-all; }` after the stylesheet.

<span id="the-typography-contract"></span>
<span id="reusing-the-default-stylesheet-with-a-custom-wrapper"></span>
<span id="mantine-extending-vs-replacing"></span>

## Custom typography component

`Typography` replaces the typography component, which renders the root element around the content. This one is an `<article>` with an accessible name and the default look:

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

<span id="footguns"></span>
<span id="recipes"></span>
<span id="forgetting-to-spread-style"></span>
<span id="changing-the-rendered-root-element-on-every-render"></span>
<span id="dont-spread-props-blindly-onto-the-root-if-you-also-override-children"></span>
<span id="theme-aware-wrapper-using-a-design-system"></span>
<span id="inject-a-context-provider-above-markdown-content"></span>
<span id="add-aria-landmarks-for-screen-readers"></span>

### Component requirements

- Render all `children` unchanged. They include the cursor and a hidden marker.
- Apply the style with the font size. In React, spread `style`. Vue adds it to a single root element. With several roots or `inheritAttrs: false`, bind `$attrs` yourself.
- Keep the class `aimd-typography-root` and both `data-aimd-*` attributes to use the default stylesheet.
- Define the component once, outside render. Otherwise the content is created again on every update.
- `fontSize`, `variant` and `colorScheme` are not HTML attributes. Do not spread them onto the element.

The component can read a theme, or provide a value to the content through a context (React) or `provide` (Vue). For message data, use [`metadata`](metadata-context.md).

### Use with split rendering

- **React** - attach `ref` to the element around the content. It determines the order of the [sections](documents-and-references.md). Merge it with your own ref if you need one. Development builds warn when it is missing.
- **Vue** - the element is found automatically.
- With a portal or `<Teleport>`, set `documentIndex` on every section.

<span id="children-dom-structure-and-cursor-placement"></span>
<span id="add-a-display-contents-wrapper-for-grid-layout"></span>

### Use with the streaming cursor

Keep the content and the [cursor](streaming-cursor.md) in one normal element. A fragment or `display: contents` breaks the position of the cursor.

<span id="the-extrastyles-slot"></span>

## Extra styles component

`ExtraStyles` adds an element between the root element and the content, for example for a CSS scope:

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

Mantine uses `ExtraStyles` for `MantineAIMDefaultExtraStyles`, which holds its element rules. Wrap that component in your own to keep them.

<!-- /framework-tabs -->

It receives only `children`.
