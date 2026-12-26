# Incomplete Markdown

A streaming message can end in the middle of a formula or a link. Formulas are previewed automatically. To repair other unfinished syntax, use `createRemendPreprocessor`.

- **Formulas** - typeset while they are being written. On by default.
- **Bold, links and inline code** - repaired for display. Off by default.
- **Images** - the preprocessor shows a placeholder for unfinished inline images it recognizes.
- **Source unchanged** - your `content` is never modified.

## Usage

Pass the preprocessor while content is streaming, and remove it at the end:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/react';

const REPAIR = [createRemendPreprocessor()];

export function RepairedMessage({ content, pending }: { content: string; pending: boolean }) {
  return <AIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? REPAIR : undefined} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { createRemendPreprocessor } from '@ai-markdown/vue';

defineProps<{ content: string; pending: boolean }>();
const REPAIR = [createRemendPreprocessor()];
</script>

<template>
  <AIMarkdown :content="content" :streaming="pending" :content-preprocessors="pending ? REPAIR : undefined" />
</template>
```

**React + Mantine**

```tsx
import { createRemendPreprocessor } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const REPAIR = [createRemendPreprocessor()];

export function RepairedMessage({ content, pending }: { content: string; pending: boolean }) {
  return (
    <MantineAIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? REPAIR : undefined} />
  );
}
```

<!-- /framework-tabs -->

Create the array once at module level in React or in `<script setup>` in Vue. To use it with smooth output, see the [complete example](smooth-streaming.md#complete-example).

### Turn repair off at the end

Complete text can contain a single marker on purpose. Repair would make the end of `Pass **kwargs to the function.` bold, and show `Index a[0` as Index a0.

### Stopped messages

If a message is stopped inside bold text or a link, removing repair brings the source back, such as `**the imp` or `[the guide](https://exam`. To keep the repaired display, leave repair on for these messages:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdown content={content} streaming={pending} contentPreprocessors={pending || stopped ? REPAIR : undefined} />
```

**Vue**

```vue
<AIMarkdown :content="content" :streaming="pending" :content-preprocessors="pending || stopped ? REPAIR : undefined" />
```

<!-- /framework-tabs -->

- Save `stopped` with the message, so that it looks the same when loaded again.
- With repair still on, the default renderer shows an unfinished image as an `img` with `alt` and no `src`. [MarkdownImage](images.md) shows an error.
- Formula previews end either way. The [opening delimiter](#formulas) determines what remains visible.

<span id="what-the-reader-sees"></span>

## Supported syntax

| Source                         | Without repair                                          | With repair                      |
| ------------------------------ | ------------------------------------------------------- | -------------------------------- |
| `Read **the imp`               | Read \*\*the imp                                        | Read **the imp**                 |
| `Read *the imp`                | Read \*the imp                                          | Read _the imp_                   |
| ``Run `pnpm bu``               | Run \`pnpm bu                                           | Run `pnpm bu`                    |
| `A ~~wrong`                    | A \~~wrong                                              | A ~~wrong~~                      |
| `See [the gui`                 | See \[the gui                                           | See the gui                      |
| `See [the guide](https://exam` | See \[the guide\]( followed by a link to `https://exam` | See the guide                    |
| `![A lake](https://exam`       | !\[A lake\]( followed by a link to `https://exam`       | The [image placeholder](#images) |
| `x <div`                       | x \<div                                                 | x                                |

These need no repair:

| Content                        | Display while streaming                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| Paragraphs, headings and lists | The text so far                                                                        |
| [Code blocks](code-blocks.md)  | A block that grows line by line                                                        |
| [Tables](tables.md)            | Text until the line below the header is complete, then a growing table                 |
| [Diagrams](diagrams.md)        | With a diagram component, a waiting message or the source, then the last valid diagram |

## Formulas

With `math` enabled (the default), set `streaming` to `true` to preview formulas. For display math, put the opening and closing `$$` on separate lines.

| Source                  | `streaming` | Display                                      |
| ----------------------- | ----------- | -------------------------------------------- |
| `Mean: $\frac{a`        | `true`      | The numerator                                |
| `Mean: $\frac{a+b}{c`   | `true`      | The typeset fraction                         |
| `Mean: $\frac{a+b}{c}$` | `true`      | The complete formula, with accessible MathML |
| `Mean: $\frac{a+b}{c`   | `false`     | The source text                              |

- Prices such as `$5` and partial commands such as `\fra` wait for more text.
- The preview starts after the component is mounted.
- Inside unfinished bold or italic text, repair hides the preview until the formula closes.

When streaming stops inside a formula:

| Opened with                           | Display                                           |
| ------------------------------------- | ------------------------------------------------- |
| `$` in a line                         | The source text                                   |
| `$$` on its own line at the top level | The formula disappears. The text before it stays. |
| `> $$` or `- $$`                      | The formula as it stands, or a KaTeX error        |
| A `math` code fence                   | The formula as it stands, or a KaTeX error        |

## Images

While streaming, repair shows **Generating…** for an unfinished inline image such as `![A lake](https://exam`. The browser can start downloading once the closing `)` arrives and the URL is allowed.

- `![A lake]` on its own stays as text unless it has a matching definition.
- A reference-style image can start downloading as soon as its definition is valid, even if the next update extends the URL.
- The label styles are part of `@ai-markdown/styles/markdown.css` and the Mantine stylesheet.
- To translate the label or add loading and error states, use the [image component](images.md).

For a placeholder, a [custom `img` component](custom-components.md#replace-an-element) receives `data-status="generating"` and no `src`. If repair stays on after the message stops, the marker remains. Use `streaming` to switch from the placeholder to the alternative text.

<!-- framework-tabs -->

**React**

```tsx
import { type AIMarkdownCustomComponents, useAIMarkdownState } from '@ai-markdown/react';

const AnswerImage: NonNullable<AIMarkdownCustomComponents['img']> = ({ node: _node, ...props }) => {
  const { streaming } = useAIMarkdownState();
  if (!('data-status' in props) || props['data-status'] !== 'generating') return <img {...props} />;
  if (!streaming) return <span>{props.alt}</span>;
  return (
    <span role="status" data-aimd-cursor="deny">
      Generating image…
    </span>
  );
};

export const components = { img: AnswerImage } satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<!-- AnswerImage.vue, registered as { img: AnswerImage } -->
<script setup lang="ts">
import { useAIMarkdownState } from '@ai-markdown/vue';

defineOptions({ inheritAttrs: false });
const state = useAIMarkdownState();
</script>

<template>
  <img v-if="$attrs['data-status'] !== 'generating'" v-bind="$attrs" />
  <span v-else-if="state.streaming" role="status" data-aimd-cursor="deny">Generating image…</span>
  <span v-else>{{ $attrs.alt }}</span>
</template>
```

<!-- /framework-tabs -->

If you write your own `sanitizeSchema` or replace `attributes.img` in `extendSanitizeSchema`, include `['dataStatus', 'generating']` in `attributes.img`. The schema uses `dataStatus` and the component receives `data-status`.

## Options

`createRemendPreprocessor` uses [`remend`](https://www.npmjs.com/package/remend). In `remend` 1.5.2, links and images share a repair step. Set both options to `false` to disable it.

```ts
const REPAIR = [createRemendPreprocessor({ images: false, links: false })];
```

- `linkMode` is `'text-only'` by default. With `'protocol'`, an unfinished link gets the address `streamdown:incomplete-link`. [Allow that protocol](url-sanitization.md#allowing-a-custom-scheme) and render it yourself.
- `katex` and `inlineKatex` are not available, because formulas have their own preview.

## Performance

When repair changes text from the previous update, the parser usually processes the whole message again. [Incremental parsing](rendering-and-performance.md) can resume once updates only append to the processed text.
