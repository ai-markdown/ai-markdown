# @ai-markdown/styles

[Documentation](https://ai-markdown.github.io/docs/styles/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/styles/) · [CSS variables](https://ai-markdown.github.io/docs/guides/design-tokens/)

[![@ai-markdown/styles stable](https://img.shields.io/npm/v/@ai-markdown/styles?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles?activeTab=versions)
[![@ai-markdown/styles monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/styles?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

React and Vue share the same CSS for Markdown typography and optional components. Import the files you need by path. This package has no JavaScript or root entry.

<span id="who-installs-it"></span>

## Install

Both `@ai-markdown/react` and `@ai-markdown/vue` list the styles as an optional peer. Skip this package if you write all your own CSS.

```bash
pnpm add @ai-markdown/styles
```

In an existing app, [install the version of `@ai-markdown/styles`](https://ai-markdown.github.io/docs/guides/troubleshooting/#the-build-cannot-find-ai-markdownstyles) that matches `@ai-markdown/react` or `@ai-markdown/vue` exactly.

## Usage

Import the default typography once in your application. For formulas, load the KaTeX stylesheet first so that `--aimd-katex-font-size` takes effect.

```ts
import 'katex/dist/katex.min.css'; // only when you show math
import '@ai-markdown/styles/markdown.css';
```

| What you render         | What to import                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Standard Markdown       | `markdown.css` includes typography, CSS variables, the image placeholder and cursor animation                               |
| One optional component  | Register the component and add its CSS, for example [`components/table.css` for a table with CSV export](#component-styles) |
| All optional components | Add `components.css` once in place of the individual component files                                                        |
| [Mantine](#mantine)     | Start with `@ai-markdown/react-mantine/styles.css`. Add component CSS for tables, images or custom language previews        |

To change fonts, spacing or colors, [override the CSS variables](#override-variables) after the imports.

<span id="css-entries"></span>
<span id="what-each-entry-contains"></span>
<span id="choose-styles"></span>
<span id="choose-your-imports"></span>

## Import paths

### Typography

| Import path                                | Contents                                                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `@ai-markdown/styles/markdown.css`         | Default typography: all four files below                                                             |
| `@ai-markdown/styles/tokens.css`           | The CSS variables                                                                                    |
| `@ai-markdown/styles/typography.css`       | The element rules. They read the variables and declare none                                          |
| `@ai-markdown/styles/image-generating.css` | The placeholder of an image that is still being written                                              |
| `@ai-markdown/styles/cursor.css`           | The animation of the [streaming cursor](https://ai-markdown.github.io/docs/guides/streaming-cursor/) |

### Components

| Import path                                  | Contents                                            | Component entries of React and Vue                                        |
| -------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------- |
| `@ai-markdown/styles/components.css`         | All four files below                                | `components`                                                              |
| `@ai-markdown/styles/components/code.css`    | Code block, toolbar and the diagrams inside it      | `components/code`, `components/code/plain`, `components/code/independent` |
| `@ai-markdown/styles/components/table.css`   | Table and toolbar                                   | `components/table`                                                        |
| `@ai-markdown/styles/components/image.css`   | Image, loading and error states, fullscreen preview | `components/image`                                                        |
| `@ai-markdown/styles/components/diagram.css` | Diagram viewport and controls                       | `components/diagram`                                                      |

- Each component stylesheet works without `markdown.css`.
- `markdown.css` and `components.css` already contain their parts. Do not import those again.
- A stylesheet never registers a component, and a component never loads its stylesheet.

<span id="using-both-collections"></span>

### Typography and all components

```ts
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';
```

<span id="load-only-the-rules-you-use"></span>

### Selected files

The default typography without the cursor animation:

```ts
import '@ai-markdown/styles/image-generating.css';
import '@ai-markdown/styles/tokens.css';
import '@ai-markdown/styles/typography.css';
```

<span id="table-example"></span>
<span id="add-copy-and-csv-download-to-a-table"></span>
<span id="react"></span>
<span id="vue"></span>
<span id="check-the-result"></span>

## Component styles

Register the component, then import its stylesheet. This example adds copy and CSV download buttons to tables:

<!-- framework-tabs -->

**React**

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

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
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

<!-- /framework-tabs -->

See [optional components](https://ai-markdown.github.io/docs/guides/optional-components/) for the other components.

<span id="custom-typography"></span>
<span id="keep-your-own-typography-and-colors"></span>

## Customization

<span id="change-a-few-values"></span>

### Override variables

Keep `markdown.css` and set variables in your own stylesheet:

```css
[data-aimd-variant='default'] {
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.6);
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #c2255c;
}
```

Set them on the `data-aimd-*` attributes, not on `:root`. See [design tokens](https://ai-markdown.github.io/docs/guides/design-tokens/) for every variable and its default.

<span id="supply-all-the-values"></span>

### Replace all variables

Import `typography.css` without `tokens.css` and define the variables yourself. Missing spacing variables can reset margins to `0`. Each optional component stylesheet also imports `tokens.css`, so override those defaults on the matching attributes.

<span id="the-markup-the-rules-need"></span>

### Required markup

The default components render this element. A [custom typography component](https://ai-markdown.github.io/docs/guides/custom-typography/) that reuses the rules needs the same attributes:

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="width: 100%; font-size: 16px; --aimd-font-size-root: 16px"
>
  …
</div>
```

| Attribute                | Effect                                                                       |
| ------------------------ | ---------------------------------------------------------------------------- |
| `aimd-typography-root`   | Turns on the element rules                                                   |
| `data-aimd-variant`      | Selects sizes, spacing and fonts                                             |
| `data-aimd-color-scheme` | Selects colors                                                               |
| `font-size`              | Body text size. React and Vue set it from `fontSize` (default `0.9375rem`)   |
| `--aimd-font-size-root`  | Base for headings, spacing and code. Set it to the same value as `font-size` |

The optional components set both `data-aimd-*` attributes and `--aimd-font-size-root` on their own root elements.

<span id="add-only-the-cursor-animation"></span>

### Cursor animation only

For your own typography with the built-in cursor:

```ts
import '@ai-markdown/styles/cursor.css';
```

<span id="mantine-css"></span>
<span id="react-and-mantine"></span>

## Mantine

Load `@ai-markdown/react-mantine/styles.css` after Mantine's stylesheets for Markdown spacing, diagrams and the cursor animation.

```ts
import 'highlight.js/styles/github.css'; // only with the highlight.js adapter
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css'; // only when you show math
```

- Colors and fonts come from your Mantine theme. Sizes and spacing follow the `fontSize` prop.
- Import a highlight.js theme before the Mantine stylesheets.
- To use `MarkdownTable` or `MarkdownImage`, install `@ai-markdown/styles` and import `components/table.css` or `components/image.css`.
- [Custom language previews](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine#extend-a-code-language) use the React toolbar. Import `@ai-markdown/styles/components/code.css` for it.
- A custom `pre` component replaces the Mantine code block and needs its own stylesheet.

Override a heading size or paragraph spacing in a stylesheet loaded after the package:

```css
.aimd-mantine-extra-styles {
  --mantine-h1-font-size: 1.5rem;
}
.aimd-mantine-extra-styles p {
  margin-bottom: 0.5rem;
}
```

<span id="missing-styles"></span>
<span id="when-styles-are-missing"></span>

## FAQ

| Symptom                                    | Solution                                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Text looks like the rest of the page       | Import `markdown.css` and check that the root element has the class `aimd-typography-root`                   |
| A table has no buttons                     | Map `table` to `MarkdownTable`. In Vue, a `table` slot takes precedence                                      |
| Buttons have no toolbar layout             | Import the stylesheet of that component                                                                      |
| A variable override has no effect          | Set it on the element with the `data-aimd-*` attribute, and outside `@layer`                                 |
| A font size override has no effect         | Set the `fontSize` prop. It writes `--aimd-font-size-root` inline                                            |
| The cursor does not move                   | Import `cursor.css`, `markdown.css` or the Mantine stylesheet, and check the system's reduced-motion setting |
| Formulas are misaligned                    | Import `katex/dist/katex.min.css` and check that its fonts load                                              |
| Styles are missing after deployment        | The files use relative `@import`. Bundle them, or keep the directory layout                                  |
| TypeScript reports TS2882 for a CSS import | Include your bundler's CSS types, such as `vite/client`, or add `declare module '*.css';`                    |

<span id="for-adapter-authors"></span>

## Other frameworks

Render the [required markup](#required-markup) and import these stylesheets. All class names start with `aimd-`. See [Build a framework adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/).

## Versioning

Released together with engine, core, react, vue and react-mantine at the same version. First published with 3.8.0.

## License

MIT
