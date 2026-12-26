# React props

All props of `<AIMarkdown>`. `<AIMarkdownSmoothStream>` accepts them too. Only `content` is required.

```tsx
import AIMarkdown from '@ai-markdown/react';

export function ChatMessage({ content, done }: { content: string; done: boolean }) {
  return <AIMarkdown content={content} streaming={!done} colorScheme="dark" />;
}
```

## Props and defaults

| Group                         | Props                                                                                                                                                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content and streaming state   | [`content`](#content) · [`streaming`](#streaming) · [`streamingCursor`](#streamingcursor)                                                                                                                                               |
| Parsing and safety            | [`math`](#math) · [`enginePlugins`](#engineplugins) · [`contentPreprocessors`](#contentpreprocessors) · [`sanitizeSchema`](#sanitizeschema) · [`urlTransform`](#urltransform) · [`preserveOrphanReferences`](#preserveorphanreferences) |
| Components and styling        | [`customComponents`](#customcomponents) · [`metadata`](#metadata) · [`Typography`](#typography) · [`ExtraStyles`](#extrastyles) · [`fontSize`](#fontsize) · [`variant`](#variant) · [`colorScheme`](#colorscheme)                       |
| Document ID and accessibility | [`documentId`](#documentid) · [`documentIndex`](#documentindex) · [`accessibilityLabels`](#accessibilitylabels)                                                                                                                         |
| Performance                   | [`blockMemo`](#blockmemo) · [`incrementalParse`](#incrementalparse)                                                                                                                                                                     |

- `undefined` and `null` both select the default. The types accept `null` only for `urlTransform`.
- Create objects, arrays, functions and components outside render. See [Performance](../rendering-and-performance.md#keep-options-stable).
- Wrapper components share this namespace. Mantine, for example, adds `codeBlock`. Check the names before adding a prop to your own.
- To define options outside a component, see [which function takes which props](../typescript-generics.md#check-configuration-with-satisfies).

<span id="input-and-progress"></span>

## Content and streaming state

### `content`

Type: `string`. Required.

All text received so far, not the latest piece. Passing only the new text replaces what is on screen.

### `streaming`

Type: `boolean`. Default: `false`.

Whether content is still arriving. It controls the cursor, the preview of unfinished formulas and images, and the `streaming` state in custom components. Set it to `false` on completion, errors and stop. It does not control incremental parsing.

### `streamingCursor`

Type: `ComponentType`. Default: none.

A component mounted after the content while `streaming` is `true`. Pass `AIMarkdownStreamingCursor` for the built-in [streaming cursor](../streaming-cursor.md).

```tsx
<AIMarkdown content={content} streaming streamingCursor={AIMarkdownStreamingCursor} />
```

<span id="parsing-and-output-policy"></span>

## Parsing and safety

### `math`

Type: `boolean`. Default: `true`.

Renders formulas with KaTeX, including mhchem. With `false`, a `math` fence becomes an ordinary code block. The bundle size stays the same.

```tsx
<AIMarkdown content={content} math={false} />
```

### `enginePlugins`

Type: `readonly AIMarkdownEnginePlugin[]`. Default: `defaultEnginePlugins`, all five plugins.

The enabled [optional plugins](../markdown-features.md). The array replaces the default set. GFM and sanitization are always on, and [`math`](#math) controls formulas. This list affects none of them. Other remark or rehype plugins are ignored.

```tsx
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const plugins = defaultEnginePlugins.filter((plugin) => plugin !== pangu);

<AIMarkdown content={content} enginePlugins={plugins} />;
```

### `contentPreprocessors`

Type: `AIMDContentPreprocessor[]`. Default: none.

Functions that change the text before parsing, in array order, after the built-in LaTeX step. The functions also run when `streaming` is `false`. See [Content preprocessing](../content-preprocessors.md).

```tsx
const preprocessors = [createRemendPreprocessor()];

<AIMarkdown content={content} streaming={pending} contentPreprocessors={pending ? preprocessors : undefined} />;
```

### `sanitizeSchema`

Type: `SanitizeSchema`. Default: library schema.

The allowed tags, attributes and protocols. Build it with [`extendSanitizeSchema`](../url-sanitization.md#extend-the-html-allowlist). A new protocol also needs [`urlTransform`](#urltransform).

### `urlTransform`

Type: `UrlTransform | null`. Default: `defaultUrlTransform`.

Checks or rewrites each address that passed the schema. `null` selects the default and does not turn the check off. See [Links and HTML safety](../url-sanitization.md).

```tsx
const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const urlTransform: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

<AIMarkdown content={content} sanitizeSchema={schema} urlTransform={urlTransform} />;
```

### `preserveOrphanReferences`

Type: `boolean`. Default: `true`.

Keeps footnote definitions without a reference, because the reference may still arrive. `false` drops them. Inside `<AIMarkdownDocuments>`, the prop of the document wrapper applies instead.

<span id="elements-and-appearance"></span>

## Components and styling

### `customComponents`

Type: `AIMarkdownCustomComponents`. Default: none.

Maps HTML elements to React components. Each receives the props of the element and the source `node`. An entry set to `undefined` keeps the default. See [Custom components](../custom-components.md).

```tsx
const components: AIMarkdownCustomComponents = {
  a: ({ node, ...props }) => <a className="link" {...props} />,
};

<AIMarkdown content={content} customComponents={components} />;
```

### `metadata`

Type: `TMetadata`. Default: none.

Application data for custom components, read with `useAIMarkdownMetadata()`. A new object updates the components that read it, without parsing again. See [Metadata](../metadata-context.md) and [React types](../typescript-generics.md).

```tsx
<AIMarkdown content={message.text} metadata={message} />
```

### `Typography`

Type: `AIMarkdownTypographyComponent`. Default: `DefaultTypography`.

The root element around the content. A replacement renders `children`, merges `style` and attaches `ref`. See [Styling](../custom-typography.md).

### `ExtraStyles`

Type: `AIMarkdownExtraStylesComponent`. Default: none.

A component between the typography root and the content, for a CSS scope or a theme provider. It has to render `children` unchanged.

### `fontSize`

Type: `number | string`. Default: `'0.9375rem'`.

The base font size. A number is in pixels. A string needs a unit: `'14px'`, not `'14'`.

```tsx
<AIMarkdown content={content} fontSize={14} />;
<AIMarkdown content={content} fontSize="1rem" />;
```

### `variant`

Type: `AIMarkdownVariant`. Default: `'default'`.

The value of `data-aimd-variant` on the root element. Use your own name with matching CSS.

### `colorScheme`

Type: `AIMarkdownColorScheme`. Default: `'light'`.

`'light'`, `'dark'` or your own name, written to `data-aimd-color-scheme`. It does not follow the system or the page theme. A custom name starts from the light colors.

<span id="document-identity-and-accessible-names"></span>

## Document ID and accessible names

### `documentId`

Type: `string`. Default: generated with `useId()`.

The prefix for footnote IDs and links. Set it for stable anchors, or to share references between sections. See [Split rendering](../documents-and-references.md#the-documentid-rule).

```tsx
<AIMarkdownDocuments>
  <AIMarkdown content={first} documentId={message.id} />
  <AIMarkdown content={second} documentId={message.id} />
</AIMarkdownDocuments>
```

- An empty string counts as missing.
- IDs longer than 16 characters appear as a hash in the HTML. Read the prefix from `clobberPrefix` in [`useAIMarkdownDocument()`](react-hooks.md#useaimarkdowndocument).

### `documentIndex`

Type: `number`. Default: page order.

The position of a section in a shared document. Set it on every section if the layout order differs from the DOM order. It does not change the order of smooth output. See [chunks that mount out of order](../../reference/react.md#chunks-that-mount-out-of-order-virtualized-lists).

### `accessibilityLabels`

Type: `AIMarkdownAccessibilityLabels`. Default: English labels.

Names for the footnote section, references, return links and tasks. Missing fields keep the English text. Use the same labels in every section of a document. See [accessible names](../interface-text.md#accessible-names).

```tsx
<AIMarkdown content={content} accessibilityLabels={{ footnotes: 'Sources' }} />
```

<span id="rendering-strategy"></span>

## Performance options

Keep both on for streaming. Turning them off preserves the final static output of a standalone message.

### `blockMemo`

Type: `boolean`. Default: `true`.

Reuses unchanged blocks. Setting it to `false` disables `incrementalParse` and [shared references](../documents-and-references.md). While a footnote or link definition streams, the [cursor](../streaming-cursor.md#footnotes) then follows the end of the main text.

### `incrementalParse`

Type: `boolean | 'conservative'`. Default: `true`.

On append, the parser reuses the stable prefix and reparses the rest when possible. This requires `blockMemo`. Replacing the content and rendering on the server always trigger a full parse.

| Value            | Behavior                                                                        |
| ---------------- | ------------------------------------------------------------------------------- |
| `true`           | Reuses text early and checks it afterwards, for example with an undefined `[1]` |
| `'conservative'` | Reuses only text that needs no later check                                      |
| `false`          | Parses the whole content on every update                                        |

## Props of other components

| Prop                                                                     | Component                     | Reference                                                              |
| ------------------------------------------------------------------------ | ----------------------------- | ---------------------------------------------------------------------- |
| `smoothPacing`, `onSmoothDrained`, `smoothCoordination`, `smoothWaiting` | `<AIMarkdownSmoothStream>`    | [Smooth output](../../reference/react.md#aimarkdownsmoothstream)       |
| `smoothTurnTaking`, `preserveOrphanReferences`                           | `<AIMarkdownDocuments>`       | [Document wrapper](../../reference/react.md#aimarkdowndocuments-props) |
| `indicator`                                                              | `<AIMarkdownStreamingCursor>` | [Streaming cursor](../../reference/react.md#aimarkdownstreamingcursor) |
| `codeBlock`                                                              | `<MantineAIMarkdown>`         | [Mantine](../../reference/react-mantine.md)                            |

`onDrained` is an option of the [smooth output hooks](react-hooks.md#smooth-output-hooks).
