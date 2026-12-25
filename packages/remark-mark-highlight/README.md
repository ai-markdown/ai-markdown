# @ai-markdown/remark-mark-highlight

[Documentation](https://ai-markdown.github.io/docs/plugins/highlight/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/remark-mark-highlight latest](https://img.shields.io/npm/v/@ai-markdown/remark-mark-highlight/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight?activeTab=versions)
[![@ai-markdown/remark-mark-highlight monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/remark-mark-highlight?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/remark-mark-highlight)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/packages/remark-mark-highlight/LICENSE)

A [remark](https://github.com/remarkjs/remark) plugin for highlighted text: `==text==` renders as `<mark>text</mark>`.

- **Both directions** - parses Markdown and writes it back with remark-stringify.
- **No handler needed** - works with remark-rehype as it is.
- **Drop-in** - a maintained continuation of [`remark-mark-highlight`](https://www.npmjs.com/package/remark-mark-highlight), with CommonJS support.

React and Vue applications already have it as the [`highlight` plugin](https://ai-markdown.github.io/docs/guides/markdown-features/#selectable-engine-plugins). To color source code instead, see [code blocks](https://ai-markdown.github.io/docs/guides/code-blocks/#highlighters).

## Install

```bash
pnpm add @ai-markdown/remark-mark-highlight
```

<span id="use"></span>

## Usage

The example also needs `npm install unified remark-parse remark-rehype rehype-stringify`:

```ts
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { remarkMarkHighlight } from '@ai-markdown/remark-mark-highlight';

const html = unified()
  .use(remarkParse)
  .use(remarkMarkHighlight)
  .use(remarkRehype)
  .use(rehypeStringify)
  .processSync('==**bold** inside==');

console.log(String(html));
// <p><mark><strong>bold</strong> inside</mark></p>
```

- The package contains no CSS. Browsers show `<mark>` with a yellow background.
- With rehype-sanitize, add `mark` to the allowed tags.

### Syntax tree only

Call `parse` and `run` when there is no compiler:

```ts
const processor = unified().use(remarkParse).use(remarkMarkHighlight);
const tree = processor.runSync(processor.parse('==hi=='));
// tree contains: { type: 'mark', data: { hName: 'mark' }, children: [...] }
```

<span id="writing-markdown"></span>
<span id="footguns"></span>

### Markdown output

Replace the HTML stages with [remark-stringify](https://github.com/remarkjs/remark/tree/main/packages/remark-stringify):

```ts
const markdown = unified().use(remarkParse).use(remarkMarkHighlight).use(remarkStringify).processSync('==hi== a = b');

console.log(String(markdown));
// ==hi== a \= b
```

- Every `=` in running text is escaped as `\=`, so that highlights survive a round trip. Rendering is not affected.
- The writer can change `*` to `_` around a highlight to keep the nesting. `_==*x*==_` is written as `*==_x_==*`.
- For large, deeply nested trees that your own code has edited, parse the result again and compare it. The search for a safe spelling is limited.

<span id="syntax-at-a-glance"></span>
<span id="behavior-contract"></span>

## Syntax

| Markdown                   | HTML                                        |
| -------------------------- | ------------------------------------------- |
| `==text==`                 | `<mark>text</mark>`                         |
| `==**bold** inside==`      | `<mark><strong>bold</strong> inside</mark>` |
| `\==not a mark==`          | `==not a mark==`                            |
| `` `==code==` ``           | `<code>==code==</code>`                     |
| `=single=`, `===triple===` | Unchanged. Exactly two `=` are required     |

- The same rules as for `**` decide what can open and close a highlight.
- A highlight can contain line breaks.
- For Chinese, Japanese and Korean text next to punctuation, use the React or Vue renderer, or add a CJK plugin for the delimiter rules.

## API

| Export                      | Description                                                                    |
| --------------------------- | ------------------------------------------------------------------------------ |
| `remarkMarkHighlight`       | The remark plugin. `remarkMark` is an alias with the original name             |
| `markHighlight()`           | The micromark syntax extension                                                 |
| `markHighlightFromMarkdown` | The mdast extension for parsing                                                |
| `markHighlightToMarkdown`   | The mdast extension for writing                                                |
| `Mark` (type)               | The node type, registered in mdast's `PhrasingContentMap` and `RootContentMap` |

A `mark` node has children, like `strong`. Keep its `data.hName`, which tells remark-rehype which element to create.

## Compatibility

- remark 15 or later (micromark 4)
- Node.js `>=22.12.0`
- ESM and CommonJS with TypeScript declarations
- Parsing and HTML match `remark-mark-highlight@0.1.1`. A change to that behavior is a major version.

<span id="integration-boundaries-and-verification"></span>

## Development

- `pnpm --filter @ai-markdown/remark-mark-highlight test` compares 50 cases with the original package, without GFM. Test your own combination if you rely on a nesting rule with other plugins.
- `node packages/remark-mark-highlight/scripts/audit-serialization.mjs` checks the writer on generated input. Build the package first.
- Add a parsing example and a round-trip example to every syntax change.

## Versioning

This package has its own version number. `@ai-markdown/engine` depends on it, so React and Vue applications receive it automatically.

## License

MIT. Derived from the MIT-licensed `remark-mark-highlight` and `micromark-extension-highlight-mark` / `mdast-util-highlight-mark`; see [LICENSE](https://github.com/ai-markdown/ai-markdown/blob/main/packages/remark-mark-highlight/LICENSE) for attribution.
