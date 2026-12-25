# Diagrams

Draw a fence marked `mermaid` as a diagram. Readers can switch to the source and copy it.

<span id="mermaid-pele-and-ondine"></span>
<span id="storybook-coverage"></span>
<span id="diagram-in-react"></span>
<span id="diagram-in-vue"></span>
<span id="mermaid-diagrams"></span>
<span id="installation-and-appearance"></span>

## Render a Mermaid diagram

<!-- framework-tabs -->

**React**

```bash
pnpm add mermaid@^12.4.1 @ai-markdown/styles
```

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

**Vue**

```bash
pnpm add mermaid@^12.4.1 @ai-markdown/styles
```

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

**React + Mantine**

Diagrams are part of the [quick start](quick-start.md?framework=mantine). Keep its providers and stylesheets around this component.

````tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';

const content = '```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```';

export function DiagramAnswer() {
  return <MantineAIMarkdown content={content} />;
}
````

<!-- /framework-tabs -->

The answer shows two connected boxes. This code block also shows ordinary code. In React and Vue, pass a [highlighter](code-blocks.md#highlighting-and-copying) to `createMarkdownCodeBlock` from the same import path to add colors.

Mermaid is loaded in the browser when the first diagram appears. The server renders the source.

<span id="how-a-diagram-updates"></span>

## Behavior while streaming

Half a diagram usually cannot be drawn. The component waits and hides the errors in between:

| Moment                                      | What the reader sees                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Nothing could be drawn yet                  | "Waiting for diagram…". Mantine shows the source                                                 |
| A new part cannot be drawn yet              | The last good diagram                                                                            |
| The answer ends and the source is valid     | The final diagram                                                                                |
| The answer ends and the source is not valid | An error with a Retry button. Mantine also shows the source; in React and Vue, press Show source |

Set `streaming` to `false` when the answer ends. Until then, errors stay hidden and "Waiting for diagram…" can stay on screen. The component tries at most once every 300 ms; change this with `mermaidIntervalMs`.

<span id="when-a-diagram-fails"></span>

## Error handling

| What you see                     | What to do                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Mermaid's message about a line   | The source is not valid. Fix it, or ask your model to repair it with the message                                  |
| "Diagram engine could not load." | The download failed three more times, 1.5 seconds apart. Check the request in the Network panel, then press Retry |
| A message about `maxTextSize`    | The source is longer than Mermaid's limit of 50,000 characters. Raise `maxTextSize` with `mermaid.initialize`     |
| The build cannot find `mermaid`  | Install it, or [leave Mermaid out](#leave-mermaid-out)                                                            |

<span id="mermaid-theme-and-look"></span>

## Theme and look

<!-- framework-tabs -->

**React**

```tsx
const components = { pre: createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' }) };
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' });
```

**React + Mantine**

```tsx
const codeBlock = { mermaidTheme: 'neo', mermaidLook: 'classic' } as const;

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

`mermaidTheme` sets the colors. A family follows the color scheme of the answer:

| `mermaidTheme` | Light         | Dark               |
| -------------- | ------------- | ------------------ |
| `redux-color`  | `redux-color` | `redux-dark-color` |
| `redux`        | `redux`       | `redux-dark`       |
| `neo`          | `neo`         | `neo-dark`         |
| `base`         | `base`        | `dark`             |

For your own colors, give each side a theme and its variables:

```ts
const mermaidTheme = {
  light: { theme: 'base', themeVariables: { primaryColor: '#e8f0fe' } },
  dark: { theme: 'base', themeVariables: { darkMode: true, primaryColor: '#1e3a5f' } },
} as const;
```

With `base` on the dark side, set `darkMode: true`. Otherwise the text is too dark to read.

`mermaidLook` sets the drawing style: `classic`, `handDrawn` or `neo`.

If you set neither, each diagram type keeps Mermaid's own default. Settings inside a diagram, in its frontmatter or an `%%{init}%%` line, win over both options. A theme set with `mermaid.initialize` has no effect here. [Mermaid configuration](component-toolkit.md#mermaid-configuration) explains which other settings apply.

<span id="choose-an-engine"></span>
<span id="no-mermaid-dependency"></span>
<span id="draw-with-another-engine"></span>
<span id="choose-an-entry"></span>

## Use another engine

[Pele](https://www.npmjs.com/package/pele) and [Ondine](https://www.npmjs.com/package/ondine) draw the same `mermaid` fences. Install the engine, then import the code block from the independent path. Your build then needs no `mermaid`.

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code/independent';

const components = {
  pre: createMarkdownCodeBlock({ mermaidEngine: createPeleLoader(() => import('pele')) }),
};
```

**Vue**

```ts
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/vue/components/code/independent';

export const AppCodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

**React + Mantine**

```tsx
import { createMantineAIMarkdown, createPeleLoader } from '@ai-markdown/react-mantine/independent';

const Markdown = createMantineAIMarkdown({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

Use `Markdown` in place of `MantineAIMarkdown`, inside the same providers.

<!-- /framework-tabs -->

Create the loader once, outside render. Layout, colors and supported syntax differ between engines, so try your own diagrams first.

Ondine runs as WebAssembly, and your application decides how to load it:

```ts
const ondine = createOndineLoader(async () => {
  const [{ create }, { wasm }] = await Promise.all([
    import('ondine/compiler/wasm'),
    import('ondine/compiler/wasm/all'),
  ]);
  return create({ modules: { all: wasm } });
});
```

### Fall back to Mermaid

To let Mermaid draw the types that your engine does not support, pass the same loader to the default path instead: `components/code`, or `codeBlock={{ mermaidEngine }}` in Mantine. Keep `mermaid` installed. The fallback runs only for an unsupported diagram type, not for syntax errors or failed downloads. Turn it off with `mermaidFallback: false`.

<span id="highlight-code-without-diagrams"></span>

## Leave Mermaid out

To show `mermaid` fences as source code and build without the package, choose an import path that does not contain it:

<!-- framework-tabs -->

**React**

```tsx
import { MarkdownCodeBlock } from '@ai-markdown/react/components/code/plain';

const components = { pre: MarkdownCodeBlock };
```

**Vue**

```ts
import { MarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

const components = { pre: MarkdownCodeBlock };
```

**React + Mantine**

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

In this build, don't import from `@ai-markdown/react-mantine` or its `components` path anywhere, because both refer to Mermaid.

<!-- /framework-tabs -->

`mermaidEngine: false` on the default path also turns diagrams off, but the package has to stay installed. See [all import paths](optional-components.md#import-without-mermaid).

<span id="preloading-the-on-demand-assets"></span>

## Preload Mermaid

If the first screen contains a diagram, start the download when your application starts:

<!-- framework-tabs -->

**React**

```ts
import { preloadCodeAssets } from '@ai-markdown/react/components/code';

preloadCodeAssets().catch(() => {});
```

**Vue**

```ts
import { preloadCodeAssets } from '@ai-markdown/vue/components/code';

preloadCodeAssets().catch(() => {});
```

**React + Mantine**

```ts
import { preloadMantineCodeAssets } from '@ai-markdown/react-mantine';

void preloadMantineCodeAssets();
```

<!-- /framework-tabs -->

With another engine, use `preloadDiagramEngine(loader)` from the independent path.

<span id="theme-and-support-boundaries"></span>

## Security and limits

- Diagrams are drawn with Mermaid's `strict` security level, or `sandbox` if you set it. Click handlers in a diagram do not run.
- Diagrams are drawn in the browser only.
- To change the button text and messages, see [interface text](interface-text.md).
- To build your own controls around a diagram, see [custom diagram UI](component-toolkit.md#custom-ui-and-lifecycle).
