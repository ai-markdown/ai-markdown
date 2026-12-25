# React components and entry points

Find what `@ai-markdown/react` exports, which path to import it from, and which component owns a prop. If you have not rendered anything yet, start with the [React quick start](../guides/quick-start.md?framework=react). Vue 3.5 has its own [reference](vue.md).

> **Upgrading?** For code written before 3.0.0, see [package migration](../guides/framework-transition.md). For the 1.x `config` object, see the [v2 migration guide](../guides/migrating-to-v2.md).

## Find an import

### The nine import paths

These are all the public JavaScript entries of the package. A deeper path that is not in this table is internal.

| Import path                                      | Main exports                                                                           | Use it to                                                                                     | Mermaid                            |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------- |
| `@ai-markdown/react`                             | `AIMarkdown`, `AIMarkdownSmoothStream`, `AIMarkdownDocuments`, hooks, providers, types | [Render an answer](#quick-start)                                                              | Not imported                       |
| `@ai-markdown/react/plugins`                     | `highlight`, `definitionList`, `smartypants`, `pangu`, `removeComments`                | [Choose optional syntax](#engine-plugins)                                                     | Not imported                       |
| `@ai-markdown/react/components`                  | `MarkdownCodeBlock`, `MarkdownImage`, `MarkdownTable` and their factories              | Register all three together                                                                   | Bundlers may resolve it            |
| `@ai-markdown/react/components/code`             | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `loadMermaid`                          | [Show code and Mermaid diagrams](../guides/optional-components.md#register-all-components)    | Default engine, loaded on demand   |
| `@ai-markdown/react/components/code/plain`       | `MarkdownCodeBlock`, `createMarkdownCodeBlock`, `useCodeBlock`, `useCodeHighlight`     | [Show code without a diagram engine](../guides/optional-components.md#import-without-mermaid) | Not imported                       |
| `@ai-markdown/react/components/code/independent` | `createMarkdownCodeBlock`, `createPeleLoader`, `createOndineLoader`                    | [Choose the diagram engine yourself](../guides/diagrams.md#use-another-engine)                | Only if your own loader imports it |
| `@ai-markdown/react/components/image`            | `MarkdownImage`, `createMarkdownImage`                                                 | [Preview images](../guides/images.md)                                                         | Not imported                       |
| `@ai-markdown/react/components/table`            | `MarkdownTable`, `createMarkdownTable`                                                 | [Copy a table or download it as CSV](../guides/tables.md)                                     | Not imported                       |
| `@ai-markdown/react/components/diagram`          | `useDiagram`, `DiagramViewport`                                                        | [Build your own diagram view](../guides/component-toolkit.md#custom-ui-and-lifecycle)         | Not imported; you pass a loader    |

CSS is separate. Import it from [`@ai-markdown/styles`](../../../../packages/styles/README.md); no JavaScript entry adds it for you.

### Look up a symbol

| Symbol                                                                 | Import from                    | Where it is explained                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `AIMarkdown` (default and named export)                                | root                           | [Quick start](#quick-start) · [all props](../guides/api/react-props.md)                                                                    |
| `AIMarkdownSmoothStream`, `onSmoothDrained`                            | root                           | [Smooth output](#aimarkdownsmoothstream)                                                                                                   |
| `useSmoothStream`, `useDocumentSmoothStream`, `onDrained`              | root                           | [Pacing hooks](../guides/api/react-hooks.md#pacing-hooks)                                                                                  |
| `AIMarkdownStreamingCursor`                                            | root                           | [Streaming cursor](#aimarkdownstreamingcursor)                                                                                             |
| `AIMarkdownDocuments`, `useDocumentRegistry`                           | root                           | [Cross-chunk coordination](#cross-chunk-coordination)                                                                                      |
| `useAIMarkdownState`, `useAIMarkdownTheme` and the other context hooks | root                           | [React hooks](../guides/api/react-hooks.md#hooks)                                                                                          |
| `AIMarkdownBehaviorsProvider`, `AIMarkdownStateProvider`               | root                           | [Additive providers](../guides/api/react-hooks.md#additive-providers)                                                                      |
| `defineTheme`, `defineBehaviors`, `definePipeline`                     | root                           | [Behavior props](#behavior-props) · [typed fragments](../guides/typescript-generics.md#check-fragments-without-widening-away-useful-types) |
| `defaultUrlTransform`, `extendSanitizeSchema`                          | root                           | [URL schemes and sanitization](#custom-url-schemes-and-sanitization)                                                                       |
| `defaultEnginePlugins`, `pangu` and the other plugins                  | `/plugins`                     | [Engine plugins](#engine-plugins)                                                                                                          |
| `MarkdownTable`                                                        | `/components/table`            | [Rich components](#rich-components)                                                                                                        |
| `MarkdownImage`                                                        | `/components/image`            | [Image preview](../guides/images.md)                                                                                                       |
| `MarkdownCodeBlock`                                                    | `/components/code` or `/plain` | [Code blocks and diagrams](../guides/optional-components.md#register-all-components)                                                       |

For every name, including types, see [Exported API](#exported-api).

## Installation

```bash
# npm
npm install @ai-markdown/react @ai-markdown/styles katex

# pnpm
pnpm add @ai-markdown/react @ai-markdown/styles katex

# yarn
yarn add @ai-markdown/react @ai-markdown/styles katex
```

Install the adapter, not `core` or `engine`: it depends on matching versions of both. `@ai-markdown/styles` is an optional peer; install the same version when you import its CSS. Adapter authors who use `core` or `engine` directly should keep all of these versions equal.

### Peer Dependencies

```json
{
  "react": "^19.0.0",
  "react-dom": "^19.0.0",
  "katex": "^0.16.0 || ^0.17.0 || ^0.18.2 || ^0.19.0",
  "mermaid": "^12.4.1"
}
```

KaTeX is a required peer. Install `katex` in your application and import its stylesheet only when displaying math. Mermaid is optional; install it only for the default code block entry (`/components/code` or `/components`).

### CSS Dependencies

For LaTeX math rendering, include the KaTeX stylesheet:

```tsx
import 'katex/dist/katex.min.css';
```

Use the same KaTeX version on the server, in the browser and for CSS.

For the built-in default typography, include the typography CSS from `@ai-markdown/styles`:

```tsx
import '@ai-markdown/styles/markdown.css';
```

## Quick Start

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

function App() {
  return <AIMarkdown content="Hello **world**! Math: $E = mc^2$" />;
}
```

"world" appears in bold and the equation is typeset. Leave out the KaTeX stylesheet if your content has no math.

### Streaming Example

`content` always holds the whole answer so far, not the latest delta. Keep the same component mounted while the text grows.

```tsx
function StreamingChat({ content, isStreaming }: { content: string; isStreaming: boolean }) {
  return <AIMarkdown content={content} streaming={isStreaming} colorScheme="dark" />;
}
```

<span id="features"></span>

### What the base component renders

- GFM tables, strikethrough, task lists and autolinks; emoji shortcodes; source line breaks as `<br>`.
- Inline and display math through KaTeX, including mhchem.
- Emphasis and bare URLs next to Chinese, Japanese and Korean text.
- Five optional transforms, all on by default: [engine plugins](#engine-plugins).

Fenced code stays plain text. Highlighting, Mermaid, table export and image previews are [rich components](#rich-components) that you register. See [Markdown syntax](../guides/markdown-features.md) for examples of each construct.

## Props API Reference

### `AIMarkdownProps<TMetadata>`

[React props](../guides/api/react-props.md) lists every prop of `<AIMarkdown>` with its type, default and conditions. Wrapper authors should also use that page as the prop-name registry.

Three other components have props of their own. These are not `<AIMarkdown>` props:

| Component                     | Own props                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------- |
| `<AIMarkdownSmoothStream>`    | [`smoothPacing`, `onSmoothDrained`, `smoothCoordination`, `smoothWaiting`](#aimarkdownsmoothstream) |
| `<AIMarkdownStreamingCursor>` | [`indicator`](#aimarkdownstreamingcursor)                                                           |
| `<AIMarkdownDocuments>`       | [`preserveOrphanReferences`, `smoothTurnTaking`, `children`](#aimarkdowndocuments-props)            |

To localize footnotes and unnamed tasks, pass [`accessibilityLabels`](../guides/interface-text.md#accessible-names).

## Streaming Support

Set `streaming` from the state of the source, and set it back to `false` on success, cancellation and failure. The flag reaches custom components through `useAIMarkdownState()`, mounts the cursor and enables previews of unfinished math. It does not switch incremental parsing on or off.

Use one renderer per answer. For a complete client, read [React streaming chat](../guides/chat.md?framework=react); for the transport, read [Read SSE events](../guides/reading-sse.md).

### `<AIMarkdownSmoothStream>`

Replace `<AIMarkdown>` with this component when network bursts make the text jump. It takes every `<AIMarkdown>` prop, plus four of its own:

| Prop                 | Type                                     | Default      | Effect                                                                                              |
| -------------------- | ---------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------- |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | Trades steadier output against staying closer to the source                                         |
| `onSmoothDrained`    | `() => void`                             | –            | Called when the source has ended and the remaining text has been revealed                           |
| `smoothCoordination` | `boolean`                                | `true`       | `false` lets this chunk reveal without waiting for its turn in a shared document                    |
| `smoothWaiting`      | `boolean`                                | `false`      | Holds the place of an empty chunk in a shared document until its input starts or it completes empty |

```tsx
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

interface AnswerProps {
  text: string;
  receiving: boolean;
  onShown: () => void;
}

export function Answer({ text, receiving, onShown }: AnswerProps) {
  return (
    <AIMarkdownSmoothStream
      content={text}
      streaming={receiving}
      streamingCursor={AIMarkdownStreamingCursor}
      onSmoothDrained={onShown}
    />
  );
}
```

`onSmoothDrained` tells you that the display has caught up. It does not run for text that was already there on mount, for an empty answer or when the visible text is replaced. Save the answer when the request completes, not when this callback runs.

Do not combine this component with `useSmoothStream`: that would pace the text twice. Use the hook when another component has to render the text. [React smooth streaming](../guides/smooth-streaming.md) explains pacing, turn-taking and the callback in detail.

### `<AIMarkdownStreamingCursor>`

Pass the component itself to the `streamingCursor` prop, as above. It mounts only while the renderer's `streaming` is `true`. The built-in dot turns into a spinning ring after five seconds without a content change. The animation comes from `@ai-markdown/styles/cursor.css`, which `markdown.css` and `@ai-markdown/react-mantine/styles.css` already include.

Its only prop is `indicator`, a component that draws a different mark. The slot passes no props, so bind `indicator` in a small component at module scope; see [custom indicators](../guides/streaming-cursor.md#custom-indicators).

Do not append a cursor character to `content`: it changes the Markdown source and can end up inside code or math. The built-in cursor hides after code, math and images. Your own elements can opt in or out with [`data-aimd-cursor`](../guides/streaming-cursor.md#cursor-entry-for-your-own-elements-370).

## Cross-chunk Coordination

When a single logical markdown document is split across multiple
`<AIMarkdown>` instances (chunked streaming for chat UIs, etc.), wrap
them in `<AIMarkdownDocuments>` and pass the SAME `documentId` to every
chunk to coordinate footnotes, link references, and image references
across chunks:

```tsx
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/react';

<AIMarkdownDocuments>
  {message.chunks.map((chunk) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} />
  ))}
</AIMarkdownDocuments>;
```

Without the wrapper, each `<AIMarkdown>` resolves references only within its own content. Each chunk must be complete Markdown on its own: the wrapper does not rejoin a fence, table or paragraph that was cut in two. See [Split answers and shared references](../guides/documents-and-references.md).

### Chunks that mount out of order (virtualized lists)

By default, a chunk takes its place among the connected DOM nodes when it registers. This puts a remounted row back in page order, even in a virtualized list.

Set `documentIndex` on **every chunk** when their DOM roots cannot be compared, when keyed rows move without remounting, or when the typography node is missing at registration. Also supply indices if React custom typography does not attach its ref to a DOM element (including class components), or if a portal displays the content elsewhere.

For example, pass the logical row index when a virtualizer positions rows independently of DOM order.

```tsx
<AIMarkdownDocuments>
  {message.chunks.map((chunk, i) => (
    <AIMarkdown key={chunk.id} content={chunk.markdown} documentId={message.id} documentIndex={i} />
  ))}
</AIMarkdownDocuments>
```

React supports `<Activity>`. A hidden chunk leaves the document, giving up its footnote numbers, the shared footer and its smooth-stream turn. When shown, it returns to its page position. An admitted chunk with unchanged input resumes from its retained prefix and keeps its remaining drain time. A static edit made while a finished stream is hidden appears in full on return without calling `onSmoothDrained`. A queued chunk keeps waiting for its turn.

### `<AIMarkdownDocuments>` Props

| Prop                       | Type        | Default | Description                                                                                                                                                                                                                                                                                                         |
| -------------------------- | ----------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preserveOrphanReferences` | `boolean`   | `true`  | Controls orphan-reference protection for every chunk under this wrapper. Unconditionally overrides each chunk's `preserveOrphanReferences` prop. Does not gate cross-chunk coordination itself (that's gated by wrapper + `documentId`).                                                                            |
| `smoothTurnTaking`         | `boolean`   | `true`  | Wrapper-level switch for smooth-stream turn-taking: when `true`, `<AIMarkdownSmoothStream>` chunks sharing this `documentId` type one at a time in mount order. `false` lets every chunk pace independently. See [smooth streaming → turn-taking](../guides/smooth-streaming.md#multi-chunk-documents-turn-taking). |
| `children`                 | `ReactNode` | -       | The `<AIMarkdown>` instances to coordinate. Do not nest document wrappers: development throws; production logs an error and renders children using the outer wrapper.                                                                                                                                               |

### `useDocumentRegistry(documentId)`

The full signature is `useDocumentRegistry(documentId: string | undefined, documentIdExplicit?: boolean): Registry | null`. The second argument defaults to `true`; pass `false` when the identity was generated automatically rather than supplied for coordination.

Returns the provider-owned registry for the ID, or `null` outside `<AIMarkdownDocuments>`, for an empty/undefined ID, or when `documentIdExplicit` is false. The read-only `Registry` type is exported; the hook does not register a chunk or subscribe the component to registry changes.

For reactive reads, pair a registry subscription with cleanup through React's external-store API; see [Reactive registry reads](../guides/api/document-registry.md#subscribe-to-changes). Treat returned definitions and snapshots as borrowed data. Provider and renderer lifecycle owns registration and release; a consumer of this read hook must not mutate registry internals.

```tsx
import { useDocumentRegistry, type Registry } from '@ai-markdown/react';

function MyHelper({ documentId }: { documentId: string }) {
  const registry: Registry | null = useDocumentRegistry(documentId);
  // null when no <AIMarkdownDocuments> ancestor — treat as "run standalone".
}
```

## Rich components

Rich components replace the renderer of one HTML element through `customComponents`. Import only the one you need. This adds copy and download buttons to tables:

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';

export function RouteTable() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

The table gets a "Download CSV" button; the file starts with `Route,Minutes`. If the table shows no buttons, check the `table` key. If the buttons look unstyled, check the CSS.

`img` takes `MarkdownImage` and `pre` takes `MarkdownCodeBlock` in the same way. To rule out a diagram engine altogether, use the independent factory and say so:

```tsx
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code/independent';

const CodeBlock = createMarkdownCodeBlock({ mermaidEngine: false });
const components = { pre: CodeBlock };
```

`mermaidEngine` is required here. `false` shows Mermaid fences as code; a loader such as `createPeleLoader(() => import('pele'))` draws them. For a view of your own, the diagram entry supplies the state and the container:

```tsx
import { DiagramViewport, useDiagram } from '@ai-markdown/react/components/diagram';
```

[Code blocks, diagrams, images and tables](../guides/optional-components.md) covers highlighting, options, labels and engines.

## Engine Plugins

Optional syntax and typography steps are selected with the `enginePlugins` prop. It accepts only the plugin objects exported from `@ai-markdown/react/plugins`. All five are on by default.

| Plugin           | Description                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------- |
| `highlight`      | `==Highlight==` syntax support                                                                          |
| `definitionList` | Definition list syntax ([PHP Markdown Extra](https://michelf.ca/projects/php-markdown/extra/#def-list)) |
| `removeComments` | Strip HTML comments                                                                                     |
| `smartypants`    | Typographic substitutions: curly quotes, em-dashes (`--`), ellipses (`...`)                             |
| `pangu`          | Auto-insert spaces between CJK and half-width characters                                                |

### Example: Selective Plugins

An array **replaces the whole selection**. This one keeps two plugins and turns the other three off:

```tsx
import AIMarkdown from '@ai-markdown/react';
import { highlight, smartypants } from '@ai-markdown/react/plugins';

const PLUGINS = [highlight, smartypants]; // module scope — stable reference

<AIMarkdown content={markdown} enginePlugins={PLUGINS} />;
```

To turn off a single plugin, filter the default set:

```tsx
import { defaultEnginePlugins, pangu } from '@ai-markdown/react/plugins';

const PLUGINS = defaultEnginePlugins.filter((p) => p !== pangu);
```

- The order of the array has no effect. Duplicates are dropped, with a warning in development.
- Other remark or rehype plugins are ignored, with a warning in development: incremental parsing has to know every syntax it may cut. Use `contentPreprocessors` or `customComponents` to extend content.
- Plugin objects cannot be serialized. Store `plugin.name` (typed as `AIMarkdownEnginePluginName`) and map it back to the exported object when you load the configuration.

## Behavior Props

Four props control how the renderer works. All default to `true`; most applications leave them alone.

| Prop                                                                                | Change it when                                                                                       |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [`math`](../guides/api/react-props.md#math)                                         | Dollar signs and backslash delimiters in your content are never math                                 |
| [`blockMemo`](../guides/api/react-props.md#blockmemo)                               | You are debugging a standalone document. `false` also turns off incremental parsing and coordination |
| [`incrementalParse`](../guides/api/react-props.md#incrementalparse)                 | You want to know whether incremental parsing causes a problem                                        |
| [`preserveOrphanReferences`](../guides/api/react-props.md#preserveorphanreferences) | Definitions that nothing refers to should disappear                                                  |

Pass them directly or keep them together with `defineBehaviors`:

```tsx
import AIMarkdown, { defineBehaviors } from '@ai-markdown/react';

const fullParse = defineBehaviors({ blockMemo: false, incrementalParse: false });

<AIMarkdown content={markdown} {...fullParse} />;
```

## Custom URL Schemes and Sanitization

Links and images keep `http`, `https`, `irc`, `ircs`, `mailto` and `xmpp` URLs, within the limits the schema sets for each attribute. Relative URLs work too. `javascript:`, `data:` and private schemes such as `myapp:` are removed.

### The Two-Gate Model

A URL passes two checks, and a private scheme needs both to allow it:

1. `sanitizeSchema` runs first and removes tags, attributes and protocols that are not listed.
2. `urlTransform` runs at render time on every URL attribute that is left. It receives the attribute name, so it can treat `href` and `src` differently. It cannot bring back what the schema removed.

### Allowing a Custom Scheme

```tsx
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/react';

// Gate 2: compose with the default so https/mailto/etc. still work.
const ALLOWED = /^myapp:/i;
const URL_TRANSFORM: UrlTransform = (url, key, node) =>
  key === 'href' && ALLOWED.test(url) ? url : defaultUrlTransform(url, key, node);

// Gate 1: allow the application scheme for links. Images keep their default policy.
const SCHEMA = extendSanitizeSchema((s) => {
  s.protocols!.href!.push('myapp');
});

function App() {
  return <AIMarkdown content={markdown} urlTransform={URL_TRANSFORM} sanitizeSchema={SCHEMA} />;
}
```

<span id="reference-stability-and-the-cache"></span>

Keep both values at module scope, or memoize them if they depend on state. A new `urlTransform` function on every render discards the block cache.

### `extendSanitizeSchema((draft) => Schema | void)`

The callback receives a deep copy of the library's schema. Change it in place, or return a complete replacement. Use this helper instead of writing a schema from scratch: the default also lets highlights, math and cross-chunk references through.

```tsx
const SCHEMA = extendSanitizeSchema((s) => {
  (s.tagNames ??= []).push('my-widget'); // add a tag
  s.protocols!.href!.push('myapp'); // permit a protocol
  (s.attributes ??= {})['my-widget'] = ['dataId', 'dataMode']; // allow attributes
  // No `return` needed — mutate-only is fine.
});
```

<span id="regex-escaping-for-------in-scheme-names"></span>
<span id="inspecting-the-default-schema"></span>
<span id="api-stability-of-urltransform-and-sanitizeschema"></span>

[Links and HTML safety](../guides/url-sanitization.md) covers [reference stability](../guides/url-sanitization.md#reference-stability--asymmetric-handling), [scheme names with `+` or `.`](../guides/url-sanitization.md#regex-escaping-for-scheme-names), [inspecting the default schema](../guides/url-sanitization.md#inspecting-the-default-schema) and references resolved across chunks. The `UrlTransform` and `SanitizeSchema` types [follow their upstream packages](../guides/typescript-generics.md#api-stability-of-urltransform-and-sanitizeschema).

## Hooks

<span id="the-five-narrow-hooks"></span>
<span id="useaimarkdown--the-aggregate"></span>
<span id="useaimarkdownmetadatatmetadata"></span>
<span id="usestablevaluetvalue-t"></span>
<span id="usestablerecordrecord-table"></span>

Components rendered inside `<AIMarkdown>` can read its theme, streaming state, document, behaviors and metadata. [Choose a hook by the state you need](../guides/api/react-hooks.md#choose-a-hook).

## Additive Providers

<span id="group-key-registry"></span>

`AIMarkdownBehaviorsProvider` and `AIMarkdownStateProvider` carry a wrapper's own options to its components. Place them outside `<AIMarkdown>`; see [additive providers](../guides/api/react-hooks.md#additive-providers).

## Typography and Styling

### Built-in Default Typography

`DefaultTypography` renders one `<div>` around the content. The attributes follow the `variant` and `colorScheme` props, and the variable follows `fontSize`:

```html
<div
  class="aimd-typography-root"
  data-aimd-variant="default"
  data-aimd-color-scheme="light"
  style="width: 100%; font-size: 0.9375rem; --aimd-font-size-root: 0.9375rem"
>
  <!-- markdown content -->
</div>
```

The rules for this markup are in `@ai-markdown/styles/markdown.css`.

#### Customization tokens

Change spacing, headings, fonts and colors with CSS variables in your own stylesheet:

```css
[data-aimd-variant='default'] {
  --aimd-spacing-lg: calc(var(--aimd-font-size-root) * 1.5); /* roomier paragraphs */
  --aimd-h1-font-size: calc(var(--aimd-font-size-root) * 2.5); /* bigger H1 */
  --aimd-font-weight-strong: 600; /* lighter headings + th */
  --aimd-color-anchor: #ff6b6b; /* red links */
}
```

[CSS design tokens](../guides/design-tokens.md) lists every variable, its default and the [stability contract](../guides/design-tokens.md#stability-contract).

### Custom Typography Component

Pass `Typography` when you need a different root element:

```tsx
import type { AIMarkdownTypographyProps } from '@ai-markdown/react';

function MyTypography({ children, ref, fontSize, variant, colorScheme, style }: AIMarkdownTypographyProps) {
  return (
    <div ref={ref} className={`my-markdown ${colorScheme}`} style={{ fontSize, ...style }}>
      {children}
    </div>
  );
}

<AIMarkdown content={markdown} Typography={MyTypography} />;
```

<span id="injected-css-custom-properties"></span>

Merge `style` onto the root: it carries `--aimd-font-size-root`, which the shared sizes are based on. Attach `ref` to the element around the content so that a coordinated document can order its chunks. See [the typography contract](../guides/custom-typography.md#the-typography-contract).

### Extra Styles Wrapper

`ExtraStyles` renders between the typography root and the content. Use it for a CSS scope or a theme provider:

```tsx
import type { AIMarkdownExtraStylesProps } from '@ai-markdown/react';

function MyExtraStyles({ children }: AIMarkdownExtraStylesProps) {
  return <div className="my-extra-scope">{children}</div>;
}

<AIMarkdown content={markdown} ExtraStyles={MyExtraStyles} />;
```

## Custom Components

`customComponents` maps an HTML element name to your component:

```tsx
import type { AIMarkdownCustomComponents } from '@ai-markdown/react';

const components: AIMarkdownCustomComponents = {
  // Keep the other attributes: footnote links need their id and labels.
  a: ({ node, href, children, ...props }) => {
    const external = /^https?:\/\//i.test(href ?? '');
    return (
      <a {...props} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => <img src={src} alt={alt} loading="lazy" />,
};

<AIMarkdown content={markdown} customComponents={components} />;
```

Define the map at module scope. More recipes are in [React custom components](../guides/custom-components.md).

## Metadata

`metadata` hands application data, such as a message id or a callback, to custom components. They read it with `useAIMarkdownMetadata()`:

```tsx
interface ChatMetadata {
  messageId: string;
  onCopyCode: (code: string) => void;
  onRegenerate: () => void;
}

<AIMarkdown<ChatMetadata>
  content={markdown}
  metadata={{
    messageId: msg.id,
    onCopyCode: handleCopy,
    onRegenerate: handleRegenerate,
  }}
/>;
```

[React metadata](../guides/metadata-context.md) shows the reading side, the scope of a value and live updates.

## Content Preprocessors

`contentPreprocessors` changes the source text before it is parsed. The built-in LaTeX step runs first, then yours in array order:

```tsx
import type { AIMDContentPreprocessor } from '@ai-markdown/react';

const stripFrontmatter: AIMDContentPreprocessor = (content) => content.replace(/^---[\s\S]*?---\n/, '');
const PREPROCESSORS = [stripFrontmatter]; // module scope — stable reference

<AIMarkdown content={markdown} contentPreprocessors={PREPROCESSORS} />;
```

See [content preprocessing](../guides/content-preprocessors.md) for streaming repair and the effect on incremental parsing.

## TypeScript Generics

`TMetadata` is the only type parameter of the components:

```tsx
import AIMarkdown from '@ai-markdown/react';

interface MyMetadata {
  messageId: string;
}

<AIMarkdown<MyMetadata> content={markdown} metadata={{ messageId: '123' }} />;
```

[React TypeScript types](../guides/typescript-generics.md) covers the matching hook, wrappers and optional values.

## Package family

| Package                                                                                        | Role                                                                                                                                   | Version policy                                            |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [`@ai-markdown/core`](../../../../packages/core/README.md)                                     | Framework-independent sessions, block planning, contributions and smooth coordination                                                  | Release train; exact engine dependency                    |
| [`@ai-markdown/react`](react.md)                                                               | The React renderer — `<AIMarkdown>`, `<AIMarkdownSmoothStream>`, `<AIMarkdownDocuments>`, hooks, providers                             | Release train                                             |
| [`@ai-markdown/vue`](vue.md)                                                                   | Vue 3.5 renderer — components, scoped slots, SSR/hydration and smooth composables                                                      | Release train; exact core and engine dependencies         |
| [`@ai-markdown/react-mantine`](react-mantine.md)                                               | Mantine UI bindings — themed typography, code-highlight tabs, Mermaid, color-scheme wiring                                             | Release train; same-version React peer                    |
| [`@ai-markdown/engine`](../../../../packages/engine/README.md)                                 | Framework-agnostic engine — incremental parsing, LaTeX preprocessing, plugin pipeline, cross-chunk registry                            | Release train; pinned exactly by shared core and adapters |
| [`@ai-markdown/styles`](../../../../packages/styles/README.md)                                 | Framework-independent stylesheets — design tokens, default typography, rich-component look; installed by applications that import them | Release train                                             |
| [`@ai-markdown/rehype-katex`](../../../../packages/rehype-katex/README.md)                     | rehype plugin that renders math with the application's KaTeX installation                                                              | Independent semver                                        |
| [`@ai-markdown/remark-mark-highlight`](../../../../packages/remark-mark-highlight/README.md)   | remark plugin for `==mark==` highlight syntax                                                                                          | Independent semver                                        |
| [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md) | Shared language detection for unlabelled code blocks and mapping of fence languages to Shiki or highlight.js names, used by core       | Independent semver                                        |

## Compatibility

| Item           | Requirement                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React          | ^19.0.0 (`react`, `react-dom` peer dependencies)                                                                                                                                                                               |
| KaTeX          | `^0.16`, `^0.17`, `^0.18.2` or `^0.19` (required)                                                                                                                                                                              |
| Node           | `>=22.12.0` (`engines.node`)                                                                                                                                                                                                   |
| Module formats | ESM and CJS, TypeScript types for both, `sideEffects` declared                                                                                                                                                                 |
| Runtimes       | Browser, Node, edge/workers; server rendering via `renderToString`, and the bundle keeps its `"use client"` directive for React Server Components apps — see [Streaming & performance](../guides/streaming-and-performance.md) |
| Bundling       | ESM/CJS artifacts and declared side effects; selecting fewer plugins disables their pipeline behavior, but does not guarantee their dependencies disappear from the bundle                                                     |

## Architecture Overview

```text
<AIMarkdown>
  <AIMarkdownMetadataProvider>          // Separate context for metadata
    <AIMarkdownProvider>                // Per-system contexts: document, state, theme, behaviors
      <Typography>                      // Configurable typography wrapper
        <ExtraStyles?>                  // Optional extra style wrapper
          <AIMarkdownContent />         // react-markdown with remark/rehype plugin chain
        </ExtraStyles?>
      </Typography>
    </AIMarkdownProvider>
  </AIMarkdownMetadataProvider>
</AIMarkdown>
```

The two providers in this tree are internal. Each of the five contexts notifies only its own subscribers, so a change of `streaming` does not re-render a component that reads only the theme.

## Exported API

Everything in this list comes from `@ai-markdown/react` unless a heading names another path. For the rich component entries, see [the nine import paths](#the-nine-import-paths).

### Default Export

- `AIMarkdown` -- the main component (memoized); also available as a named export

### Components

- `DefaultTypography` renders the default shell from `fontSize`, `variant` and `colorScheme`. It attaches the typography `ref` to its root element for document ordering.
- `AIMarkdownDocuments` -- optional outer wrapper enabling cross-chunk coordination
- `AIMarkdownStreamingCursor` -- built-in inline cursor for the `streamingCursor` slot
- `CURSOR_ENTRY_ATTRIBUTE` -- the `data-aimd-cursor` attribute name; its values are the `CursorEntry` type
- `AIMarkdownSmoothStream` -- `<AIMarkdown>` plus typewriter pacing (`smooth*` props); chunks sharing a `documentId` under `<AIMarkdownDocuments>` reveal turn-by-turn (one typewriter, one cursor); see [smooth streaming](../guides/smooth-streaming.md)

### Providers

- `AIMarkdownBehaviorsProvider` -- additive transport for wrapper/app behavior groups (stack outside `<AIMarkdown>`)
- `AIMarkdownStateProvider` -- additive transport for extension lifecycle-state groups

### Hooks

- `useAIMarkdownState()`, `useAIMarkdownTheme()`, `useAIMarkdownDocument()`, `useAIMarkdownBehaviors()`, `useAIMarkdownMetadata<T>()` -- the five narrow hooks
- `useAIMarkdown()` -- the aggregate (subscribes to all five contexts)
- `useDocumentRegistry()` -- access to the cross-chunk document registry
- `useSmoothStream()` -- typewriter pacing as a hook; returns a props-shaped `{ content, streaming, flush }` that spreads into any wrapper
- `useDocumentSmoothStream()` -- `useSmoothStream` plus document turn-taking (`waiting` reserves an empty slot before input): pass a `documentId` and, under `<AIMarkdownDocuments>`, chunks reveal in mount order (one typewriter, one cursor); degrades to plain `useSmoothStream` without one
- `useStableValue()` -- keeps a value's reference stable
- `useStableRecord()` -- the stability firewall, for wrapper authors

### Factories

- `defineTheme`, `defineBehaviors`, `definePipeline` -- frozen, typed, reference-stable flat prop fragments (identity + types + `Object.freeze`, zero logic)
- `createRemendPreprocessor()` -- opt-in streaming tail-repair factory for `contentPreprocessors` (effect enabled by including it in the preprocessor array)
- `createSmoothStreamController()` -- the framework-free pacing core beneath `useSmoothStream` (no React/DOM dependency); accepts advanced numeric overrides on top of the pacing presets
- `SMOOTH_STREAM_PACING_PRESETS` -- the frozen parameter bundles behind the three `smoothPacing` presets

### Constants and Helpers

- `defaultUrlTransform` -- the library's built-in URL-allowlist transform; compose with this when supplying a custom `urlTransform`
- `extendSanitizeSchema((draft) => Schema | void)` -- mutate-and-return factory that produces a sanitize schema from a deep clone of the library default; preserves cross-chunk and KaTeX invariants
- `AIMarkdownStabilityPolicy` -- policy enum for `useStableRecord` tables (`DEEP_EQUAL` / `WARN_ONLY` / `PASS_THROUGH`)

### `@ai-markdown/react/plugins` (subpath)

- `highlight`, `definitionList`, `smartypants`, `pangu`, `removeComments` -- the sealed engine plugin singletons
- `defaultEnginePlugins` -- all five, the shipped default selection

### Types

- `AIMarkdownProps`
- `AIMarkdownDocumentsProps`
- `AIMarkdownCustomComponents`
- `AIMarkdownMetadata`
- `AIMarkdownEnginePlugin`, `AIMarkdownEnginePluginName` -- sealed plugin type + its name union (the serialization escape hatch)
- `AIMarkdownTypographyProps`
- `AIMarkdownTypographyComponent`
- `AIMarkdownExtraStylesProps`
- `AIMarkdownExtraStylesComponent`
- `AIMarkdownVariant`
- `AIMarkdownColorScheme`
- `AIMDContentPreprocessor`, `RemendPreprocessorOptions`
- `AIMarkdownThemeProps`, `AIMarkdownBehaviorProps`, `AIMarkdownPipelineProps` -- the `define*` factory input types
- `AIMarkdownStabilityTable` -- table type for `useStableRecord`
- Context payload types: `AIMarkdownDocumentInfo`, `AIMarkdownThemeInfo`, `AIMarkdownStateCore`, `AIMarkdownBehaviorsCore`, `AIMarkdownStateGroups`, `AIMarkdownBehaviorGroups`, `AIMarkdownExtensionGroups`, `AIMarkdownAggregate`
- Streaming cursor types: `AIMarkdownStreamingCursorProps`, `AIMarkdownStreamingIndicatorProps`, `AIMarkdownStreamingIndicatorComponent`
- Smooth streaming types: `AIMarkdownSmoothStreamProps`, `SmoothStreamController`, `SmoothStreamOptions`, `SmoothStreamPacing`, `SmoothStreamPacingParams`, `UseSmoothStreamOptions`, `UseSmoothStreamResult`, `UseDocumentSmoothStreamOptions`
- `AIMarkdownAccessibilityLabels`, `CursorEntry`, `IncrementalParseMode` -- value types of `accessibilityLabels`, `data-aimd-cursor` and `incrementalParse`
- `UrlTransform`, `SanitizeSchema` -- prop-type aliases for the URL handling props (track upstream `react-markdown` / `rehype-sanitize` shapes)
- Cross-chunk registry types: `Registry`, `ChunkData`, `FootnoteDef`, `LinkDef`, `RefRecord`, `RefKind`

<span id="documentation"></span>

## Integration checks and implementation boundaries

Check the plain renderer with its CSS first. Then add one thing at a time: tokens, `customComponents`, metadata, and last a schema or URL policy. A missing style is then easy to tell from a parsing or sanitizing result.

- **Streaming.** Keep component keys stable and end `streaming` on success, cancellation and failure. A finished block can still re-render through its own state, context or store subscriptions.
- **Coordination.** Test a definition that arrives late and a chunk that remounts. The server and the first hydrated frame resolve only local definitions; shared ones follow once effects have run. An auto-generated id never joins a shared document.
- **URL policy.** A reference resolved across chunks follows the policy of the chunk that shows it. The registry returns raw URLs, so apply your policy before rendering them in a sidebar of your own.

For measurements, see [verification](../guides/verification.md) and [React incremental rendering](../guides/streaming-and-performance.md). To build on the adapter, see [React integrations](../guides/extending-via-subpackage.md) and the [architecture](../guides/architecture.md). The public inputs are resolved in [`src/index.tsx`](../../../../packages/react/src/index.tsx); rendering lives in [`MarkdownContent`](../../../../packages/react/src/components/MarkdownContent.tsx).

## License

MIT
