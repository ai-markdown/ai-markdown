# Code blocks

`createMarkdownCodeBlock` adds highlighting, a copy button and a collapse control to fenced code. Without it, code is plain text. Mantine includes it.

- **Any highlighter** - highlight.js, Shiki, Pierre or your own.
- **Language detection** - labels fences that name no language.
- **JSON formatting** - indents complete JSON for display.
- **Copies the source** - formatting and highlighting never change the copied text.

<span id="code-in-react"></span>
<span id="code-in-vue"></span>
<span id="shared-code-highlighting"></span>
<span id="code-highlight-adapter"></span>
<span id="code-block-rendering"></span>
<span id="code-blocks"></span>

## Highlighting and copying

Install a highlighter and register the component under `pre`. This example uses highlight.js:

<!-- framework-tabs -->

**React**

```bash
pnpm add highlight.js @ai-markdown/styles
```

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

**Vue**

```bash
pnpm add highlight.js @ai-markdown/styles
```

Create the component in its own module. `<script setup>` runs for every instance and would create a new component each time.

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

**React + Mantine**

Highlighting is part of the [quick start](quick-start.md?framework=mantine), so there is nothing else to install. The renderer uses the highlighter in `CodeHighlightAdapterProvider`.

````tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createHighlightJsAdapter(hljs);
const content = '```js\nconst answer = 42;\n```';

export function CodeAnswer() {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

<!-- /framework-tabs -->

`github.css` is a light theme. For a dark mode, load a dark highlight.js theme as well.

<span id="defaults-and-shared-options"></span>

## Options

Pass options when creating the component. Mantine takes them in the `codeBlock` prop:

<!-- framework-tabs -->

**React**

```tsx
const components = { pre: createMarkdownCodeBlock({ highlighter, defaultExpanded: false, formatJson: true }) };
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter, defaultExpanded: false, formatJson: true });
```

**React + Mantine**

```tsx
const codeBlock = { defaultExpanded: false, formatJson: false };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

| Option                      | Default | Mantine           | Description                                   |
| --------------------------- | ------- | ----------------- | --------------------------------------------- |
| `highlighter`               | None    | From the provider | [Highlighter](#highlighters) for the code     |
| `defaultExpanded`           | `true`  | `true`            | Start expanded                                |
| `autoDetectUnknownLanguage` | `true`  | `true`            | Detect the language of fences without one     |
| `formatJson`                | `false` | `true`            | Indent complete JSON                          |
| `expandNestedJson`          | `false` | `true`            | Also expand JSON stored inside a string       |
| `highlightIntervalMs`       | `50`    | `50`              | Shortest time between updates while streaming |
| `labels`                    | English | English           | [Button labels](#button-labels)               |

To share options across an application, set the `codeBlock` group of `AIMarkdownBehaviorsProvider`. Options on the component take precedence. In Mantine, the `codeBlock` prop replaces the whole group.

## Highlighters

Replace the `highlighter` object to change the highlighter. In Mantine, pass it as `codeBlock.highlighter`. Vue has the same exports under `@ai-markdown/vue/components/code/plain`.

| Highlighter  | Suited to          | Colors from                       |
| ------------ | ------------------ | --------------------------------- |
| highlight.js | Small setup        | A theme stylesheet                |
| Shiki        | Editor themes      | The loaded theme                  |
| Pierre       | Long streamed code | The light and dark theme you pass |

To show a toolbar without colors, register the ready-made `MarkdownCodeBlock` from the same path.

### Shiki

```ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/react/components/code/plain';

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

Languages that are not loaded appear as plain text.

Mantine's own Shiki adapter works in the provider. Set `languageFormat` so that it receives Shiki's language names:

```tsx
import MantineAIMarkdown, { MantineLanguageFormat } from '@ai-markdown/react-mantine';

const CODE_BLOCK = {
  languageFormat: MantineLanguageFormat.Shiki,
};

<MantineAIMarkdown content={markdown} codeBlock={CODE_BLOCK} />;
```

<span id="pierre-highlights"></span>

### Pierre

Pierre highlights only the new part of code that is still growing.

```bash
pnpm add @pierre/highlights
```

```ts
import { createPierreHighlightAdapter } from '@ai-markdown/react/components/code/plain';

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
```

- It loads in the browser. The server renders plain code.
- Set `streaming` to `false` when the content ends, so that memory is released.
- For content with many code blocks, `incremental: false` uses less memory.

### Custom highlighter

Implement `CodeHighlightAdapter`, as in the [first example](#highlighting-and-copying). `highlight` returns `html` or `tokens`. HTML must be escaped, because it is inserted as it is. See the [highlighter contract](component-toolkit.md#preparation-and-lifecycle).

<span id="highlighter-language-names"></span>

### Language names

`languageFormat` translates a fence name for the highlighter. `objc` becomes `objectivec` for highlight.js and `objective-c` for Shiki. The toolbar keeps the original name.

| Highlighter  | `languageFormat`                           |
| ------------ | ------------------------------------------ |
| highlight.js | `CodeLanguageFormat.HighlightJs` (default) |
| Shiki        | `CodeLanguageFormat.Shiki`                 |
| Pierre       | Set by its adapter                         |
| Custom       | A function that returns the name           |

## JSON

`formatJson` indents a complete JSON block and keeps numbers exactly as written. `expandNestedJson` also opens objects and arrays stored inside a string:

<!-- framework-tabs -->

**React**

```tsx
const components = { pre: createMarkdownCodeBlock({ highlighter, formatJson: true, expandNestedJson: true }) };
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter, formatJson: true, expandNestedJson: true });
```

**React + Mantine**

```tsx
const codeBlock = { formatJson: true, expandNestedJson: false };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

<span id="translate-buttons"></span>

## Button labels

Pass the labels to change. The others stay in English:

<!-- framework-tabs -->

**React**

```tsx
const components = {
  pre: createMarkdownCodeBlock({ labels: { copy: 'Copier', copied: 'Copié', expand: 'Déplier', collapse: 'Replier' } }),
};
```

**Vue**

```ts
export const AppCodeBlock = createMarkdownCodeBlock({
  labels: { copy: 'Copier', copied: 'Copié', expand: 'Déplier', collapse: 'Replier' },
});
```

**React + Mantine**

```tsx
const codeBlock = { labels: { copy: 'Copier', copied: 'Copié', copyTooltip: 'Copier', copiedTooltip: 'Copié' } };

<MantineAIMarkdown content={content} codeBlock={codeBlock} />;
```

<!-- /framework-tabs -->

To switch languages at runtime, pass a function. See [Localization](interface-text.md).

<span id="extend-a-code-language"></span>
<span id="replace-pre-or-restore-it"></span>

## Custom rendering for a language

`renderers` maps a fence language to a component. This one renders `status` fences:

<!-- framework-tabs -->

**React**

```tsx
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react/components/code/plain';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };
```

**Vue**

```ts
import { defineComponent, h } from 'vue';
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';

const StatusPreview = defineComponent({
  props: { code: { type: String, required: true }, active: Boolean },
  setup: (props) => () => h('output', { hidden: !props.active }, props.code),
});
export const AppCodeBlock = createMarkdownCodeBlock({ renderers: { status: StatusPreview } });
```

**React + Mantine**

```tsx
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react-mantine/components';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };

<MantineAIMarkdown content={content} customComponents={components} />;
```

<!-- /framework-tabs -->

- The component appears inside the toolbar, which can switch back to the source.
- It receives `code`, `language`, `streaming`, `colorScheme`, `active` and `resetKey`.
- Stop timers and requests when `active` becomes `false` or `resetKey` changes.
- Only a language written on the fence selects it. A detected language does not.

For diagrams, use the built-in [diagram renderer](diagrams.md). To replace the whole code block, see [Custom code block](custom-components.md#custom-code-block).

<span id="copying-and-language-detection"></span>
<span id="language-auto-detection"></span>
<span id="streaming-code-source-display-and-asynchronous-work"></span>

## Behavior while streaming

- **Copy** always uses the latest source.
- **Highlighting** updates at most once every 50 ms. The final content appears at once.
- **Language detection** labels a block once the result is certain, or after 300 ms without new text. Uncertain code stays plain.
- **Replaced content** resets the detection and the copied state.

Set `streaming` to `false` when the content ends. A language on the fence takes precedence over detection, which has [limited accuracy](verification.md#language-detection).

<span id="use-only-the-code-block"></span>

## Mantine code block on its own

Use the Mantine code block with the base React component and your own typography:

```tsx
import AIMarkdown from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react-mantine/components/code/independent';

const components = { pre: createMarkdownCodeBlock({ mermaidEngine: false }) };

<AIMarkdown content={content} colorScheme={colorScheme} customComponents={components} />;
```

Keep both Mantine providers around it and pass `colorScheme`, because `AIMarkdown` does not read it from Mantine.

<span id="fix-common-problems"></span>

## FAQ

### The toolbar is missing

Register the component under `pre`. HTML `<pre>` elements with other markup inside are not enhanced.

### The buttons have no styling

Import `@ai-markdown/styles/components/code.css` in React and Vue.

### Code has no colors

Set a highlighter that supports the language, and load its theme.

### Blocks lose their state on every update

The component is created during render or in `<script setup>`. Create it once in a module.

### The build cannot find `mermaid`

Import from `components/code/plain`. For Mantine, see [Leave Mermaid out](diagrams.md?framework=mantine#leave-mermaid-out).

### A custom `code` component is ignored

`pre` handles fenced code. A `code` component applies to inline code only.
