# Incomplete Markdown

While content is streaming, its end is often incomplete: a formula without its closing `$`, or half a link. Formulas are previewed automatically. For other syntax, turn on repair with `createRemendPreprocessor`.

- **Formulas** - typeset while they are being written. On by default.
- **Bold, links and code** - closed for display with the preprocessor. Off by default.
- **Images** - replaced by a placeholder until the address is complete. Part of the same preprocessor.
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

Create the array once at module level, not during render. To use it with smooth output, see the [complete example](smooth-streaming.md#complete-example).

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
- An unfinished image shows its alternative text instead of the placeholder.
- An unfinished formula returns to source text in both cases. See [Formulas](#formulas).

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
| `![A lake](https://exam`       | The source text                                         | The [image placeholder](#images) |
| `x <div`                       | x \<div                                                 | x                                |

These need no repair:

| Content                        | Display while streaming                                                |
| ------------------------------ | ---------------------------------------------------------------------- |
| Paragraphs, headings and lists | The text so far                                                        |
| [Code blocks](code-blocks.md)  | A block that grows line by line                                        |
| [Tables](tables.md)            | Text until the line below the header is complete, then a growing table |
| [Diagrams](diagrams.md)        | The source, then the last drawing that worked                          |

## Formulas

Formulas are previewed while `streaming` is `true`:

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

| Opened with          | Display                                    |
| -------------------- | ------------------------------------------ |
| `$` in a line        | The source text                            |
| `$$` on its own line | Nothing. The text before it stays          |
| A `math` code fence  | The formula as it stands, or a KaTeX error |

## Images

With repair, an image without its complete address shows a **Generating…** label. The download starts when the address is complete.

- The label styles are part of `@ai-markdown/styles/markdown.css` and the Mantine stylesheet.
- To translate the label or add loading and error states, use the [image component](images.md).

For a placeholder of your own, check `data-status`:

<!-- framework-tabs -->

**React**

```tsx
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

const AnswerImage: NonNullable<AIMarkdownCustomComponents['img']> = ({ node, ...props }) => {
  const generating = 'data-status' in props && props['data-status'] === 'generating';
  return generating ? <span role="status">Loading image…</span> : <img {...props} />;
};

export const components = { img: AnswerImage } satisfies AIMarkdownCustomComponents;
```

**Vue**

```vue
<!-- AnswerImage.vue, registered as { img: AnswerImage } -->
<script setup lang="ts">
defineOptions({ inheritAttrs: false });
</script>

<template>
  <span v-if="$attrs['data-status'] === 'generating'" role="status">Loading image…</span>
  <img v-else v-bind="$attrs" />
</template>
```

<!-- /framework-tabs -->

- If repair stays on after streaming ends, an unfinished image keeps `data-status`. Check `streaming` as well.
- A `sanitizeSchema` written from scratch must allow `data-status` on `img`. `extendSanitizeSchema` keeps it.

## Options

`createRemendPreprocessor` accepts the options of [`remend`](https://www.npmjs.com/package/remend). For example, turn off image placeholders:

```ts
const REPAIR = [createRemendPreprocessor({ images: false })];
```

- `linkMode` is `'text-only'` by default. With `'protocol'`, an unfinished link gets the address `streamdown:incomplete-link`. [Allow that protocol](url-sanitization.md#allowing-a-custom-scheme) and render it yourself.
- `katex` and `inlineKatex` are not available, because formulas have their own preview.

## Performance

An update with an added marker parses the whole message instead of the new part. [Incremental parsing](rendering-and-performance.md) resumes when the real marker arrives.
