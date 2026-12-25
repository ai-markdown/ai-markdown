# @ai-markdown/core

[Documentation](https://ai-markdown.github.io/docs/core/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/core stable](https://img.shields.io/npm/v/@ai-markdown/core?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/core?activeTab=versions)
[![@ai-markdown/core monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/core?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/core)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/core)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

Framework-independent rendering logic for ai-markdown adapters.

- **Sessions** - parse a growing text and keep the state of one chunk.
- **Block planning** - stable keys, and reuse of blocks that did not change.
- **Split content** - shared footnotes, references and reveal order across several chunks.
- **Component logic** - code blocks, tables, images and diagrams without a framework.

Applications install `@ai-markdown/react` or `@ai-markdown/vue`, which include this package. Install it directly only to [build a framework adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/). To process Markdown without sessions, [`@ai-markdown/engine`](https://ai-markdown.github.io/docs/engine/) is enough.

<span id="install-and-choose-an-entry"></span>

## Install

```bash
pnpm add @ai-markdown/core @ai-markdown/engine katex
```

- Keep core and engine at the same version.
- KaTeX is a required peer dependency. Import its stylesheet only when you show math.
- `@ai-react-markdown/core` is a different, older package. Its replacement is `@ai-markdown/react`. See the [migration guide](https://ai-markdown.github.io/docs/guides/framework-transition/).

<span id="a-pipeline-session-is-local-to-one-consumer"></span>

## Usage

Create one session and one planner per chunk. Pass the complete text so far on every update:

```ts
import { createBlockPlanner, createPipelineSession } from '@ai-markdown/core';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  sanitizeSchema,
} from '@ai-markdown/engine';

const pipeline = createPipelineSession();
const planBlocks = createBlockPlanner();
const remarkPlugins = buildCoreRemarkPlugins([]);
const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, 'example-');
const remarkRehypeOptions = buildCoreRemarkRehypeOptions(false);
const targetPhantoms = { missingFootnotes: new Set<string>(), missingLinks: new Set<string>() };
const content = 'A **framework-neutral** frame.';

const trees = pipeline.parse({
  content,
  targetPhantoms,
  remarkPlugins,
  rehypePlugins,
  remarkRehypeOptions,
  preserveForBodyHarvest: false,
  documentId: 'example',
  provenance: 'standalone-example',
  incrementalParse: false,
  defListEnabled: false,
});
const blocks = planBlocks(trees.mdast, trees.hast, content);
// blocks.plan lists the blocks to render. Use item.key as the sibling key.
```

The result contains the MDAST and HAST trees and a block plan, but no framework nodes.

- A shared document needs its own `provenance` value per chunk. Pass the same value to the engine's tag verifier and handlers.
- Do not change the returned trees. Call `cloneHastForRender` first if you need to.
- Do not share a session or planner between chunks or server requests.

## Import paths

| Import path                    | Contents                                                     |
| ------------------------------ | ------------------------------------------------------------ |
| `@ai-markdown/core`            | Sessions, block planning and coordination                    |
| `@ai-markdown/core/components` | Logic of the code block, table, image and diagram components |

## `parse` options

| Option                                                  | Type                                                           | Description                                                                                                           |
| ------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `content`                                               | `string`                                                       | The complete preprocessed text                                                                                        |
| `targetPhantoms`                                        | `{ missingFootnotes: Set<string>; missingLinks: Set<string> }` | Labels defined in other chunks                                                                                        |
| `remarkPlugins`, `rehypePlugins`, `remarkRehypeOptions` | -                                                              | The pipeline. Keep the same objects between updates                                                                   |
| `handlers`                                              | -                                                              | Handlers for cross-chunk references                                                                                   |
| `preserveForBodyHarvest`                                | `boolean`                                                      | Keep footnote definitions so that they can be published                                                               |
| `documentId`                                            | `string`                                                       | ID of the document                                                                                                    |
| `provenance`                                            | `string`                                                       | Marks the placeholders created by this session                                                                        |
| `incrementalParse`                                      | `boolean \| 'conservative'`                                    | Reuse the previous parse. Use `false` for a one-time server render                                                    |
| `defListEnabled`                                        | `boolean`                                                      | Whether the definition list plugin is active                                                                          |
| `gfmTaskListItems`, `mathFlow`                          | `boolean`                                                      | Syntax of the pipeline. See the [engine options](https://ai-markdown.github.io/docs/engine/#owning-incremental-state) |
| `measure`                                               | -                                                              | Stage timing callback                                                                                                 |

### Reset and errors

Call `pipeline.reset()` when the plugins or other rendering settings change.

- **Incremental failure** - the session clears its state and parses the full text.
- **Raw HTML nested too deeply** - the session shows that update as one plain-text paragraph. The next update parses normally.
- **Any other error** - thrown to the caller, including errors from your plugins.

<span id="planning-and-rendering-contracts"></span>

## Reuse rendered blocks

`reuseBlocks` calls `render` only for blocks that changed. Continuing the example above:

```ts
import { createBlockCache, reuseBlocks } from '@ai-markdown/core';
import { toHtml } from 'hast-util-to-html';

let cache = createBlockCache<string>();

const result = reuseBlocks(cache, blocks, null, (node) => toHtml(node));
cache = result.cache;
// result.rendered → [{ key, node: '<p>A <strong>framework-neutral</strong> frame.</p>' }]
```

- The third argument is the shared document, or `null` for standalone rendering.
- Replace the previous cache with the returned one, so that removed blocks are released.
- Start with a new cache when the plugins, the registry or the chunk's symbol change.
- Keys identify siblings. An equal key does not mean equal output.

Raw HTML and definitions are planned again in full, so the cost of an update can still grow with the document. See [incremental rendering](https://ai-markdown.github.io/docs/guides/incremental-rendering/#what-invalidates-a-block).

<span id="preparation-and-commit-have-different-effects"></span>

## Shared documents

Each update of a chunk follows these steps:

1. **Prepare** - preprocess the text, derive the missing labels and the policy, then parse and plan.
2. **Render** - convert the plan to framework nodes.
3. **Commit** - after the render is mounted, register the chunk and call `createContributionSession().commit()`.
4. **Release** - on unmount, release the registration and the reveal slot.

Steps 1 and 2 change no shared state, so an abandoned render needs no cleanup. On the server, stop after step 2. See [framework adapters](https://ai-markdown.github.io/docs/guides/building-an-adapter/#add-coordination-at-the-host-lifecycle-boundary) for a complete example.

<span id="shared-preparation-decisions"></span>

### Preparation

| Function                     | Result                                                              |
| ---------------------------- | ------------------------------------------------------------------- |
| `derivePhantomTargets()`     | Labels that this text may use and another chunk defines             |
| `deriveCoordinationPolicy()` | `coordinated`, `orphan` or `standalone`, with the matching handlers |
| `buildContributionChain()`   | The settings that decide whether published data is still valid      |

- They register and publish nothing.
- Pass the previous result of the same chunk as the second argument to the first two. An unchanged result keeps its identity.

<span id="footnotes-before-document-registration"></span>

### Footnotes before registration

Server rendering and the first hydration render show one footer per chunk. Give each chunk its own footnote IDs:

```ts
import { scopeLocalFootnotes } from '@ai-markdown/core';

const { tree, prefix } = scopeLocalFootnotes(trees.hast, 'example-', 'chunk-1');
```

- Render `tree` with `prefix`. Keep the original tree for registration.
- The chunk ID must be unique and the same on the server and in the browser.
- An optional fourth argument sets the [accessible names](https://ai-markdown.github.io/docs/guides/interface-text/#accessible-names).

## Component helpers

`@ai-markdown/core/components` works on HAST nodes and plain values. This function converts a table to CSV:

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

See the [component toolkit](https://ai-markdown.github.io/docs/guides/component-toolkit/#build-a-renderer-or-an-adapter) for all exports and more examples.

<span id="public-api-and-write-capabilities"></span>

## API

### Parsing and blocks

| Export                                                                                                               | Description                                                  |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `createPipelineSession`                                                                                              | Parses the text of one chunk and keeps its state             |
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
| `createContributionSession`                                                  | Publishes the definitions of a mounted chunk                       |
| `buildAggregateTree`                                                         | Builds the shared footnote section                                 |
| `buildFootnoteMark`                                                          | Builds one footnote reference                                      |
| `resolveDocumentReference`                                                   | Resolves a link or image reference                                 |
| `scopeLocalFootnotes`                                                        | [Footnote IDs before registration](#footnotes-before-registration) |

### Streaming

| Export                    | Description                                                 |
| ------------------------- | ----------------------------------------------------------- |
| `createSmoothCoordinator` | Reveals chunks one after another                            |
| `evaluateGateWarn`        | Detects a chunk that blocks the ones after it               |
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

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm --filter @ai-markdown/core typecheck
pnpm --filter @ai-markdown/core test
pnpm test:core-contracts
```

Build before you test, because the distribution tests load the built files.

| Source file                                                        | Responsibility                               |
| ------------------------------------------------------------------ | -------------------------------------------- |
| `pipelineSession.ts`                                               | Full, incremental and plain-text parsing     |
| `coordinationPreparation.ts`                                       | Missing labels and policy                    |
| `blockPlan.ts`, `blockPlanner.ts`, `blockReuse.ts`                 | Block plan and cache                         |
| `contribution.ts`, `aggregateFootnotes.ts`, `documentRendering.ts` | Shared definitions, footnotes and references |
| `smoothCoordinator.ts`, `tailSignal.ts`, `cursorAnchor.ts`         | Reveal order and cursor                      |

- **Dependencies** - core depends on engine and code-language-detector. The adapters depend on core and engine. `assert-boundary.mjs` checks the direction.
- **Adapters own** - component creation, lifecycle, subscriptions, hydration and DOM measurement.
- **Published data** - republished only when the definitions, references, labels or parse settings changed. Link URLs are sanitized by the chunk that shows them.
- **Reveal order** - a completed chunk stays completed until it unregisters. Removal waits for a microtask, so an immediate new registration keeps its place.
- **Tests** - see [core testing](https://ai-markdown.github.io/docs/guides/core-testing/).

## License

MIT
