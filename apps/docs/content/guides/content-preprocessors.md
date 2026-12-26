# Content preprocessing

`contentPreprocessors` changes the text before it is parsed. Each function receives the full output of the previous step and returns a string.

- **Runs in order** - your functions run after [built-in preprocessing](#execution-order), in array order.
- **Runs on content changes** - each function must handle incomplete text.
- **`content` stays unchanged** - keep saving and copying your original text.

<span id="strip-yaml-frontmatter"></span>

## Usage

### Remove frontmatter

This function hides the YAML header while it arrives. The first `---` line opens the header and the next one closes it.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { type AIMDContentPreprocessor } from '@ai-markdown/react';

const HEADER = /^---\r?\n(?:[^\r\n]*\r?\n)*?---(?:\r?\n|$)/;
const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  // The first line can still be incomplete, such as `--`.
  if (!/^(?:-{1,3}\r?$|---\r?\n)/.test(content)) return content;
  return HEADER.test(content) ? content.replace(HEADER, '') : '';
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
const HEADER = /^---\r?\n(?:[^\r\n]*\r?\n)*?---(?:\r?\n|$)/;
const stripFrontmatter: AIMDContentPreprocessor = (content) => {
  // The first line can still be incomplete, such as `--`.
  if (!/^(?:-{1,3}\r?$|---\r?\n)/.test(content)) return content;
  return HEADER.test(content) ? content.replace(HEADER, '') : '';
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

| Text so far                      | Rendered                                   |
| -------------------------------- | ------------------------------------------ |
| `--`                             | Nothing                                    |
| `---⏎title: Rep`                 | Nothing, the header is incomplete          |
| `---⏎title: Report⏎---`          | Nothing, the header ends the text          |
| `---⏎title: Report⏎---⏎# Result` | The heading "Result"                       |
| `---⏎---⏎# Result⏎⏎---`          | The heading "Result" and a horizontal rule |
| `# Result`                       | The heading "Result"                       |

- `⏎` stands for a newline, `\n` or `\r\n`.
- If the first line contains only `---`, the function treats it as a header even if you meant a horizontal rule. It removes everything through the next line containing only `---`.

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
- **Incomplete text** - test every prefix of a message, then replace it with another message.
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

- The pattern requires the URL to end in an ASCII letter, a digit, `_` or `/`. It leaves `https://example.com/a(b)然后` unchanged.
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

The included preprocessor `createRemendPreprocessor` repairs unfinished syntax and shows a placeholder for unfinished inline images it recognizes. See [Incomplete Markdown](incomplete-markdown.md).

<span id="leading-byte-order-marks"></span>

## Execution order

1. Byte order marks at the start are removed.
2. Formulas are normalized, if `math` is on. `$x$` becomes `$$x$$`.
3. Your functions run in list order.

An empty `content` skips all steps. If normalization produces an empty string, your first function still receives it.

### Callbacks and the formula preview

- The [formula preview](incomplete-markdown.md#formulas) runs separately. Functions never receive temporary markers.
- While a top-level formula opened by `$$` on its own line is unfinished, functions receive only the text before it.
- The preview can show a formula that a function has not seen. To limit what is displayed, shorten `content` itself.
- If a function moves a formula into another context, such as a code block, the preview is skipped.

<span id="math-normalization-details"></span>
<span id="formula-normalization"></span>

For the rules of step 2, see [Formula normalization](markdown-features.md#formula-normalization).

Source: [`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts), [`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) and [`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts).
