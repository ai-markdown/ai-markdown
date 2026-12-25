# @ai-markdown/styles

[Documentation](https://ai-markdown.github.io/docs/styles/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/styles stable](https://img.shields.io/npm/v/@ai-markdown/styles?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles?activeTab=versions)
[![@ai-markdown/styles monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/styles?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

Framework-independent stylesheets for ai-markdown: the default typography and the look of the built-in rich components. The package contains only CSS. It has no JavaScript, no type declarations and no root entry, so always import one of the paths below.

For React and Vue, `@ai-markdown/styles/markdown.css` gives you the default typography. Tables with export buttons, highlighted code and image previews are components: register them first, then import their stylesheet. React + Mantine ships its own stylesheet; go to [React and Mantine](#mantine-css).

<span id="choose-styles"></span>

## Choose your imports

| What you want                                  | Before the import                                                                                | Stylesheet                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Default typography in React or Vue             | Keep the default typography shell                                                                | `@ai-markdown/styles/markdown.css`                                     |
| Your own typography, with an animated cursor   | Pass a cursor component to `streamingCursor`                                                     | `@ai-markdown/styles/cursor.css`                                       |
| Tables with copy and download buttons          | Map `table` to `MarkdownTable`                                                                   | `@ai-markdown/styles/components/table.css`                             |
| The default look of several rich components    | Register the components you use                                                                  | `@ai-markdown/styles/components.css`                                   |
| The default element rules with your own values | Give the shell the [required markup](#custom-typography) and define the variables                | `@ai-markdown/styles/typography.css`                                   |
| React + Mantine                                | Set up the [providers](https://ai-markdown.github.io/docs/guides/quick-start/?framework=mantine) | `@ai-markdown/react-mantine/styles.css`, after the Mantine stylesheets |
| Math that is laid out correctly                | Install `katex`                                                                                  | `katex/dist/katex.min.css`, from KaTeX                                 |

A plain Markdown table needs only `markdown.css`. Importing a stylesheet never registers a component, and importing a component never loads its stylesheet.

### Who installs it

An application that imports one of these stylesheets installs the package next to its framework package. No adapter installs it for you: React and Vue declare it as an optional peer dependency of exactly their own version, so keep both at the same version. You do not need it if you write all the styles yourself or use only the Mantine stylesheet.

```bash
npm install @ai-markdown/styles
```

In an existing project, check the installed versions. If they differ, install the version of your adapter, for example with `pnpm add @ai-markdown/styles@<version>`.

```bash
pnpm list @ai-markdown/react @ai-markdown/vue @ai-markdown/styles
```

For a new project, start with the [React](https://ai-markdown.github.io/docs/guides/quick-start/?framework=react) or [Vue](https://ai-markdown.github.io/docs/guides/quick-start/?framework=vue) quick start.

<span id="css-entries"></span>

## What each entry contains

There are ten public entries: two collections, and the stylesheets they are made of. When you import a collection, do not import its parts again.

### Typography

```text
markdown.css
├── image-generating.css    placeholder for an image still being generated
├── tokens.css              sizes, spacing, fonts and colors
├── typography.css          headings, lists, tables, code and other elements
└── cursor.css              cursor animation
```

| Import path                                | Contents                                                                                        | Import it on its own when                                |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `@ai-markdown/styles/markdown.css`         | The default typography: the four files above                                                    | You want the default look                                |
| `@ai-markdown/styles/tokens.css`           | The CSS variables, declared on elements with `data-aimd-variant` and `data-aimd-color-scheme`   | You write the element rules and want to reuse the values |
| `@ai-markdown/styles/typography.css`       | The element rules inside `.aimd-typography-root`. They read the variables and declare none      | You supply the variables                                 |
| `@ai-markdown/styles/image-generating.css` | The `.aimd-image-generating` placeholder shown while an image is still being written            | Your own typography should keep the styled placeholder   |
| `@ai-markdown/styles/cursor.css`           | Blinking, spinning and transitions for the React and Vue cursor, and their reduced-motion rules | Your own typography uses the built-in cursor             |

### Components

```text
components.css
├── components/code.css     also imports the diagram styles
├── components/table.css
├── components/diagram.css
└── components/image.css    also imports the generating placeholder
```

| Import path                                  | Contents                                                                        | Component entries, under `@ai-markdown/react` or `@ai-markdown/vue`       |
| -------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `@ai-markdown/styles/components.css`         | All rich components: the four files below                                       | `components`                                                              |
| `@ai-markdown/styles/components/code.css`    | Code block, its toolbar, and the diagrams that render inside it                 | `components/code`, `components/code/plain`, `components/code/independent` |
| `@ai-markdown/styles/components/table.css`   | Table and its toolbar                                                           | `components/table`                                                        |
| `@ai-markdown/styles/components/image.css`   | Image, its loading and error states, the fullscreen preview and the placeholder | `components/image`                                                        |
| `@ai-markdown/styles/components/diagram.css` | Diagram viewport and controls                                                   | `components/diagram`                                                      |

Every component stylesheet works without `markdown.css`: it imports `tokens.css` and the shared rules it needs by relative path. `code.css` contains the look of diagrams only. Whether Mermaid is loaded depends on the [JavaScript entry and its options](https://ai-markdown.github.io/docs/guides/optional-components/#import-without-mermaid).

### Using both collections

Import both when you want the default typography and the default look of several components. For one component, `markdown.css` plus that component's stylesheet is enough.

```ts
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components.css';
```

### Load only the rules you use

For the default typography and the pending image placeholder without the cursor animation, replace `markdown.css` with these imports.

```ts
import '@ai-markdown/styles/image-generating.css';
import '@ai-markdown/styles/tokens.css';
import '@ai-markdown/styles/typography.css';
```

For a standalone diagram viewport, this one import is enough.

```ts
import '@ai-markdown/styles/components/diagram.css';
```

For a diagram inside a code block, use `import '@ai-markdown/styles/components/code.css';` instead. The code block stylesheet includes the diagram rules.

<span id="table-example"></span>
<span id="usage"></span>

## Add copy and CSV download to a table

This example uses the table entry alone, so it needs no Mermaid package. Define the component map once, outside rendering.

### React

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '**Rain today**\n\n| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function RouteTable() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

### Vue

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '**Rain today**\n\n| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

### Check the result

Both show **Copy table** and **Download CSV** above the table. The download, `table.csv`, contains:

```text
Route,Minutes
A,15
B,24
```

Each part of the setup has a visible effect. If yours stops at an earlier row, the next one is what is missing:

| Setup                               | Result                                                   |
| ----------------------------------- | -------------------------------------------------------- |
| `markdown.css`                      | A styled table without buttons                           |
| + `table` mapped to `MarkdownTable` | Working buttons with the browser's default look          |
| + `components/table.css`            | A bordered panel with a toolbar and horizontal scrolling |

For the other components, their options and translated labels, see [code blocks, diagrams, images and tables](https://ai-markdown.github.io/docs/guides/optional-components/).

<span id="custom-typography"></span>

## Keep your own typography and colors

### Change a few values

Keep `markdown.css` and override variables in your own stylesheet:

```css
[data-aimd-variant='default'] {
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.6);
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #c2255c;
}
```

With `## Rain plan`, a list and a link in the content, the heading becomes smaller, the gap below the list tighter and the link pink. [CSS design tokens](https://ai-markdown.github.io/docs/guides/design-tokens/) lists every variable and its default.

### Supply all the values

Import `typography.css` without `tokens.css` to reuse the element rules with a complete set of your own values. A variable you leave out has no fallback from this package: margins that use it become `0`, and sizes and weights are inherited. To replace only part of the set, import `tokens.css` as well and override that part.

### The markup the rules need

The default shells in React and Vue emit this markup. A custom shell that reuses the rules emits it too:

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="--aimd-font-size-root: 16px"
>
  …
</div>
```

- `aimd-typography-root` turns on the element rules.
- `data-aimd-variant` selects sizes, spacing and fonts.
- `data-aimd-color-scheme` selects colors.
- `--aimd-font-size-root` is the size that the others are calculated from. React and Vue set it inline from `fontSize`; without it the anchor is `0.9375rem`.

Each rich component carries the same attributes and inline size on its own root, so it keeps its theme inside any shell. [Custom typography](https://ai-markdown.github.io/docs/guides/custom-typography/) explains how a shell passes on `ref`, `style` and children.

### Add only the cursor animation

```ts
import '@ai-markdown/styles/cursor.css';
```

The cursor is off by default in React and Vue. After you [enable it](https://ai-markdown.github.io/docs/guides/streaming-cursor/), it is visible without this file but does not move. `markdown.css` and the Mantine stylesheet already include the animation.

<span id="mantine-css"></span>

## React and Mantine

Mantine supplies the typography, and `@ai-markdown/react-mantine/styles.css` adds the integration's own rules, the cursor animation and the generating-image placeholder. The basic setup does not need `@ai-markdown/styles`:

```ts
import 'highlight.js/styles/github.css'; // only with the highlight.js adapter
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';
import 'katex/dist/katex.min.css'; // only when you show math
```

With highlight.js, import a theme before the Mantine stylesheets. This colors the tokens while leaving the block background and spacing to Mantine.

Mantine typography does not read `tokens.css`. Change colors and fonts in your Mantine theme. Sizes and spacing inside the answer scale with the `fontSize` prop, and theme values for them have no effect there. To change a heading size, override its variable, such as `--mantine-h1-font-size`, on `.aimd-mantine-extra-styles` in a stylesheet loaded after the package's. Paragraph and list spacing does not use Mantine variables: set `margin-bottom` on the elements, for example `.aimd-mantine-extra-styles p`.

The shared rich components still use this package. To add the table from the example above, pass the same `customComponents` to `MantineAIMarkdown`, install `@ai-markdown/styles`, and import `@ai-markdown/styles/components/table.css`.

If you map `pre` to your own component, it replaces Mantine's code block together with its highlighting and diagrams, and needs its own stylesheet. The shared `MarkdownCodeBlock` from `@ai-markdown/react`, for example, uses `components/code.css`. Remove the `pre` entry to get Mantine's block back. Providers, languages and diagram options are described in [Mantine code blocks and diagrams](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine).

<span id="missing-styles"></span>

## When styles are missing

| Symptom                                                     | Check first                                                                                                                    | Then                                                                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Headings and paragraphs look like the rest of your page     | `markdown.css` is loaded and the shell has the class `aimd-typography-root`                                                    | Look in DevTools for a host rule with higher specificity                                                         |
| The table is there, but has no buttons                      | `customComponents` maps `table` to `MarkdownTable`                                                                             | Look for a later `table` entry in the merged map or, in Vue, a `table` slot, which takes precedence              |
| The buttons work, but have no toolbar layout                | The stylesheet of that component is imported                                                                                   | Check that its relative imports, such as `components/toolbar.css`, reach the page                                |
| A variable override has no effect                           | The selector matches the element with the `data-aimd-*` attribute. A value on `:root` or a wrapper is replaced on that element | Check for `@layer`: unlayered package rules win over your layered ones                                           |
| A font size override has no effect                          | Set the `fontSize` prop (`font-size` in Vue templates); it writes `--aimd-font-size-root` inline                               | In a custom shell, check that the inline `style` reaches the root                                                |
| The cursor is visible, but does not move                    | `cursor.css`, `markdown.css` or the Mantine stylesheet is loaded                                                               | Check the system's reduced-motion setting. If there is no cursor at all, check `streaming` and `streamingCursor` |
| Only formulas are misaligned                                | `katex/dist/katex.min.css` is loaded                                                                                           | Check that the KaTeX font files load                                                                             |
| Styles work in development but are missing after deployment | The files behind the relative `@import`s return 404                                                                            | Let a bundler process the package, or serve it with its directory layout unchanged                               |
| TypeScript reports TS2882 for a CSS import                  | Your project includes the CSS types of its bundler, such as `vite/client`                                                      | Otherwise add `declare module '*.css';` to a `.d.ts` file                                                        |

## For adapter authors

To reuse the default look in another framework, emit the [markup above](#the-markup-the-rules-need) and import these stylesheets. All class names start with `aimd-`. See [building an adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/).

## Versioning

This package is released together with `@ai-markdown/engine`, `@ai-markdown/core`, `@ai-markdown/react`, `@ai-markdown/vue` and `@ai-markdown/react-mantine`, always at the same version. It was first published with 3.8.0.

## License

MIT
