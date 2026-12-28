# Optional components

Tables, images and code blocks render as plain HTML by default. Register optional components to add buttons, previews, highlighting and diagrams.

- **Included in the framework package** - no additional provider is needed.
- **One import path per component** - only the components in use reach the bundle.
- **Mantine** - code highlighting and diagrams are already set up.

<span id="choose-by-effect"></span>

## Component list

| Feature                                                        | Element   | Import path                   | Also install              |
| -------------------------------------------------------------- | --------- | ----------------------------- | ------------------------- |
| [Table copy and CSV download](tables.md)                       | `table`   | `components/table`            | -                         |
| [Image preview](images.md)                                     | `img`     | `components/image`            | -                         |
| [Code copy, collapse and highlighting](code-blocks.md)         | `pre`     | `components/code/plain`       | A highlighter, for colors |
| [Mermaid diagrams](diagrams.md)                                | `pre`     | `components/code`             | `mermaid`                 |
| [Diagrams with another engine](diagrams.md#use-another-engine) | `pre`     | `components/code/independent` | The engine                |
| [All of them](#register-all-components)                        | All three | `components`                  | `mermaid`                 |

Add the package name in front, such as `@ai-markdown/react/components/table` or `@ai-markdown/vue/components/table`. Mantine projects import the table and image from `@ai-markdown/react`, and need `@ai-markdown/styles` for their stylesheets.

## Register all components

Omit `@ai-markdown/styles` if already installed. If your adapter is on an older release, [install the matching version of the styles package](troubleshooting.md#the-build-cannot-find-ai-markdownstyles) separately.

<!-- framework-tabs -->

**React**

<span id="react"></span>

```bash
pnpm add @ai-markdown/styles mermaid@^12.4.1
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/react/components';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

**Vue**

<span id="vue"></span>

```bash
pnpm add @ai-markdown/styles mermaid@^12.4.1
```

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/vue/components';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';

defineProps<{ content: string; streaming: boolean }>();
const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :custom-components="components" />
</template>
```

**React + Mantine**

Keep the stylesheets from [Render Markdown](quick-start.md?framework=mantine#render-markdown) and place `Answer` inside `MantineProvider` and `CodeHighlightAdapterProvider`.

```bash
pnpm add @ai-markdown/styles
```

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/image.css';
import '@ai-markdown/styles/components/table.css';

const components = { img: MarkdownImage, table: MarkdownTable };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <MantineAIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

Mantine keeps its own `pre`, so code and diagrams need no entry here.

<!-- /framework-tabs -->

Create the map once, outside render. In Vue, create components with options in a separate module, because `<script setup>` runs for every instance.

<span id="mantine-and-styling"></span>

## Import the styles

The components do not import CSS. `@ai-markdown/styles/components.css` covers all of them. Each component also has its own stylesheet:

| Stylesheet                                   | Contents                                 |
| -------------------------------------------- | ---------------------------------------- |
| `@ai-markdown/styles/components/table.css`   | Table and its buttons                    |
| `@ai-markdown/styles/components/image.css`   | Image states and fullscreen preview      |
| `@ai-markdown/styles/components/code.css`    | Code block, toolbar and diagrams         |
| `@ai-markdown/styles/components/diagram.css` | Diagrams only, for a custom diagram view |

To change panel colors in light mode, override these variables:

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-border: #d0d7de;
  --aimd-color-surface: #f6f8fa;
  --aimd-color-surface-text: #1f2328;
}
```

Sizes and spacing follow the [design tokens](design-tokens.md).

<span id="imports-without-mermaid"></span>

## Import without Mermaid

The import path decides whether the build needs the `mermaid` package. `mermaidEngine: false` stops the drawing, but does not remove the dependency.

| Import path                                         | Needs `mermaid`                            |
| --------------------------------------------------- | ------------------------------------------ |
| `components`, `components/code`                     | Yes                                        |
| `components/code/plain`                             | No. `mermaid` fences appear as source code |
| `components/code/independent`, `components/diagram` | Only if the loader you pass imports it     |
| `components/image`, `components/table`              | No                                         |

For Mantine, see [Leave Mermaid out](diagrams.md?framework=mantine#leave-mermaid-out).

<span id="check-the-result"></span>
<span id="fix-common-problems"></span>

## FAQ

### No buttons or toolbar appear

Register the component under `table`, `img` or `pre`. Importing the stylesheet alone adds no controls.

### Buttons have no styling, or the preview is not fullscreen

Import the stylesheet of the component.

### The build cannot find `mermaid`

Install it, or use an [import path without Mermaid](#import-without-mermaid).

### Components lose their state on every update

Calling `createMarkdownTable()` on every update creates a new component and resets its state. Call the factory once at module level. A new map with the same component keeps its state.
