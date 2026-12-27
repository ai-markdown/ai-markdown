# @ai-markdown/core

[Documentation](https://ai-markdown.github.io/docs/core/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/core stable](https://img.shields.io/npm/v/@ai-markdown/core?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/core?activeTab=versions)
[![@ai-markdown/core monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/core?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/core)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/core)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

Parsing sessions, block planning and component helpers for ai-markdown. Core works without a UI framework.

- **Sessions** - parse a growing text and keep the state of one section.
- **Block planning** - stable keys, and reuse of blocks that did not change.
- **Split rendering** - shared footnotes, references and reveal order across several sections.
- **Component logic** - code blocks, tables, images and diagrams without a framework.

Both `@ai-markdown/react` and `@ai-markdown/vue` depend on this package. Install `@ai-markdown/core` directly when you [build a framework adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/) or import helpers from `@ai-markdown/core/components`. To process Markdown without sessions, [`@ai-markdown/engine`](https://ai-markdown.github.io/docs/engine/) is enough.

<span id="install-and-choose-an-entry"></span>

## Install

To use [component helpers such as CSV export](https://ai-markdown.github.io/docs/guides/engine-and-core/#export-csv), install `@ai-markdown/core` and `katex`. The [streaming example](https://ai-markdown.github.io/docs/guides/engine-and-core/#stream-a-message) also imports Engine, so install all three packages for that example.

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

- Keep core and engine at the same version.
- KaTeX is a required peer dependency. Import its stylesheet only when you show math.
- `@ai-react-markdown/core` is a different, older package. Its replacement is `@ai-markdown/react`. See [Migration](https://ai-markdown.github.io/docs/guides/framework-transition/).

<span id="a-pipeline-session-is-local-to-one-consumer"></span>

## Usage

Create one session and one planner per section. Pass all text received so far on every update:

```ts
import { createBlockPlanner, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';

const pipeline = createPipelineSession();
const planBlocks = createBlockPlanner();
const remarkPlugins = buildCoreRemarkPlugins(defaultEnginePlugins);
const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, 'example-');
const remarkRehypeOptions = buildCoreRemarkRehypeOptions(true);
const targetPhantoms = { missingFootnotes: new Set<string>(), missingLinks: new Set<string>() };
const content = preprocessAIMDContent('A **framework-neutral** frame.');

const trees = pipeline.parse({
  content,
  targetPhantoms,
  remarkPlugins,
  rehypePlugins,
  remarkRehypeOptions,
  preserveForBodyHarvest: false,
  documentId: 'example',
  provenance: 'standalone-example',
  incrementalParse: true,
  defListEnabled: true,
  gfmTaskListItems: true,
  mathFlow: true,
});
const blocks = planBlocks(trees.mdast, trees.hast, content);
// blocks.plan lists the blocks to render. Use item.key as the sibling key.
```

The result contains the MDAST and HAST trees and a block plan, but no framework nodes.

- A shared document needs its own `provenance` value per section. Pass the same value to the engine's tag verifier and handlers.
- Keep the session's trees read-only. Use `cloneHastForRender` before changing HAST.
- `createBlockPlanner` reuses plans for unchanged trees. If you modify your own trees in place, call `buildBlocks` on each update.
- Do not share a session or planner between sections or server requests.

## Import paths

| Import path                    | Contents                                                     |
| ------------------------------ | ------------------------------------------------------------ |
| `@ai-markdown/core`            | Sessions, block planning and coordination                    |
| `@ai-markdown/core/components` | Logic of the code block, table, image and diagram components |

## `parse` options

| Option                                                  | Type                                                           | Description                                                                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `content`                                               | `string`                                                       | The complete preprocessed text                                                                                           |
| `targetPhantoms`                                        | `{ missingFootnotes: Set<string>; missingLinks: Set<string> }` | Labels this section may use that are defined only in other sections                                                      |
| `remarkPlugins`, `rehypePlugins`, `remarkRehypeOptions` | -                                                              | The pipeline. Keep the same objects between updates                                                                      |
| `handlers`                                              | -                                                              | Handlers for references between sections                                                                                 |
| `preserveForBodyHarvest`                                | `boolean`                                                      | Keep footnote definitions so that they can be published                                                                  |
| `documentId`                                            | `string`                                                       | ID of the document                                                                                                       |
| `provenance`                                            | `string`                                                       | Marks the placeholders created by this session                                                                           |
| `incrementalParse`                                      | `boolean \| 'conservative'`                                    | `true` can reuse text past unresolved references. `'conservative'` stops before them. Use `false` for a full parse (SSR) |
| `defListEnabled`                                        | `boolean`                                                      | Whether the definition list plugin is active                                                                             |
| `gfmTaskListItems`, `mathFlow`                          | `boolean`                                                      | Syntax of the pipeline. See the [engine options](https://ai-markdown.github.io/docs/engine/#owning-incremental-state)    |
| `measure`                                               | `(stage, run) => result`                                       | Optional timing wrapper. Call `run()` and return its result                                                              |

### Reset and errors

Call `pipeline.reset()` when the plugins or other rendering settings change.

- **Incremental failure** - the session clears its state and parses the full text.
- **Raw HTML nested too deeply** - the session shows that update as one plain-text paragraph. The next update parses normally.
- **Any other error** - thrown to the caller, including errors from your plugins.

<span id="planning-and-rendering-contracts"></span>

## Reuse rendered blocks

`reuseBlocks` reuses unchanged `block` items. It renders `inline` items such as whitespace on every update and caches the local `synthetic` footnote section separately.

This example continues [Usage](#usage) with an HTML serializer.

```bash
pnpm add hast-util-to-html
```

Versions through 3.13.2 lack `createBlockCache` and `reuseBlocks`. On those versions, import only `toHtml` below and use `blocks.plan.map(({ key, el }) => ({ key, node: toHtml(el) }))` without caching.

```ts
import { createBlockCache, reuseBlocks } from '@ai-markdown/core';
import { toHtml } from 'hast-util-to-html';

let cache = createBlockCache<string>();

const result = reuseBlocks(cache, blocks, null, (node) => toHtml(node));
cache = result.cache;
// result.rendered → [{ key, node: '<p>A <strong>framework-neutral</strong> frame.</p>' }]
```

- The third argument is `{ registry, sym, clobberPrefix }` for a live shared document. Pass `null` for standalone rendering, SSR and initial hydration.
- Replace the previous cache with the returned one, so that removed blocks are released.
- Start with a new cache when the plugins, registry, section symbol, orphan policy or rendering options such as the URL policy change.
- Keys identify siblings. An equal key does not mean equal output.
- For content with URLs, [apply `buildTransform` to a copy](https://ai-markdown.github.io/docs/guides/building-an-adapter/#begin-with-a-standalone-parse-session) before converting to HTML.

Raw HTML and definitions are planned again in full, so the cost of an update can still grow with the document. See [Incremental rendering](https://ai-markdown.github.io/docs/guides/incremental-rendering/#what-invalidates-a-block).

<span id="preparation-and-commit-have-different-effects"></span>

## Shared documents

On each render, preprocess the text, derive missing labels and policy, parse, plan and convert to framework nodes. This changes no shared state. Stop here on the server or if the host abandons the render.

1. **Mount** - call `registerChunk` once, keep its `sym`, subscribe to the registry and create one publisher with `createContributionSession()`.
2. **Commit** - call `publisher.commit` with the same `sym` for each committed render. If labels changed, call `registry.contributeLabels` first.
3. **Unmount or switch documents** - unsubscribe, call `releaseSymbol(chunkId)` and release any place in the queue.

See [Build a framework adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/#add-coordination-at-the-host-lifecycle-boundary) for a complete example.

<span id="shared-preparation-decisions"></span>

### Preparation

| Function                     | Result                                                              |
| ---------------------------- | ------------------------------------------------------------------- |
| `derivePhantomTargets()`     | Labels that this text may use and another section defines           |
| `deriveCoordinationPolicy()` | `coordinated`, `orphan` or `standalone`, with the matching handlers |
| `buildContributionChain()`   | The settings that decide whether published data is still valid      |

- They register and publish nothing.
- Pass the previous result of the same section as the second argument to the first two. An unchanged result keeps its identity.

<span id="footnotes-before-document-registration"></span>

### Footnotes before registration

Server rendering and the first hydration render show one footnote list per section. Give each section its own footnote IDs:

```ts
import { scopeLocalFootnotes } from '@ai-markdown/core';

const { tree, prefix } = scopeLocalFootnotes(trees.hast, 'example-', 'chunk-1');
```

- Render `tree` with `prefix`. Keep the original tree for registration.
- The section ID must be unique and the same on the server and in the browser.
- An optional fourth argument sets the [accessible names](https://ai-markdown.github.io/docs/guides/interface-text/#accessible-names).

## Component helpers

`@ai-markdown/core/components` works on HAST nodes and plain values. The CSV example uses the HAST `Element` type.

```bash
pnpm add -D @types/hast
```

```ts
import type { Element } from 'hast';
import { projectTable, serializeTable } from '@ai-markdown/core/components';

export function tableToCsv(table: Element): string | undefined {
  const { rows } = projectTable(table);
  return rows && serializeTable(rows);
}
```

- `projectTable` returns a `reason` instead of `rows` for a table it cannot represent, for example with merged cells.
- `serializeTable` adds an apostrophe to text that a spreadsheet would run as a formula.

See [Component toolkit](https://ai-markdown.github.io/docs/guides/component-toolkit/#build-a-renderer-or-an-adapter) for more examples.

<span id="public-api-and-write-capabilities"></span>

## API

Versions through 3.13.2 do not export `createBlockCache`, `reuseBlocks`, `displayPlan`, `scopedFormalTree` or `detectAnchorTextNode`.

### Parsing and blocks

| Export                                                                                                               | Description                                                  |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `createPipelineSession`                                                                                              | Parses the text of one section and keeps its state           |
| `createMathPreviewSession`                                                                                           | Shows an unfinished formula without changing the parsed tree |
| `createBlockPlanner`                                                                                                 | Plans blocks and reuses the previous plan                    |
| `buildBlocks`                                                                                                        | Plans blocks once, without state                             |
| `createBlockCache`, `reuseBlocks`                                                                                    | Keep the rendered value of unchanged blocks                  |
| `displayPlan`, `scopedFormalTree`                                                                                    | Combine the plan with a math preview and scoped footnotes    |
| `cloneHastForRender`                                                                                                 | Copies a HAST node before you change it                      |
| `computeBlockFingerprint`, `referenceCtx`, `hastShape`, `computeHtmlBlockDigest`, `computeHtmlBlockDigestWithExtent` | Cache keys for a custom block cache                          |
| `hasMdastSource`, `isFootnoteSection`                                                                                | Node checks                                                  |

### Documents

| Export                                                                       | Description                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `derivePhantomTargets`, `deriveCoordinationPolicy`, `buildContributionChain` | [Preparation](#preparation)                                        |
| `createContributionSession`                                                  | Publishes the definitions of a mounted section                     |
| `buildAggregateTree`                                                         | Builds the shared footnote section                                 |
| `buildFootnoteMark`                                                          | Builds one footnote reference                                      |
| `resolveDocumentReference`                                                   | Resolves a link or image reference                                 |
| `scopeLocalFootnotes`                                                        | [Footnote IDs before registration](#footnotes-before-registration) |

### Streaming

| Export                    | Description                                                 |
| ------------------------- | ----------------------------------------------------------- |
| `createSmoothCoordinator` | Reveals sections one after another                          |
| `evaluateGateWarn`        | Detects a section that blocks the ones after it             |
| `deriveTailSignal`        | Finds text that ends inside a footnote or a link definition |
| `detectAnchorTextNode`    | Finds the text node the cursor follows                      |

- The registry comes from `createRegistry()` in `@ai-markdown/engine`. Every registration needs one release.
- Fields that start with `_` and mutation of returned objects are not supported.
- [Core and engine contracts](https://ai-markdown.github.io/docs/guides/api/core-engine-contracts/) lists the owner and lifecycle of every object.

## Compatibility

- ESM and CommonJS with TypeScript declarations
- No React, Vue or DOM dependency
- Same version as engine, styles, react, vue and react-mantine
- Public exports follow semantic versioning from 3.0.0

<span id="build-and-validation"></span>
<span id="responsibility-and-dependency-direction"></span>

## Development

See [Development commands](https://ai-markdown.github.io/docs/guides/development-commands/).

## License

MIT
