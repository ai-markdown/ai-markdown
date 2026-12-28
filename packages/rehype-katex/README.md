# @ai-markdown/rehype-katex

[Documentation](https://ai-markdown.github.io/docs/plugins/rehype-katex/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/plugins/rehype-katex/) · [Math syntax](https://ai-markdown.github.io/docs/guides/markdown-features/#math)

[![@ai-markdown/rehype-katex latest](https://img.shields.io/npm/v/@ai-markdown/rehype-katex/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex?activeTab=versions)
[![@ai-markdown/rehype-katex monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/rehype-katex?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/rehype-katex)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/rehype-katex/LICENSE)

Render inline and display math in a [rehype](https://github.com/rehypejs/rehype) pipeline using your application's KaTeX. If a formula fails, the plugin shows a fallback and records the error in `file.messages`.

AI Markdown already includes this plugin for React, Vue and Mantine. See [Math](https://ai-markdown.github.io/docs/guides/markdown-features/#math) for those integrations.

## Install

For the complete Markdown-to-HTML example, install the parser, math syntax, HTML converter and serializer together.

```bash
pnpm add @ai-markdown/rehype-katex katex@^0.19 \
  unified remark-parse remark-math remark-rehype rehype-stringify
```

Already have a rehype pipeline that produces [math elements](#supported-markup)? Add just `@ai-markdown/rehype-katex` and a [compatible KaTeX version](#compatibility).

Import the matching stylesheet once in the app that displays the HTML. Without it, formulas can appear twice.

```js
import 'katex/dist/katex.min.css';
```

<span id="render-markdown"></span>

## Usage

Save this as `math.mjs` and run `node math.mjs`. `remarkMath` recognizes the delimiters. Register `rehypeKatex` after `remarkRehype` and before `rehypeStringify`.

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

- `$x \in \RR$` becomes a `span.katex` inside the paragraph.
- The `$$` block becomes a `span.katex-display` on its own line.

## API

`rehypeKatex` is the default export and a named export. It accepts all [KaTeX options](https://katex.org/docs/options.html) except `displayMode` and `throwOnError`, which the plugin controls, and one option of its own:

| Option       | Type                     | Default      | Description                                                  |
| ------------ | ------------------------ | ------------ | ------------------------------------------------------------ |
| `macroScope` | `'document' \| 'shared'` | `'document'` | Whether KaTeX may write new macros into your `macros` object |

The `Options` type is exported as well.

### `macros`

Define commands for every formula:

```js
unified().use(rehypeKatex, { macros: { '\\RR': '\\mathbb{R}' } });
```

- With `macros`, even an empty object, definitions such as `\gdef` are shared within one document.
- Without `macros`, every formula is independent.

### `macroScope`

Keep new definitions across documents:

```js
const macros = {};
unified().use(rehypeKatex, { macros, macroScope: 'shared' });
```

Use a separate object for each independent set of documents. Do not share one across users or requests.

## Supported markup

| Element                                                | Rendered as                                       |
| ------------------------------------------------------ | ------------------------------------------------- |
| Class `math-inline`                                    | Inline math                                       |
| Class `math-display`                                   | Display math. Takes precedence over `math-inline` |
| `pre > code.language-math`, from a fenced `math` block | Display math that replaces the whole block        |
| Class `language-math` elsewhere                        | Inline math                                       |

## Errors and safety

- Errors appear in `file.messages` with the source `rehype-katex`. Rendering continues.
- Keep the default KaTeX trust setting for untrusted Markdown.
- Run rehype-sanitize before this plugin, and allow the math classes on `code` elements.

## Compatibility

- KaTeX `^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0`. Use the same version on the server and in the browser.
- Node.js 22.12 or later
- ESM and CommonJS with TypeScript declarations

## Migrating from rehype-katex

Change the import and add KaTeX to your own dependencies. The default export and the `Options` type follow 7.0.1. In CommonJS, use the named export:

```js
const { rehypeKatex } = require('@ai-markdown/rehype-katex');
```

- **Markup** - a newer KaTeX can change class names. Version 0.18 added the `katex-` prefix to several internal classes.
- **Macros** - 7.0.1 wrote new definitions into your `macros` object. Pass `macroScope: 'shared'` to keep that.
- **Math fences** - the children of a replaced fence are skipped and cause no extra callbacks or messages.
- **Callback errors** - reported even when the thrown value cannot be converted to a string.

## Credits

TypeScript port of [rehype-katex 7.0.1](https://github.com/remarkjs/remark-math/tree/rehype-katex@7.0.1/packages/rehype-katex) by Junyoung Choi and contributors. Distributed under the [MIT license](https://github.com/ai-markdown/ai-markdown/blob/main/packages/rehype-katex/LICENSE).
