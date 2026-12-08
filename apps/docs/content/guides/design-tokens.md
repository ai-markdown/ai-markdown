# CSS design tokens

The default typography and rich components in React and Vue share `@ai-markdown/styles/tokens.css`. Each rich-component stylesheet imports these tokens. Mantine supplies its own typography.

Use the shared tokens to adjust spacing, text sizes, headings, colors and math. Default prose rules apply to every descendant of `.aimd-typography-root`, including elements inside rich components; each rich-component stylesheet overrides the rules it needs on its own root.

Most dimensions derive from the instance's `fontSize`. That makes a compact message and a larger article use the same proportions without maintaining separate stylesheets. It does not mean every CSS length scales: the default radius uses `rem`, and several borders and inline paddings use pixels. This guide lists the actual token defaults, their consumers, and the cascade rules that determine whether an override takes effect.

## Token anchor: `--aimd-font-size-root`

All spacing, font-size, and heading tokens are anchored to `--aimd-font-size-root`, which each renderer injects from the `fontSize` prop. The shared scale uses expressions such as `calc(var(--aimd-font-size-root) * k)` — meaning **changing `fontSize` scales the dimensions expressed through the root token**.

```tsx
<AIMarkdown content={c} fontSize="0.875rem" /> // 14px-ish — root-token dimensions scale down
<AIMarkdown content={c} fontSize="1.125rem" /> // 18px-ish — root-token dimensions scale up
```

```vue
<AIMarkdown :content="c" font-size="0.875rem" />
<AIMarkdown :content="c" :font-size="18" color-scheme="dark" />
```

You only need to override individual tokens when you want non-proportional changes (e.g. tighter spacing without smaller text, larger H1 without bigger body, etc.).

---

## Complete token reference

Sizes and fonts use `:where([data-aimd-variant])`. Colors use `:where([data-aimd-color-scheme])`, which gives every scheme name the light set, and `:where([data-aimd-color-scheme="dark"])`, which replaces it. All three selectors have zero specificity. Match the attribute on the typography or component root to override its tokens. The shared size rule sets `--aimd-font-size-root` to `0.9375rem`. Both adapters set the resolved `fontSize` inline on each root. Every variant receives the shared size, spacing and typography tokens. Override only the values that differ on `[data-aimd-variant='compact']` or the selector for your variant.

```css
[data-aimd-variant='compact'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.2);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 2.5);
  --aimd-font-weight-strong: 600;
}
[data-aimd-color-scheme='light'] {
  --aimd-color-anchor: #ff6b6b;
}
```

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

### Colors (light)

Declared on every `[data-aimd-color-scheme]` root, whatever its name:

| Token                          | Role                              |
| ------------------------------ | --------------------------------- |
| `--aimd-color-text`            | Main body color                   |
| `--aimd-color-dimmed`          | Captions, secondary text          |
| `--aimd-color-anchor`          | Link color                        |
| `--aimd-color-border`          | Table, keyboard and panel borders |
| `--aimd-color-code-bg`         | Inline code background            |
| `--aimd-color-code-text`       | Inline code foreground            |
| `--aimd-color-blockquote-bg`   | Blockquote background             |
| `--aimd-color-mark-bg`         | `<mark>` (highlight) background   |
| `--aimd-color-mark-text`       | Highlight foreground              |
| `--aimd-color-surface`         | Component panel background        |
| `--aimd-color-surface-text`    | Component panel foreground        |
| `--aimd-color-blockquote-text` | Blockquote foreground             |

### Colors (dark)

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

### Heavier headings, lighter body strong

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

The selectors above are global. To scope, raise specificity with a parent class:

```css
.chat-message [data-aimd-variant='default'] {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
}
```

The wrapper `<div className="chat-message">` could come from your own layout or via a [custom Typography component](custom-typography.md).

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

The CSS variables ship in [`@ai-markdown/styles`](../../../../packages/styles/README.md), which you install next to your framework package (`@ai-markdown/react` or `@ai-markdown/vue`):

```text
@ai-markdown/styles/markdown.css           # the default typography: tokens.css + typography.css + image-generating.css + cursor.css
@ai-markdown/styles/tokens.css             # the token declarations only
@ai-markdown/styles/typography.css         # the element rules that read the tokens
@ai-markdown/styles/image-generating.css   # the generating-image chip
@ai-markdown/styles/cursor.css             # the default streaming cursor
```

Import the whole default typography, or compose it from the pieces:

```ts
import '@ai-markdown/styles/markdown.css';
// or
import '@ai-markdown/styles/tokens.css';
import '@ai-markdown/styles/typography.css';
import '@ai-markdown/styles/image-generating.css';
import '@ai-markdown/styles/cursor.css';
```

A custom typography component can supply its own prose rules. Each built-in rich component selects its tokens on its own root, including when used with custom typography.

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
.chat-message .aimd-typography-root {
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.8);
}

/* Use an element override only when a token cannot express the change. */
.chat-message .aimd-typography-root h1 {
  letter-spacing: -0.02em;
}
```

The token declarations use zero-specificity `:where()`. An attribute selector matching the same root overrides the default in the same cascade layer.

## Default color values

The light and dark schemes declare the same property names. This table records the current values so a designer can compare a proposed theme without reverse-engineering the compiled CSS:

| Token suffix (`--aimd-color-…`) | Light     | Dark        |
| ------------------------------- | --------- | ----------- |
| `text`                          | `initial` | `#c9d1d9`   |
| `dimmed`                        | `#626b73` | `#8b949e`   |
| `anchor`                        | `#1971c2` | `#58a6ff`   |
| `border`                        | `#dee2e6` | `#30363d`   |
| `code-bg`                       | `#f1f3f5` | `#161b22`   |
| `code-text`                     | `#1f2328` | `#c9d1d9`   |
| `blockquote-bg`                 | `#f8f9fa` | `#161b22`   |
| `mark-bg`                       | `#fff3bf` | `#bb800926` |
| `mark-text`                     | `#1f2328` | `#f0f6fc`   |
| `surface`                       | `#f6f8fa` | `#161b22`   |
| `surface-text`                  | `#1f2328` | `#c9d1d9`   |
| `blockquote-text`               | `#1f2328` | `#c9d1d9`   |

The light scheme resets its body text token with `initial`. The typography rule `color: var(--aimd-color-text, inherit)` then inherits the host’s actual text color. A light renderer in a black-on-white card inside a dark renderer therefore has black body text. Code, highlights, blockquotes and panels each use a foreground paired with their background. Light inline code keeps its `#1f2328` text even on a dark host page.

## A predictable override workflow

1. Import `@ai-markdown/styles/markdown.css`, then your application stylesheet.
2. Supply a valid absolute font-size value (`15`, `'15px'`, or `'0.9375rem'`) through the component prop. Numeric zero remains zero; an empty string uses the shipped default.
3. Override semantic tokens under an application scope rather than repeating element rules.
4. Check computed values for a heading, a table cell, inline code, and KaTeX in a blockquote.
5. Check both schemes, including a nested renderer on a host with the opposite scheme.

The inline font-size anchor takes precedence over ordinary stylesheet declarations. In React, forward `style` to the root. Vue forwards the style to a single-root shell automatically. For a multi-root shell, bind `$attrs` to the intended root. See [custom typography](custom-typography.md).

The maintained sources are [`tokens.css`](../../../../packages/styles/tokens.css) for the tokens and [`typography.css`](../../../../packages/styles/typography.css) for the element rules that consume them. Token tables describe the current defaults in `tokens.css`; they do not promise that every generated or caller-supplied component consumes every token.
