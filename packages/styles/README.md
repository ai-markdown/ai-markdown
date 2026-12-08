# @ai-markdown/styles

[Documentation](https://ai-markdown.github.io/docs/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/styles stable](https://img.shields.io/npm/v/@ai-markdown/styles?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles?activeTab=versions)
[![@ai-markdown/styles monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/styles?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

Framework-independent stylesheets for ai-markdown: the default typography and the look of the built-in rich components. The package contains only CSS; it has no JavaScript and no type declarations.

Import `@ai-markdown/styles/markdown.css` for the default React and Vue typography. Rich components have their own optional stylesheet entries below. Mantine includes the generating-image rules and streaming cursor animation in `@ai-markdown/react-mantine/styles.css`.

## Who installs it

An application that imports one of the entries below installs it next to its framework package, whichever framework that is. It is not a dependency of `@ai-markdown/react`, `@ai-markdown/vue` or `@ai-markdown/react-mantine`; React and Vue declare it as an optional peer of their own version, so install the same version as the adapter. Adapter authors install it to reuse the default look.

```bash
npm install @ai-markdown/styles
```

## Typography

| Export                                     | Contents                                                                                                                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ai-markdown/styles/markdown.css`         | The default typography in one import: `tokens.css`, `typography.css`, `image-generating.css` and `cursor.css`.                                                                                        |
| `@ai-markdown/styles/tokens.css`           | Shared design tokens: sizes, spacing and fonts on every `[data-aimd-variant]` root, the light colors on every `[data-aimd-color-scheme]` root and the dark ones on `[data-aimd-color-scheme="dark"]`. |
| `@ai-markdown/styles/typography.css`       | The element rules (headings, paragraphs, lists, tables, code and the rest) on `.aimd-typography-root`. They read the tokens and declare none of their own.                                            |
| `@ai-markdown/styles/image-generating.css` | The `.aimd-image-generating` chip shown while an image is still being generated.                                                                                                                      |
| `@ai-markdown/styles/cursor.css`           | Blink, spin, transitions and reduced-motion styles for the React and Vue streaming cursor.                                                                                                            |

The cursor is opt-in in both React and Vue. The dot and stalled ring use `@ai-markdown/styles/cursor.css` for motion and remain visible without it. Both `@ai-markdown/styles/markdown.css` and `@ai-markdown/react-mantine/styles.css` include the animation. Import `markdown.css` to include the default typography. Import individual stylesheets when you compose your own typography, for example your own tokens with the default element rules.

## Components

| Export                                       | Contents                                                                                            | JavaScript entry                                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `@ai-markdown/styles/components.css`         | Every rich component: imports the four files below.                                                 | `components`                                                     |
| `@ai-markdown/styles/components/code.css`    | Code block and its toolbar, plus the diagram styles, because a diagram renders inside a code block. | `components/code`, including `code/plain` and `code/independent` |
| `@ai-markdown/styles/components/table.css`   | Table and its toolbar.                                                                              | `components/table`                                               |
| `@ai-markdown/styles/components/image.css`   | Image, its loading and error states, the fullscreen preview and the generating chip.                | `components/image`                                               |
| `@ai-markdown/styles/components/diagram.css` | Diagram viewport and controls.                                                                      | `components/diagram`                                             |

Each component stylesheet is self-contained: it imports `tokens.css` (the panels use `--aimd-color-border`, `--aimd-color-surface` and `--aimd-color-surface-text`), and the toolbar and the generating chip it needs, by relative path. `components.css` only aggregates the four files. The classes are scoped to `aimd-*`.

See [design tokens](https://ai-markdown.github.io/docs/guides/design-tokens/) for the token reference and [rich components](https://ai-markdown.github.io/docs/guides/rich-components/) for the component classes and their variables.

## Usage

The default typography:

```ts
import '@ai-markdown/styles/markdown.css';
```

Every rich component:

```ts
import '@ai-markdown/styles/components.css';
```

One rich component, with its own stylesheet:

```ts
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/table.css';
```

The `aimd-typography-root` class enables the element rules. Variant and scheme attributes select the tokens on each themed root. The default size anchor is `0.9375rem`. React and Vue set it inline from `fontSize` on the typography shell and on each rich-component root. An adapter can emit the same markup:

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

The stylesheets use relative `@import`s. A bundler resolves them; if you serve the files directly, keep the package's directory layout.

## Versioning

This package is on the release train: it has the same version as `@ai-markdown/engine`, `@ai-markdown/core`, `@ai-markdown/react`, `@ai-markdown/vue` and `@ai-markdown/react-mantine`. It is first published with 3.8.0.

## License

MIT
