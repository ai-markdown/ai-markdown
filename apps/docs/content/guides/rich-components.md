# Code blocks, diagrams, images and tables

Without any extra setup, AI Markdown renders tables, images and fenced code as ordinary HTML. The optional components add interaction: copying and downloading a table, previewing an image, highlighting code, drawing a diagram. Register the ones you need through `customComponents`. They need no additional provider.

The examples below assume a page that already renders Markdown with the [React](react-quick-start.md) or [Vue](vue-quick-start.md) quick start.

## Choose by effect

Import paths below are relative to your adapter: `components/table` stands for `@ai-markdown/react/components/table` or `@ai-markdown/vue/components/table`.

| What you want                                                                  | Element   | Import path                   | What else to install                         |
| ------------------------------------------------------------------------------ | --------- | ----------------------------- | -------------------------------------------- |
| [Copy a table or download it as CSV](#table-export)                            | `table`   | `components/table`            | Nothing                                      |
| [Open images in a fullscreen preview](#image-preview)                          | `img`     | `components/image`            | `@ai-markdown/styles` for the preview layout |
| [Copy, collapse and highlight code](#code-blocks)                              | `pre`     | `components/code/plain`       | A highlighter, if you want colors            |
| [Draw Mermaid diagrams](#mermaid-pele-and-ondine)                              | `pre`     | `components/code`             | `mermaid`                                    |
| [Draw with another engine, without Mermaid](#no-mermaid-dependency)            | `pre`     | `components/code/independent` | The engine you choose                        |
| [Turn on code, diagrams, images and tables together](#register-all-components) | All three | `components`                  | `mermaid`                                    |

**Highlighting and diagrams are separate choices.** The import path decides whether a diagram engine comes with the code block. Colors come from the `highlighter` option, which all three code paths accept. None of them includes a highlighter.

The stylesheets are optional and never imported for you. The examples use `@ai-markdown/styles`, which you install at the same version as the adapter:

```bash
pnpm add @ai-markdown/styles
```

With `@ai-markdown/react-mantine`, code highlighting and diagrams are already set up. Start from [Mantine code blocks and diagrams](mantine-code-blocks.md) and come back here for [images and tables](#mantine-and-styling).

These components are available from 3.3.0; `components/diagram` and `components/code/independent` from 3.5.0.

## Table export

`MarkdownTable` adds **Copy table** and **Download CSV** above each table.

### Table in React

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

### Table in Vue

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownTable } from '@ai-markdown/vue/components/table';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/table.css';

const components = { table: MarkdownTable };
const content = '| Route | Minutes |\n| --- | --- |\n| A | 15 |\n| B | 24 |';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

Both render two data rows, and the downloaded `table.csv` holds the lines `Route,Minutes`, `A,15` and `B,24`.

### What is exported

Tables retain their rendered children and custom `th`/`td` components. The wrapper adds keyboard-focusable horizontal scrolling, Copy table (TSV), and Download CSV (UTF-8 with BOM). Export takes a synchronous snapshot of the currently committed sanitized table, so an ongoing stream does not mutate an export already started.

The table reports only the latest copy request. Switching documents or changing the exported TSV clears the feedback and invalidates pending results. Formatting changes that leave the TSV unchanged preserve the feedback.

Exported values follow Markdown semantics: link labels, inline code text, image alt text, line breaks, and TeX math annotations once. Extra buttons or UI inserted by a custom cell renderer are excluded. Text may already reflect configured typography transformations. Formula-like text is prefixed with an apostrophe for spreadsheet import; negative numbers remain numeric. Escaping embedded quotes, delimiters and newlines is separate from that text policy.

Only rectangular tables without merged cells are exported. Unsupported structures remain visible and scrollable, with export disabled and a reason. `projectTable` reports the reason as a code (`mergedCells`, `notRectangular`, `unsupportedStructure`, `unsupportedContent` or `unavailable`); the table's labels hold the sentence for each. This component does not sort, edit, paginate or virtualize data.

## Image preview

`MarkdownImage` shows loading and error states, and opens a loaded image in a fullscreen preview with zoom, rotation and flip. Several images in one document form a gallery.

### Image in React

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/image.css';

const components = { img: MarkdownImage };
const content = '![Lake](/images/lake.jpg)\n\n![Ridge](/images/ridge.jpg)';

export function Photos() {
  return <AIMarkdown content={content} customComponents={components} />;
}
```

### Image in Vue

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownImage } from '@ai-markdown/vue/components/image';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/image.css';

const components = { img: MarkdownImage };
const content = '![Lake](/images/lake.jpg)\n\n![Ridge](/images/ridge.jpg)';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
```

Point the two addresses at images your application serves. Activate the first one, then use the right arrow key to reach the second.

### Preview behavior

- **Before JavaScript loads,** server-rendered images are visible. After hydration, loading and error feedback starts and a loaded image becomes a preview button.
- **Opening and closing.** Enter opens the preview. Escape or Close dismisses it and restores focus. The preview grows out of the activated thumbnail and shrinks back into the thumbnail of the image then shown, in 0.3 s each. When that thumbnail is out of view, it scales about the centre instead. There is no animation when the user prefers reduced motion.
- **Controls.** The toolbar flips, rotates and zooms, from 1× to 50× in 1.5× steps. The wheel, a trackpad pinch and a double click zoom around the pointer. One pointer drags and two pinch, whether mouse, pen or touch. An image moved past the viewport edges rebounds. Switching images resets the transform.
- **The page behind** cannot scroll while the preview is open and keeps its width when its scrollbar disappears. The preview is a native modal `<dialog>` attached to the document body, so an inline image never creates invalid paragraph markup.
- **Images inside links, buttons or matching interactive roles** keep their original behavior, including when the role changes later.

React, Vue and Mantine share one implementation, `createImagePreviewController` in `@ai-markdown/core/components`. Its interaction rules are adapted from [rc-image](https://github.com/react-component/image) 1.10.0; no package depends on it.

The preview uses the browser's selected `currentSrc` (or sanitized `src`), preserving responsive images. Changing `src`/`srcSet` closes the preview. Attributes and image events stay on the actual image. There is no separate high-resolution URL resolver or second URL-policy pass.

### Image icons and galleries

The thumbnail shows a placeholder while loading and an error surface if loading fails. Its `alt` text remains available. Ready images show a preview icon on hover or keyboard focus: Lucide `image-play` for one image and `gallery-thumbnails` for a gallery. Generation and loading use the Lucide `image` icon (the `placeholder` option). Errors use `image-off`.

Configure semantic icons once, then register the returned component directly:

```tsx
import { createMarkdownImage } from '@ai-markdown/react/components/image';

const AppImage = createMarkdownImage({
  icons: {
    placeholder: <span>Loading</span>, // React node
    error: AssetUnavailableIcon, // React component
    preview: ViewPhotoIcon,
    gallery: OpenAlbumIcon,
  },
});
// customComponents={{ img: AppImage }}
```

Vue exposes `createMarkdownImage` from `@ai-markdown/vue/components/image`. The same keys accept Vue components or VNodes such as `h(AssetUnavailableIcon)`. Mantine exports its factory from `@ai-markdown/react-mantine/components`, with the same preview as React. Omitted keys retain their defaults; `null` hides an icon. Icons are decorative; preview buttons retain their accessible labels. Custom icons should not contain interactive controls.

Toolbar icons are configurable through the same `icons` option: `close`, `prev`, `next`, `flipX`, `flipY`, `rotateLeft`, `rotateRight`, `zoomIn`, and `zoomOut`.

By default, the loaded previewable images of one document form a gallery in DOM order. A standalone Markdown instance is one document; instances that share an explicit `documentId` inside `AIMarkdownDocuments` are one document too, so the sections of a coordinated answer share a gallery. Linked images, failed images and pending images are excluded. The dialog provides Previous/Next buttons and left/right arrow keys, and closes if its selected image disappears. Moving a thumbnail updates its position and the navigation buttons while preserving the selected image and zoom. Only navigating to another image calls `onChange`. Escape restores focus to the image that opened the gallery. Separate documents stay isolated.

Use `group: false` for independent previews, or `group: '[data-photo-album]'` to group by the nearest ancestor that matches a selector you own; an image with no matching ancestor previews independently. The typography root plays no part in grouping, so a custom `Typography` component needs no marker. `preview: false` retains loading/error feedback without adding a preview button.

`preview` also takes an object that configures the preview:

```tsx
const AppImage = createMarkdownImage({
  preview: {
    scaleStep: 0.5, // one step multiplies or divides the scale by 1 + scaleStep
    minScale: 1,
    maxScale: 50,
    movable: true, // false: no dragging and no pinch
    wheel: true, // false: the wheel and a trackpad pinch do not zoom
    onOpenChange: (open, { current, item }) => track('preview', { open, src: item?.src }),
    afterOpenChange: (open) => {},
    onChange: (current, previous) => {},
    onTransform: ({ transform, action }) => {},
  },
});
```

The values shown are the defaults; every entry is optional. `onOpenChange` runs when the preview starts to open or to close, and `afterOpenChange` when an opening or a closing has run to its end; one that is interrupted, by reopening while it closes or by unmounting the image, reports no end. An open preview goes away at once, without calling either callback, when its image unmounts, when Vue's `KeepAlive` caches its page or when a React `Activity` hides it. With `minScale` above 1 or `maxScale` below 1, an image starts at the nearest allowed scale. `onChange` runs when the user moves to another image of the gallery. `onTransform` reports each zoom, rotation, flip, drag and rebound with the action that caused it (`zoomIn`, `zoomOut`, `rotateLeft`, `rotateRight`, `flipX`, `flipY`, `wheel`, `doubleClick`, `move`, `pinch`, `rebound`, `prev`, `next`); a drag or a wheel burst reports once per frame. The Vue and Mantine factories take the same object.

Import the optional component stylesheet (`@ai-markdown/styles/components/image.css` or `components.css`) to get the supplied fullscreen preview layout, or provide equivalent styles for `.aimd-image-preview-*`.

The optional stylesheet exposes `.aimd-image`, `.aimd-image-cover`, `.aimd-image-feedback` and `.aimd-image-icon`. While its message streams, an incomplete image is the chip `.aimd-image-generating`, which carries the theme attributes itself and is not wrapped in `.aimd-image`. Once the message is no longer streaming, the image has failed and renders as `.aimd-image[data-status="error"]` with the same `.aimd-image-feedback` as an image that could not be loaded. Both are present during SSR. The chip's rules ship with the default typography `@ai-markdown/styles/markdown.css` and with Mantine's `styles.css`, so it is styled without the optional stylesheet, and it reads `--aimd-color-border`, `--aimd-color-surface` and `--aimd-color-surface-text` with fallbacks derived from the text color. Once the URL completes, the mounted thumbnail exposes `loading`, `ready` or `error` on `.aimd-image`. Business styles can override these selectors without wrapping the Markdown component.

## Code blocks

The code component adds a toolbar with the language, a copy button and a collapse control. The examples use `components/code/plain`, which has no diagram engine. For diagrams, change the import path to [`components/code`](#mermaid-pele-and-ondine) and keep the rest.

Colors need a highlighter of your own. These examples use highlight.js:

```bash
pnpm add highlight.js
```

### Code in React

````tsx
import AIMarkdown from '@ai-markdown/react';
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/react/components/code/plain';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
const components = { pre: createMarkdownCodeBlock({ highlighter }) };
const content = '```js\nconst answer = 42;\n```';

export function CodeAnswer() {
  return <AIMarkdown content={content} customComponents={components} />;
}
````

### Code in Vue

Create the component in a module. `<script setup>` runs for every instance and would create a new component type each time.

```ts
// markdown-code.ts
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/vue/components/code/plain';
import hljs from 'highlight.js/lib/common';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter });
```

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: AppCodeBlock };
const content = '```js\nconst answer = 42;\n```';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
````

The word `const` takes the keyword color. Without a highlighter, import the ready-made `MarkdownCodeBlock` from the same path: the text stays plain and selectable, and the toolbar works the same. The `github.css` theme is a light one; load the highlight.js theme that matches your page. For Shiki or Pierre, see [Shared code highlighting](#shared-code-highlighting).

### Defaults and shared options

| Option                        | Default | Effect                                                                            |
| ----------------------------- | ------- | --------------------------------------------------------------------------------- |
| `defaultExpanded`             | `true`  | Whether a block starts expanded                                                   |
| `autoDetectUnknownLanguage`   | `true`  | Label and highlight a fence that names no language                                |
| `formatJson`                  | `false` | Pretty-print a complete JSON block                                                |
| `expandNestedJson`            | `false` | Also expand JSON objects and arrays held in strings                               |
| `highlightIntervalMs`         | `50`    | Coalesce display updates while code is appended                                   |
| `mermaidIntervalMs`           | `300`   | Shortest time between two diagram attempts while the source is appended           |
| `mermaidTheme`, `mermaidLook` | Unset   | Keep Mermaid's appearance per type; see [theme and look](#mermaid-theme-and-look) |

Call the factory once, outside render or setup. Its options belong to the component it returns, so two Markdown instances can use different ones.

To share options across an application, put them in the `codeBlock` group of `AIMarkdownBehaviorsProvider`. The nearest group is used and replaces an outer group as a unit. Each option set on the factory wins over that group, and the defaults fill the rest. See the [Vue provider example](../reference/vue.md#application-state-and-shared-configuration).

The color scheme comes from the enclosing `AIMarkdown`; the factories have no `colorScheme` option. Changing CSS colors alone does not change Mermaid's theme.

### Copying and language detection

The copy button uses the latest raw source, including during streaming and whatever the block displays.

React, Vue and Mantine show feedback only for the latest copy request in the current code block. Appending code preserves the feedback for the source captured at click time. Rewriting the code, changing the fence language or switching documents clears the feedback and ignores any outstanding results. In Mantine, the Mermaid preview copies raw source and the source view follows Mantine’s whitespace handling. Switching between them clears the feedback.

A block with no fence language is detected as it streams. `streaming` describes the document and does not say when one fence has closed, so a block whose text has not changed for 300 ms is judged as complete and labelled, even while the rest of the document is still arriving. A block whose text is replaced starts detection over.

## Shared code highlighting

A `highlighter` is an adapter object with a synchronous `highlight` function. The [highlight.js example](#code-blocks) is the smallest one. It works with every code path in React and Vue, and Mantine accepts the same object.

Import the `CodeHighlightAdapter` type and `CodeLanguageFormat` from `components/code/plain`, `components/code` or `components` of your adapter, or from `@ai-markdown/core/components` if your application installs core itself.

Fence names, detected languages and engine language names are distinct. A renderer is selected only by the explicit fence; the label preserves the fence/detected language. Engine conversion happens last, so Shiki and Pierre receive `tsx` and `vue`, while highlight.js receives `typescript` and `xml`.

Only return HTML produced by a trusted, source-escaping highlighter. Alternatively return `{ tokens: [{ text, color?, backgroundColor?, fontStyle? }] }`; text tokens are rendered as framework text nodes. `fontStyle` uses Shiki's flags (italic 1, bold 2, underline 4). Tokens must preserve the complete source, including newlines.

### Shiki

For a preloaded Shiki instance:

```ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/core/components';

const shiki = await createHighlighter({
  langs: ['tsx', 'typescript', 'vue'],
  themes: ['github-light-high-contrast', 'github-dark-high-contrast'],
});
const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.Shiki,
  supports: (language) => shiki.getLoadedLanguages().includes(language),
  highlight: ({ code, language, colorScheme }) => ({
    tokens: shiki
      .codeToTokens(code, {
        lang: language as 'tsx' | 'typescript' | 'vue',
        theme: colorScheme === 'dark' ? 'github-dark-high-contrast' : 'github-light-high-contrast',
      })
      .tokens.flatMap((line, index) => [
        ...(index ? [{ text: '\n' }] : []),
        ...line.map(({ content, color, fontStyle }) => ({ text: content, color, fontStyle })),
      ]),
  }),
};
```

### Pierre Highlights

Install `@pierre/highlights` in the application. The shared adapter supports its 0.2 token API; core has no runtime dependency on it. React and Vue also re-export `createPierreHighlightAdapter` from their component entries.

```ts
import { createPierreHighlightAdapter } from '@ai-markdown/core/components';

// Keep this instance stable and share it across code blocks.
const highlighter = createPierreHighlightAdapter({
  load: async () => {
    const [runtime, light, dark] = await Promise.all([
      import('@pierre/highlights'),
      import('@pierre/highlights/themes/github-light-high-contrast'),
      import('@pierre/highlights/themes/github-dark-high-contrast'),
    ]);
    return { ...runtime, themes: { light: light.default, dark: dark.default } };
  },
});
// React / Vue: createMarkdownCodeBlock({ highlighter })
```

The adapter deduplicates initialization across blocks, supports retry after a failed import, selects the supplied light/dark theme and checks the runtime's language support. Unsupported languages render plain source. Tokens use UTF-16 offsets to preserve original newlines and Unicode text, and render as escaped text nodes. Initialization starts after mounting, so SSR displays source without initializing WASM. While `streaming` is true, the adapter uses Pierre's native `LiveTokenizer`: it updates only the appended suffix, retains lexer state and caches unchanged lines' themed tokens. Markdown's synthetic trailing newline is replaced as part of that suffix edit, so mid-line frames such as `ab\n → abc\n` keep the same native instance. The last incomplete line is highlighted immediately. Source replacement, language/theme changes and document generations reset the instance. Completion, switching from source to a custom preview, and unmounting release its WASM state. Static blocks use full-frame tokenization without allocating a live instance. `streaming` is the document streaming flag: even a closed fence can retain its live instance until the document finishes or the block is suspended/unmounted. Set the flag to false when generation finishes. The shared display throttle still applies.

For Mantine, pass the same adapter as `<MantineAIMarkdown codeBlock={{ highlighter }} ... />` or `createMarkdownCodeBlock({ highlighter })`. It uses the React highlighting hook for per-block ownership and paints the result with Mantine controls. Language mapping follows the injected adapter automatically. Existing Mantine Provider integrations remain supported when no neutral adapter is supplied.

Streaming is currently document-wide: each mounted code block can retain its own live WASM instance until the document finishes or that block is released. For documents with many code blocks, use full-frame mode to avoid retaining those instances.

Set `incremental: false` in `createPierreHighlightAdapter` to use full-frame highlighting. Loaders that omit `LiveTokenizer` also fall back to full-frame highlighting. Custom headless consumers must pass `streaming: true` in `CodeHighlightInput` to activate incremental updates and set it to false on completion.

The reproducible benchmark `node scripts/bench-pierre-highlight.mjs` compares repeated 40-character appends after building core, including the synthetic newline present in real Markdown code frames. It asserts that each incremental run creates exactly one native instance. It includes lexer and token conversion costs, excluding framework/DOM work. Total rendering still traverses the displayed tokens; an append to one very long line must re-tokenize that line. The Storybook engine selector includes **Pierre (full frame)** for comparison.

### Preparation and lifecycle

| Adapter member       | Contract                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `languageFormat`     | `CodeLanguageFormat.HighlightJs`, `.Shiki`, `.Pierre`, or a custom name resolver          |
| `supports(language)` | Optional; return false for unsupported languages, not merely unloaded ones                |
| `isReady(request)`   | Optional synchronous readiness check, including language and theme                        |
| `prepare(request)`   | Optional async initialization/language/theme loading, started after commit                |
| `createSession()`    | Optional per-block mutable backend with `highlight` and `dispose`; used only after commit |
| `highlight(request)` | Synchronous, pure highlighting after readiness; return undefined for plaintext            |

Async adapters render a loading/plain-source snapshot on the server and the first hydration render, even if another block has already preloaded the shared runtime. Highlighting starts after that block commits.

A resolved `highlighter` takes precedence over the legacy `highlight` callback, including when inherited from the document behavior group.

If the adapter implements `isReady`, its current result takes precedence over a previous successful load. After eviction, the next commit that observes a missing resource drops the cached result and disposes the block backend. The session starts one `prepare` for that target and uses the latest code when it finishes. If `isReady` still returns false when `prepare` resolves, preparation fails until retry or a target change. Without `prepare`, the application must make the resource available and trigger an update. The renderer does not poll for changes.

Keep adapter identity stable. Replace the adapter when changing its engine or theme configuration; do not mutate cached configuration in place. Preparation is keyed by adapter, target language and color scheme, and must not depend on the code text. Share/deduplicate expensive engine initialization inside the adapter when several blocks use it. The application owns shared engine initialization and any shared engine disposal. Each code-block session owns the backend returned by `createSession()` and calls its `dispose()` on invalidation, suspension, retry or unmount. Backends must not share mutable lexer state across blocks, and `dispose()` must release their resources synchronously. Cleanup errors are contained so a faulty backend cannot interrupt replacement or framework unmount.

Pending and failed preparation display escaped source. Errors are contained; failed preparation is not retried on every render. Exceptions during commit-time language resolution or readiness checks also invalidate pending work, release the old backend and publish an error snapshot. The same failed input does not trigger a render loop; explicit retry or a new input can recover. Custom integrations can use `useCodeHighlight` from `components/code/plain` (React hook / Vue composable) and its `retry` method; replacing the adapter also retries. Late preparation never publishes an older text result. Theme changes and block generations invalidate highlight output. `active: false` suspends the headless highlighter while a custom preview is visible.

In Vue, destructure `const { language, status, result, error, retry } = useCodeHighlight(input)`. The first four fields are readonly computed refs. Read the highlighted output from `result.value` and call `retry()` after a failure.

SSR runs no preparation or timers: synchronous/preloaded adapters can highlight on the server; adapters still requiring preparation render source and load after mounting. Frameworks submit complete display frames; an incremental backend derives edits from those frames. Backends are created and mutated only on commit, including React layout effects, so abandoned renders allocate no WASM instances. During SSR, adapters with mutable backends render plain source.

### Compatibility and Mantine

The `highlight(code, language)` callback from earlier versions remains supported. It returns React nodes or Vue VNodes:

```tsx
const HighlightedCode = createMarkdownCodeBlock({
  highlight(code, language) {
    if (!hljs.getLanguage(language)) return code;
    const html = hljs.highlight(code, { language }).value;
    return <span dangerouslySetInnerHTML={{ __html: html }} />;
  },
});
```

In Vue, return `h('span', { innerHTML: html })`. Only pass HTML produced by the trusted highlighter, never the raw Markdown source. The callback receives highlight.js names by default. Set `languageFormat: CodeLanguageFormat.Shiki` to receive Shiki names, or pass a custom resolver. A configured `highlighter` takes precedence. If the callback throws or returns undefined, the block shows its source.

Mantine keeps `CodeHighlightAdapterProvider` as the owner of engine and grammar loading. Set `codeBlock.languageFormat` to match its adapter: `MantineLanguageFormat` is an alias of the shared `CodeLanguageFormat`, and a custom resolver also works. An explicit `highlighter` takes precedence over the Provider, in ordinary blocks and in the source view of a custom language renderer.

### Storybook coverage

The React and Vue Storybooks have **Customization / Code Highlighting**, Mantine has **Mantine / Code Highlighting**. Switch between highlight.js, Shiki and Pierre there, and try streaming, slow loading, failure and retry, and theme changes. Mantine also shows its own `createShikiAdapter` under **Native Shiki Provider**. The [examples page](../examples.md) links to all of them.

## Mermaid, Pele and Ondine

The default code component draws a fence marked `mermaid`. Install the engine first:

```bash
pnpm add mermaid@^12.4.1
```

### Diagram in React

````tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock } from '@ai-markdown/react/components/code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: MarkdownCodeBlock };
const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';

export function DiagramAnswer() {
  return <AIMarkdown content={content} customComponents={components} />;
}
````

### Diagram in Vue

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownCodeBlock } from '@ai-markdown/vue/components/code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: MarkdownCodeBlock };
const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';
</script>

<template>
  <AIMarkdown :content="content" :custom-components="components" />
</template>
````

The answer shows two connected boxes, and **Show source** switches to the text. `code.css` already contains the diagram styles. For diagrams and highlighted code together, pass your `highlighter` to `createMarkdownCodeBlock` from this same path.

### How a diagram updates

The engine loads on the client. The server and the first hydration render show the source.

While `streaming` is `true`, the diagram source may be incomplete. Before the first successful render, React and Vue show "Waiting for diagram…" (customizable with `diagramLabels`) and Mantine shows the source. If an append fails to render, the last successful diagram stays visible. `mermaidIntervalMs` spaces out attempts as the source grows.

When streaming ends, the component checks the final source immediately. It reuses the preview if both the source and appearance match. If the source has changed and rendering fails, an error replaces the previous diagram. The same rule applies to static updates. If only the appearance changes, a failed redraw can keep the preview of the same source.

If the engine module cannot be downloaded, the component retries three times, 1.5 seconds apart, and then shows "Diagram engine could not load." with a Retry button.

### Choose an engine

The default code path draws with Mermaid. To use Pele or Ondine for the same `mermaid` fences, install that package and pass a loader:

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code';

const pele = createPeleLoader(() => import('pele'), {
  renderOptions: { fontSize: 16, padding: 12 },
});
const CodeBlock = createMarkdownCodeBlock({
  mermaidEngine: pele,
  mermaidFallback: true,
  mermaidIntervalMs: 300,
});
```

Register `CodeBlock` as the `pre` component. Vue has the same factory at `@ai-markdown/vue/components/code`. Mantine accepts the same fields through `codeBlock={{ mermaidEngine: pele }}` or its code block factory. Keep `mermaid` installed on this path, for the default and the fallback; [the independent path](#no-mermaid-dependency) works without it.

- Omit `mermaidEngine` to keep Mermaid.
- Set `mermaidEngine: false` to show source with normal code controls; no diagram is loaded.
- `mermaidFallback` defaults to `true` in normal entries. Only an **identified unavailable
  diagram type** can try Mermaid. Unknown/incomplete prefixes, syntax errors, limits,
  download errors and internal exceptions never trigger it. There is no maintained
  diagram support table and no multi-engine retry chain.
- Engine-specific parameters stay with their adapter and never flow into the fallback.
- Create loaders once, outside rendering. They share successful imports; failed imports
  can retry. Wrap custom loaders with `createCachedDiagramLoader` when initialization
  should be shared across render attempts. `preloadCodeAssets(loader)` loads only, without rendering or changing themes.
  Mantine's legacy `preloadMantineCodeAssets` still swallows loading failures.
- A custom Mermaid `DiagramEngine` receives a third `render` argument, `container`. Pass it on
  as the third argument of `mermaid.render`, for example
  `render(id, code, container) { return mermaid.render(id, code, container as Element | undefined); }`.
  Without it the engine still works, but Mermaid measures at the end of `document.body`.
  A wrapper should also pass `mermaidAPI` through unchanged: the library reads `getSiteConfig` and `defaultConfig` from it, and without both it keeps none of the configuration set with `mermaid.initialize`. It also calls `reset` to clear the directives a diagram's frontmatter leaves behind; without it, Mermaid is configured only after parsing.

For Ondine, applications own WASM deployment:

```ts
const ondine = createOndineLoader(async () => {
  const [{ create }, { wasm }] = await Promise.all([
    import('ondine/compiler/wasm'),
    import('ondine/compiler/wasm/all'),
  ]);
  return create({ modules: { all: wasm } });
});
```

Alternatively load an external WASM asset or selected diagram modules. A missing module
can produce the known unsupported-type signal. A WASM download failure cannot.
Pele lazy loading must run its own type loader before deciding a type is unavailable;
`supports() === false` alone is not enough to request fallback.

### Custom UI and lifecycle

`components/diagram` exports `useDiagram` and `DiagramViewport` without importing any engine. Use them to design the diagram's own controls, and register the result as a [language renderer](#extend-a-code-language).

In React:

```tsx
import { useRef } from 'react';
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components/code/plain';
import { createPeleLoader, DiagramViewport, useDiagram } from '@ai-markdown/react/components/diagram';

const load = createPeleLoader(() => import('pele'));

function Diagram({ code, colorScheme, streaming, active, resetKey }: CodeRendererInput) {
  const wrapper = useRef<HTMLDivElement>(null);
  const { state, retry } = useDiagram({
    code,
    colorScheme,
    streaming,
    active,
    resetKey,
    load,
    anchor: () => wrapper.current,
  });
  const failed = state.loadFailed || state.view.kind === 'error';
  return (
    <div ref={wrapper}>
      <DiagramViewport view={state.view} />
      {failed && (
        <button type="button" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}

export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { mermaid: Diagram } });
```

In Vue, `useDiagram` takes a getter, a ref or a plain object and returns a computed `state`:

```vue
<!-- AppDiagram.vue -->
<script lang="ts">
import { createPeleLoader } from '@ai-markdown/vue/components/diagram';

const load = createPeleLoader(() => import('pele'));
</script>

<script setup lang="ts">
import { ref } from 'vue';
import { DiagramViewport, useDiagram } from '@ai-markdown/vue/components/diagram';

const props = defineProps<{
  code: string;
  language: string;
  colorScheme: 'light' | 'dark';
  streaming: boolean;
  active: boolean;
  resetKey: string;
}>();
const wrapper = ref<HTMLElement | null>(null);
const { state, retry } = useDiagram(() => ({
  code: props.code,
  colorScheme: props.colorScheme,
  streaming: props.streaming,
  active: props.active,
  resetKey: props.resetKey,
  load,
  anchor: () => wrapper.value,
}));
</script>

<template>
  <div ref="wrapper">
    <DiagramViewport :view="state.view" />
    <button v-if="state.loadFailed || state.view.kind === 'error'" type="button" @click="retry">Retry</button>
  </div>
</template>
```

```ts
// markdown-code.ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';
import AppDiagram from './AppDiagram.vue';

export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { mermaid: AppDiagram } });
```

`anchor` returns the element that wraps the viewport and stays laid out while the diagram
is hidden; Mermaid measures inside it. Without it, Mermaid measures at the top of the page
body, where a Gantt chart's width and the label fonts may not match. `theme` and `look`
take the values of `mermaidTheme` and `mermaidLook`.

A changed `resetKey`, loader or fallback identity creates a fresh session. Its first state
is source, so an old document does not flash. Appends, theme changes and source-view toggles
update the current session. SSR does not load an engine. React abandoned renders do no work;
StrictMode cleanup can resume. Unmount releases a session, not a shared engine.

The viewport owns its child SVG; applications own the outer container. Replacing/unmounting
runs a binding's returned cleanup if present, then removes its content. Existing void
bindings remain valid. A binding exception clears partial markup and reports a diagram
failure through the controller, preserving streaming failure policy.

### Mermaid theme and look

`mermaidTheme` and `mermaidLook` set the appearance of Mermaid diagrams. Pass them to
`createMarkdownCodeBlock` in React or Vue, in either adapter's `codeBlock` behavior group, or in
Mantine's `codeBlock` group or code block factory. Pele and Ondine ignore them.

```tsx
const CodeBlock = createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' });
```

`mermaidTheme` takes a theme family, which follows the color scheme:

| Family        | Light         | Dark               |
| ------------- | ------------- | ------------------ |
| `redux-color` | `redux-color` | `redux-dark-color` |
| `redux`       | `redux`       | `redux-dark`       |
| `neo`         | `neo`         | `neo-dark`         |
| `base`        | `base`        | `dark`             |

It also takes `{ light, dark }`. Each side is a theme name (`default`, `base`, `dark`,
`forest`, `neutral`, `neo`, `neo-dark`, `redux`, `redux-dark`, `redux-color`,
`redux-dark-color`) or `{ theme, themeVariables }` for custom colors:

```ts
const mermaidTheme = {
  light: { theme: 'base', themeVariables: { primaryColor: '#e8f0fe' } },
  dark: { theme: 'base', themeVariables: { darkMode: true, primaryColor: '#1e3a5f' } },
} as const;
```

The `base` theme reads only `themeVariables.darkMode` when it derives its colors, so a
dark side built on `base` needs `darkMode: true`; without it node text is `#333`, which is
hard to read on a dark background. When `mermaidTheme` resolves to `dark`, edge labels get a `#444444` background:
on Mermaid's own `#585858` their text falls short of 4.5:1 contrast. Set
`edgeLabelBackground` in `themeVariables` to choose another. An unknown theme name counts as unset.

`mermaidLook` is `classic`, `handDrawn` or `neo`, written as given in both color schemes.
`neo` is in both options: as a theme it is a palette, as a look it is a drawing style.

- Without `mermaidTheme`, light diagrams keep Mermaid 12's per-type defaults: flowchart,
  sequence, class, state, ER, requirement, usecase, venn, swimlane and agentflow diagrams
  use `redux-color`, the others `default`. In dark mode `redux-color` is paired with
  `redux-dark-color` and every other type uses `dark`.
- With `mermaidTheme`, its theme applies to every diagram type. `mermaidLook` likewise sets
  one look for every type; without it each type keeps Mermaid's default look.
- The two options resolve separately. With only `mermaidLook: 'classic'`, a dark flowchart
  still uses `redux-dark-color`.
- Precedence, highest first: the diagram's own frontmatter or `%%{init}%%` directive, then
  `mermaidTheme` / `mermaidLook`, then Mermaid's per-type defaults. Keys locked by Mermaid's
  `secure` list cannot be set from a diagram.
- Changing either option or the color scheme renders the diagram again. A new object with
  the same content does not.

`theme`, `look`, `darkMode` and `themeVariables` set through `mermaid.initialize`,
including per-type keys such as `flowchart.theme`, do not apply to Markdown diagrams. Use
`mermaidTheme` and `mermaidLook`, or a diagram's frontmatter for a single diagram. Put the
font in the top-level `fontFamily`; `themeVariables.fontFamily` is not kept. Other
configuration still comes from `mermaid.initialize`: `fontFamily`, `flowchart.curve`,
`layout`, `maxTextSize`, `securityLevel: 'sandbox'` and so on. A setting equal to
Mermaid's default is dropped, so a per-type `layout` set back to the default under a
non-default global `layout` has no effect; put it in that diagram's frontmatter
`config.layout` instead. Likewise, a `fontFamily` equal to Mermaid's default font does not
replace the font of a type's default theme.

The components share the `mermaid` module with the application when the bundler resolves
both to the same copy. Before each render they write Mermaid's theme, look and security
settings. An application that chose its own theme with `mermaid.initialize`, such as
`forest`, therefore sees the diagrams it renders elsewhere switch to the components' theme.
To keep its own appearance, the application calls `initialize` right before each of its
renders and runs them through `mermaidRenderQueue`; see
[Calling Mermaid yourself](#calling-mermaid-yourself).

### Theme and support boundaries

Mermaid keeps `strict` or `sandbox` security and takes its theme and look from the options
above. Pele/Ondine get
basic light/dark palettes in the viewport; native `--pele-*` / `--ondine-*` variables on the
SVG or ancestors take precedence when installed. Resolved palette values travel with the
SVG when Mantine opens it in a separate window. Theme changes reapply the palette; external
CSS-only changes after installation may require a render. Font changes can require layout
recalculation, not only CSS replacement.

The three engines retain different layouts and syntax details. The integration uses their
SVG renderers, not Pele's mount/zoom API or Ondine's build-time compiler. It does not render
SVG during SSR and does not enable JavaScript click callbacks. Diagrams are not guaranteed
to have identical appearance or full feature equivalence across engines.

Storybook's **Diagram Engines** groups in React, Vue and Mantine demonstrate real engines,
streaming, type-limited WASM fallback, failure/retry, disabling, theme changes and document
switching. Tests cover lifecycle and binding behavior separately from engine layout.

## Register all components

Use the aggregate path when an answer can contain all of these. Install `mermaid@^12.4.1` and `@ai-markdown/styles`, then register the three HTML element renderers. Your bundler has to resolve `mermaid` even if you take only the table or the image from this path; the single-component paths avoid that.

### React

```tsx
import AIMarkdown from '@ai-markdown/react';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/react/components';
import '@ai-markdown/styles/components.css'; // optional neutral skin

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };

<AIMarkdown content={content} streaming={streaming} customComponents={components} />;
```

### Vue

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { MarkdownCodeBlock, MarkdownImage, MarkdownTable } from '@ai-markdown/vue/components';
import '@ai-markdown/styles/components.css';

const components = { pre: MarkdownCodeBlock, img: MarkdownImage, table: MarkdownTable };
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :custom-components="components" />
</template>
```

The components are ordinary synchronous Vue components. They read the theme and the streaming state from the enclosing `AIMarkdown`, and receive element attributes as attrs and already-rendered children as a default slot. `MarkdownCodeBlock` and `MarkdownTable` also declare the `node` prop; `MarkdownImage` declares no props. No slot adapter is necessary.

## Imports without Mermaid

`mermaid: false` in `renderers` and `mermaidEngine: false` are run-time options. They stop diagrams from being drawn, but the default code path still contains a dynamic Mermaid import that a bundler may have to resolve. To build without the package, choose the import path:

| Import path                            | Diagram engine                                | Needs the `mermaid` package    |
| -------------------------------------- | --------------------------------------------- | ------------------------------ |
| `components`                           | Mermaid by default                            | Yes                            |
| `components/code`                      | Mermaid by default                            | Yes                            |
| `components/code/plain`                | None; you can register a renderer of your own | No                             |
| `components/code/independent`          | The loader in `mermaidEngine`, or `false`     | Only if your loader imports it |
| `components/diagram`                   | The loader you give `useDiagram`              | Only if your loader imports it |
| `components/image`, `components/table` | None                                          | No                             |

`components/code/plain` has a ready-made `MarkdownCodeBlock` and a factory. It is the simplest choice when `mermaid` fences may stay source code. The full import paths in React:

```ts
import { MarkdownCodeBlock, createMarkdownCodeBlock } from '@ai-markdown/react/components/code/plain';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
```

The same paths exist under `@ai-markdown/vue`. To load the engine early on a page that will show diagrams, call `preloadCodeAssets()` from the default code path and handle its rejected promise if loading fails.

### No Mermaid dependency

To draw with another engine and leave Mermaid out entirely, use `components/code/independent`. Its `createMarkdownCodeBlock` requires `mermaidEngine`, a loader or `false`, and never falls back to Mermaid on its own.

In React:

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code/independent';

const CodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
// customComponents={{ pre: CodeBlock }}
```

In Vue:

```ts
// markdown-code.ts
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/vue/components/code/independent';

export const AppCodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

Mantine has a factory for the whole renderer:

```tsx
import { createMantineAIMarkdown, createPeleLoader } from '@ai-markdown/react-mantine/independent';
const Markdown = createMantineAIMarkdown({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
// <Markdown content={content} />
```

[Choose an entry for Mantine](mantine-code-blocks.md#choose-an-entry) covers its providers and the code-block-only path. All these paths share one implementation. `mermaidFallback` has no effect here, since there is no default engine to fall back to; a custom integration can pass an explicit `fallback` loader to `useDiagram`.

## Extend a code language

Map a fence language to a component of your own with `renderers`:

```tsx
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components/code/plain';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const AppCode = createMarkdownCodeBlock({
  renderers: { status: StatusPreview },
  formatJson: true,
  expandNestedJson: false,
});
// customComponents={{ pre: AppCode }}
```

Every code path has the same option in React and Vue. In Vue, renderer values are components declaring the input props. Renderer keys are trimmed and lowercased. Custom entries replace built-ins, `false` disables one, `undefined` leaves the built-in in place, and unknown languages display ordinary code. `mermaidEngine: false` also disables a custom renderer registered for `mermaid`. Automatic language detection only informs highlighting and formatting; it never selects a specialized renderer.

A renderer receives `code`, `language`, document-level `streaming`, `colorScheme`, `active`, and an opaque `resetKey`. Source append preserves its instance; replacement changes the generation. Stop or invalidate asynchronous work when `active` becomes false, `resetKey` changes, or the component unmounts. Rendering errors fall back to source, but arbitrary promises started by custom renderers must handle their own errors. The supplied code blocks also start a new generation when the `documentId` changes, so another document at the same position is never taken for an append. If two documents have the same id and identical input, use a different Markdown key to force a new lifecycle.

## Text and translation

Every piece of text these components show is an option of the component that shows it. The defaults are English. No translations are bundled: pass your own strings, or a function that asks your i18n library.

Each component has its own labels. There is no shared dictionary and no global setting:

| Component        | Factory                   | Option          | Type and defaults                           |
| ---------------- | ------------------------- | --------------- | ------------------------------------------- |
| Code block       | `createMarkdownCodeBlock` | `labels`        | `CodeBlockLabels`, `defaultCodeBlockLabels` |
| Mermaid renderer | `createMarkdownCodeBlock` | `diagramLabels` | `DiagramLabels`, `defaultDiagramLabels`     |
| Image            | `createMarkdownImage`     | `labels`        | `ImageLabels`, `defaultImageLabels`         |
| Table            | `createMarkdownTable`     | `labels`        | `TableLabels`, `defaultTableLabels`         |

The types and defaults are exported from `@ai-markdown/core/components`; the types are also exported next to each factory. `diagramLabels` belongs to the default and independent code paths, which have the diagram renderer; the plain path does not take it. `createMarkdownTable` exists only to carry this option: `MarkdownTable` is `createMarkdownTable()`.

An option is a partial object. Entries you leave out keep their default:

```tsx
import { createMarkdownCodeBlock, createMarkdownImage, createMarkdownTable } from '@ai-markdown/react/components';

const Code = createMarkdownCodeBlock({
  labels: { copy: '复制代码', copied: '已复制', copyFailed: '复制失败', expand: '展开', collapse: '收起' },
  diagramLabels: { waiting: '等待图表…', retry: '重试' },
});
const Image = createMarkdownImage({
  labels: { generating: '生成中…', loading: '图片加载中…', open: (alt) => `预览图片：${alt}` },
});
const Table = createMarkdownTable({ labels: { copy: '复制表格', download: '下载 CSV' } });
```

Most entries are strings. Two take arguments and are functions: `ImageLabels.open(alt)`, and `tooLarge(length, limit)` in the diagram labels.

To follow a language that changes at run time, pass a function that returns the partial object. It is called during every render of the component.

- In React it is called at a fixed place in the render, so it may call hooks. Read your i18n context in it and the component re-renders when the language changes, including blocks that the Markdown memo would otherwise leave alone:

  ```tsx
  function useCodeLabels() {
    const { t } = useTranslation();
    return { copy: t('markdown.copy'), copied: t('markdown.copied') };
  }
  const Code = createMarkdownCodeBlock({ labels: useCodeLabels });
  ```

- In Vue it is called inside the render function, so any reactive state it reads becomes a dependency:

  ```ts
  const Code = createMarkdownCodeBlock({ labels: () => ({ copy: t('markdown.copy'), copied: t('markdown.copied') }) });
  ```

Two texts come from elsewhere and are not labels. A Mermaid parse error is mermaid's own message, which names the failing line and is shown as written. The language name in a code block's toolbar is the fence language or the detected one; only the `plainText` fallback is a label.

## Mantine and styling

Mantine already owns `pre`, so its code and diagrams need no registration. Add the table and the image through the React paths, which contain no Mermaid import:

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { MarkdownImage } from '@ai-markdown/react/components/image';
import { MarkdownTable } from '@ai-markdown/react/components/table';
import '@ai-markdown/styles/components/image.css';
import '@ai-markdown/styles/components/table.css';

const components = { img: MarkdownImage, table: MarkdownTable };

<MantineAIMarkdown content={content} customComponents={components} />;
```

`@ai-markdown/react-mantine/components` re-exports the same image and table next to Mantine's own `MarkdownCodeBlock`, and like the default Mantine entry it needs `mermaid`. Mantine's code block and Mermaid block have their own labels, `labels` and `mermaidLabels` in the `codeBlock` options; see [Mantine code blocks](mantine-code-blocks.md#text-and-translation). A custom language renderer appears in the neutral source and copy shell, which `components/code.css` styles.

`components.css` imports one stylesheet per component path, and each of them also works on its own. The [styles package](../../../../packages/styles/README.md) lists every stylesheet:

| Stylesheet                                   | JavaScript entry                                                 | Contents                                                                                     |
| -------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `@ai-markdown/styles/components/code.css`    | `components/code`, including `code/plain` and `code/independent` | Code block and toolbar, plus the diagram styles, since a diagram renders inside a code block |
| `@ai-markdown/styles/components/table.css`   | `components/table`                                               | Table and toolbar                                                                            |
| `@ai-markdown/styles/components/image.css`   | `components/image`                                               | Image, loading and error feedback, fullscreen preview, generating chip                       |
| `@ai-markdown/styles/components/diagram.css` | `components/diagram`                                             | Diagram viewport and controls                                                                |

Each component stylesheet imports the shared tokens. Code, table and image panels use `--aimd-color-border`, `--aimd-color-surface` and `--aimd-color-surface-text`. Each React and Vue rich root sets `data-aimd-color-scheme`, `data-aimd-variant` and inline `--aimd-font-size-root` from context, including under custom typography. Every variant receives the shared size, spacing and typography tokens. Override only the values that differ on `[data-aimd-variant='compact']` or the selector for your variant. The default typography rules also reach elements inside a rich component; each component stylesheet overrides what it needs on its own root. Components shared with Mantine read its resolved React theme. In-flow component dimensions scale with the anchor. The full-screen image viewer keeps its application chrome dimensions.

A `pre` override owns ordinary fenced code. A separate `code` override still applies to inline code and fallback `pre` structures, but is not automatically composed into the enhanced block. Nonstandard `pre` structures or additional node attributes keep the original rendering intact.

## Check the result

| What you see                                                 | What to check                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| No buttons or toolbar                                        | The component is registered under `table`, `img` or `pre`. A stylesheet alone adds no controls                            |
| Buttons without styling, or a preview that is not fullscreen | The component stylesheet is imported                                                                                      |
| The build cannot resolve `mermaid`                           | Install it, or switch to a [path without Mermaid](#imports-without-mermaid). A run-time option does not remove the import |
| Code without colors                                          | A `highlighter` is set, it supports that language, and the highlighter's own theme CSS is loaded                          |
| "Waiting for diagram…" stays on screen                       | `streaming` turns `false` when the answer ends                                                                            |
| "Diagram engine could not load."                             | The network request for the engine's chunk, then the Retry button                                                         |
| Blocks lose their state on every update                      | The factory runs once at module level, not inside render or `<script setup>`                                              |

## Build a renderer or an adapter

`@ai-markdown/core/components` holds the logic the React, Vue and Mantine components share. It has no framework or DOM types. Use it to write a custom language renderer, to replace one of the supplied components, or to write the components for another framework. `@ai-markdown/core` depends on `@ai-markdown/code-language-detector` for the language helper.

| Task                             | Exports                                                                                       |
| -------------------------------- | --------------------------------------------------------------------------------------------- |
| Read a `pre` node                | `extractCode`, `normalizeRenderers`                                                           |
| Tell an append from a rewrite    | `extendsCode`                                                                                 |
| Build a code block               | `createCodeBlockSession`                                                                      |
| Throttle displayed code          | `nextCodeFrame`, `createCodeFrame`                                                            |
| Detect an unlabelled language    | `createCodeLanguageTracker`                                                                   |
| Format JSON                      | `createJsonCompletenessScanner`, `jsonLooksComplete`, `prettyPrintJson`                       |
| Render a Mermaid diagram         | `createDiagramController`                                                                     |
| Call Mermaid next to our diagram | `mermaidRenderQueue`, `ensureMermaidInitialized`, `getMermaidMaxTextSize`, `openDiagramStage` |
| Compare Mermaid appearances      | `mermaidAppearanceKey`, `resolveMermaidAppearance`                                            |
| Export a table                   | `projectTable`, `serializeTable`                                                              |
| Render image status              | `ImageStatus`, `isGeneratingImage`, `imageStatusIcon`, `imageStatusText`                      |
| Group images                     | `getImageGallery`                                                                             |
| Merge a caller's component map   | `omitUndefined`                                                                               |
| Preview an image                 | `createImagePreviewController`, `imageTransformStyle`, `lockImagePreviewScroll`               |

An image adapter calls `isGeneratingImage(attrs)` before rendering a thumbnail. When it returns true, read the message’s `streaming` state. While streaming, render the generating chip. Once streaming ends, render the adapter’s failed-image state, just as for a load error. Put `data-aimd-cursor="deny"` (`CURSOR_ENTRY_ATTRIBUTE`) on either so that the [streaming cursor](streaming-cursor.md#cursor-entry-for-your-own-elements-370) does not sit after its label. Start image loading when the destination arrives. Give the chip the class `aimd-image-generating` and include `@ai-markdown/styles/image-generating.css` in the adapter's stylesheet to get the supplied look. `@ai-markdown/styles/markdown.css`, `@ai-markdown/styles/components/image.css` (and so `components.css`) and Mantine's `styles.css` already contain it.

### Append or rewrite

The `code` a renderer receives is the hast text of the block, which always ends with one newline that the Markdown source does not have. A chunk that lands in the middle of a line therefore turns `ab\n` into `abc\n`, and a plain prefix test reports a rewrite on almost every chunk. `extendsCode` compares without that newline:

```ts
import { extendsCode } from '@ai-markdown/core/components';

extendsCode('abc\n', 'ab\n'); // true: appended
'abc\n'.startsWith('ab\n'); // false
extendsCode('ax\n', 'ab\n'); // false: rewritten
```

Use it whenever a renderer keeps work between updates, such as an incremental parser or a timer. The supplied code block already uses it to decide `resetKey`, so a renderer that only needs to know when to start over can watch `resetKey`.

### A code block of your own

`createCodeBlockSession` is what the supplied code blocks are built on. One session per block turns the block's source into what to show: the text for the highlighter, the language, and a generation that changes when the block is rewritten.

```ts
import { createCodeBlockSession } from '@ai-markdown/core/components';

const session = createCodeBlockSession(() => rerender());

// During render, server rendering included:
const input = {
  code, // from extractCode(node)
  language, // the fence language, '' when there is none
  streaming,
  autoDetect: true,
  formatJson: false,
  expandNestedJson: false,
  highlightIntervalMs: 50,
};
const { text, language: shownLanguage, generation } = session.read(input);

// Once that render is on screen:
session.commit(input);

// On unmount:
session.dispose();
```

- `text` is the current source, with two exceptions. While the document streams, appends inside `highlightIntervalMs` share one frame, so `text` can be an earlier prefix; a rewrite, a language change and the end of the stream show the current source at once. A JSON block is pretty-printed when `formatJson` is set and the block is complete.
- `language` is the fence language, or the detected one when the fence has none and `autoDetect` is set. A short block is labelled once its text has been still for 300 ms.
- `generation` grows by one when the source is rewritten, when the fence language changes, or when the optional `identity` field changes. An append keeps it. Reset per-block state such as a "copied" message when it changes.
- `read` gives an equal answer for equal input and does not record anything, so a render that is thrown away has no effect. `commit` records the source, lets the language detector look at it and starts the timers; the callback passed to `createCodeBlockSession` runs when a commit or a timer changes the answer. A host that never commits always reads the current source.
- Copy the raw `code`, not `text`.

Import `useCodeBlock` from `@ai-markdown/react/components/code/plain` or `@ai-markdown/vue/components/code/plain`. The Vue composable accepts a plain object, ref or getter. It commits after mounting and disposes the session on unmount. Destructure `const { text, language, generation } = useCodeBlock(input)` and read `text.value` in script. Each field is a readonly computed ref. The parts the session is made of are exported too, for a host that needs only one of them: `nextCodeFrame` and `createCodeFrame` (the display throttle), `createCodeLanguageTracker` (detection and the settle timer), and `createJsonCompletenessScanner` with `prettyPrintJson`.

When Vue deactivates a `KeepAlive` view or React hides an `Activity`, code blocks stop timers, release incremental highlighters and ignore late preparation results. On return they process the current input with the usual throttling. Vue also skips synchronous highlighting while cached. React can still call synchronous highlighters during background renders. Keep those functions pure and load resources in `prepare`.

### A diagram renderer

`createDiagramController` is the render policy described under [How a diagram updates](#how-a-diagram-updates): no error while streaming, one corrective pass at the end, bounded download retries, and no repeated render for unchanged input. The host passes every change of its inputs to `update` and draws the state it receives.

```ts
import { createDiagramController, defaultDiagramLabels, diagramErrorText } from '@ai-markdown/core/components';

let unbind: void | (() => void);
const release = () => {
  unbind?.();
  unbind = undefined;
};
const controller = createDiagramController(
  () => import('mermaid').then((module) => module.default),
  ({ view, loadFailed }) => {
    release();
    if (view.kind === 'diagram') {
      host.innerHTML = view.svg;
      unbind = view.bind?.(host);
    } else if (view.kind === 'error') {
      showError(diagramErrorText(view, defaultDiagramLabels)); // plain text
    } else {
      showSource(); // nothing has rendered yet
    }
    showRetry(loadFailed || view.kind === 'error');
  }
);

controller.update({ code, dark, streaming, active, interval: 300, anchor: () => wrapper });
controller.retry(); // from a Retry button
controller.dispose(); // on unmount
release();
```

The built-in `DiagramViewport` runs the cleanup returned by `view.bind` on replacement, unmount, `KeepAlive` deactivation or `Activity` hiding. When the view returns, it binds only the current diagram and reuses the SVG if the inputs are unchanged.

`view.svg` is mermaid's output under the `strict` or `sandbox` security level and is meant to be inserted as HTML. An error view carries a `reason` and no sentence of the library's own: `tooLarge` has the `length` and the `limit`, while `parse` and `render` have mermaid's `message`, which can be empty. `diagramErrorText(view, labels)` turns it into text with your labels; insert the result as a text node. `active: false` pauses attempts while the host shows something else. `loadFailed` is true once the download retries are spent, and `retry()` starts over with a new budget.

`anchor` returns the element the diagram is shown in, one that stays laid out while the diagram is hidden or has failed (here `wrapper`, around `host`); Mermaid measures inside it when an attempt runs, and without it measures at the top of the page body, where a Gantt chart's width and the label fonts may not match. `theme` and `look` take the values of `mermaidTheme` and `mermaidLook`.

### An image preview

`createImagePreviewController` is the preview without a framework or a DOM: which image of a gallery is shown, how it is transformed, and where it is in opening and closing. The host forwards its events as numbers and draws the state it receives.

```ts
import {
  createImagePreviewController,
  getImageGallery,
  imageTransformStyle,
  lockImagePreviewScroll,
  observeImageOrder,
} from '@ai-markdown/core/components';

const controller = createImagePreviewController(
  {
    // Layout box of the previewed image before its transform, and the viewport.
    geometry: () => ({
      width: img.width,
      height: img.height,
      left: img.offsetLeft,
      top: img.offsetTop,
      viewportWidth: document.documentElement.clientWidth,
      viewportHeight: document.documentElement.clientHeight,
    }),
    observeOrder: observeImageOrder,
    frame: (callback) => {
      const id = requestAnimationFrame(callback);
      return () => cancelAnimationFrame(id);
    },
  },
  (state) => draw(state),
  { closeDuration: () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300) }
);

controller.open(getImageGallery(scope), thumbnail); // the id the thumbnail registered with
img.addEventListener('pointerdown', (event) => {
  if (controller.pointerDown({ id: event.pointerId, x: event.clientX, y: event.clientY, button: event.button })) {
    event.preventDefault();
    img.setPointerCapture(event.pointerId);
  }
});
img.addEventListener('pointermove', (event) =>
  controller.pointerMove({ id: event.pointerId, x: event.clientX, y: event.clientY })
);
img.addEventListener('pointerup', (event) => controller.pointerUp(event.pointerId));
```

- `state.phase` is `closed`, `opening`, `open` or `closing`. Render while it is not `closed`; `opening` and `closing` are the states to style a transition from and to. `closeDuration` is how long `closing` lasts. An optional `anchor(id)` on the host returns the centre of an image's thumbnail as a viewport point; the controller asks for it when the preview opens and again when it closes, and publishes it as `state.origin`, for a `transform-origin` on the element that scales.
- For thumbnail DOM nodes registered as image IDs, `observeImageOrder` watches moves while a gallery of two or more images is open. Other hosts can supply their own `observeOrder(items, moved)` and return a cleanup function. Without an observer the controller checks the order when it opens or navigates.
- `state.items`, `state.current` and `state.item` follow the gallery while the preview is open. The preview closes when the image shown leaves the gallery.
- `state.transform` goes through `imageTransformStyle`; `state.moving` is true during a drag or a pinch, when the image should follow without a transition; `state.status` is the load state you report with `loaded()` and `failed()`.
- `pointerDown`, `wheel` and `key` return true when they used the event: prevent its default action then. Listen to the wheel with `{ passive: false }`.
- `action(name)` runs a toolbar action; `canPrevious`, `canNext`, `canZoomIn` and `canZoomOut` say which buttons to disable.
- `lockImagePreviewScroll(document.body, window.innerWidth - document.documentElement.clientWidth)` stops the body from scrolling and pads it by the scrollbar it loses. Lock `document.documentElement` too, without a width, since either can be the page's scroller. Call the functions they return when the preview has closed.
- The third argument of `createImagePreviewController` also takes `scaleStep`, `minScale`, `maxScale`, `movable`, `wheel` and the `onOpenChange`, `afterOpenChange`, `onChange` and `onTransform` callbacks described under [image icons and galleries](#image-icons-and-galleries).

The supplied React and Vue previews are this controller in a native modal `<dialog>`. `zoomImage`, `reboundImage`, `imagePinchCenter` and `imageWheelRatio` are the calculations it applies, exported for a host that needs one of them alone.

### Calling Mermaid yourself

Mermaid keeps one global configuration and one global renderer. If the page renders Mermaid outside these components, run that work through the same queue, or its `initialize` can change the theme between our initialization and our render:

```ts
import mermaid from 'mermaid';
import {
  ensureMermaidInitialized,
  getMermaidMaxTextSize,
  mermaidRenderQueue,
  openDiagramStage,
} from '@ai-markdown/core/components';

const owner = {}; // one per diagram instance
await mermaidRenderQueue.enqueue(owner, async () => {
  ensureMermaidInitialized(mermaid, { dark });
  if (code.length > getMermaidMaxTextSize(mermaid)) throw new Error('Diagram source is too large.');
  const render = async (anchor: Element | null) => {
    const stage = openDiagramStage(anchor);
    let result: { svg: string } | { error: unknown };
    try {
      result = await mermaid.render(id, code, stage?.element as Element | undefined);
    } catch (error) {
      result = { error };
    }
    if (stage?.close()) return undefined; // hidden mid-render: the sizes are zero, even in an error
    if ('error' in result) throw result.error;
    return result.svg;
  };
  // `wrapper` is the element the diagram is shown in; the one retry measures in the body.
  draw((await render(wrapper)) ?? (await render(null))!);
});
// On unmount:
mermaidRenderQueue.cancel(owner);
```

- Host tasks submitted through `mermaidRenderQueue` run exclusively. Each owner has at most one pending task. Enqueueing again replaces it and resolves the previous call without running it. Components serialize work per Mermaid runtime. Wrappers around the same runtime should keep the same `mermaidAPI` object or, when absent, the same `initialize` function.
- Components wait up to 30 seconds for each load and each draw. The draw deadline includes queue time and parsing. On timeout the component removes its measurement layer and ignores late results. A running Mermaid call must still settle before that runtime can be safely reused. Loaders and stateless SVG renderers run outside the Mermaid queue.
- `ensureMermaidInitialized(mermaid, { dark, theme, look })` writes Mermaid's configuration on every call, after clearing the directives the previous diagram left behind, so call it inside the queue, right before `mermaid.render`. It keeps the keys the application passed to `mermaid.initialize` except the appearance keys (`theme`, `look`, `darkMode`, `themeVariables`, and `theme` or `look` inside a diagram section), raises `loose`, `antiscript` or an unset `securityLevel` to `strict`, and leaves `sandbox` alone. The theme and look come from its `theme` and `look` options, which take the same values as `mermaidTheme` and `mermaidLook`; when they are omitted, the rules under [Mermaid theme and look](#mermaid-theme-and-look) apply.
- `openDiagramStage(anchor)` opens a hidden, zero-height layer inside `anchor` for Mermaid to measure in. Pass its `element` as the third argument of `mermaid.render`: without a container, Mermaid measures in a block it appends to the end of `document.body`, which can make the page overflow and shift. When the anchor is missing, detached, hidden, zero-width, or inside a shadow root or another document, the layer opens at the top of the global document's body instead; without a DOM the function returns `undefined`. `close()` removes the layer. It returns true when a layer inside the anchor left the page or was hidden during the render: the measured sizes are then zero and the render should run again. A layer in the body is already the fallback and never returns true.
- `mermaidAppearanceKey(theme, look, dark)` returns a string that changes exactly when the written appearance or the color scheme changes, so it works alone as a memo key when the options are recreated on every render. `resolveMermaidAppearance` returns the appearance itself.
- `getMermaidMaxTextSize` returns the effective `maxTextSize`. Check it before rendering: above the limit `mermaid.render` resolves with a placeholder diagram and does not reject.
- The queue belongs to one copy of `@ai-markdown/core`. It serializes work only when the bundler resolves the components and the application to the same copy.
