# Design tokens

The default typography and the optional components in React and Vue use one set of CSS variables. To load the styles, see [Styling](custom-typography.md).

- **Sizes, spacing and fonts** belong to `data-aimd-variant`.
- **Colors** belong to `data-aimd-color-scheme`.
- **Relative** - most sizes are multiples of `--aimd-font-size-root`.
- **Mantine** uses its theme instead. See [styles with Mantine](../../../../packages/styles/README.md#mantine-css).

<span id="match-the-element-that-owns-a-token"></span>

## Override a variable

Use the attribute that owns the variable as the selector:

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.2);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 2.5);
  --aimd-font-weight-strong: 600;
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #ff6b6b;
}
```

- The selectors of the defaults have zero specificity, so your values win in any stylesheet order.
- Values on `:root` or a parent element have no effect. Each component declares its own.
- Values on `.aimd-typography-root` reach the text, but not the optional components.
- The package rules are in no cascade layer and win over rules inside `@layer`. Keep changes outside a layer, or import the package into an earlier one.

<span id="token-anchor---aimd-font-size-root"></span>
<span id="overriding---aimd-font-size-root-directly"></span>

## Scale everything: `--aimd-font-size-root`

`fontSize` sets this variable for one component. The default is `0.9375rem`, and a number means pixels:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={text} fontSize={14} />
```

**Vue**

```vue
<AIMarkdown :content="text" :font-size="14" />
```

**React + Mantine**

```tsx
<MantineAIMarkdown content={text} fontSize={14} />
```

<!-- /framework-tabs -->

- Headings, spacing and code scale with it. Borders, corner radii and the padding of inline code do not.
- Do not set the variable in CSS. The component writes it as an inline style, which wins.

## Complete token reference

Defaults from [`tokens.css`](../../../../packages/styles/tokens.css).

### Spacing scale

| Token               | Default formula                            | Used by                                                                                |
| ------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------- |
| `--aimd-spacing-xs` | `calc(var(--aimd-font-size-root) * 0.625)` | Heading/image gaps, code padding, table vertical padding                               |
| `--aimd-spacing-sm` | `calc(var(--aimd-font-size-root) * 0.75)`  | Table cell horizontal padding                                                          |
| `--aimd-spacing-md` | `calc(var(--aimd-font-size-root) * 1)`     | Margins of `<hr>`, `<pre>`, lists, tables and blockquotes; vertical blockquote padding |
| `--aimd-spacing-lg` | `calc(var(--aimd-font-size-root) * 1.25)`  | Paragraph bottom margin; blockquote horizontal padding                                 |
| `--aimd-spacing-xl` | `calc(var(--aimd-font-size-root) * 1.5)`   | Heading top margins, list indentation                                                  |

### Font sizes (inline scale)

| Token                 | Default formula                            | Used by                                              |
| --------------------- | ------------------------------------------ | ---------------------------------------------------- |
| `--aimd-font-size-xs` | `calc(var(--aimd-font-size-root) * 0.75)`  | Inline and block code; keyboard labels               |
| `--aimd-font-size-sm` | `calc(var(--aimd-font-size-root) * 0.875)` | Table captions, headers, and cells                   |
| `--aimd-font-size-md` | `var(--aimd-font-size-root)`               | For your own rules; the default styles do not use it |
| `--aimd-font-size-lg` | `calc(var(--aimd-font-size-root) * 1.125)` | Blockquote text                                      |
| `--aimd-font-size-xl` | `calc(var(--aimd-font-size-root) * 1.25)`  | For your own rules; the default styles do not use it |

Body text uses `fontSize` and has no variable of its own.

### Heading sizes

| Token                 | Default formula                            |
| --------------------- | ------------------------------------------ |
| `--aimd-h1-font-size` | `calc(var(--aimd-font-size-root) * 2.125)` |
| `--aimd-h2-font-size` | `calc(var(--aimd-font-size-root) * 1.625)` |
| `--aimd-h3-font-size` | `calc(var(--aimd-font-size-root) * 1.375)` |
| `--aimd-h4-font-size` | `calc(var(--aimd-font-size-root) * 1.125)` |
| `--aimd-h5-font-size` | `var(--aimd-font-size-root)`               |
| `--aimd-h6-font-size` | `calc(var(--aimd-font-size-root) * 0.875)` |

<span id="heading-metadata"></span>

### Heading line height and weight

| Token                        | Default                          | Notes                              |
| ---------------------------- | -------------------------------- | ---------------------------------- |
| `--aimd-h{1..6}-line-height` | `1.3, 1.35, 1.4, 1.45, 1.5, 1.5` | Unitless, in h1–h6 order           |
| `--aimd-h{1..6}-font-weight` | `var(--aimd-font-weight-strong)` | All headings share this by default |

### Shared weight

| Token                       | Default | Used by                                                      |
| --------------------------- | ------- | ------------------------------------------------------------ |
| `--aimd-font-weight-strong` | `700`   | All headings and `<th>`. `<strong>` keeps the browser's bold |

### KaTeX

| Token                    | Default                      | Purpose                                                                                                     |
| ------------------------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `--aimd-katex-font-size` | `var(--aimd-font-size-root)` | Size of formulas. It stays at body size in blockquotes and headings; `1em` follows the surrounding element. |

### Misc

| Token                          | Default                             | Used by                                                                |
| ------------------------------ | ----------------------------------- | ---------------------------------------------------------------------- |
| `--aimd-line-height`           | `1.55`                              | Body line height. `code` and `kbd` inherit their parent’s line height. |
| `--aimd-radius-sm`             | `0.25rem`                           | Code, keyboard, and blockquote corner radius                           |
| `--aimd-font-family-monospace` | system mono stack                   | `<code>`, `<pre>`, `<kbd>`                                             |
| `--aimd-font-family-headings`  | `initial` (uses the inherited font) | All headings (override to differentiate from body)                     |

<span id="default-color-values"></span>
<span id="colors-light"></span>

### Color values

| Token                          | Role                              | Light     | Dark        |
| ------------------------------ | --------------------------------- | --------- | ----------- |
| `--aimd-color-text`            | Main body color                   | `initial` | `#c9d1d9`   |
| `--aimd-color-dimmed`          | Captions, secondary text          | `#626b73` | `#8b949e`   |
| `--aimd-color-anchor`          | Link color                        | `#1971c2` | `#58a6ff`   |
| `--aimd-color-border`          | Table, keyboard and panel borders | `#dee2e6` | `#30363d`   |
| `--aimd-color-code-bg`         | Code background                   | `#f1f3f5` | `#161b22`   |
| `--aimd-color-code-text`       | Code foreground                   | `#1f2328` | `#c9d1d9`   |
| `--aimd-color-blockquote-bg`   | Blockquote background             | `#f8f9fa` | `#161b22`   |
| `--aimd-color-blockquote-text` | Blockquote foreground             | `#1f2328` | `#c9d1d9`   |
| `--aimd-color-mark-bg`         | `<mark>` (highlight) background   | `#fff3bf` | `#bb800926` |
| `--aimd-color-mark-text`       | Highlight foreground              | `#1f2328` | `#f0f6fc`   |
| `--aimd-color-surface`         | Component panel background        | `#f6f8fa` | `#161b22`   |
| `--aimd-color-surface-text`    | Component panel foreground        | `#1f2328` | `#c9d1d9`   |

With `initial`, body text takes the text color of the surrounding page.

<span id="colors-dark"></span>

### Dark and custom schemes

`dark` replaces every color. Any other name starts from the light values:

```css
[data-aimd-color-scheme='sepia'] {
  --aimd-color-text: #433422;
  --aimd-color-anchor: #8a4b08;
}
```

- A scheme with its own background also needs `--aimd-color-text`.
- Code highlighting and diagrams receive `dark` only when the scheme is named exactly `dark`. For a dark design of your own, keep `colorScheme="dark"` and set the [colors of a variant](custom-typography.md#dark-mode).

<span id="common-recipes"></span>

## Examples

<span id="roomier-reading-layout"></span>

### Larger spacing for articles

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

<span id="compact-chat-layout-less-vertical-space"></span>

### Compact spacing for chat

Use a separate variant, so that articles keep their spacing:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={text} variant="chat" />
```

**Vue**

```vue
<AIMarkdown :content="text" variant="chat" />
```

<!-- /framework-tabs -->

```css
[data-aimd-variant='chat'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

<span id="heavier-h1-lighter-other-headings"></span>
<span id="heavier-headings-lighter-body-strong"></span>

### H1 weight

```css
[data-aimd-variant='default'] {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* all other headings and table headers */
}
```

<span id="brand-accent-link-color"></span>

### Link color

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

<span id="different-font-for-headings"></span>

### Heading font

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

<span id="scope-to-a-single-component-instance"></span>

### Styles for one instance

Set a `variant` name. It starts from the library's values, not from your changes to `default`:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={summary} variant="summary" />
```

**Vue**

```vue
<AIMarkdown :content="summary" variant="summary" />
```

<!-- /framework-tabs -->

```css
[data-aimd-variant='summary'] {
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 0.75);
}
```

To keep your changes and adjust one area of the page, add a parent class:

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

<span id="footguns"></span>
<span id="specificity-wars-with-downstream-resets"></span>
<span id="a-predictable-override-workflow"></span>

## Changes without effect

Find the winning rule in the browser's developer tools. The default element rules have the weight of one class, so a plain `h1` rule does not override them:

```css
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

<span id="stability-contract"></span>

## Version compatibility

Variable names and what they control stay the same within a major version. Default values can change in a minor version. Set a value yourself if the layout depends on it.

<span id="where-these-tokens-live-in-the-build"></span>

## Stylesheets

`@ai-markdown/styles/markdown.css` and each component stylesheet include the variables. To load them alone, see [what each entry contains](../../../../packages/styles/README.md#css-entries). The element rules are in [`typography.css`](../../../../packages/styles/typography.css).
