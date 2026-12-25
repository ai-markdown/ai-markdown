# Custom typography

A Markdown instance renders inside a shell: the root element that carries its font size, class names and theme attributes. Replace the shell through the `Typography` prop when you need another element, class or surrounding provider. Many visual changes need no new shell.

## Choose where to make the change

| Change                                                       | Use                                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Load the default styles, or find out why they are missing    | The stylesheet imports in [`@ai-markdown/styles`](../../../../packages/styles/README.md)    |
| Colors, spacing, fonts or heading sizes                      | [CSS design tokens](design-tokens.md), with the default shell                               |
| Different values for chat messages and reports               | The `variant` prop, with the default shell: see [below](#multiple-variants-via-attributes)  |
| How one element renders, such as links or tables             | A component registered in `customComponents`: see [custom components](custom-components.md) |
| The root element, its attributes, or a provider around prose | `Typography`                                                                                |
| An extra CSS scope inside the shell                          | [`ExtraStyles`](#the-extrastyles-slot)                                                      |

React and Vue both accept `Typography` and `ExtraStyles`. React passes the resolved font size, variant and color scheme to the shell as props. A Vue shell receives the ones it declares.

The shell, or typography wrapper, is part of the renderer's layout contract. It receives resolved theme values and injected CSS variables, and it must render its children intact. The children can contain Markdown blocks, a hidden tail signal, and an optional streaming cursor. A wrapper that drops styles or assumes a single child can break math sizing or cursor placement even if a short paragraph looks correct.

## The Typography contract

In React the exported type extends `PropsWithChildren`. It supplies `fontSize`, `variant`, `colorScheme`, `style`, and an optional `ref` in addition to `children`:

```ts
interface AIMarkdownTypographyProps {
  children?: React.ReactNode;
  ref?: React.RefCallback<Element>;
  fontSize: string; // resolved (e.g. '0.9375rem')
  variant: AIMarkdownVariant; // 'default' | string
  colorScheme: AIMarkdownColorScheme; // 'light' | 'dark' | string
  style?: React.CSSProperties; // CSS custom properties injected by the React renderer
}
```

If your prose uses shared size tokens, merge `style` onto your custom root to set `--aimd-font-size-root` from the instance’s `fontSize`. A typography component can also return `<>{children}</>` and let the host style the prose. Rich components read their own theme from context in either case.

In a coordinated document, React uses the element attached to `ref` to place a chunk when it registers. Standalone renderers and chunks with an explicit `documentIndex` do not need this ref. The default and Mantine typography components already attach it to their roots.

```tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';

const Article: AIMarkdownTypographyComponent = ({ children, ref, style }) => (
  <article ref={ref} style={style}>
    {children}
  </article>
);

const WithToolbar: AIMarkdownTypographyComponent = ({ children, ref, style }) => (
  <>
    <header>Answer</header>
    <div ref={ref} style={style}>
      {children}
    </div>
  </>
);
```

1. Prefer the element wrapping the content. An element immediately before the content also works. An element after it can put a nested chunk ahead of its parent.
2. Keep that element mounted for the lifetime of the chunk. A conditional heading can be missing when the chunk registers.
3. Choose an element at the content’s actual page position. If the typography portals its content elsewhere, set `documentIndex` on every chunk.

If your shell also needs a ref, merge the refs so both receive the element on mount and are cleaned up on detach. In React 19 a function component can read `ref` as a prop. A ref on a class component points to the instance. Use a function wrapper that attaches the ref to a DOM element around the content, or index every chunk.

In development, React warns once per typography component if a coordinated chunk has no explicit index and its ref provides no DOM node at registration. That chunk falls back to registration order, so after a remount its footnote numbers or footer can move.

```tsx
import AIMarkdown, { type AIMarkdownTypographyComponent } from '@ai-markdown/react';

const MyTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, colorScheme, style }) => (
  <div
    ref={ref}
    className={`my-markdown ${colorScheme}`}
    style={{ fontSize, ...style }} // ← spread style here
  >
    {children}
  </div>
);

<AIMarkdown content={markdown} Typography={MyTypography} />;
```

`fontSize` is provided as a separate prop (in addition to being inside `style` as `--aimd-font-size-root`) because most consumers want to set `font-size` on the root element directly — and a flat prop is more ergonomic than reading from CSS custom properties at the React level.

Vue uses the component’s own DOM node (the opening marker for a fragment). Custom typography needs no ref. If it uses `<Teleport>` to display the content elsewhere, set `documentIndex` on every chunk.

In Vue, define a single-root component such as `ArticleShell.vue`. Declare the theme props the shell uses (`fontSize`, `variant`, `colorScheme`); the renderer passes only the declared ones, or all three to a functional component without a `props` option. The incoming `class`, `style` and inline `--aimd-font-size-root` fall through to the article. A multi-root shell, or one with `inheritAttrs: false`, binds `$attrs` to its chosen element. Render the whole default slot.

```vue
<script setup lang="ts">
import type { AIMarkdownTypographyProps } from '@ai-markdown/vue';
const props = defineProps<AIMarkdownTypographyProps>();
</script>

<template>
  <article
    v-bind="{ 'data-aimd-variant': variant, 'data-aimd-color-scheme': colorScheme }"
    :style="{ fontSize, ...props.style }"
  >
    <slot />
  </article>
</template>
```

```vue
<script setup lang="ts">
import AIMarkdown, { defineTheme } from '@ai-markdown/vue';
import ArticleShell from './ArticleShell.vue';
import QuoteScope from './QuoteScope.vue';

defineProps<{ content: string }>();
const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope });
</script>

<template>
  <AIMarkdown v-bind="theme" :content="content" />
</template>
```

`QuoteScope` renders its default slot inside the article and can read `useAIMarkdownTheme()` in setup.

---

## Recipes

### Theme-aware wrapper using a design system

```tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';
import { useTheme } from 'my-design-system';

const ThemedTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, colorScheme, style }) => {
  const theme = useTheme();
  return (
    <div
      ref={ref}
      style={{
        fontSize,
        fontFamily: theme.fonts.body,
        color: colorScheme === 'dark' ? theme.colors.textDark : theme.colors.textLight,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
```

### Inject a Context provider above markdown content

```tsx
const ChatContextTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <ChatToolbarContext.Provider value={{ showCopyButtons: true }}>
    <div ref={ref} style={{ fontSize, ...style }}>
      {children}
    </div>
  </ChatToolbarContext.Provider>
);
```

Any custom component rendered inside `<AIMarkdown>` can read `ChatToolbarContext` — this composes cleanly with [Metadata Context](metadata-context.md), though `metadata` is the preferred channel for app data that isn't already a Context.

### Add ARIA landmarks for screen readers

```tsx
const A11yTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <article ref={ref} role="article" aria-label="Assistant message" style={{ fontSize, ...style }}>
    {children}
  </article>
);
```

### Add a `display: contents` wrapper for grid layout

When the markdown lives inside a parent grid (e.g. chat messages in a row layout), the default `<div>` wrapper can disrupt grid placement. `display: contents` makes the wrapper transparent to grid layout:

```tsx
const GridFriendlyTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <div ref={ref} style={{ display: 'contents', fontSize, ...style }}>
    {children}
  </div>
);
```

> `display: contents` removes the wrapper’s layout box. Check the target browser’s accessibility behavior, and use a real layout box with the built-in cursor, whose coordinates depend on its content root. This pattern is for layouts that do not require that cursor geometry.

---

<span id="multiple-variants-via-class-names"></span>

## Multiple variants via attributes

The default shell writes `variant` and `colorScheme` to its root as data attributes:

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="--aimd-font-size-root: 0.9375rem"
>
  <!-- markdown content -->
</div>
```

To show the same answer in a compact chat bubble and in a wide report, keep that shell and give each place its own variant. With `@ai-markdown/styles/markdown.css` imported, override only what differs:

```css
[data-aimd-variant='compact'] {
  --aimd-line-height: 1.4;
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 0.75);
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 1.5);
}
[data-aimd-variant='report'] {
  --aimd-line-height: 1.75;
}
.aimd-typography-root[data-aimd-variant='report'] {
  max-width: 70ch;
  margin-inline: auto;
}
```

```tsx
<AIMarkdown content={answer} variant="compact" fontSize="0.875rem" />
<AIMarkdown content={answer} variant="report" fontSize="1.0625rem" colorScheme={scheme} />
```

```vue
<AIMarkdown :content="answer" variant="compact" font-size="0.875rem" />
<AIMarkdown :content="answer" variant="report" font-size="1.0625rem" :color-scheme="scheme" />
```

The variables also reach the rich components in that instance, whose roots carry the same attributes. The `max-width` rule names the shell's class so that it does not apply to those roots. A custom shell emits the attributes itself; see [reusing the default stylesheet](#reusing-the-default-stylesheet-with-a-custom-wrapper).

The `variant` prop is typed as `'default' | (string & {})` — literal `'default'` plus any string. Pass anything you want; the type keeps `'default'` in IDE autocompletion without locking out arbitrary values.

---

## The `ExtraStyles` slot

`ExtraStyles` is a second, optional wrapper rendered _inside_ the typography wrapper but _outside_ the rendered markdown:

```text
<Typography>
  <ExtraStyles>            // ← optional
    <AIMarkdownContent />
  </ExtraStyles>
</Typography>
```

Use it for CSS scope that should be **co-located with the rendered markdown** but **independent of typography theming**. The Mantine package uses it to scope `@mantine` CSS variable overrides without polluting the typography wrapper.

```tsx
import type { AIMarkdownExtraStylesComponent } from '@ai-markdown/react';

const MyExtraStyles: AIMarkdownExtraStylesComponent = ({ children }) => (
  <div className="my-markdown-extra-scope">{children}</div>
);

<AIMarkdown content={c} ExtraStyles={MyExtraStyles} />;
```

Use `defineTheme({ ExtraStyles: QuoteScope })` in Vue. The `QuoteScope.vue` component can wrap the default slot in a single element to scope its CSS.

```vue
<template>
  <div class="my-markdown-extra-scope"><slot /></div>
</template>
```

---

## Mantine: extending vs replacing

`@ai-markdown/react-mantine` ships:

- `MantineAIMarkdownTypography` — Mantine's `<Typography>` with `w="100%"` and `fz={fontSize}`
- `MantineAIMDefaultExtraStyles` — `<div className="aimd-mantine-extra-styles">` that activates the package's em-based CSS overrides

Both are exported. You can re-use them, wrap them, or replace them:

```tsx
import type { AIMarkdownTypographyComponent } from '@ai-markdown/react';
import MantineAIMarkdown, { MantineAIMarkdownTypography } from '@ai-markdown/react-mantine';

// Wrap Mantine's typography (e.g. to add an outer container)
const WrappedTypography: AIMarkdownTypographyComponent = (props) => (
  <div className="my-outer">
    <MantineAIMarkdownTypography {...props} />
  </div>
);

<MantineAIMarkdown content={c} Typography={WrappedTypography} />;
```

---

## Footguns

### Forgetting to spread `style`

Setting only CSS `font-size` leaves prose rules that read `--aimd-font-size-root` using the stylesheet default or an ancestor’s value. Forward `style` to give those rules the instance’s font size.

```tsx
// ⚠️ Missing the style spread — descendant CSS variables won't apply.
const Broken: AIMarkdownTypographyComponent = ({ children, ref, fontSize }) => (
  <div ref={ref} style={{ fontSize }}>
    {children}
  </div>
);

// ✅ Spread style after your own properties (or before — order doesn't matter here).
const Fixed: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <div ref={ref} style={{ fontSize, ...style }}>
    {children}
  </div>
);
```

### Changing the rendered root element on every render

The built-in typography component is memoized, but the React adapter does not automatically wrap every caller-provided slot in `memo`. React identifies a component by its function or class reference. Recreating that reference changes the component type, so React can unmount the old subtree and mount a new one, discarding state and caches. Define the slot at module scope; add `memo` only when its prop usage benefits from it.

```tsx
// ⚠️ A new MyTypography reference every render = full re-render of the markdown tree.
function App() {
  const MyTypography: AIMarkdownTypographyComponent = ({ children }) => <div>{children}</div>;
  return <AIMarkdown content={c} Typography={MyTypography} />;
}

// ✅ Module-scope.
const MyTypography: AIMarkdownTypographyComponent = ({ children, ref, fontSize, style }) => (
  <div ref={ref} style={{ fontSize, ...style }}>
    {children}
  </div>
);
function App() {
  return <AIMarkdown content={c} Typography={MyTypography} />;
}
```

### Don't spread `...props` blindly onto the root if you also override children

Forward the HTML attributes you intend to expose, not the entire slot-prop object. `fontSize`, `variant`, and `colorScheme` are component configuration, not native `<div>` attributes. Supplying children both in a spread and as JSX children is redundant; it does not make the wrapper disappear.

```tsx
// Avoid forwarding component-only configuration as DOM attributes.
const Broken: AIMarkdownTypographyComponent = (props) => <div {...props}>{props.children}</div>;

const Explicit: AIMarkdownTypographyComponent = ({ children, ref, fontSize, variant, colorScheme, style }) => (
  <div ref={ref} style={{ fontSize, ...style }} data-aimd-variant={variant} data-aimd-color-scheme={colorScheme}>
    {children}
  </div>
);
```

If you add custom inline values that overlap the injected `style`, choose a spread order deliberately. `style={{ ...ownStyles, ...style }}` preserves the React adapter's injected values. Reversing the order lets your values replace them; that is appropriate only when you intend to take responsibility for the sizing contract.

## Children, DOM structure, and cursor placement

Render `{children}` verbatim. Do not call `Children.only`, assume that the child is `<AIMarkdownContent>`, or clone it to attach a ref. React supplies a Fragment containing the content and cursor slot. `ExtraStyles`, when present, receives that same group.

The built-in cursor finds its content root through its DOM parent. Keep the cursor and rendered blocks beneath the same real element. Wrapping the entire group in one `<div>` works; moving selected children into separate containers or portals can make detection inspect the wrong subtree. A `display: contents` root can help a grid, but it has no ordinary layout box for the cursor's coordinate calculations. Use a regular layout element when combining custom typography with the built-in cursor.

The actual structure is:

- `Typography` root
  - `ExtraStyles` root, when supplied
    - The rendered Markdown blocks
    - A hidden source-tail signal, when needed
    - `streamingCursor`, while `streaming` is true

`ExtraStyles` receives children only. It can read the narrow theme hook if it needs theme data; it does not receive the typography `style` object as a prop. CSS variables reach it through inheritance from the typography root.

## Reusing the default stylesheet with a custom wrapper

Import `@ai-markdown/styles/markdown.css`, then give your root the `aimd-typography-root` class for the default element rules. Set the variant and color-scheme attributes to select shared tokens and forward the inline `style` for the font-size anchor. A custom shell can supply its own element rules. Built-in React and Vue rich components read all three theme values independently from context.

```tsx
const CompatibleTypography: AIMarkdownTypographyComponent = ({
  children,
  ref,
  fontSize,
  variant,
  colorScheme,
  style,
}) => (
  <article
    ref={ref}
    className="aimd-typography-root"
    data-aimd-variant={variant}
    data-aimd-color-scheme={colorScheme}
    aria-label="Assistant message"
    style={{ fontSize, ...style }}
  >
    {children}
  </article>
);
```

In Vue, add `class="aimd-typography-root"` to the `<article>` of `ArticleShell.vue` [above](#the-typography-contract). It already emits both attributes, and the inline anchor falls through to it.

Every variant receives the shared size, spacing and typography tokens. Override only the values that differ on `[data-aimd-variant='compact']` or the selector for your variant. A custom color-scheme string starts from the light colors; override the ones that differ on `[data-aimd-color-scheme='<name>']`. Test the wrapper with nested lists, blockquotes containing code, formulas inside headings, and a streaming tail; these expose inheritance and child-layout mistakes that plain prose does not.

Implementation references: [`defs.ts`](../../../../packages/react/src/defs.ts), [`Default.tsx`](../../../../packages/react/src/components/typography/Default.tsx), and the `contentBody` composition in [`index.tsx`](../../../../packages/react/src/index.tsx).

## Wrapping inside a chat bubble

Chat hosts often style plain-text messages with inherited wrapping properties. The default typography root resets them so they do not leak into rendered Markdown:

```css
.aimd-typography-root {
  white-space: normal;
  word-break: normal;
  overflow-wrap: anywhere;
}
.aimd-typography-root :where(table) {
  overflow-wrap: break-word;
}
```

- `white-space: normal`: an inherited `pre-wrap` would show the newlines between rendered blocks as blank lines.
- `word-break: normal`: an inherited `break-all` would split ordinary words at any character.
- `overflow-wrap: anywhere`: a long URL or inline-code identifier wraps even when the bubble is a `flex: 1` item or a `1fr` grid track without `min-width: 0`. `anywhere` lowers the min-content width; `break-word` would let one token stretch the whole row.
- Tables use `break-word`, which keeps column widths readable. A wide table can still be wider than a narrow bubble. If the bubble must never grow, give it `min-width: 0` (or use `minmax(0, 1fr)` for the grid track).

Korean applications that rely on `word-break: keep-all` can restore it after the stylesheet with `.aimd-typography-root { word-break: keep-all; }`. The Mantine `ExtraStyles` root applies the same reset. A custom shell that does not use the `aimd-typography-root` class receives none of these rules, so copy them if your host sets these properties.
