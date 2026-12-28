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

Omit `@ai-markdown/styles` if already installed. If your adapter is on an older release, [install the matching version of the styles package](troubleshooting.md#the-build-cannot-find-ai-markdownstyles) separately.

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

- During streaming, the component draws appended source in batches every 300 ms by default. Set `mermaidIntervalMs` to `0` to try every update.
- Set `streaming` to `false` when the source ends. Both completion and replacement bypass the interval. A preview that matches the final source and appearance is reused.
- Parse and rendering errors stay hidden until the stream ends. If the engine fails to load after three retries, the Retry button appears even during streaming.

<span id="choose-an-engine"></span>
<span id="no-mermaid-dependency"></span>
<span id="draw-with-another-engine"></span>
<span id="choose-an-entry"></span>

## Use another engine

[Pele](https://www.npmjs.com/package/pele) and [Ondine](https://www.npmjs.com/package/ondine) both draw `mermaid` fences. Their layouts and supported syntax differ. Use the `independent` entry below to omit `mermaid`.

For Pele, install the package and create the loader once, outside render.

```bash
pnpm add pele
```

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/react/components/code/independent';

const engine = createPeleLoader(() => import('pele'), { renderOptions: { fontSize: 16, padding: 12 } });
const components = { pre: createMarkdownCodeBlock({ mermaidEngine: engine }) };
```

**Vue**

```ts
// markdown-code.ts
import { createMarkdownCodeBlock, createPeleLoader } from '@ai-markdown/vue/components/code/independent';

const engine = createPeleLoader(() => import('pele'), { renderOptions: { fontSize: 16, padding: 12 } });
export const MarkdownCodeBlock = createMarkdownCodeBlock({ mermaidEngine: engine });
```

```ts
// In <script setup>, replace the MarkdownCodeBlock import.
import { MarkdownCodeBlock } from './markdown-code';
```

**React + Mantine**

```tsx
import { createMantineAIMarkdown, createPeleLoader } from '@ai-markdown/react-mantine/independent';

const engine = createPeleLoader(() => import('pele'), { renderOptions: { fontSize: 16, padding: 12 } });
const Markdown = createMantineAIMarkdown({ mermaidEngine: engine });
```

Use `Markdown` in place of `MantineAIMarkdown`, inside the same providers.

<!-- /framework-tabs -->

- Pass native engine options in the loader's second argument under `renderOptions`. Pele and Ondine ignore `mermaidTheme` and `mermaidLook`.
- Both follow the light or dark color scheme. To override colors, set `--pele-*` or `--ondine-*` on the SVG or a parent before rendering, for example `--pele-accent: #845ec2`.

### Ondine

Ondine runs as WebAssembly. To use it in place of Pele, install only Ondine.

```bash
pnpm add ondine
```

In the example above, import `createOndineLoader` in place of `createPeleLoader` from the same path. Replace the `engine` declaration with the following loader and keep `mermaidEngine: engine`.

```ts
const engine = createOndineLoader(async () => {
  const [{ create }, { wasm }] = await Promise.all([
    import('ondine/compiler/wasm'),
    import('ondine/compiler/wasm/all'),
  ]);
  return create({ modules: { all: wasm } });
});
```

### Fall back to Mermaid

Use the default entry to let Mermaid draw a diagram only when the chosen engine identifies its type as unsupported. This example uses Pele.

```bash
pnpm add pele mermaid@^12.4.1
```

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

- Syntax errors, size limits and failed downloads do not trigger the fallback.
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
'use client';

import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import { createMantineAIMarkdown } from '@ai-markdown/react-mantine/independent';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createHighlightJsAdapter(hljs);
const Markdown = createMantineAIMarkdown({ mermaidEngine: false });

export function Answer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <Markdown content={'```mermaid\ngraph TD\n  A[Question] --> B[Answer]\n```'} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

In this build, don't import from `@ai-markdown/react-mantine` or its `components` path anywhere, because both refer to Mermaid.

<!-- /framework-tabs -->

`mermaidEngine: false` turns off rendering. The default entry still imports Mermaid, so some bundlers require the package. See [Import without Mermaid](optional-components.md#import-without-mermaid).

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

- For the default engine or fallback, check that `mermaid` is installed. Vite can build without it, then fail to load the diagram in the browser.
- A failed load is retried three times, 1.5 seconds apart. Check the engine request in the Network panel and any errors from your loader, then press Retry.

### The source exceeds `maxTextSize`

The default limit is 50,000 UTF-16 code units. For Mermaid, set `mermaid.initialize({ maxTextSize: 75000 })` before rendering. For Pele and Ondine, set `renderOptions.limit` on the loader.

### The build cannot find `mermaid`

Bundlers such as esbuild stop when the package is missing. Install it, or [leave Mermaid out](#leave-mermaid-out).
