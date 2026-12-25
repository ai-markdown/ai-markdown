# Optional components

Tables, images and fenced code render as ordinary HTML. These components add interaction to them. Register only the ones you need. They need no extra provider.

<span id="choose-by-effect"></span>

## Component list

| What you want                                              | Element   | Import path                   | What else to install              |
| ---------------------------------------------------------- | --------- | ----------------------------- | --------------------------------- |
| [Copy a table or download it as CSV](tables.md)            | `table`   | `components/table`            | Nothing                           |
| [Preview images fullscreen](images.md)                     | `img`     | `components/image`            | Nothing                           |
| [Copy, collapse and highlight code](code-blocks.md)        | `pre`     | `components/code/plain`       | A highlighter, if you want colors |
| [Draw Mermaid diagrams](diagrams.md)                       | `pre`     | `components/code`             | `mermaid`                         |
| [Draw with another engine](diagrams.md#use-another-engine) | `pre`     | `components/code/independent` | The engine you choose             |
| [Everything together](#register-all-components)            | All three | `components`                  | `mermaid`                         |

The paths follow the name of your package, for example `@ai-markdown/react/components/table` or `@ai-markdown/vue/components/table`.

With `@ai-markdown/react-mantine`, highlighted code and diagrams are already set up. Add the table and the image from the React package.

Highlighting and diagrams are separate choices. The import path decides whether a diagram engine comes with the code block. Colors come from the highlighter that you pass.

<span id="react"></span>
<span id="vue"></span>

## Register all components

<!-- framework-tabs -->

**React**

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

Install `mermaid@^12.4.1` for this import path.

**Vue**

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

Install `mermaid@^12.4.1` for this import path.

**React + Mantine**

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

Create the map once, outside render. In Vue, create components with options in their own module, because `<script setup>` runs for every instance.

<span id="imports-without-mermaid"></span>

## Import without Mermaid

An option such as `mermaidEngine: false` stops diagrams from being drawn, but your bundler still has to find the `mermaid` package. To build without the package, choose the import path:

| Import path                                         | Needs `mermaid`                            |
| --------------------------------------------------- | ------------------------------------------ |
| `components`, `components/code`                     | Yes                                        |
| `components/code/plain`                             | No. `mermaid` fences appear as source code |
| `components/code/independent`, `components/diagram` | Only if your own loader imports it         |
| `components/image`, `components/table`              | No                                         |

For Mantine, see [leave Mermaid out](diagrams.md?framework=mantine#leave-mermaid-out).

<span id="mantine-and-styling"></span>

## Import the styles

The components never import CSS themselves. `@ai-markdown/styles/components.css` contains the look of all of them, and each one also has its own stylesheet:

| Stylesheet                                   | Styles                                              |
| -------------------------------------------- | --------------------------------------------------- |
| `@ai-markdown/styles/components/table.css`   | Table and its buttons                               |
| `@ai-markdown/styles/components/image.css`   | Image, loading and error states, fullscreen preview |
| `@ai-markdown/styles/components/code.css`    | Code block, toolbar and diagrams                    |
| `@ai-markdown/styles/components/diagram.css` | Diagrams alone, for your own diagram view           |

Change `--aimd-color-border`, `--aimd-color-surface` and `--aimd-color-surface-text` to recolor the panels. Sizes and spacing follow the [design tokens](design-tokens.md) of the answer. The [styles package](../../../../packages/styles/README.md) lists every stylesheet.

<span id="check-the-result"></span>
<span id="fix-common-problems"></span>

## Common problems

| What you see                                                 | What to check                                                                                  |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| No buttons or toolbar                                        | The component is registered under `table`, `img` or `pre`. A stylesheet alone adds no controls |
| Buttons without styling, or a preview that is not fullscreen | The component's stylesheet is imported                                                         |
| The build cannot find `mermaid`                              | Install it, or choose [another import path](#import-without-mermaid)                           |
| Code without colors                                          | A highlighter is set, it knows that language, and its theme is loaded                          |
| Components lose their state on every update                  | They are created once, outside render and `<script setup>`                                     |

To change the text of the buttons, see [interface text](interface-text.md). To build your own components on the same logic, see the [component toolkit](component-toolkit.md).
