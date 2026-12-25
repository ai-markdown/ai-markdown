# Mantine code blocks and diagrams

Complete the [Mantine quick start](quick-start.md?framework=mantine) first: both providers and the stylesheets are required for its highlighted code presentation. This guide describes the built-in `pre` renderer. See the [Mantine reference](../reference/react-mantine.md#props-api-reference) for prop defaults.

## Choose an entry

Stay on the default entry if Mermaid diagrams are welcome in your application. Choose an independent entry to draw with another engine, or to build without the `mermaid` package.

| What you want                                  | Import from                                              | `mermaid` package              |
| ---------------------------------------------- | -------------------------------------------------------- | ------------------------------ |
| Highlighted code and Mermaid diagrams          | `@ai-markdown/react-mantine`                             | Install it                     |
| The same renderer with your choice of engine   | `@ai-markdown/react-mantine/independent`                 | Only if your loader imports it |
| Only the Mantine code block, in `<AIMarkdown>` | `@ai-markdown/react-mantine/components/code/independent` | Only if your loader imports it |

The engine choice affects diagrams only. Highlighting comes from `CodeHighlightAdapterProvider` in all three cases, so both providers, the highlight.js theme and the Mantine stylesheets stay.

### Highlight code without diagrams

Both independent factories require `mermaidEngine`. Pass `false` to show `mermaid` fences as source code:

````tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import { createMantineAIMarkdown } from '@ai-markdown/react-mantine/independent';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

hljs.registerLanguage('javascript', javascript);
const adapter = createHighlightJsAdapter(hljs);
const Markdown = createMantineAIMarkdown({ mermaidEngine: false });

export function Answer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <Markdown content={'```js\nconst answer = 42;\n```'} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

`const` takes the keyword color, exactly as with the default entry. Call the factory once at module level. Everything else about the component matches `MantineAIMarkdown`, including its props.

With the default entry, `codeBlock={{ mermaidEngine: false }}` also turns diagrams off. That is a run-time setting: the entry still contains the Mermaid import, so the package has to stay installed.

### Draw with another engine

Pass a loader in place of `false`:

```tsx
import { createMantineAIMarkdown, createPeleLoader } from '@ai-markdown/react-mantine/independent';

const Markdown = createMantineAIMarkdown({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

An independent entry never falls back to Mermaid. For the loaders and the fallback rules of the default entry, see [Choose an engine](rich-components.md#choose-an-engine).

### Use only the code block

To keep your own typography around `<AIMarkdown>` and take just the code presentation from Mantine, register the block yourself:

```tsx
import AIMarkdown from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react-mantine/components/code/independent';

const components = { pre: createMarkdownCodeBlock({ mermaidEngine: false }) };

<AIMarkdown content={content} colorScheme={colorScheme} customComponents={components} />;
```

Keep both providers around it, and pass `colorScheme` yourself: `<AIMarkdown>` does not read it from Mantine. The root entry and `@ai-markdown/react-mantine/components` both import Mermaid, so in a build without it take shared names such as `CodeLanguageFormat` from `@ai-markdown/react/components/code/plain`.

## Code Block Rendering

The Mantine package installs a default `<pre>` renderer (`MantineAIMPreCode`) that powers all code-block features. Behavior by code-block flavor:

| Code-block flavor                          | Rendered as                 | Notes                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Annotated, known language (e.g. ` ```ts `) | `<CodeHighlightTabs>`       | Tab label = language name as written (lower-cased); the highlighter receives it in the spelling `codeBlock.languageFormat` selects (` ```objc ` reaches highlight.js as `objectivec`, ` ```txt ` as `plaintext`)                                                                                                                                         |
| Annotated, unknown language identifier     | `<CodeHighlightTabs>`       | Tab label = the identifier (lower-cased); an identifier the `languageFormat` mapping does not translate reaches the highlighter lower-cased, and Mantine's highlight adapter degrades a language it lacks to plaintext                                                                                                                                   |
| No language annotation                     | `<CodeHighlight>` plaintext | Label = `"unknown"`. By default (`codeBlock.autoDetectUnknownLanguage: true`), `@ai-markdown/code-language-detector` labels the block during render (server rendering included) once its evidence is conclusive, and finalizes the label when the stream ends; a block it abstains on stays `"unknown"`                                                  |
| ` ```mermaid ` (any case)                  | Interactive Mermaid diagram | See [Mermaid Diagrams](#mermaid-diagrams); the language match is case-insensitive                                                                                                                                                                                                                                                                        |
| ` ```json ` (any case)                     | Pretty-printed JSON         | As soon as the block looks complete (ends in `}`/`]` with balanced brackets outside strings), parsed, string values holding a nested JSON object/array expanded (primitive-looking strings such as `"true"` stay strings), then formatted with 2-space indent while retaining exact numeric tokens; both formatting and nested expansion can be disabled |

The copy control copies the original code text, including its trailing newline, independently of JSON display formatting. Raw HTML `<pre>` structures with nested elements, sibling text, or additional attributes retain their original rendering instead of entering the code highlighter.

Ordinary code blocks render with `withBorder` and `withExpandButton`. They start expanded by default. Set `codeBlock.defaultExpanded` to `false` to start collapsed at `maxCollapsedHeight="320px"`.

### Code Highlight Adapter

Code highlighting requires a `CodeHighlightAdapterProvider` wrapping the component tree. This is a Mantine requirement -- the adapter bridges a highlighter (`highlight.js` below, or Shiki through `createShikiAdapter`) into Mantine's code highlight components.

```tsx
import type { ReactNode } from 'react';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js';
import 'highlight.js/styles/github.css';

const highlightJsAdapter = createHighlightJsAdapter(hljs);

function CodeProvider({ children }: { children: ReactNode }) {
  return <CodeHighlightAdapterProvider adapter={highlightJsAdapter}>{children}</CodeHighlightAdapterProvider>;
}
```

The adapter marks up the code; the colors come from a highlight.js theme such as `github.css`. Import it before the Mantine stylesheets, so that Mantine keeps control of the block's background and spacing. `github.css` is a light theme: if your application has a dark mode, load a dark highlight.js theme for it as well.

Shiki puts the colors in its output and needs no highlight.js theme. With Mantine's Shiki adapter, also set `codeBlock.languageFormat` to `MantineLanguageFormat.Shiki`; see [Highlighter Language Names](#highlighter-language-names).

### Highlighter Language Names

The renderer cannot see which adapter `CodeHighlightAdapterProvider` holds, so `codeBlock.languageFormat` states which names languages are handed to the highlighter in. It applies to every block with a language: a language written on the fence and a detected language go through the same mapping, `normalizeHighlightJsLanguage` or `normalizeShikiLanguage` from `@ai-markdown/code-language-detector`. Models write names such as `objc`, `txt`, `Makefile` or `console` that the two highlighters spell differently, so match this option to your adapter even when auto-detection is off.

| `languageFormat`                              | Adapter                    | Names passed to the highlighter                                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MantineLanguageFormat.HighlightJs` (default) | `createHighlightJsAdapter` | highlight.js names: `objectivec`, `vbnet`, `x86asm`, `javascript` for JSX, `typescript` for TSX, `xml` for HTML, Vue and Svelte (its xml grammar highlights `<script>` and `<style>` as sub-languages), `plaintext` for `txt`, `shell` for `console`, `dos` for `bat` or `cmd`, `vim` for `viml`, `django` for `jinja2` |
| `MantineLanguageFormat.Shiki`                 | `createShikiAdapter`       | Shiki language ids: `objective-c` for `objc`, `text` for `txt` or `plaintext`, `make` for `makefile`, `bat` for `batch` or `cmd`, `shellsession` for `console`, `coffee` for `coffeescript`                                                                                                                             |

Any other name reaches the highlighter lower-cased as written, and a block with no language is highlighted as `plaintext`. A mapped name does not guarantee that the grammar is registered or loaded; Mantine's adapters degrade a language they lack to plaintext.

The tab label keeps the fence language as written (lower-cased), or the detected language's own name, and shows "unknown" only when a block has no language. Under the default, ` ```objc ` is labelled `objc` and highlighted as `objectivec`, and a detected Vue component is labelled `vue` and highlighted as `xml`. JSON pretty-printing and the Mermaid renderer key on that lower-cased name, not on the mapped one.

With the Shiki adapter, select the Shiki names:

```tsx
import MantineAIMarkdown, { MantineLanguageFormat } from '@ai-markdown/react-mantine';

const CODE_BLOCK = {
  languageFormat: MantineLanguageFormat.Shiki,
};

<MantineAIMarkdown content={markdown} codeBlock={CODE_BLOCK} />;
```

An unrecognised `languageFormat` value falls back to the default.

### Language Auto-Detection

Auto-detection is on by default: a code block without an explicit language annotation gets a label and highlighting when the detector can place it, and stays plaintext labelled "unknown" otherwise. To render every unlabelled block as plaintext, turn it off via the `codeBlock` prop:

```tsx
<MantineAIMarkdown content={markdown} codeBlock={{ autoDetectUnknownLanguage: false }} />
```

Detection uses [`@ai-markdown/code-language-detector`](../../../../packages/code-language-detector/README.md), a dependency of `@ai-markdown/core`, so it needs no highlight.js instance and no further installation. It is synchronous and runs during render, including server rendering: the detected tab label is already in the SSR markup instead of the block first painting as "unknown" and upgrading in place. The detector abstains instead of guessing when the evidence is insufficient, and a block it abstains on stays plaintext labelled "unknown". The detector never overrides an explicit fence language. A detected language reaches the highlighter through the same [`languageFormat` mapping](#highlighter-language-names) as a written one.

While `streaming` is `true`, the detector labels a block once its evidence is conclusive and re-detects only after the block has grown meaningfully. It never lowers its confidence and requires a confidence margin before switching to another language family mid-stream. Text that does not extend the previous text — a regenerate, including a replacement of the same length — starts detection over. When `streaming` ends, the verdict is finalized against the complete block. Pass `streaming` while tokens arrive so this policy applies.

### Preloading the on-demand assets

`mermaid` is loaded lazily by the diagram renderer. An app that would rather pay that cost at startup — a documentation page whose first screen shows a diagram, or a chat UI that wants to reduce the first diagram’s module-loading delay — calls the exported helper once at boot:

```tsx
import { preloadMantineCodeAssets } from '@ai-markdown/react-mantine';

void preloadMantineCodeAssets(); // mermaid; idempotent; failures are swallowed and the renderer falls back to lazy loading
```

Without an argument the helper loads Mermaid. If you set another `mermaidEngine`, pass the same loader to it. An application on an independent entry uses `preloadDiagramEngine(loader)` from that entry instead, and handles its rejected promise. Language detection is synchronous and installed with core, so there is nothing to preload for it.

An eager app import can also preload mermaid when it resolves to the same module as the renderer's dynamic import. Use the helper when you want to load the integration's assets without depending on your application's module-resolution choices.

## Mermaid Diagrams

Fenced code blocks with the `mermaid` language identifier render as interactive SVG diagrams. The `mermaid` module is loaded on demand — the first diagram that renders pays the import (the raw source shows as a code block while it loads), and in a code-splitting bundler this can defer its chunk until needed. Actual delivery depends on your bundler and any eager imports or preload call:

````markdown
```mermaid
graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[OK]
  B -->|No| D[Cancel]
```
````

Features:

- Automatic dark/light theme switching driven by Mantine's color scheme
- Toggle between rendered diagram and raw source
- Copy button for the Mermaid source
- Use the header action to open the SVG in a new window; the diagram itself retains its graphics semantics
- Chart type label displayed in the header
- While streaming, a failed attempt keeps the last successful diagram, or the source before the first one

### When a diagram fails

- **The final source does not parse.** The block shows the source under the tab title "Mermaid Render Error", the reason below it, and a Retry button.
- **The engine cannot be downloaded.** The component retries three times, 1.5 seconds apart, then shows the source with "Diagram engine could not load." and a Retry button. Check the request for the engine's chunk in the network panel.

### Installation and appearance

`mermaid` is an optional peer of this package. Install `mermaid@^12.4.1` when you use the default entry or the Mermaid fallback; an application that uses only independent entries, with another engine or `false`, can omit it.

The `codeBlock` options `mermaidTheme` and `mermaidLook` set the theme and look of these diagrams, as they do for the React and Vue code blocks. Themes and looks set through `mermaid.initialize` do not apply to Markdown diagrams; other Mermaid configuration still does. See [Mermaid theme and look](rich-components.md#mermaid-theme-and-look) for the values and their precedence.

```tsx
<MantineAIMarkdown content={content} codeBlock={{ mermaidTheme: 'redux', mermaidLook: 'classic' }} />
```

## Text and translation

The Mantine code block and the Mermaid block take their text from the `codeBlock` options. The defaults are English and no translations are bundled.

```tsx
const codeBlock = {
  labels: { copy: '复制代码', copied: '已复制', copyTooltip: '复制', copiedTooltip: '已复制' },
  mermaidLabels: {
    errorTitle: '图表渲染出错',
    showCode: '显示图表源码',
    showCodeTooltip: '显示源码',
    copy: '复制图表源码',
    copyTooltip: '复制',
  },
};

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

- `labels` is a partial `MantineCodeBlockLabels`. The Mantine block uses `copy`, `copied`, `copyTooltip`, `copiedTooltip`, `expand` and `collapse`. The type extends the neutral `CodeBlockLabels`, and the remaining entries (`actions`, `plainText`, `copyFailed`, `showSource`, `showPreview`, `previewFailed`) label the source and copy shell that surrounds a custom language renderer.
- `mermaidLabels` is a partial `MantineMermaidLabels`. A button's tooltip and its accessible name are separate entries, for example `showCodeTooltip` and `showCode`; `expand` and `collapse` name the expand control of the source view. `renderFailed`, `loadFailed` and `tooLarge(length, limit)` are the error texts the library writes, and `retry` names the button shown with any error, including a parse error. The text of a parse error is mermaid's own message. The copy button in the source view does not use `copy` and `copied`. Set its text through `copyLabel` and `copiedLabel` in your Mantine theme's `CodeHighlight` default props.
- Either option can be a function that returns the partial object. It is called during every render at a fixed place, so it may call hooks such as your i18n library's.
- `defaultMantineCodeBlockLabels` and `defaultMantineMermaidLabels` are exported from `@ai-markdown/react-mantine`.

Define the object outside the component or memoize it, as with every `codeBlock` value. The image and table components are the React ones and take their own `labels`; see [text and translation](rich-components.md#text-and-translation).

## Streaming code: source, display, and asynchronous work

Ordinary code highlighting has separate source and display values. The latest source updates immediately for copying, while append-only streaming display updates can be coalesced over `highlightIntervalMs`. This is a bounded pending update: new appends do not keep postponing the same deadline indefinitely. Completion, replacement, language changes, and non-streaming updates bypass the interval so the final view catches up immediately.

The highlighter retains only its latest result for the same code, language, color scheme, and highlight function. It is not an unbounded cache of every streamed prefix. JSON formatting first validates a complete candidate, then formats tokens without converting number spellings through a stringify round trip. A nested JSON string expands only when it contains an object or array; primitive-looking strings stay strings. Nested expansion changes the display structure, so disable it when showing that distinction matters.

Mermaid has a separate asynchronous lifecycle. Initialization, parsing, and rendering are serialized, with only the latest pending request retained per instance. While streaming, render attempts are additionally throttled by `codeBlock.mermaidIntervalMs` (default 300 ms; 0 means attempt every update): a mermaid render lays the diagram out synchronously, so the queue alone still kept the main thread busy back to back during a fast stream. Appended source within the interval replaces one pending frame without moving its deadline; completion and replacement pass through at once, so the final corrective render always sees the final source, and the source view and copy button always show the latest text. During an incomplete stream, the last valid diagram remains visible after transient failures; before a valid diagram exists, source provides the fallback. Completion triggers the final corrective render. Source longer than mermaid's `maxTextSize` (site config, default 50 000 characters) is refused before parsing and shown as an error with the size in plain text, instead of the placeholder diagram mermaid would otherwise substitute. The renderer enforces strict Mermaid security configuration and handles diagram generation independently of ordinary highlight coalescing.

Only a plain pre/code shape is eligible for replacement: one positioned code child containing text, no pre attributes, and no code attributes beyond language classes. Raw HTML with nested markup, siblings, or extra attributes remains a normal pre element, preserving information a highlighter would otherwise discard.

## Replace `pre` or restore it

A `pre` entry in `customComponents` replaces the whole Mantine code block: highlighting, copying, JSON formatting, language detection and diagrams become your component's job. A `code` override does not intercept fences, since the `pre` renderer consumes them first.

To get the Mantine block back, remove the entry or set it to `undefined`; both restore the default.

If you only want a component of your own for one language, extend the block and leave `pre` otherwise as it is:

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react-mantine/components';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };

<MantineAIMarkdown content={content} customComponents={components} />;
```

A ` ```status ` fence now uses `StatusPreview` inside a source and copy toolbar, and every other fence keeps the Mantine presentation. Import `@ai-markdown/styles/components/code.css` to style that toolbar. In an application without Mermaid, use the factory from `@ai-markdown/react-mantine/components/code/independent` and add `mermaidEngine: false`.
