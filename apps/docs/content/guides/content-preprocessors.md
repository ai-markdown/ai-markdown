# Change text before parsing

Some sources add things that are not Markdown: a metadata header, a marker at the end, a link syntax of their own. A content preprocessor is a function that receives the complete text and returns the text to parse.

<span id="strip-yaml-frontmatter"></span>

## Remove a header

This function removes a YAML header such as `title: Report` between two `---` lines:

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

`⏎` stands for a newline. The unfinished header is visible for a moment, because the function cannot know yet whether a closing line will arrive. If that matters, hold the header back before you pass `content`. For `\r\n` line endings, add them to both checks.

<span id="keep-the-original-separate-from-the-parsed-text"></span>
<span id="reference-stability"></span>
<span id="footguns-1"></span>
<span id="mutating-shared-state-inside-a-preprocessor"></span>
<span id="preprocessor-that-depends-on-streaming-state"></span>
<span id="preprocessor-thats-expensive-on-long-inputs"></span>
<span id="verification-and-source-locations"></span>

## Rules for your function

- **Return the same result for the same text.** It runs again on every update, and React may run it for a render that is never shown. Do not count or store anything in it.
- **Expect incomplete text.** Test it with every beginning of a real answer, not only with the finished one.
- **Create the list once**, outside render, as above. With a new list on every render, your functions [run again](rendering-and-performance.md#keep-options-stable) even if the text is the same.
- **Keep it fast.** It receives the whole answer each time, not only the new part.
- **Do slow or asynchronous work first**, and pass the result as `content`.

Your `content` is not modified. Save and copy that, not the changed text, and add the next piece to it.

<span id="recipes"></span>
<span id="normalize-curly-quotes-back-to-straight"></span>
<span id="convert-nnn-too-many-blank-lines-to-standard-paragraph-breaks"></span>

## More examples

<span id="replace-wikilink-syntax-with-standard-markdown-links"></span>

### Links in double brackets

```ts
const wikiLinks: AIMDContentPreprocessor = (content) =>
  content.replace(/\[\[([^\]]+)\]\]/g, (_, name) => `[${name}](/wiki/${encodeURIComponent(name)})`);
```

`See [[Release notes]].` becomes a link to `/wiki/Release%20notes`. The link still passes the [safety checks](url-sanitization.md) and your own link component.

<span id="translate-llm-specific-markers-end-of-stream-citation-tags-etc"></span>

### Markers from the model

```ts
const stripStreamMarkers: AIMDContentPreprocessor = (content) =>
  content.replace(/\[end of stream\]\s*$/i, '').replace(/<\/citation>/g, '');
```

<span id="auto-link-bare-urls-that-the-model-emitted-without-"></span>

### Chinese text directly after a URL

Most bare URLs need no function. A final period stays outside the link in `see https://example.com.`, and so does the comma in `见 https://example.com，然后`. Only text attached directly to the address joins the link, as in `见https://example.com然后`. If your addresses never contain Chinese characters, separate them:

```ts
// Matches only when Han text, or one ASCII punctuation mark and Han text, directly follows the URL.
const GLUED_URL = /(?<![<([\w])https?:\/\/[!#-;=?-~]*[\w/](?=[.,;:!?]?\p{Script=Han})/gu;
const separateGluedUrls: AIMDContentPreprocessor = (content) => content.replace(GLUED_URL, '<$&>');
```

The example becomes `见<https://example.com>然后`. The cost is that `https://zh.wikipedia.org/wiki/数学` is cut before `数学`, and an address in a code block is changed too.

<span id="multi-step-pipeline"></span>

### Several steps

Put the functions in one list. Each receives the result of the one before it: `[stripFrontmatter, stripStreamMarkers, wikiLinks]`.

<span id="when-a-preprocessor-is-the-wrong-tool"></span>

## When not to use it

A preprocessor sees text only. It cannot tell a code block from a paragraph, so the double-bracket example changes both lines here:

````markdown
See [[Release notes]].

```text
[[Release notes]]
```
````

| You want to change                                  | Use                                                                                                                                    |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Text in a format you control                        | A preprocessor                                                                                                                         |
| How a link, image or other element looks or behaves | A [custom component](custom-components.md)                                                                                             |
| Quotes, spacing, marks or definition lists          | [`enginePlugins`](markdown-features.md#selectable-engine-plugins)                                                                      |
| Bold text or links that are not finished yet        | [Unfinished content](unfinished-content.md)                                                                                            |
| New syntax that must respect code blocks            | Your own renderer on the [engine](../../../../packages/engine/README.md); the React and Vue components accept only the shipped plugins |

<span id="start-with-an-unfinished-answer"></span>
<span id="stream-only-repair-with-explicit-completion-behavior"></span>
<span id="built-in-optional-streaming-tail-repair-createremendpreprocessor"></span>
<span id="streaming-images"></span>
<span id="interactions-with-the-streaming-optimizations"></span>
<span id="footguns"></span>

### Unfinished answers

The library ships one preprocessor, `createRemendPreprocessor`. It closes unfinished text and shows a placeholder for unfinished images while an answer is being written. See [Close unfinished text](unfinished-content.md#close-unfinished-text) and [Images](unfinished-content.md#images).

<span id="execution-order"></span>
<span id="leading-byte-order-marks"></span>

## What runs before your function

React and Vue first remove byte order marks at the start of the text, then normalize formulas if `math` is on, and then call your functions. Your function therefore receives `Mean: $$x$$ ok` for the source `Mean: $x$ ok`. With `math` turned off, it receives the original text without the byte order marks. For empty text nothing runs.

### Callbacks and the formula preview

The [streaming formula preview](markdown-features.md#math-and-incomplete-input) runs separately. No preview marker or temporary TeX completion is passed to your callbacks. If a transform changes the context, for example by wrapping the source in a code fence, the renderer keeps the transformed result and skips the preview when the location is uncertain.

Returning the input unchanged preserves the preview. The preview never restores text your callback received and removed in the current frame. While a display opened by `$$` on its own line remains unclosed, your callback receives only the normalized text before it (possibly an empty string). The preview may still show the unfinished formula, even after a rewind. For excerpts or to limit what readers can see, trim or filter the raw input before passing it as `content`.

<span id="math-normalization-details"></span>

### How formulas are normalized

The built-in stage recognizes supported math delimiters and currency, protects code regions, normalizes bracket-delimited math, and escapes math pipes so they do not become GFM table separators. Inline `$x$` and `\(x\)` normalize to the inline `$$x$$` representation consumed by the configured `remark-math` instance (`singleDollarTextMath: false`). Display math uses line-oriented delimiters.

Known HTML tags are protected from math processing as well (`<span>$</span>100` keeps its dollar). A tag has to parse as one — CommonMark attribute syntax, with `>` allowed nowhere inside it — and never crosses a blank line, so `a<b` in prose does not shield the formula after it.

The literal-content tags `<code>`, `<pre>`, `<kbd>`, `<samp>`, `<math>` and `<svg>` protect their whole paired region, and an opening tag whose closer has not arrived protects everything after it to the end of the input. That is the streaming contract: the closer may still be on its way, and converting a `$` inside the region before it lands would rewrite bytes that later turn out to be code. The same rule applies to a tag that never closes, so in `Use the <code> tag. Then $x^2$` the formula stays literal text for the rest of the document. Mention such a tag as inline code (`` `<code>` ``) or escape it (`&lt;code&gt;`) and the math after it renders.

The stage is inert until the document contains a math delimiter: a `$`, `\[` or `\(` anywhere in the input. Other LaTeX commands are not triggers, because outside a delimited formula they are prose. One visible consequence: the underscore in `\text{a_b}` is escaped only once a delimiter exists somewhere in the document; before that, the input is returned unchanged, and the incremental preprocessor transforms the earlier text when the first delimiter arrives. Both entries produce the same bytes for the same complete input.

Inline math is line-local. A single `$` that is still unpaired when its line ends (`quoted in US$ per unit`) is literal text: it does not open a formula, and pipes on later lines — a table three paragraphs down — are left alone. Only an unpaired `$` on the last line of the input, the streaming tail, has the pipes after it escaped until the line completes.

With math enabled, the source grammar determines whether the formal input truncates an unclosed display. The `streaming` prop enables a separate display preview. It can therefore affect an incomplete static document too. Since the line-start fixes, a doubled dollar in the middle of a prose line is not treated as an opening display block merely because it is unpaired. Such a mid-line `$$` is also bounded by its paragraph, as in remark-math: if the paragraph ends (a blank line) before a closing `$$` arrives, it is literal text and does not pair with the opener of a later display block, so `It costs $$100 per month.` followed by a real `$$ … $$` block no longer truncates that block. Only a line-start `$$` runs on across blank lines, and only such a block, still open at the end of the input, is truncated.

When a display opens with `$$` on its own line, a closing `$$` at the end of the formula moves to its own line. If no valid closer follows, the preprocessor can also remove excess indentation from a standalone `$$` or recover a trailing `% $$`. A percent sign immediately after a digit displays literally, as in `r = 50% $$`. Recovery works at the end of a message and before the next line of text. A later valid closer takes precedence unless that would leave a separate display unpaired.

When a multiline display ends in `$$` or `\]` followed only by sentence punctuation, the punctuation stays outside the formula. A paragraph after `$$.` remains ordinary text. For matched environments such as `$$\begin{aligned}` through `\end{aligned}$$`, both commands stay in the formula body. The same holds for any formula text written on the opening `$$` line, such as `$$\frac{a}{b}` or `$$ E = mc^2` followed by more lines: TeX or an algebraic expression there becomes the first line of the formula, also in block quotes and list items, while plain words stay remark-math metadata (`$$ label`). The streaming preview shows the same lines.

For reliable streaming, put each display delimiter on its own line. In blockquotes and list items, keep the container prefix or indentation on both delimiter lines. Automatic recovery of misplaced closers does not cover blockquotes, a display that starts on a list marker line, deep list indentation, or a closing `$$` followed by prose on the same line.

A multiline display starting with `\[` at the beginning of a line keeps the formula text on that line when `\]` ends the last line. Paired `\[` and `\]` on their own lines can also enclose blank lines and indented math. In a table formula, `\verb|x|` keeps the literal `x` in one cell, including inside inline HTML such as `<b>`.

Inside a display formula, the `$$` in `\verb+$$+` is literal. A line containing `$$` in a Markdown indented code block is also code. The formula, following text and code block are preserved when a streamed message is opened again.

Each mounted React or Vue renderer owns an incremental LaTeX preprocessor. Appending indented lines reuses Markdown block parsing state. Replacing earlier text or changing `enginePlugins` resets the state. The result must match `preprocessLaTeX(text, { enginePlugins })` on the same complete input. Both paths enable definition lists by default, so an indented line inside a definition can still contain a formula. Your functions still receive the entire normalized string on every content change, so each full-string pass still has a cost.

Both adapters skip preprocessing for empty input. Render an empty-message placeholder in the application.

Source: [`preprocessors/index.ts`](../../../../packages/engine/src/preprocessors/index.ts), [`latex.ts`](../../../../packages/engine/src/preprocessors/latex.ts) and [`remend.ts`](../../../../packages/engine/src/preprocessors/remend.ts).
