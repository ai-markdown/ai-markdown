# @ai-markdown/engine

[Documentation](https://ai-markdown.github.io/docs/engine/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/engine/) · [Generate HTML](https://ai-markdown.github.io/docs/guides/engine-and-core/#generate-html)

[![@ai-markdown/engine stable](https://img.shields.io/npm/v/@ai-markdown/engine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine?activeTab=versions)
[![@ai-markdown/engine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/engine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/engine)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

Engine parses Markdown into syntax trees without accessing the DOM. It runs in Node.js, workers and browsers, normalizes LaTeX delimiters and reuses earlier work as a message grows.

- **One document** · [Read a syntax tree](https://ai-markdown.github.io/docs/guides/engine-and-core/#parse-markdown) or [generate HTML](https://ai-markdown.github.io/docs/guides/engine-and-core/#generate-html).
- **Streaming text** · [Keep the parser state yourself](#usage) or let [Core](https://ai-markdown.github.io/docs/core/#usage) manage it and plan rendering blocks.

React and Vue already include Engine. Install it directly if you import it in your script or [framework adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/).

## Install

```bash
pnpm add @ai-markdown/engine katex
```

- KaTeX is a required peer dependency. Import its stylesheet only when you show math.
- The root entry registers the mhchem extension on your KaTeX.
- When upgrading from 2.x, see [Migration](https://ai-markdown.github.io/docs/guides/framework-transition/).

<span id="example-driving-the-incremental-parser"></span>

## Usage

Save this as `stream.mjs` and run `node stream.mjs` with Node.js 22.12 or later. Each update passes the entire message so far and prints the top-level HTML elements.

```js
import {
  advanceIncrementalParse,
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  createIncrementalLatexPreprocessor,
  defaultEnginePlugins,
  preprocessAIMDContent,
  sanitizeSchema,
} from '@ai-markdown/engine';

const remarkPlugins = buildCoreRemarkPlugins(defaultEnginePlugins);
const rehypePlugins = buildCoreRehypePlugins(sanitizeSchema, 'example-user-content-');
const remarkRehypeOptions = buildCoreRemarkRehypeOptions(true);
const options = {
  remarkPlugins,
  rehypePlugins,
  remarkRehypeOptions,
  // Keep this key stable until a pipeline input changes.
  depsKey: [remarkPlugins, rehypePlugins, remarkRehypeOptions],
  defListEnabled: true, // defaultEnginePlugins includes definitionList.
  gfmTaskListItems: true,
  mathFlow: true,
};

const latex = createIncrementalLatexPreprocessor();
let state = null;
for (const frame of ['# Hello', '# Hello\n\nworld', '# Hello\n\nworld and more']) {
  const content = preprocessAIMDContent(frame, [], latex);
  const result = advanceIncrementalParse(state, content, options);
  state = result.nextState;
  const elements = result.hast.children.filter((node) => node.type === 'element');
  console.log(elements.map((node) => node.tagName).join(', '));
}
```

```text
h1
h1, p
h1, p
```

The last update extends the existing paragraph. `result.hast` contains the full sanitized tree on every update. Apply the [URL policy](#adapter-responsibilities) before rendering it.

Keep `nextState` for the next update to this message. In TypeScript, use `IncrementalParseState | null` for `state` and `AdvanceOptions` for `options`. See [Incremental parsing](#incremental-parsing) for reset rules.

<span id="choose-an-entry"></span>

## Import paths

| Import path                   | Contents                                                           | Loads KaTeX |
| ----------------------------- | ------------------------------------------------------------------ | ----------- |
| `@ai-markdown/engine`         | Preprocessing, pipeline, incremental parsing and document registry | Yes         |
| `@ai-markdown/engine/plugins` | The five plugin objects and the default set                        | No          |

<span id="example-select-plugins"></span>

## Select plugins

Remove a plugin from the default set:

```ts
import { defaultEnginePlugins, pangu } from '@ai-markdown/engine/plugins';

export const enginePlugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

enginePlugins.map((plugin) => plugin.name);
// → ['highlight', 'definitionList', 'removeComments', 'smartypants']
```

Pass the list to `buildCoreRemarkPlugins(enginePlugins)`.

- Without `definitionList`, also use `buildCoreRemarkRehypeOptions(false)` and `defListEnabled: false`.
- React and Vue applications pass the same objects as [`enginePlugins`](https://ai-markdown.github.io/docs/guides/markdown-features/#selectable-engine-plugins), imported from `@ai-markdown/react/plugins` or `@ai-markdown/vue/plugins`.
- These objects are not unified plugins. For `==mark==` in your own pipeline, use [`@ai-markdown/remark-mark-highlight`](https://ai-markdown.github.io/docs/plugins/highlight/).

<span id="example-the-latex-preprocessor-on-its-own"></span>

## Preprocess LaTeX

Escape currency and normalize math delimiters:

```ts
import { preprocessLaTeX } from '@ai-markdown/engine';

preprocessLaTeX('Price is $100, and \\(x^2\\) is inline math.');
// → 'Price is \\$100, and $$x^2$$ is inline math.'
```

- Pass `{ enginePlugins }` when you do not use the default plugins, because definition lists change which text is code.
- For a growing text, use `createIncrementalLatexPreprocessor({ enginePlugins })`. Create one per text, and a new one when the plugins change.
- `advanceIncrementalParse` does not preprocess. Preprocess the text first.

<span id="owning-incremental-state"></span>

## Incremental parsing

### State

- Keep one state per text. Updates can change the scan state in place, so pass `nextState` to only one subsequent update.
- Discard the state when an update throws.
- `usedIncremental: false` is a normal result. The text was parsed in full.
- Change `depsKey` when the plugins, schema, prefix or options change. Do not modify a plugin array in place.

### Options

| Option                                                  | Type                     | Description                                                                                                   |
| ------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `remarkPlugins`, `rehypePlugins`, `remarkRehypeOptions` | -                        | The pipeline                                                                                                  |
| `depsKey`                                               | `readonly unknown[]`     | Values that invalidate the state when they change                                                             |
| `defListEnabled`                                        | `boolean`                | Whether `definitionList` is active                                                                            |
| `gfmTaskListItems`                                      | `boolean`                | Set to `true` when the pipeline includes remark-gfm. Default: `false`                                         |
| `mathFlow`                                              | `boolean`                | Whether the pipeline includes remark-math. Leave it out if you do not know                                    |
| `optimisticReferences`                                  | `boolean`                | Reuse text past unresolved references such as `[1]` and check definitions after each update. Default: `false` |
| `phantomSuffix`                                         | `string`                 | Definitions from other sections                                                                               |
| `measure`                                               | `(stage, run) => result` | Optional timing wrapper. Call `run()` and return its result                                                   |

`mathFlow` controls how `$$` is read:

- `true` - the lines between `$$` are math and are not scanned.
- `false` - `$$` is ordinary text.
- Omitted - correct for both, but reuses less text around `$$`.

React and Vue set `gfmTaskListItems: true` and bind `mathFlow` to their `math` setting.

The built-in pipeline supports `optimisticReferences: true`, matching `incrementalParse: true` in core. The engine default matches core's `'conservative'` mode. Leave this option off if custom rehype transforms depend on other blocks or remark data in `file.data`, or if remark transforms add or remove link or footnote definitions.

### Definition labels

`collectDefLabels(source, { math, definitionList })` lists the link and footnote definitions of a text. `createDefLabelScanner({ math, definitionList })` does the same for a growing text.

Match the pipeline's grammar. Set `math: true` to ignore definitions inside formulas when using remark-math, and `definitionList: true` when using the definition list plugin. Both options default to `false`.

## Accessible names

`defaultAccessibilityLabels` contains the English names of generated controls:

```ts
import { defaultAccessibilityLabels } from '@ai-markdown/engine';

defaultAccessibilityLabels.footnoteBackref(2, 3); // 'Back to reference 2-3'
```

- Both arguments start at 1.
- Override single names with an `AIMarkdownAccessibilityLabels` object. React, Vue and Mantine accept it as [`accessibilityLabels`](https://ai-markdown.github.io/docs/guides/interface-text/#accessible-names).
- `task` is used only when neither text nor an image alternative names the task.

<span id="whats-inside"></span>

## API

| Task                                    | Exports                                                                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Preprocess                              | `preprocessLaTeX`, `createIncrementalLatexPreprocessor`, `createRemendPreprocessor`, `preprocessAIMDContent`, `preprocessAIMDFrame` |
| Build the pipeline                      | `buildCoreRemarkPlugins`, `buildCoreRehypePlugins`, `buildCoreRemarkRehypeOptions`                                                  |
| Select plugins                          | `highlight`, `definitionList`, `removeComments`, `smartypants`, `pangu`, `defaultEnginePlugins`, `isEnginePlugin`                   |
| Parse once                              | `createProcessor`, `parseStage`, `transformStage`                                                                                   |
| Parse a growing text                    | `advanceIncrementalParse`, `computeFreezeBoundary`                                                                                  |
| Sanitize                                | `sanitizeSchema`, `extendSanitizeSchema`, `defaultUrlTransform`, `buildTransform`                                                   |
| Coordinate sections                     | `createRegistry`, `extractContributions`, `extractDefBodiesFromHast`, `resolveCrossChunkReference`, `buildCrossChunkHandlers`       |
| Find definitions                        | `collectDefLabels`, `createDefLabelScanner`                                                                                         |
| Complete references from other sections | `buildPhantomSuffix`, `phantomSuffixCloser`, `createPhantomSuffixCloser`                                                            |
| Verify placeholders                     | `rehypeVerifyEngineTags`, `ENGINE_PLACEHOLDER_TAGS`, `ENGINE_PROVENANCE_PROPERTY`                                                   |
| Adjust footnotes and links              | `rehypeRebaseHashLinks`, `rehypeFooterAdorn`, `isFootnoteSection`, `footnoteSafeId`, `sourceIdFromFootnoteLiId`                     |
| Reveal text smoothly                    | `createSmoothStreamController`, `SMOOTH_STREAM_PACING_PRESETS`                                                                      |
| Preview math and images                 | `renderMathPreview`, `GENERATING_IMAGE_STATUS`                                                                                      |
| Walk a tree                             | `visitTree`, `SKIP`, `EXIT`, `lastMeaningfulIdx`                                                                                    |
| Normalize IDs                           | `normalizeId`, `normalizeForMatch`, `shortenDocumentId`, `hasLoneSurrogate`                                                         |
| Measure stages                          | `measureStage`, `subscribeStageTimings`, `PIPELINE_STAGES`, `STAGE_MEASURE_PREFIX`                                                  |
| Accessible names                        | `defaultAccessibilityLabels`                                                                                                        |
| Handle errors                           | `EngineRawHtmlDepthError`                                                                                                           |

- Versions through 3.13.2 do not export `visitTree`, `SKIP` or `EXIT`.
- `sanitizeSchema` is read-only. Use `extendSanitizeSchema` to change a copy.
- `sanitizeCrossChunkUrl` is deprecated and remains available in 3.x. Use `resolveCrossChunkReference`, which also handles hash links, `title` and `alt`.
- See [core and engine contracts](https://ai-markdown.github.io/docs/guides/api/core-engine-contracts/) for lifecycles.

## Adapter responsibilities

The rehype sanitizer runs in the pipeline. Your renderer must handle the rest:

- Apply the URL policy to the attributes that remain, with `buildTransform`.
- Convert the tree to components and load the CSS.
- For shared documents, register and subscribe once per mount. Use [`@ai-markdown/core`](https://ai-markdown.github.io/docs/core/#shared-documents) to resolve placeholders and build one footnote section. Unsubscribe and release the registration on unmount.

<span id="runtime-support"></span>

## Compatibility

- ESM and CommonJS with TypeScript declarations
- No DOM or Node.js-only APIs
- `remark-math` syntax is bundled. The CommonJS build also bundles ESM-only plugins. Their licenses are in `dist/THIRD_PARTY_LICENSES.txt`.

<span id="nesting-depth-bound"></span>

### Nesting depth limit

Raw HTML nested deeper than 256 elements throws `EngineRawHtmlDepthError`. Ordinary content stays far below: 64 nested lists are 128 levels.

- React, Vue and `createPipelineSession` in `@ai-markdown/core` show that update as plain text.
- A pipeline you assemble yourself must catch the error.

The limit prevents a stack overflow. Approximate depth of nested `<div>` at which each part fails without it:

| Browser  | HTML parser | Vue  | React            |
| -------- | ----------- | ---- | ---------------- |
| Chromium | 1920        | 1024 | Above the parser |
| Firefox  | 8193        | 2048 | 4864             |
| WebKit   | 8193        | 4096 | Above the parser |

Measured on 2026-09-11 with `scripts/measure-raw-depth.mjs`. Run it again when a renderer or a browser changes.

## Versioning

Released together with styles, core, react, vue and react-mantine at the same version. Public exports follow semantic versioning from 3.0.0. See [Release notes](https://ai-markdown.github.io/docs/guides/release-highlights/).

<span id="相关包家族"></span>

## Package family

See [Packages](https://ai-markdown.github.io/docs/guides/getting-started/) for the other packages.

<span id="verification"></span>
<span id="repository-commands"></span>

## Development

From the repository root, run `pnpm --filter @ai-markdown/engine fuzz:splice` for a focused splice check and `pnpm soak plan` to preview release coverage. The [soak guide](https://ai-markdown.github.io/docs/guides/soak-coverage/) covers the engine, core and both adapters.

See [Development commands](https://ai-markdown.github.io/docs/guides/development-commands/).

## License

MIT
