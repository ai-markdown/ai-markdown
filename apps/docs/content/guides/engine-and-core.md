# Engine and Core without a framework

In Node.js or a worker, use `@ai-markdown/engine` to parse Markdown into syntax trees for HTML output and `@ai-markdown/core` to plan rendering blocks or export rows as CSV. Core also keeps parser state across updates and provides code block helpers. Neither package requires React, Vue or a DOM.

| Task                                     | Direct dependencies                                           |
| ---------------------------------------- | ------------------------------------------------------------- |
| [Read a syntax tree](#parse-markdown)    | Engine and KaTeX                                              |
| [Generate HTML](#generate-html)          | Engine, KaTeX, `unist-util-visit` and `hast-util-to-html`     |
| [Export rows as CSV](#export-csv)        | Core and KaTeX                                                |
| [Plan blocks](#plan-blocks)              | Core and KaTeX for existing trees. Add Engine for `parse.mjs` |
| [Update a block plan](#stream-a-message) | Engine, Core and KaTeX                                        |

Run the examples in an empty directory with Node.js 22.12 or later. KaTeX is a required peer dependency even for plain text. Its stylesheet is only needed to display formulas.

## Parse Markdown

```bash
pnpm add @ai-markdown/engine katex
```

Save this as `parse.mjs` and run `node parse.mjs`.

```js
// parse.mjs
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  defaultEnginePlugins,
  parseStage,
  preprocessAIMDContent,
  sanitizeSchema,
  transformStage,
} from '@ai-markdown/engine';

const source = '# Menu\n\n[Tea](/tea) costs **$3**.';
const content = preprocessAIMDContent(source);
const parsed = parseStage({
  children: content,
  remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
  remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
  rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'menu-'),
});

console.log(parsed.mdast.children.map((node) => node.type).join(', '));
const tree = transformStage(parsed);
console.log(
  tree.children
    .filter((node) => node.type === 'element')
    .map((node) => node.tagName)
    .join(', ')
);
```

```text
heading, paragraph
h1, p
```

- **MDAST** - `parseStage` reads the preprocessed Markdown. Read `parsed.mdast` before calling `transformStage` if you need the original Markdown nodes. Plugins can modify them.
- **HAST** - `transformStage` runs the plugins and returns a tree of HTML elements and text. The second line lists only the top-level elements.
- **Repeated updates** - to keep the parser state yourself, see [incremental parsing with Engine](../../../../packages/engine/README.md#usage).

The `true` in `buildCoreRemarkRehypeOptions(true)` enables definition list conversion to match the [default plugins](../../../../packages/engine/README.md#select-plugins). The sanitizer prefixes attributes such as `id` with `'menu-'`. Give each message on a page a stable, unique prefix so footnote links reach the right target.

## Generate HTML

Start with `parse.mjs` from [Parse Markdown](#parse-markdown). The complete example uses Engine, a tree visitor and an HTML serializer.

```bash
pnpm add @ai-markdown/engine katex unist-util-visit hast-util-to-html
```

Append the following code and run `node parse.mjs`. The visitor applies the URL policy before serialization.

```js
import { buildTransform, defaultUrlTransform } from '@ai-markdown/engine';
import { toHtml } from 'hast-util-to-html';
import { visit } from 'unist-util-visit';

const transform = buildTransform({
  urlTransform: defaultUrlTransform,
  skipHtml: true,
  allowedElements: undefined,
  disallowedElements: undefined,
  allowElement: undefined,
  unwrapDisallowed: undefined,
});

visit(tree, transform);
console.log(toHtml(tree));
```

The last two lines are the HTML string.

```html
<h1>Menu</h1>
<p><a href="/tea">Tea</a> costs <strong>$3</strong>.</p>
```

- **HTML** - `transformStage` has already parsed and sanitized the HTML in this example. `skipHtml: true` removes only remaining `raw` nodes. An allowed element such as `<em>Tea</em>` stays in the output.
- **Core sessions** - the visitor changes the tree in place. [Clone the session tree](building-an-adapter.md#convert-borrowed-trees-safely) with `cloneHastForRender` before visiting it.

## Export CSV

If you already have rows of strings, import `serializeTable` from the Core component entry. Core installs Engine as a dependency. Add Engine directly only if your code imports it.

```bash
pnpm add @ai-markdown/core katex
```

Save this as `csv.mjs` and run `node csv.mjs`.

```js
// csv.mjs
import { serializeTable } from '@ai-markdown/core/components';

const rows = [
  ['Name', 'Balance'],
  ['Lee, Dana', '3'],
  ['@alice', '-3.25'],
];
console.log(serializeTable(rows));
```

```text
Name,Balance
"Lee, Dana",3
'@alice,-3.25
```

- **Cell values** - quotes keep `Lee, Dana` in one cell. `serializeTable` adds an apostrophe before values such as `@alice` and `+86` so spreadsheets treat them as text. Negative numbers such as `-3.25` stay numeric.
- **Delimiter** - pass `'\t'` as the second argument for tab-separated values.
- **HAST tables** - call [`projectTable(table)`](../../../../packages/core/README.md#component-helpers) first. If the result has `rows`, pass them to `serializeTable`. Otherwise check `reason`, for example `'mergedCells'`.

The same entry provides helpers for extracting code, detecting languages and rendering diagrams. See the [component toolkit](component-toolkit.md#build-a-renderer-or-an-adapter).

## Plan blocks

If you already have MDAST and HAST, run `pnpm add @ai-markdown/core katex` and call [`buildBlocks(mdast, hast, content)`](../../../../packages/core/README.md#parsing-and-blocks). Its `plan` lists the nodes in render order.

To run the example from an empty directory, copy `parse.mjs` from [Parse Markdown](#parse-markdown). That file also imports Engine. Install all three packages in the same directory.

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

Append the following code to `parse.mjs` and run `node parse.mjs`.

```js
import { buildBlocks } from '@ai-markdown/core';

const { plan } = buildBlocks(parsed.mdast, tree, content);
console.log(plan.map((item) => item.kind).join(', '));
```

The last line shows the render order. The two `block` items are the heading and paragraph. The `inline` item between them is a text node containing a newline.

```text
block, inline, block
```

- **Source positions** - Core matches nodes by source offset. Pass the exact text you parsed as `content` and keep the `position` fields of top-level nodes in both trees.
- **Missing positions** - a HAST element without a start offset usually becomes `inline`. If it has an offset but Core cannot find a matching MDAST node, the development build throws an error.

## Stream a message

For a growing message, use `createPipelineSession` to keep parser state and `createBlockPlanner` to reuse earlier work across updates. Install Core and Engine at the same version.

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

Save this as `stream.mjs` and run `node stream.mjs`. Each call to `update` receives all text so far.

```js
// stream.mjs
import { createBlockPlanner, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRehypePlugins,
  buildCoreRemarkPlugins,
  buildCoreRemarkRehypeOptions,
  createIncrementalLatexPreprocessor,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';

function createMessage(id) {
  const session = createPipelineSession();
  const planBlocks = createBlockPlanner();
  const latex = createIncrementalLatexPreprocessor();
  const options = {
    documentId: id,
    provenance: 'standalone',
    targetPhantoms: { missingLinks: new Set(), missingFootnotes: new Set() },
    preserveForBodyHarvest: false,
    remarkPlugins: buildCoreRemarkPlugins(defaultEnginePlugins),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(true),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, id + '-'),
    defListEnabled: true,
    gfmTaskListItems: true,
    mathFlow: true,
    incrementalParse: true,
  };

  return (text) => {
    const content = preprocessAIMDContent(text, [], latex);
    const { mdast, hast } = session.parse({ ...options, content });
    return planBlocks(mdast, hast, content).plan;
  };
}

const update = createMessage('area');
let text = '';
for (const piece of ['# Area[^1]', '\n\n$$\nx^2\n$$', '\n\n[^1]: A square with side length x.']) {
  text += piece;
  const plan = update(text);
  const labels = plan.map(({ kind, el }) => {
    const name = el.type === 'element' ? el.tagName : el.type;
    return kind + ':' + name;
  });
  console.log(labels.join(', '));
}
```

```text
block:h1
block:h1, inline:text, inline:span
block:h1, inline:text, inline:span, inline:text, synthetic:section
```

- **Input** - the loop appends new pieces. If your source sends [snapshots](streaming-input.md#tell-deltas-from-snapshots), call `update(snapshot)` directly.
- **Output** - render every `item.el` in order. Here `inline:span` contains the entire display formula. The final update adds the footnote section (`synthetic:section`) and turns `[^1]` in the heading into a link.
- **Keys** - use `item.key` to identify siblings. The heading keeps its key when the link appears, even though its content changes.
- **Lifetime** - call `createMessage` once per independent message, with a distinct ID such as `area-2`. Keep the same function across updates. For a new message or a different plugin configuration, create a fresh one.

This example plans the parsed content. An unfinished inline formula such as `$\frac{a+b` stays as text here. React and Vue use `preprocessAIMDFrame` and `createMathPreviewSession` for a separate [formula preview](architecture.md#stage-a-content-preprocessing).

A standalone message can use a constant `provenance` and empty sets in `targetPhantoms`. Sections that share definitions each need their own `provenance`. See [document coordination](building-an-adapter.md#add-coordination-at-the-host-lifecycle-boundary). For individual options, see [Core](../../../../packages/core/README.md#parse-options) and [Engine](../../../../packages/engine/README.md#incremental-parsing).
