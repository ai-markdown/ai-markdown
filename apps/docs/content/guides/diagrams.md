# Diagrams

The code block component draws `mermaid` fences as diagrams. Mantine includes it.

- **Loaded on demand** - Mermaid is downloaded in the browser when the first diagram appears.
- **Streaming** - keeps the last valid diagram while the source is incomplete.
- **Source view** - readers can show and copy the source.
- **Other engines** - works with Pele and Ondine.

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

The same component renders ordinary code. To add colors, use `createMarkdownCodeBlock` from `@ai-markdown/react/components/code`. See the [complete example](code-blocks.md#complete-example).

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

The same component renders ordinary code. To add colors, use `createMarkdownCodeBlock` from `@ai-markdown/vue/components/code`. See the [complete example](code-blocks.md#complete-example).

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

<span id="mermaid-theme-and-look"></span>

## Theme and look

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code';

const components = { pre: createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' }) };
```

**Vue**

```ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code';

export const AppCodeBlock = createMarkdownCodeBlock({ mermaidTheme: 'neo', mermaidLook: 'classic' });
```

**React + Mantine**

```tsx
const codeBlock = { mermaidTheme: 'neo', mermaidLook: 'classic' } as const;

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

`mermaidTheme` accepts the name of one of these theme families. The colors follow the color scheme:

| Family        | Light         | Dark               |
| ------------- | ------------- | ------------------ |
| `redux-color` | `redux-color` | `redux-dark-color` |
| `redux`       | `redux`       | `redux-dark`       |
| `neo`         | `neo`         | `neo-dark`         |
| `base`        | `base`        | `dark`             |

`mermaidLook` accepts `classic`, `handDrawn` or `neo`.

### Custom colors

Pass a theme and its variables for each color scheme:

```ts
const mermaidTheme = {
  light: { theme: 'base', themeVariables: { primaryColor: '#e8f0fe' } },
  dark: { theme: 'base', themeVariables: { darkMode: true, primaryColor: '#1e3a5f' } },
} as const;
```

With `base` in the dark scheme, set `darkMode: true`. Otherwise the text stays dark.

### Precedence

1. Settings in the diagram, as frontmatter or `%%{init}%%`
2. `mermaidTheme` and `mermaidLook`
3. The default of the diagram type

A theme set with `mermaid.initialize` is ignored. For other settings, see [Mermaid configuration](component-toolkit.md#mermaid-configuration).

<span id="how-a-diagram-updates"></span>

## Behavior while streaming

| State                           | Display                                                    |
| ------------------------------- | ---------------------------------------------------------- |
| Nothing can be drawn yet        | "Waiting for diagram…". Mantine shows the source           |
| The new part is incomplete      | The last valid diagram                                     |
| Streaming ended, source valid   | The final diagram                                          |
| Streaming ended, source invalid | An error and a Retry button. Mantine also shows the source |

- Set `streaming` to `false` when the content ends. Errors stay hidden until then.
- Diagrams are redrawn at most once every 300 ms. Change this with `mermaidIntervalMs`.

<span id="choose-an-engine"></span>
<span id="no-mermaid-dependency"></span>
<span id="draw-with-another-engine"></span>
<span id="choose-an-entry"></span>

## Use another engine

[Pele](https://www.npmjs.com/package/pele) and [Ondine](https://www.npmjs.com/package/ondine) draw the same fences. Install the engine and import from the `independent` path. The `mermaid` package is not needed.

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

Create the loader once, outside render. Layout, colors and supported syntax differ between engines.

### Ondine

Ondine runs as WebAssembly. Pass a loader that creates it:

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

Pass the loader to the default path to let Mermaid draw diagram types that the engine does not support:

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code';

const components = {
  pre: createMarkdownCodeBlock({ mermaidEngine: createPeleLoader(() => import('pele')) }),
};
```

**Vue**

```ts
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/vue/components/code';

export const AppCodeBlock = createMarkdownCodeBlock({
  mermaidEngine: createPeleLoader(() => import('pele')),
});
```

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { createPeleLoader } from '@ai-markdown/react-mantine/independent';

const codeBlock = { mermaidEngine: createPeleLoader(() => import('pele')) };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

- `mermaid` must be installed.
- Syntax errors and failed downloads do not trigger the fallback.
- `mermaidFallback: false` turns it off.

<span id="highlight-code-without-diagrams"></span>

## Leave Mermaid out

Use an import path without Mermaid to show `mermaid` fences as source code and build without the package:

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

`mermaidEngine: false` on the default path turns diagrams off, but the package must stay installed. See [Import without Mermaid](optional-components.md#import-without-mermaid).

<span id="preloading-the-on-demand-assets"></span>

## Preload Mermaid

Start the download before the first diagram appears:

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

For other engines, call `preloadDiagramEngine(loader)` from the `independent` path.

<span id="theme-and-support-boundaries"></span>

## Security and limits

- Diagrams use Mermaid's `strict` security level. `sandbox` is also supported. Click handlers do not run.
- Diagrams are drawn in the browser. The server renders the source.
- Labels are covered in [Localization](interface-text.md), and custom controls in the [component toolkit](component-toolkit.md#custom-ui-and-lifecycle).

<span id="when-a-diagram-fails"></span>

## Error handling

### Mermaid reports an error in a line

The source is invalid. Fix it, or send the message back to the model.

### "Diagram engine could not load."

- Check that `mermaid` is installed. Without it, Vite still builds, and this message appears in the browser.
- If it is installed, the download failed after three retries, 1.5 seconds apart. Check the request in the Network panel, then press Retry.

### The source exceeds `maxTextSize`

Mermaid accepts 50,000 characters by default. Raise the limit with `mermaid.initialize({ maxTextSize })`.

### The build cannot find `mermaid`

Bundlers such as esbuild stop when the package is missing. Install it, or [leave Mermaid out](#leave-mermaid-out).
