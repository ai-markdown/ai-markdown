# @ai-markdown/rehype-katex

Render inline and display math in a [rehype](https://github.com/rehypejs/rehype) tree with the KaTeX installed by your application. Works with unified, independently of ai-markdown and its framework adapters.

## Install

```sh
npm install @ai-markdown/rehype-katex katex@^0.19
```

Use Node.js 22.12 or later. The package provides ESM, CommonJS and TypeScript declarations. KaTeX is a required peer. Use the same KaTeX version on the server and in the browser. For HTML output, load its stylesheet once in your client entry.

```js
import 'katex/dist/katex.min.css';
```

## Render Markdown

Install the Markdown pipeline for this example with `npm install unified remark-parse remark-math remark-rehype rehype-stringify`.

```js
import rehypeKatex from '@ai-markdown/rehype-katex';
import rehypeStringify from 'rehype-stringify';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

const file = unified()
  .use(remarkParse)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeKatex, { macros: { '\\RR': '\\mathbb{R}' } })
  .use(rehypeStringify)
  .processSync('Take $x \\in \\RR$.');

console.log(String(file));
```

## API

The default export accepts [KaTeX options](https://katex.org/docs/options.html). Import the `Options` type from this package. The plugin chooses `displayMode` from the markup and controls `throwOnError` to recover from invalid input.

- `math-inline` and `math-display` mark inline and display math. Display takes precedence.
- A fenced `math` block produces `pre > code.language-math`. The plugin replaces the entire block with display math. A standalone `language-math` marker defaults to inline.
- Errors appear in `file.messages` with source `rehype-katex`. Rendering continues with a visible fallback.

For untrusted Markdown, keep KaTeX's default trust policy. If using rehype-sanitize, run it before this plugin and allow the math marker classes on code elements.

## Credits

TypeScript port of [rehype-katex 7.0.1](https://github.com/remarkjs/remark-math/tree/rehype-katex@7.0.1/packages/rehype-katex) by Junyoung Choi and contributors. Distributed under the [MIT license](./LICENSE).
