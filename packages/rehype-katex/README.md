# @ai-markdown/rehype-katex

Render inline and display math in a [rehype](https://github.com/rehypejs/rehype) tree with the KaTeX installed by your application. Works with unified, independently of ai-markdown and its framework adapters.

The ai-markdown React, Vue and Mantine renderers already include this plugin. If you use one of them, read [Math and incomplete input](https://ai-markdown.github.io/docs/guides/markdown-features/#math-and-incomplete-input) instead.

## Install

```sh
npm install @ai-markdown/rehype-katex katex@^0.19
```

Use Node.js 22.12 or later. The package provides ESM, CommonJS and TypeScript declarations. KaTeX is a required peer (`^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`). Prefer a current patched release for new projects. Use the same KaTeX version on the server and in the browser. For HTML output, load its stylesheet once in your client entry.

```js
import 'katex/dist/katex.min.css';
```

The stylesheet belongs to KaTeX. Without it a formula can appear twice, once as MathML and once as unstyled text.

## Render Markdown

Install the Markdown pipeline for this example with `npm install unified remark-parse remark-math remark-rehype rehype-stringify`.

```js
import rehypeKatex from '@ai-markdown/rehype-katex';
import rehypeStringify from 'rehype-stringify';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

const markdown = String.raw`Take $x \in \RR$.

$$
\int_0^1 x^2\,dx = \frac{1}{3}
$$`;

const file = unified()
  .use(remarkParse)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeKatex, { macros: { '\\RR': '\\mathbb{R}' } })
  .use(rehypeStringify)
  .processSync(markdown);

console.log(String(file));
```

The first formula becomes a `span.katex` inside the paragraph. The second becomes a `span.katex-display` on its own line.

## API

The default export accepts [KaTeX options](https://katex.org/docs/options.html). Import the `Options` type from this package. The plugin chooses `displayMode` from the markup and controls `throwOnError` to recover from invalid input.

- `math-inline` and `math-display` mark inline and display math. Display takes precedence.
- A fenced `math` block produces `pre > code.language-math`. The plugin replaces the entire block with display math. A standalone `language-math` marker defaults to inline.
- Errors appear in `file.messages` with source `rehype-katex`. Rendering continues with a visible fallback.

Omit `macros` to keep formulas independent. Pass `macros: {}` or a map of initial definitions to share global definitions such as `\gdef` within a document. With the default `macroScope: 'document'`, each processor run starts with a fresh copy of that map.

For untrusted Markdown, keep KaTeX's default trust policy. If using rehype-sanitize, run it before this plugin and allow the math marker classes on code elements.

## Migrating from rehype-katex

Change the import to `@ai-markdown/rehype-katex` and declare KaTeX directly. The default export and `Options` type follow 7.0.1. The named export also works from CommonJS.

```js
const { rehypeKatex } = require('@ai-markdown/rehype-katex');
```

The plugin loads the host renderer. Other packages in a Markdown stack may have their own KaTeX dependencies. Changing the renderer version may change the generated markup and class names. In particular, 0.18 introduced the `katex-` prefix on several internal classes.

If your application relied on 7.0.1 writing definitions back into your `macros` object, pass `{ macros, macroScope: 'shared' }` to keep that behavior. Use a separate map for each independent set of documents. Avoid sharing it across users or requests.

Replacing a math fence now skips its remaining children, so they cannot trigger extra callbacks or diagnostics. Callback failures are reported even when the thrown value cannot be converted to a string.

## Credits

TypeScript port of [rehype-katex 7.0.1](https://github.com/remarkjs/remark-math/tree/rehype-katex@7.0.1/packages/rehype-katex) by Junyoung Choi and contributors. Distributed under the [MIT license](./LICENSE).
