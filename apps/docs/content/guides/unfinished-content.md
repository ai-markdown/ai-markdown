# Unfinished content

While an answer is being written, its last part is often incomplete: a formula without its closing `$`, a table without rows, half a link. This page shows what the reader sees at that moment and what you can change.

## What the reader sees

| Unfinished part                          | What appears                                                                 | What you can do                                |
| ---------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------- |
| Paragraph, heading or list               | The text so far                                                              | Nothing to set up                              |
| Code block                               | A code block that grows line by line                                         | [Code blocks](code-blocks.md)                  |
| Formula                                  | A [typeset preview](#formulas) while `streaming` is true                     | On by default with `math`                      |
| Bold, italic, inline code, strikethrough | The markers as text, such as `**the imp`                                     | [Close it for display](#close-unfinished-text) |
| Link                                     | The source text, such as `[the gui`                                          | [Close it for display](#close-unfinished-text) |
| Image                                    | The source text                                                              | [Show a placeholder](#images)                  |
| Table                                    | Plain text until the line below the header is complete, then a growing table | [Tables](tables.md)                            |
| Diagram                                  | Its source, then the last drawing that worked                                | [Diagrams](diagrams.md)                        |

Pass `streaming` while text is still arriving, and set it to false on completion, error and stop. The previews depend on it.

## Formulas

The preview needs no setup. It starts after the component is mounted.

| `content` so far        | `streaming` | What the reader sees                                        |
| ----------------------- | ----------- | ----------------------------------------------------------- |
| `Mean: $\frac{a`        | `true`      | Mean: and the numerator a                                   |
| `Mean: $\frac{a+b}{c`   | `true`      | Mean: and the typeset fraction, still a visual preview      |
| `Mean: $\frac{a+b}{c}$` | `true`      | The complete formula with its accessible MathML             |
| `Mean: $\frac{a+b}{c`   | `false`     | The source text `$\frac{a+b}{c`, because the answer stopped |

Prices such as `$5` and partial commands such as `\fra` wait for the next text.

If an answer stops inside a formula, the result depends on how the formula was opened. An inline formula returns to source text. A display opened by `$$` on its own line disappears, while the text before it stays. A `math` code fence is typeset as it stands and can show a KaTeX error. Keep the original text available for copying and retrying.

## Close unfinished text

`createRemendPreprocessor` adds the missing markers for display. Use it only while the answer is being written:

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

| `content` so far                                           | Without it                                            | With it                                   |
| ---------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------- |
| `Read **the imp`                                           | Read \*\*the imp                                      | Read **the imp**                          |
| `Read **the important** part and [the gui`                 | Read **the important** part and \[the gui             | Read **the important** part and the gui   |
| `Read **the important** part and [the guide](https://exam` | `[the guide](` as text, then a link to `https://exam` | Read **the important** part and the guide |

Your own `content` stays unchanged. Save and copy that text, and add the next piece to it.

### Turn it off at the end

The function guesses which markers are unfinished. Finished text can contain a single marker on purpose: `Pass **kwargs to the function.` would become bold after `**`, and `Index a[0` would lose its bracket. That is why the example passes it only while the answer is pending. When it is removed, the last part is shown exactly as written.

With [smooth output](smooth-streaming.md), use the `streaming` value returned by the hook for this decision, so that text stays closed until the last character is visible.

### Options

The function wraps [`remend`](https://www.npmjs.com/package/remend) and accepts its options, with two differences:

- **Links** show their text only (`linkMode: 'text-only'`). With `linkMode: 'protocol'`, an unfinished link gets the address `streamdown:incomplete-link`. You then have to [allow that protocol](url-sanitization.md#allowing-a-custom-scheme) and render it yourself.
- **Formulas** are left to the preview above. The options `katex` and `inlineKatex` are not available.

An unfinished HTML tag at the very end is hidden, so `x <div` shows `x`. A formula inside unfinished bold or italic text shows its source until it closes, because the added marker comes after it.

## Images

An image address is unusable until it is complete. With the function above, the reader sees a small **Generating…** label in its place. The download starts when the address is complete. If the answer ends first and you turn the function off as above, the source text appears again.

The label is part of `markdown.css` and of the Mantine stylesheet. To translate it, or to show a frame while loading and on errors, use the [image component](images.md). To draw your own, check `data-status`:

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

If you keep the function on after the answer ends, `data-status` stays on an image that never got its address. Check `streaming` as well, and show it as failed.

If you write a complete `sanitizeSchema` yourself, allow `data-status` on `img`, or build it with `extendSanitizeSchema`, which keeps it.

## Cost

An added marker is not part of your text, so the next update no longer only extends the previous one. Those updates parse the whole message again. Incremental parsing resumes when the marker really arrives. Usually this affects a small share of the updates.

Create the list of functions once, outside render, as in the example. See [Performance](rendering-and-performance.md#keep-options-stable).
