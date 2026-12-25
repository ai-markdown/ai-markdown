# Themes and styles

Start with the default stylesheet, then change its variables. Replace the element around the answer only when you need other markup.

<span id="choose-where-to-make-the-change"></span>

## Load the default look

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

The Mantine component takes fonts and colors from your Mantine theme and follows its color scheme. The variables on this page do not apply to its text. See [styles with Mantine](../../../../packages/styles/README.md#mantine-css) for what to change where.

<!-- /framework-tabs -->

- `fontSize` sets the body size and scales headings and spacing with it. A number means pixels. Use `px` or `rem`, not `em`, because an `em` value is calculated again inside every element.
- `colorScheme` is `light` unless you pass `dark`. React and Vue do not follow the system on their own.

Missing styles are covered in [Styles](../../../../packages/styles/README.md#missing-styles). Colors and buttons for code, tables and images come with the [optional components](optional-components.md).

## Change sizes, spacing and colors

Set the variables on the attributes that the renderer writes: `data-aimd-variant` for sizes, spacing and fonts, and `data-aimd-color-scheme` for colors.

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

The new values also reach code blocks, tables and images inside the answer. Values on `:root` or on a parent element have no effect, because every answer declares its own. [Design tokens](design-tokens.md) lists all variables.

<span id="multiple-variants-via-attributes"></span>
<span id="multiple-variants-via-class-names"></span>

## Use different styles in different places

Give each place its own `variant` name. For example, a compact chat message and a wide report can show the same answer:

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

Any name works. It starts from the default values, not from your changes to `default`. The width rule names the class of the wrapper, because code blocks and tables inside the answer carry the same attribute.

<span id="wrapping-inside-a-chat-bubble"></span>

## Inside a chat bubble

Chat bubbles often set line-break rules for plain text, such as `white-space: pre-wrap`. The default wrapper resets them, so the answer does not inherit extra blank lines or broken words. Long addresses wrap.

A wide table can still push a flexible bubble wider. Let the column shrink:

```css
.message-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
}
```

In a flex row, use `min-width: 0` on the bubble. For Korean text that should break only between words, add `.aimd-typography-root { word-break: keep-all; }` after the stylesheet.

<span id="the-typography-contract"></span>
<span id="reusing-the-default-stylesheet-with-a-custom-wrapper"></span>
<span id="mantine-extending-vs-replacing"></span>

## Replace the wrapper

The answer sits in one wrapper element. Replace it through `Typography` to use another element, add attributes, or provide context to everything inside. This wrapper is an `<article>` with a name for screen readers, and keeps the default look:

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

<span id="footguns"></span>
<span id="recipes"></span>
<span id="forgetting-to-spread-style"></span>
<span id="changing-the-rendered-root-element-on-every-render"></span>
<span id="dont-spread-props-blindly-onto-the-root-if-you-also-override-children"></span>
<span id="theme-aware-wrapper-using-a-design-system"></span>
<span id="inject-a-context-provider-above-markdown-content"></span>
<span id="add-aria-landmarks-for-screen-readers"></span>

### Rules for a wrapper

- **Render all children unchanged.** They can include a hidden marker and the cursor besides the text.
- **Pass on the style.** It carries the font size that headings and spacing use. In React, spread `style`. Vue adds it to a single root element by itself; with several roots or `inheritAttrs: false`, bind `$attrs` to the element around the slot.
- **Keep the class and both attributes** if you use the default stylesheet. Without the class, none of its element rules apply, including the line-break rules for chat bubbles.
- **Define the component once**, outside render. A new component each time creates the whole answer anew, and state inside it is lost.
- **Do not put all props on the element.** `fontSize`, `variant` and `colorScheme` are not HTML attributes.

The wrapper is an ordinary component. It can read the theme of your design system or provide a context. For data about the message, use [`metadata`](metadata-context.md).

### Wrappers in split answers

[Sections of one answer](documents-and-references.md) are ordered by their position on the page. React finds that position through the `ref` your wrapper receives. Attach it to the element around the content, and keep that element mounted. If your component needs a ref as well, merge the two. React prints a warning in development when a section has no element. Vue finds the element itself.

If the wrapper moves the content elsewhere, with a portal or `<Teleport>`, set `documentIndex` on every section.

<span id="children-dom-structure-and-cursor-placement"></span>
<span id="add-a-display-contents-wrapper-for-grid-layout"></span>

### Wrappers and the cursor

The [streaming cursor](streaming-cursor.md) is placed relative to the element that directly contains the blocks. Keep the blocks and the cursor together in one normal element. An element with `display: contents` has no box of its own, so the cursor cannot be placed in it.

<span id="the-extrastyles-slot"></span>

## Add an element inside the wrapper

`ExtraStyles` adds a second element between the wrapper and the content. Use it for a CSS scope that should stay when the wrapper changes:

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

The Mantine component uses this place for `MantineAIMDefaultExtraStyles`, which holds its element rules. If you pass your own, wrap that component to keep them.

<!-- /framework-tabs -->

It receives only the content. Variables reach it through CSS inheritance.
