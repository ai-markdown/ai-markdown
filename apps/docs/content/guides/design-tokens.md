# CSS design tokens

The default typography and the rich components in React and Vue take their sizes, spacing, fonts and colors from one set of CSS variables. Override a variable to change the look without rewriting element rules or replacing the shell.

This guide assumes that the default styles are already loaded. [`@ai-markdown/styles`](../../../../packages/styles/README.md) covers which stylesheet to import; [custom typography](custom-typography.md) covers changes to the shell itself. Mantine supplies its own typography; see [styles with React + Mantine](../../../../packages/styles/README.md#mantine-css) for what to change where.

Most dimensions derive from the instance's `fontSize`. That makes a compact message and a larger article use the same proportions without maintaining separate stylesheets. It does not mean every CSS length scales: the default radius uses `rem`, and several borders and inline paddings use pixels. This guide lists the actual token defaults, their consumers, and the cascade rules that determine whether an override takes effect.

## Token anchor: `--aimd-font-size-root`

All spacing, font-size, and heading tokens are anchored to `--aimd-font-size-root`, which each renderer sets inline from the `fontSize` prop (`0.9375rem` by default). The shared scale uses expressions such as `calc(var(--aimd-font-size-root) * k)` — meaning **changing `fontSize` scales the dimensions expressed through the root token**.

```tsx
<AIMarkdown content={c} fontSize="0.875rem" /> // 14px-ish — root-token dimensions scale down
<AIMarkdown content={c} fontSize="1.125rem" /> // 18px-ish — root-token dimensions scale up
```

```vue
<AIMarkdown :content="c" font-size="0.875rem" />
<AIMarkdown :content="c" :font-size="18" color-scheme="dark" />
```

The prop applies to that instance alone, so other answers on the page keep their size. You only need to override individual tokens when you want non-proportional changes (e.g. tighter spacing without smaller text, larger H1 without bigger body, etc.).

---

## Match the element that owns a token

Tokens are declared on each themed root: the typography shell and the root of every rich component inside it. Select the attribute that owns the token, and all of these roots receive your value:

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

| Tokens                   | Attribute                | Default applies to                                                    |
| ------------------------ | ------------------------ | --------------------------------------------------------------------- |
| Sizes, spacing and fonts | `data-aimd-variant`      | Every variant                                                         |
| Colors                   | `data-aimd-color-scheme` | Every scheme starts from the light set; `dark` replaces the whole set |

Two other selectors look right but fall short:

- A value on `:root` or a wrapper is only inherited. Each themed root declares its own value, which replaces it.
- A value on `.aimd-typography-root` reaches the prose, but not a `MarkdownTable` or `MarkdownCodeBlock` inside it, because their roots declare the tokens again.

The defaults use `:where()`, which has zero specificity, so an attribute selector overrides them regardless of import order. The exception is a cascade layer: the package's rules are unlayered and win over overrides inside `@layer`. Keep your overrides unlayered, or import the package stylesheet into an earlier layer.

---

## Complete token reference

The defaults below are declared in [`tokens.css`](../../../../packages/styles/tokens.css). For the selectors to override them with, see [Match the element that owns a token](#match-the-element-that-owns-a-token).

### Spacing scale

| Token               | Default formula                            | Used by                                                       |
| ------------------- | ------------------------------------------ | ------------------------------------------------------------- |
| `--aimd-spacing-xs` | `calc(var(--aimd-font-size-root) * 0.625)` | Heading/image gaps, code padding, table vertical padding      |
| `--aimd-spacing-sm` | `calc(var(--aimd-font-size-root) * 0.75)`  | Table cell horizontal padding                                 |
| `--aimd-spacing-md` | `calc(var(--aimd-font-size-root) * 1)`     | Block margins for `<hr>`, `<pre>`, lists, tables, blockquotes |
| `--aimd-spacing-lg` | `calc(var(--aimd-font-size-root) * 1.25)`  | Paragraph bottom margin; blockquote horizontal padding        |
| `--aimd-spacing-xl` | `calc(var(--aimd-font-size-root) * 1.5)`   | Heading top margins, list indentation                         |

### Font sizes (inline scale)

| Token                 | Default formula                            | Used by                                            |
| --------------------- | ------------------------------------------ | -------------------------------------------------- |
| `--aimd-font-size-xs` | `calc(var(--aimd-font-size-root) * 0.75)`  | Inline and block code; keyboard labels             |
| `--aimd-font-size-sm` | `calc(var(--aimd-font-size-root) * 0.875)` | Table captions, headers, and cells                 |
| `--aimd-font-size-md` | `var(--aimd-font-size-root)`               | Available scale token; no default element consumer |
| `--aimd-font-size-lg` | `calc(var(--aimd-font-size-root) * 1.125)` | Blockquote text                                    |
| `--aimd-font-size-xl` | `calc(var(--aimd-font-size-root) * 1.25)`  | Available scale token; no default element consumer |

Body text takes its size from the `fontSize` prop: the default typography shell sets it as the root's `font-size`. To change the body size, change `fontSize`; every root-anchored token follows.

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

| Token                       | Default | Used by                                                                                  |
| --------------------------- | ------- | ---------------------------------------------------------------------------------------- |
| `--aimd-font-weight-strong` | `700`   | All headings (via `--aimd-h*-font-weight`), `<th>` — `<strong>` keeps the browser's bold |

Lower to `500` or `600` for lighter visual hierarchy. This single token is usually the highest-impact override.

### KaTeX

| Token                    | Default                      | Purpose                                                                                                                                |
| ------------------------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `--aimd-katex-font-size` | `var(--aimd-font-size-root)` | Math formula size — stays at component-root size regardless of parent (blockquote, heading). Set to `1em` for parent-relative scaling. |

### Misc

| Token                          | Default                             | Used by                                                                |
| ------------------------------ | ----------------------------------- | ---------------------------------------------------------------------- |
| `--aimd-line-height`           | `1.55`                              | Body line height. `code` and `kbd` inherit their parent’s line height. |
| `--aimd-radius-sm`             | `0.25rem`                           | Code, keyboard, and blockquote corner radius                           |
| `--aimd-font-family-monospace` | system mono stack                   | `<code>`, `<pre>`                                                      |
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

In the light set, `--aimd-color-text` is `initial`, so the typography rule `color: var(--aimd-color-text, inherit)` takes the text color of the host. A light renderer in a black-on-white card inside a dark renderer therefore has black body text. Code, highlights, blockquotes and panels each pair a foreground with their background: light inline code keeps its `#1f2328` text even on a dark host page.

<span id="colors-dark"></span>

### Dark and custom schemes

The dark scheme replaces every color of the shared set. A custom scheme starts from the light values: on `[data-aimd-color-scheme='sepia']` or the selector for your scheme, override only the colors that differ. Body text follows the host in the light set, so a scheme with its own background also sets `--aimd-color-text`. Each root that carries a scheme attribute declares its full set, so a renderer nested in another takes none of the outer one's color tokens; its body text still inherits the surrounding text color unless `--aimd-color-text` is set. Syntax highlighters, diagram engines and custom code renderers receive `dark` only when the scheme name is exactly `dark`, and `light` for every other name; a dark design that uses them keeps `colorScheme="dark"` and scopes its overrides with a variant or a wrapper selector.

```css
[data-aimd-color-scheme='dark'] {
  --aimd-color-text: #c9d1d9;
  --aimd-color-anchor: #58a6ff;
  /* … */
}
```

---

## Common recipes

### "Roomier" reading layout

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

### "Compact" chat layout (less vertical space)

```css
[data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

<span id="heavier-headings-lighter-body-strong"></span>

### Heavier h1, lighter other headings

```css
[data-aimd-variant='default'] {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* doesn't override per-heading weights above */
}
```

Per-heading weight tokens fall back to `--aimd-font-weight-strong`, so overriding `--aimd-font-weight-strong` alone affects every heading at once. Override `--aimd-h{N}-font-weight` for per-level control.

### Brand-accent link color

```css
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #6366f1;
}
[data-aimd-color-scheme='dark'] {
  --aimd-color-anchor: #a5b4fc;
}
```

### Different font for headings

```css
[data-aimd-variant='default'] {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

### Scope to a single component instance

The selectors above apply to every instance on the page. To change one answer and leave its neighbors alone, give it a variant name of your own:

```tsx
<AIMarkdown content={summary} variant="summary" />
<AIMarkdown content={details} />
```

```vue
<AIMarkdown :content="summary" variant="summary" />
<AIMarkdown :content="details" />
```

```css
[data-aimd-variant='summary'] {
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 0.75);
}
```

A new variant name starts from the shared defaults, not from your `default` overrides. To change every instance in one part of the page instead, add a parent class. That keeps the variant and its other overrides:

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

---

## Stability contract

| Surface                                            | Stability under minor versions                           |
| -------------------------------------------------- | -------------------------------------------------------- |
| Token **names** (e.g. `--aimd-spacing-md`)         | Stable. Removal/rename requires a major bump             |
| Token **roles** (which CSS property a token feeds) | Stable                                                   |
| Default **values** (multipliers, colors)           | May shift under minor bumps as the visual design evolves |

If you depend on a specific computed value, **override the token explicitly** rather than relying on the default. The override locks the value to your specification regardless of future default changes.

```css
/* ⚠️ Trusting the default — may drift under minor bumps. */
.my-app h1 {
  /* assumes default --aimd-h1-font-size is 2.125rem */
}

/* ✅ Locked explicitly — survives any default shift. */
[data-aimd-variant='default'] {
  --aimd-h1-font-size: 2rem;
}
```

---

## Where these tokens live in the build

`@ai-markdown/styles/markdown.css` contains the tokens together with the default typography, and each rich-component stylesheet imports the tokens it needs. To load the tokens alone or combine them with your own element rules, see [what each entry contains](../../../../packages/styles/README.md#css-entries).

---

## Footguns

### Overriding `--aimd-font-size-root` directly

`--aimd-font-size-root` is **set inline by the renderer from the `fontSize` prop**, on the typography shell and on each rich-component root. A stylesheet declaration loses to that inline style unless it uses `!important`. Use the `fontSize` prop instead:

```tsx
// ✅ Correct: use the prop, the root variable is set for you.
<AIMarkdown content={c} fontSize="1rem" />

// ⚠️ Loses to the inline style the renderer sets.
// [data-aimd-variant="default"] { --aimd-font-size-root: 1rem; }
```

### Specificity wars with downstream resets

Inspect the winning declaration in browser DevTools before increasing specificity. Cascade layers, `!important`, selector specificity, and source order are separate factors; a later rule does not automatically beat a more specific one in the same layer.

The shipped element rules use selectors such as `.aimd-typography-root :where(h1)`. The `:where(...)` part adds zero specificity; the root class still contributes one class. A plain `h1` selector is less specific, while an application-scoped selector can deliberately override it:

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.8);
}

/* Use an element override only when a token cannot express the change. */
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

## A predictable override workflow

1. Import `@ai-markdown/styles/markdown.css`, then your application stylesheet.
2. Supply a valid absolute font-size value (`15`, `'15px'`, or `'0.9375rem'`) through the component prop. Numeric zero remains zero; an empty string uses the shipped default.
3. Override semantic tokens under an application scope rather than repeating element rules.
4. Check computed values for a heading, a table cell, inline code, and KaTeX in a blockquote.
5. Check both schemes, including a nested renderer on a host with the opposite scheme.

The inline font-size anchor takes precedence over ordinary stylesheet declarations. In React, forward `style` to the root. Vue forwards the style to a single-root shell automatically. For a multi-root shell, bind `$attrs` to the intended root. See [custom typography](custom-typography.md).

The maintained sources are [`tokens.css`](../../../../packages/styles/tokens.css) for the tokens and [`typography.css`](../../../../packages/styles/typography.css) for the element rules that consume them. Token tables describe the current defaults in `tokens.css`; they do not promise that every generated or caller-supplied component consumes every token.
