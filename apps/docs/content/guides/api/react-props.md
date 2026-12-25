# React props

Every prop of `<AIMarkdown>`, with its type, default and the conditions under which it takes effect. `<AIMarkdownSmoothStream>` accepts all of them too. Props that belong to other components are [listed at the end](#props-of-other-components). To set up a page first, follow the [React quick start](../quick-start.md?framework=react).

## Props and defaults

The component accepts `AIMarkdownProps<TMetadata>`. Only `content` is required.

| Goal                                       | Props                                                                                                                                                                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Show text and follow its progress          | [`content`](#content) · [`streaming`](#streaming) · [`streamingCursor`](#streamingcursor)                                                                                                                                               |
| Decide what is parsed and which HTML stays | [`math`](#math) · [`enginePlugins`](#engineplugins) · [`contentPreprocessors`](#contentpreprocessors) · [`sanitizeSchema`](#sanitizeschema) · [`urlTransform`](#urltransform) · [`preserveOrphanReferences`](#preserveorphanreferences) |
| Replace elements and change the look       | [`customComponents`](#customcomponents) · [`metadata`](#metadata) · [`Typography`](#typography) · [`ExtraStyles`](#extrastyles) · [`fontSize`](#fontsize) · [`variant`](#variant) · [`colorScheme`](#colorscheme)                       |
| Identify a document and name its parts     | [`documentId`](#documentid) · [`documentIndex`](#documentindex) · [`accessibilityLabels`](#accessibilitylabels)                                                                                                                         |
| Diagnose rendering                         | [`blockMemo`](#blockmemo) · [`incrementalParse`](#incrementalparse)                                                                                                                                                                     |

`undefined` and `null` both mean "use the default", so options that became `null` in JSON are safe. The TypeScript types accept `null` only for `urlTransform`.

Define objects, arrays, functions and components outside the render function, or memoize them. A new component or function on every render remounts elements or discards cached blocks.

**Prop-name registry.** Wrappers share one namespace with these props; Mantine, for example, adds `codeBlock`. Check this page and the wrappers you extend before adding a prop. TypeScript reports a conflicting type, while plain JavaScript silently overrides the value.

<span id="input-and-progress"></span>

## Content and streaming state

### `content`

Type: `string`. Default: **(required)**.

The complete Markdown received so far. Append deltas to a string and pass the whole string. If you pass only the latest delta, it replaces the text already on screen.

### `streaming`

Type: `boolean`. Default: `false`.

Whether the source is still producing text. While it is `true`, the cursor can show, custom components read `streaming: true`, and unfinished formulas get a preview. Set it to `false` on success, cancellation and failure; otherwise the cursor stays and unfinished formulas and images keep their temporary form. This prop does not control incremental parsing.

### `streamingCursor`

Type: `ComponentType`. Default: `undefined`.

A component to render at the end of the text while `streaming` is `true`. Pass `AIMarkdownStreamingCursor` for the built-in cursor. The slot receives no props. Define your own component at module scope: an inline one is a new type on every render.

The built-in cursor follows a footnote definition into the footer while it streams. It hides when it has no visible text to point at, for example during a link definition. See [Streaming cursor](../streaming-cursor.md).

<span id="parsing-and-output-policy"></span>

## Parsing and safety

### `math`

Type: `boolean`. Default: `true`.

Renders formulas with KaTeX, including mhchem, and [previews them while they stream](../incomplete-markdown.md#formulas). `false` turns off all math handling, so a `math` fence becomes an ordinary code block. It does not remove KaTeX from the installation or the bundle.

### `enginePlugins`

Type: `readonly AIMarkdownEnginePlugin[]`. Default: `defaultEnginePlugins`.

Selects among the five plugins exported from `@ai-markdown/react/plugins`. An array replaces the whole set, so `[highlight]` turns the other four off and `[]` turns off all five. GFM, math and sanitization are not plugins and stay on. Other remark or rehype plugins are ignored. See [engine plugins](../../reference/react.md#engine-plugins).

### `contentPreprocessors`

Type: `AIMDContentPreprocessor[]`. Default: `undefined`.

Functions that change the source text before it is parsed. They run in array order after the built-in LaTeX step. To style unfinished `**bold` or `` `code `` while it streams, add [`createRemendPreprocessor()`](../incomplete-markdown.md#syntax-repair); it is not enabled by default. Keep the array itself stable, not only the functions in it. See [Change text before parsing](../content-preprocessors.md).

### `sanitizeSchema`

Type: `SanitizeSchema`. Default: library default.

The tags, attributes and protocols that survive sanitization. Build it with [`extendSanitizeSchema`](../url-sanitization.md#sanitizeschema-gate-1-via-extendsanitizeschema). A schema written from scratch loses the entries that highlights, math and cross-chunk references need.

### `urlTransform`

Type: `UrlTransform | null`. Default: `defaultUrlTransform`.

Checks or rewrites each URL that the schema let through. The default allows `http`, `https`, `irc`, `ircs`, `mailto`, `xmpp` and relative URLs. `null` keeps this default; it does not turn the check off.

To permit another scheme, extend `sanitizeSchema` as well, because it runs first. See [the complete example](../url-sanitization.md#allowing-a-custom-scheme).

### `preserveOrphanReferences`

Type: `boolean`. Default: `true`.

Keeps footnote definitions that nothing refers to yet, since the reference may still arrive. `false` drops them. Inside `<AIMarkdownDocuments>` the wrapper's prop of the same name always wins, even when you leave it out there.

<span id="elements-and-appearance"></span>

## Components and styling

### `customComponents`

Type: `AIMarkdownCustomComponents`. Default: `undefined`.

Maps HTML element names to React components, for example `{ a: SafeLink }`. Each component receives the element's props and the source `node`; leave `node` out when you spread props onto a DOM element. An entry set to `undefined` keeps the default element. Functions defined inline in this map remount their elements when the parent renders. See [Custom components](../custom-components.md).

### `metadata`

Type: `TMetadata`. Default: `undefined`.

Application data for custom components, read with `useAIMarkdownMetadata()`. Changing it does not parse the content again, but every component that reads it renders again when the reference changes. The library never compares or stabilizes the value. See [Message data](../metadata-context.md).

### `Typography`

Type: `AIMarkdownTypographyComponent`. Default: `DefaultTypography`.

The root element around the content. A replacement has to render `children` unchanged, merge `style`, and attach `ref` to the element around the content if the document is coordinated. For colors and spacing alone, use [CSS variables](../design-tokens.md) instead. See [Custom typography](../custom-typography.md).

### `ExtraStyles`

Type: `AIMarkdownExtraStylesComponent`. Default: `undefined`.

A wrapper between the typography root and the content, for a CSS scope or a theme provider. It must render `children` unchanged.

### `fontSize`

Type: `number | string`. Default: `'0.9375rem'`.

Base font size. A number means pixels, so `14` becomes `14px`. A string must be a complete CSS length: `'14px'`, not `'14'`. An empty string uses the default.

### `variant`

Type: `AIMarkdownVariant`. Default: `'default'`.

The name written to `data-aimd-variant`. A name of your own keeps the shared sizes; add CSS for that attribute to make it look different.

### `colorScheme`

Type: `AIMarkdownColorScheme`. Default: `'light'`.

`'light'`, `'dark'` or a name of your own, written to `data-aimd-color-scheme`. It does not follow the operating system or a theme on the page; pass the current value from your application. A custom name starts from the light colors.

<span id="document-identity-and-accessible-names"></span>

## Document ID and accessible names

### `documentId`

Type: `string`. Default: auto via `useId()`.

Identifies the logical document. It prefixes footnote ids and their links, so `[^1]` in one message never jumps to another message.

- **One renderer per message:** leave it out unless you need predictable ids, for example for deep links.
- **One answer in several renderers:** wrap them in `<AIMarkdownDocuments>` and pass the same id to each. An empty string or `null` counts as missing, and that chunk renders on its own.

Any string is safe. Ids longer than 16 characters appear as a short hash in the rendered `id` and `href` values; `useAIMarkdownDocument()` and `useDocumentRegistry()` still use the original. Read `clobberPrefix` from the hook instead of rebuilding the prefix. See [Split answers and shared references](../documents-and-references.md#the-documentid-rule).

### `documentIndex`

Type: `number`. Default: `undefined`.

The position of a chunk in a coordinated document. By default chunks follow their order on the page, including after a remount. If the layout order differs from the DOM order, set it on **every** chunk. It has no effect outside `<AIMarkdownDocuments>` and does not change the order in which smooth chunks take turns. See [chunks that mount out of order](../../reference/react.md#chunks-that-mount-out-of-order-virtualized-lists).

### `accessibilityLabels`

Type: `AIMarkdownAccessibilityLabels`. Default: English labels.

Names that screen readers announce for the footnote section, references, backlinks and tasks without text. Fields you leave out keep their English text. Use the same labels for every chunk of a document. See [accessible names](../interface-text.md#accessible-names).

<span id="rendering-strategy"></span>

## Performance options

Leave both props on unless you are looking for the cause of a problem. For a standalone document they do not change the result.

### `blockMemo`

Type: `boolean`. Default: `true`.

Reuses the rendered output of blocks whose source has not changed. `false` runs the full pipeline on every render and also turns off `incrementalParse`. Cross-chunk coordination needs this prop: with `false`, references to other chunks stay literal text.

### `incrementalParse`

Type: `boolean | 'conservative'` (`IncrementalParseMode`). Default: `true`.

When text is appended, parses only the part that can still change. It applies while `blockMemo` is `true`; replaced text and server rendering are parsed in full.

- `true` also freezes text early and checks it afterwards. A `[1]` citation without a definition, for example, does not hold it back.
- `'conservative'` freezes only what needs no later check. Use it to find out whether that early step causes a problem.
- `false` parses the whole document on every update.

See [Performance](../rendering-and-performance.md) for what this saves and how to measure it.

## Props of other components

These are not `<AIMarkdown>` props:

| Prop                                                                            | Component                     | Reference                                                              |
| ------------------------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------- |
| `smoothPacing`, `onSmoothDrained`, `smoothCoordination`, `smoothWaiting`        | `<AIMarkdownSmoothStream>`    | [Smooth output](../../reference/react.md#aimarkdownsmoothstream)       |
| `smoothTurnTaking`, and a `preserveOrphanReferences` that overrides every chunk | `<AIMarkdownDocuments>`       | [Document wrapper](../../reference/react.md#aimarkdowndocuments-props) |
| `indicator`                                                                     | `<AIMarkdownStreamingCursor>` | [Streaming cursor](../../reference/react.md#aimarkdownstreamingcursor) |
| `codeBlock`                                                                     | `<MantineAIMarkdown>`         | [Mantine API](../../reference/react-mantine.md)                        |

`onDrained` is an option of the pacing hooks, not a prop. See [pacing hooks](react-hooks.md#pacing-hooks).
