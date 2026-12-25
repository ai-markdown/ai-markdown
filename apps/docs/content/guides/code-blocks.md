# Code blocks

Show fenced code with highlighting, a copy button and a collapse control. Without any setup, a code block is plain text that readers can select.

## Highlight and copy code

Highlighting needs a highlighter that you install. This example uses highlight.js.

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

The block is labelled `js`, and `const` has a different color from the rest. The copy button copies the source.

`github.css` is a light theme. If your page has a dark mode, load a dark highlight.js theme for it as well.

## Options

Create the component once, outside render or setup, and pass options to it. Mantine takes the same options through the `codeBlock` prop.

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

| Option                      | React and Vue | Mantine | Effect                                               |
| --------------------------- | ------------- | ------- | ---------------------------------------------------- |
| `defaultExpanded`           | `true`        | `true`  | Whether a block starts expanded                      |
| `autoDetectUnknownLanguage` | `true`        | `true`  | Label and highlight a block that names no language   |
| `formatJson`                | `false`       | `true`  | Indent a complete JSON block                         |
| `expandNestedJson`          | `false`       | `true`  | Also expand JSON that is stored inside a string      |
| `highlightIntervalMs`       | `50`          | `50`    | Shortest time between display updates while appended |
| `labels`                    | English       | English | Text of the buttons, see [below](#translate-buttons) |

To share options across an application, put them in the `codeBlock` group of `AIMarkdownBehaviorsProvider`. An option set on the component wins over the group.

## Choose a highlighter

| Highlighter  | Choose it when                                            | Colors come from                  |
| ------------ | --------------------------------------------------------- | --------------------------------- |
| highlight.js | You want the smallest setup                               | A highlight.js theme stylesheet   |
| Shiki        | You already use Shiki, or want editor themes              | The theme you load into Shiki     |
| Pierre       | Long code streams in and should be highlighted as it does | The light and dark theme you pass |
| None         | Plain text is enough                                      | Your own styles                   |

To leave highlighting out in React or Vue, register the ready-made `MarkdownCodeBlock` from the same import path. The toolbar stays.

For [Shiki](rich-components.md#shiki) and [Pierre](rich-components.md#pierre-highlights), only the `highlighter` object changes. Mantine accepts the same object as `codeBlock.highlighter`, or its own Shiki adapter in the provider. With that adapter, also set [`languageFormat`](mantine-code-blocks.md#highlighter-language-names).

A highlighter that returns HTML must escape the source, as highlight.js does. Never return the Markdown source as HTML.

## While code is still arriving

- **Copying** always takes the latest source, even if the display is a moment behind.
- **Highlighting** updates at most once every 50 ms. The end of the answer and a rewrite show at once.
- **A block without a language** gets a label once the detector is sure. If its text has not changed for 300 ms, it is judged as complete. When the evidence is weak, the block stays plain.
- **Rewritten code** starts over: a "Copied" message disappears and detection runs again.

Set `streaming` to `false` when the answer ends. The language you write after the fence always wins over detection, so [ask your model to name it](verification.md#language-detection).

## Show a language with your own component

Give a fence language its own preview. This one handles a `status` fence:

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

Your component appears inside the same toolbar, where the reader can switch back to the source. It receives `code`, `language`, `streaming`, `colorScheme`, `active` and `resetKey`. Stop timers and requests when `active` becomes false or `resetKey` changes.

A detected language never selects your component. Only a language written on the fence does.

For diagrams, use the renderer that is [already supplied](rich-components.md#mermaid-pele-and-ondine).

<span id="translate-buttons"></span>

## Translate the buttons

Pass only the text you want to change. The rest stays English.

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

If the language can change while the page is open, pass a [function instead of an object](rich-components.md#text-and-translation).

## Fix common problems

| What you see                            | What to check                                                                                                                       |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| No toolbar                              | The component is registered under `pre`. A stylesheet alone adds no buttons                                                         |
| Buttons without styling                 | `@ai-markdown/styles/components/code.css` is imported (React and Vue)                                                               |
| No colors                               | A highlighter is set and knows the language, and its theme is loaded                                                                |
| Blocks lose their state on every update | The component is created once, outside render or `<script setup>`                                                                   |
| The build cannot find `mermaid`         | Import from `components/code/plain`. Mantine has a [setup without diagrams](mantine-code-blocks.md#highlight-code-without-diagrams) |
| Your `code` component ignores fences    | `pre` handles fenced code. A `code` component still applies to inline code                                                          |

Related: [React custom components](custom-components.md) · [Vue custom components](vue-customization.md) · [highlighter contract](rich-components.md#preparation-and-lifecycle)
