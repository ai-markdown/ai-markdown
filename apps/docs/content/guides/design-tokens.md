# Design tokens

The default typography and the optional components in React and Vue take their sizes, spacing, fonts and colors from one set of CSS variables. This page lists them all. To load the styles first, see [Themes and styles](custom-typography.md). Mantine has its own typography; see [styles with Mantine](../../../../packages/styles/README.md#mantine-css).

<span id="match-the-element-that-owns-a-token"></span>

## Override a variable

Use the attribute that the variable belongs to as the selector:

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

| Variables                | Attribute                | Defaults apply to                           |
| ------------------------ | ------------------------ | ------------------------------------------- |
| Sizes, spacing and fonts | `data-aimd-variant`      | Every variant                               |
| Colors                   | `data-aimd-color-scheme` | Every scheme. `dark` replaces the whole set |

The defaults have no specificity, so this works whichever stylesheet loads first. Three things prevent it:

- **A value on `:root` or a parent element.** The wrapper of the answer and every optional component inside it declare their own values.
- **A value on `.aimd-typography-root`.** It reaches the text, but not the optional components.
- **A rule inside `@layer`.** The package's rules are in no layer and win. Keep your changes outside a layer, or import the package into an earlier one.

<span id="token-anchor---aimd-font-size-root"></span>
<span id="overriding---aimd-font-size-root-directly"></span>

## Scale everything: `--aimd-font-size-root`

The `fontSize` prop sets this variable for one answer. Headings, spacing and code sizes are multiples of it and scale together. Borders, corner radii and the padding of inline code do not.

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

Mantine scales with `fontSize` too. The other variables on this page do not apply to its text.

<!-- /framework-tabs -->

The default is `0.9375rem`. A number means pixels. Do not set the variable in CSS: the component writes it as an inline style, which wins. Override single variables only when the proportions should change.

## Complete token reference

The defaults come from [`tokens.css`](../../../../packages/styles/tokens.css).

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

Body text has no variable of its own. Its size is `fontSize`.

### Heading sizes

| Token                 | Default formula                            |
| --------------------- | ------------------------------------------ |
| `--aimd-h1-font-size` | `calc(var(--aimd-font-size-root) * 2.125)` |
| `--aimd-h2-font-size` | `calc(var(--aimd-font-size-root) * 1.625)` |
| `--aimd-h3-font-size` | `calc(var(--aimd-font-size-root) * 1.375)` |
| `--aimd-h4-font-size` | `calc(var(--aimd-font-size-root) * 1.125)` |
| `--aimd-h5-font-size` | `var(--aimd-font-size-root)`               |
| `--aimd-h6-font-size` | `calc(var(--aimd-font-size-root) * 0.875)` |

The multipliers (`2.125`, `1.625`, …) mirror Mantine's heading scale. Override individually for non-uniform changes.

### Heading metadata

| Token                        | Default                          | Notes                              |
| ---------------------------- | -------------------------------- | ---------------------------------- |
| `--aimd-h{1..6}-line-height` | `1.3, 1.35, 1.4, 1.45, 1.5, 1.5` | Unitless, in h1–h6 order           |
| `--aimd-h{1..6}-font-weight` | `var(--aimd-font-weight-strong)` | All headings share this by default |

### Shared weight

| Token                       | Default | Used by                                                      |
| --------------------------- | ------- | ------------------------------------------------------------ |
| `--aimd-font-weight-strong` | `700`   | All headings and `<th>`. `<strong>` keeps the browser's bold |

Lower it to `500` or `600` for lighter headings.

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

In the light set, `--aimd-color-text` is `initial`, so body text takes the text color of the page around it. The text in code, marks, blockquotes and panels is paired with its own background and does not depend on the page.

<span id="colors-dark"></span>

### Dark and custom schemes

`dark` replaces every color. Any other name starts from the light values, so set only the colors that differ:

```css
[data-aimd-color-scheme='sepia'] {
  --aimd-color-text: #433422;
  --aimd-color-anchor: #8a4b08;
}
```

A scheme with its own background also needs `--aimd-color-text`. Otherwise body text keeps the color of the page around it.

Code highlighting, diagrams and custom code renderers know only dark and light. They receive `dark` when the scheme is named exactly `dark`, and `light` for every other name. For a dark design of your own, keep `colorScheme="dark"` and limit your colors with a `variant` name.

<span id="common-recipes"></span>

## Examples

<span id="roomier-reading-layout"></span>

### More space for long texts

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

<span id="compact-chat-layout-less-vertical-space"></span>

### Less space in a chat

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

<span id="heavier-h1-lighter-other-headings"></span>
<span id="heavier-headings-lighter-body-strong"></span>

### Heavier main heading

```css
[data-aimd-variant='default'] {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* all other headings and table headers */
}
```

<span id="brand-accent-link-color"></span>

### Links in your brand color

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

<span id="different-font-for-headings"></span>

### Another font for headings

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

<span id="scope-to-a-single-component-instance"></span>

### Change only one answer

Give the answer a `variant` name of its own:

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

The new name starts from the defaults, not from your changes to `default`. To change all answers in one part of the page and keep those changes, add a parent class instead:

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

<span id="footguns"></span>
<span id="specificity-wars-with-downstream-resets"></span>
<span id="a-predictable-override-workflow"></span>

## When a change has no effect

Look at the rule that wins in the browser's developer tools. A layer, `!important`, specificity and order are separate reasons.

If no variable covers what you need, write a rule for the element. The default rules have the weight of one class, such as `.aimd-typography-root :where(h1)`. A plain `h1` from a CSS reset does not beat them, but this does:

```css
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

After a larger change, look at a heading, a table, inline code and a formula inside a blockquote, in both color schemes.

<span id="stability-contract"></span>

## What can change between versions

Names of variables and what they control stay the same within a major version. Default values can change in a minor version. If your layout depends on a value, set it yourself.

<span id="where-these-tokens-live-in-the-build"></span>

## Which stylesheet contains them

`@ai-markdown/styles/markdown.css` includes the variables, and so does each component stylesheet. To load them alone, see [what each entry contains](../../../../packages/styles/README.md#css-entries). The element rules are in [`typography.css`](../../../../packages/styles/typography.css).
