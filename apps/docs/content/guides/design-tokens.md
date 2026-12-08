# React CSS tokens

These `--aimd-*` tokens belong to React’s typography stylesheet. Vue’s base stylesheet and Mantine’s presentation have separate styling contracts. See the [Vue guide](../reference/vue.md#minimal-component) and [package setup](getting-started.md).

The default React typography stylesheet exposes CSS custom properties for spacing, text sizes, heading hierarchy, colors, and math. Override those properties to adapt Markdown to your design system while retaining the built-in element rules. The tokens are declared in `@ai-markdown/styles/tokens.css`, which the default typography stylesheet `@ai-markdown/styles/markdown.css` includes; Mantine uses its own typography and scoped Mantine variables.

Most dimensions derive from the instance's `fontSize`. That makes a compact message and a larger article use the same proportions without maintaining separate stylesheets. It does not mean every CSS length scales: the default radius uses `rem`, and several borders and inline paddings use pixels. This guide lists the actual token defaults, their consumers, and the cascade rules that determine whether an override takes effect.

## Token anchor: `--aimd-font-size-root`

All spacing, font-size, and heading tokens are anchored to `--aimd-font-size-root`, which the React renderer injects from the `fontSize` prop. The default variant's tokens are defined as `calc(var(--aimd-font-size-root) * k)` — meaning **changing `fontSize` scales the dimensions expressed through the root token**.

```tsx
<AIMarkdown content={c} fontSize="0.875rem" /> // 14px-ish — root-token dimensions scale down
<AIMarkdown content={c} fontSize="1.125rem" /> // 18px-ish — root-token dimensions scale up
```

You only need to override individual tokens when you want non-proportional changes (e.g. tighter spacing without smaller text, larger H1 without bigger body, etc.).

---

## Complete token reference

All tokens are scoped to `.aimd-typography-root.default`. Override at that selector (or a more specific one) in your own stylesheet:

```css
.aimd-typography-root.default {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.2);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 2.5);
  --aimd-font-weight-strong: 600;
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
| `--aimd-spacing-xl` | `calc(var(--aimd-font-size-root) * 1.5)`   | Major section spacing                                         |

### Font sizes (inline scale)

| Token                 | Default formula                            | Used by                                            |
| --------------------- | ------------------------------------------ | -------------------------------------------------- |
| `--aimd-font-size-xs` | `calc(var(--aimd-font-size-root) * 0.75)`  | Inline and block code; keyboard labels             |
| `--aimd-font-size-sm` | `calc(var(--aimd-font-size-root) * 0.875)` | Table captions, headers, and cells                 |
| `--aimd-font-size-md` | `calc(var(--aimd-font-size-root) * 1)`     | Body                                               |
| `--aimd-font-size-lg` | `calc(var(--aimd-font-size-root) * 1.125)` | Blockquote text                                    |
| `--aimd-font-size-xl` | `calc(var(--aimd-font-size-root) * 1.25)`  | Available scale token; no default element consumer |

### Heading sizes

| Token                 | Default formula                            |
| --------------------- | ------------------------------------------ |
| `--aimd-h1-font-size` | `calc(var(--aimd-font-size-root) * 2.125)` |
| `--aimd-h2-font-size` | `calc(var(--aimd-font-size-root) * 1.625)` |
| `--aimd-h3-font-size` | `calc(var(--aimd-font-size-root) * 1.375)` |
| `--aimd-h4-font-size` | `calc(var(--aimd-font-size-root) * 1.125)` |
| `--aimd-h5-font-size` | `calc(var(--aimd-font-size-root) * 1)`     |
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

| Token                          | Default                    | Used by                                            |
| ------------------------------ | -------------------------- | -------------------------------------------------- |
| `--aimd-line-height`           | `1.55`                     | Body and code line height                          |
| `--aimd-radius-sm`             | `0.25rem`                  | Code, keyboard, and blockquote corner radius       |
| `--aimd-font-family-monospace` | system mono stack          | `<code>`, `<pre>`                                  |
| `--aimd-font-family-headings`  | `inherit` (the body stack) | All headings (override to differentiate from body) |

### Colors (light)

Declared on `.aimd-typography-root.light`:

| Token                        | Role                                  |
| ---------------------------- | ------------------------------------- |
| `--aimd-color-text`          | Main body color                       |
| `--aimd-color-dimmed`        | Captions, secondary text              |
| `--aimd-color-anchor`        | Link color                            |
| `--aimd-color-border`        | Table borders, blockquote left border |
| `--aimd-color-code-bg`       | Inline code background                |
| `--aimd-color-code-text`     | Inline code foreground                |
| `--aimd-color-blockquote-bg` | Blockquote background                 |
| `--aimd-color-mark-bg`       | `<mark>` (highlight) background       |
| `--aimd-color-mark-text`     | `<mark>` foreground                   |

### Colors (dark)

Same names, declared on `.aimd-typography-root.dark`. Either selector wins based on which class is present.

```css
.aimd-typography-root.dark {
  --aimd-color-text: #c9d1d9;
  --aimd-color-anchor: #58a6ff;
  /* … */
}
```

---

## Common recipes

### "Roomier" reading layout

```css
.aimd-typography-root.default {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 1.4);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.8);
  --aimd-line-height: 1.75;
}
```

### "Compact" chat layout (less vertical space)

```css
.aimd-typography-root.default {
  --aimd-spacing-md: calc(var(--aimd-font-size-root) * 0.8);
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.6);
  --aimd-h2-font-size: calc(var(--aimd-font-size-root) * 1.3);
  --aimd-line-height: 1.5;
}
```

### Heavier headings, lighter body strong

```css
.aimd-typography-root.default {
  --aimd-h1-font-weight: 800;
  --aimd-h2-font-weight: 700;
  --aimd-font-weight-strong: 600; /* doesn't override per-heading weights above */
}
```

Per-heading weight tokens fall back to `--aimd-font-weight-strong`, so overriding `--aimd-font-weight-strong` alone affects every heading at once. Override `--aimd-h{N}-font-weight` for per-level control.

### Brand-accent link color

```css
.aimd-typography-root.light {
  --aimd-color-anchor: #6366f1;
}
.aimd-typography-root.dark {
  --aimd-color-anchor: #a5b4fc;
}
```

### Different font for headings

```css
.aimd-typography-root.default {
  --aimd-font-family-headings: 'Source Serif Pro', Georgia, serif;
}
```

### Scope to a single component instance

The selectors above are global. To scope, raise specificity with a parent class:

```css
.chat-message .aimd-typography-root.default {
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
.aimd-typography-root.default {
  --aimd-h1-font-size: 2rem;
}
```

---

## Where these tokens live in the build

The CSS variables ship in [`@ai-markdown/styles`](../../../../packages/styles/README.md), which you install next to `@ai-markdown/react`:

```text
@ai-markdown/styles/markdown.css           # the default typography: tokens.css + typography.css + image-generating.css
@ai-markdown/styles/tokens.css             # the token declarations only
@ai-markdown/styles/typography.css         # the element rules that read the tokens
@ai-markdown/styles/image-generating.css   # the generating-image chip
```

Import the whole default typography, or compose it from the pieces:

```ts
import '@ai-markdown/styles/markdown.css';
// or
import '@ai-markdown/styles/tokens.css';
import '@ai-markdown/styles/typography.css';
import '@ai-markdown/styles/image-generating.css';
```

If you write a [custom typography component](custom-typography.md), you can also ship your own CSS file that declares these tokens (or your own) on your custom root selector. The token names themselves are not required when you fully replace the typography — they're a contract specifically between the built-in `default` variant's CSS and consumer overrides.

---

## Footguns

### Overriding `--aimd-font-size-root` directly

`--aimd-font-size-root` is **injected by the renderer from the `fontSize` prop** — overriding it in CSS works but is fragile (the next render will re-inject the inline style, and React's inline style wins specificity unless you use `!important`). Use the `fontSize` prop instead:

```tsx
// ✅ Correct: use the prop, the root variable is set for you.
<AIMarkdown content={c} fontSize="1rem" />

// ⚠️ Will lose to the inline style React injects.
// .aimd-typography-root.default { --aimd-font-size-root: 1rem; }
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

For token declarations, the built-in `.aimd-typography-root.default` has two classes. Add your own scope or load an equal-specificity override after the library stylesheet. Wrapping a selector in `:where()` reduces specificity; it does not increase it. Avoid reaching immediately for `!important`, which makes later application overrides harder to reason about.

## Default color values

The light and dark classes declare the same property names. This table records the current values so a designer can compare a proposed theme without reverse-engineering the compiled CSS:

| Token suffix (`--aimd-color-…`) | Light     | Dark        |
| ------------------------------- | --------- | ----------- |
| `text`                          | `inherit` | `#c9d1d9`   |
| `dimmed`                        | `#868e96` | `#8b949e`   |
| `anchor`                        | `#228be6` | `#58a6ff`   |
| `border`                        | `#dee2e6` | `#30363d`   |
| `code-bg`                       | `#f1f3f5` | `#161b22`   |
| `code-text`                     | `inherit` | `#c9d1d9`   |
| `blockquote-bg`                 | `#f8f9fa` | `#161b22`   |
| `mark-bg`                       | `#fff3bf` | `#bb800926` |
| `mark-text`                     | `inherit` | `inherit`   |

`inherit` means the visible result depends on the surrounding style, so validate colors against the actual message background. The stylesheet does not load fonts. Set body `font-family` on the root and supply any font assets through your application.

## A predictable override workflow

1. Import `@ai-markdown/styles/markdown.css`, then your application stylesheet.
2. Supply a valid absolute font-size value (`15`, `'15px'`, or `'0.9375rem'`) through the component prop. Numeric zero remains zero; an empty string uses the shipped default.
3. Override semantic tokens under an application scope rather than repeating element rules.
4. Check computed values for a heading, a table cell, inline code, and KaTeX in a blockquote.
5. Check both light and dark mode. A color declared on `.light` or `.dark` may compete with a generic variant override of equal specificity.

The root variable is supplied as an inline style. A normal stylesheet declaration will lose to that inline value immediately, not only after the next React render. Custom wrappers must forward `style` to preserve it. See [custom typography](custom-typography.md) for the wrapper and Fragment contracts.

The maintained sources are [`tokens.css`](../../../../packages/styles/tokens.css) for the tokens and [`typography.css`](../../../../packages/styles/typography.css) for the element rules that consume them. Token tables describe the current defaults in `tokens.css`; they do not promise that every generated or caller-supplied component consumes every token.
