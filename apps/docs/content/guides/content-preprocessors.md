# Content preprocessing

`contentPreprocessors` changes the text before it is parsed. Each preprocessor is a function that receives the complete text and returns new text.

- **Runs in order** - each function receives the result of the one before it.
- **Runs on every update** - it must handle incomplete text.
- **`content` stays unchanged** - keep saving and copying your original text.

<span id="strip-yaml-frontmatter"></span>

## Usage

### Remove frontmatter

This function removes a YAML header between two `---` lines:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMDContentPreprocessor } from '@ai-markdown/react';

const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  if (!content.startsWith('---\n')) return content;
  const end = content.indexOf('\n---\n', 3);
  return end < 0 ? content : content.slice(end + 5);
};
const PREPROCESSORS = [stripFrontmatter];

export function Report({ text }: { text: string }) {
  return <AIMarkdown content={text} contentPreprocessors={PREPROCESSORS} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { type AIMDContentPreprocessor } from '@ai-markdown/vue';

defineProps<{ text: string }>();
const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  if (!content.startsWith('---\n')) return content;
  const end = content.indexOf('\n---\n', 3);
  return end < 0 ? content : content.slice(end + 5);
};
const PREPROCESSORS = [stripFrontmatter];
</script>

<template>
  <AIMarkdown :content="text" :content-preprocessors="PREPROCESSORS" />
</template>
```

**React + Mantine**

Use the React example with `MantineAIMarkdown` in place of `AIMarkdown`.

<!-- /framework-tabs -->

| Input                            | While streaming or complete                         |
| -------------------------------- | --------------------------------------------------- |
| `---⏎title: Report`              | The unfinished header is shown: a rule and its text |
| `---⏎title: Report⏎---⏎`         | Nothing; the header is complete and removed         |
| `---⏎title: Report⏎---⏎# Result` | The heading "Result"                                |

`⏎` stands for a newline. For `\r\n` line endings, add them to both checks.

<span id="keep-the-original-separate-from-the-parsed-text"></span>
<span id="reference-stability"></span>
<span id="footguns-1"></span>
<span id="mutating-shared-state-inside-a-preprocessor"></span>
<span id="preprocessor-that-depends-on-streaming-state"></span>
<span id="preprocessor-thats-expensive-on-long-inputs"></span>
<span id="verification-and-source-locations"></span>

## Guidelines

- **Pure** - return the same result for the same text, and do not store anything. React may call the function for a render that is never shown.
- **Synchronous** - do asynchronous work first and pass the result as `content`.
- **Incomplete text** - test with every prefix of a real message, not only the finished one.
- **Stable list** - [define it once](rendering-and-performance.md#keep-options-stable), outside render.
- **Fast** - it receives the whole text on every update, not only the new part.

<span id="recipes"></span>
<span id="normalize-curly-quotes-back-to-straight"></span>
<span id="convert-nnn-too-many-blank-lines-to-standard-paragraph-breaks"></span>

## More examples

<span id="replace-wikilink-syntax-with-standard-markdown-links"></span>

### Wiki links

`[[Release notes]]` becomes a link to `/wiki/Release%20notes`:

```ts
const wikiLinks: AIMDContentPreprocessor = (content) =>
  content.replace(/\[\[([^\]]+)\]\]/g, (_, name) => `[${name}](/wiki/${encodeURIComponent(name)})`);
```

<span id="translate-llm-specific-markers-end-of-stream-citation-tags-etc"></span>

### Remove model markers

```ts
const stripStreamMarkers: AIMDContentPreprocessor = (content) =>
  content.replace(/\[end of stream\]\s*$/i, '').replace(/<\/citation>/g, '');
```

<span id="auto-link-bare-urls-that-the-model-emitted-without-"></span>

### Separate URLs from Chinese text

In `见https://example.com然后`, the text after the URL becomes part of the link. This function separates them:

```ts
// Matches only when Han text, or one ASCII punctuation mark and Han text, directly follows the URL.
const GLUED_URL = /(?<![<([\w])https?:\/\/[!#-;=?-~]*[\w/](?=[.,;:!?]?\p{Script=Han})/gu;
const separateGluedUrls: AIMDContentPreprocessor = (content) => content.replace(GLUED_URL, '<$&>');
```

- A final period or fullwidth punctuation is already left out of the link and needs no function.
- Use it only if your URLs contain no unencoded Chinese characters. `https://zh.wikipedia.org/wiki/数学` is cut before `数学`.
- URLs inside code blocks are changed too.

<span id="multi-step-pipeline"></span>

### Combine preprocessors

```ts
const PREPROCESSORS = [stripFrontmatter, stripStreamMarkers, wikiLinks];
```

<span id="when-a-preprocessor-is-the-wrong-tool"></span>

## When to use it

A preprocessor sees plain text and cannot tell code from a paragraph. `wikiLinks` changes both lines here:

````markdown
See [[Release notes]].

```text
[[Release notes]]
```
````

| Goal                                     | Use                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| Text in a format you control             | A preprocessor                                                           |
| Look or behavior of an element           | [Custom components](custom-components.md)                                |
| Quotes, spacing, marks, definition lists | [`enginePlugins`](markdown-features.md#selectable-engine-plugins)        |
| Syntax that must respect code blocks     | Your own renderer on the [engine](../../../../packages/engine/README.md) |

<span id="start-with-an-unfinished-answer"></span>
<span id="stream-only-repair-with-explicit-completion-behavior"></span>
<span id="built-in-optional-streaming-tail-repair-createremendpreprocessor"></span>
<span id="streaming-images"></span>
<span id="interactions-with-the-streaming-optimizations"></span>
<span id="footguns"></span>

### Incomplete content

The included preprocessor `createRemendPreprocessor` closes unfinished text and shows a placeholder for unfinished images. See [Incomplete Markdown](incomplete-markdown.md).

<span id="leading-byte-order-marks"></span>

## Execution order

1. Byte order marks at the start are removed.
2. Formulas are normalized, if `math` is on. `$x$` becomes `$$x$$`.
3. Your functions run in list order.

Nothing runs for empty text.

### Callbacks and the formula preview

- The [formula preview](incomplete-markdown.md#formulas) runs separately. Functions never receive temporary markers.
- While a formula opened by `$$` on its own line is unfinished, functions receive only the text before it.
- The preview can show a formula that a function has not seen. To limit what is displayed, shorten `content` itself.
- If a function moves a formula into another context, such as a code block, the preview is skipped.

<span id="math-normalization-details"></span>

### Formula normalization

- **Delimiters** - `$x$` and `\(x\)` are inline formulas. `$$` and `\[ … \]` on their own lines are display formulas.
- **Protected** - code, HTML tags, and the content of `<code>`, `<pre>`, `<kbd>`, `<samp>`, `<math>` and `<svg>`. An unclosed tag of this kind protects everything after it. Write it as inline code to mention it in text.
- **Currency** - a single `$` without a partner on the same line stays text, as in `US$ per unit`.
- **Tables** - `|` inside a formula does not split the cell.
- **Unclosed display formulas** - removed from the formal output until the closing `$$` arrives. `$$` in the middle of a paragraph ends with that paragraph.
- **Misplaced closers** - `$$` at the end of the last formula line, or with extra indentation, is corrected. This does not cover block quotes, deeply indented lists, formulas that start on a list marker line, or a closing `$$` followed by text.
- **Punctuation** - a period after the closing `$$` or `\]` stays outside the formula.
- **First line** - TeX after the opening `$$`, such as `$$\frac{a}{b}`, belongs to the formula. Plain words there are metadata.

For reliable streaming, put each display delimiter on its own line. In block quotes and lists, keep the prefix on both lines.

Source: [`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts), [`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) and [`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts).
