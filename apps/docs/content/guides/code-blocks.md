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

Install a highlighter and register the component under `pre`. This example uses highlight.js.

Omit `@ai-markdown/styles` if already installed. If your adapter is on an older release, [install the matching version of the styles package](troubleshooting.md#the-build-cannot-find-ai-markdownstyles) separately.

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

- `highlight.js/lib/common` contains the common languages. Import `highlight.js` for all of them.
- `github.css` is a light theme. For dark mode, see [Light and dark themes](#light-and-dark-themes).

### Light and dark themes

All highlight.js themes use the same selectors, so only one may be active at a time.

If the page always follows the system setting, limit the dark theme to it in a CSS file:

```css
@import 'highlight.js/styles/github.css';
@import 'highlight.js/styles/github-dark.css' (prefers-color-scheme: dark);
```

If users can switch the color scheme, remove the import of `github.css`, load both themes as text and output the one in use. `?inline` is a Vite feature. The React and Vue tabs reuse the component from the example above:

<!-- framework-tabs -->

**React**

```ts
// use-color-scheme.ts
import { useSyncExternalStore } from 'react';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function subscribe(notify: () => void) {
  const query = media();
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

// The server renders the light scheme.
export function useColorScheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribe,
    () => (media().matches ? 'dark' : 'light'),
    () => 'light'
  );
}
```

```tsx
import dark from 'highlight.js/styles/github-dark.css?inline';
import light from 'highlight.js/styles/github.css?inline';
import { useColorScheme } from './use-color-scheme';

export function Chat({ messages }: { messages: { id: string; text: string }[] }) {
  const colorScheme = useColorScheme();
  return (
    <>
      <style>{colorScheme === 'dark' ? dark : light}</style>
      {messages.map(({ id, text }) => (
        <AIMarkdown key={id} content={text} colorScheme={colorScheme} customComponents={components} />
      ))}
    </>
  );
}
```

**Vue**

```ts
// use-color-scheme.ts
import { onMounted, onUnmounted, ref } from 'vue';

// The server renders the light scheme.
export function useColorScheme() {
  const colorScheme = ref<'light' | 'dark'>('light');
  let query: MediaQueryList | undefined;
  const update = () => {
    colorScheme.value = query?.matches ? 'dark' : 'light';
  };
  onMounted(() => {
    query = window.matchMedia('(prefers-color-scheme: dark)');
    query.addEventListener('change', update);
    update();
  });
  onUnmounted(() => query?.removeEventListener('change', update));
  return colorScheme;
}
```

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import { useColorScheme } from './use-color-scheme';
import dark from 'highlight.js/styles/github-dark.css?inline';
import light from 'highlight.js/styles/github.css?inline';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

defineProps<{ messages: { id: string; text: string }[] }>();
const colorScheme = useColorScheme();
const components = { pre: AppCodeBlock };
</script>

<template>
  <component is="style">{{ colorScheme === 'dark' ? dark : light }}</component>
  <AIMarkdown
    v-for="message in messages"
    :key="message.id"
    :content="message.text"
    :color-scheme="colorScheme"
    :custom-components="components"
  />
</template>
```

**React + Mantine**

```tsx
import type { ReactNode } from 'react';
import { MantineProvider, useComputedColorScheme } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import hljs from 'highlight.js/lib/common';
import dark from 'highlight.js/styles/github-dark.css?inline';
import light from 'highlight.js/styles/github.css?inline';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createHighlightJsAdapter(hljs);

function CodeTheme() {
  const colorScheme = useComputedColorScheme('light');
  return <style>{colorScheme === 'dark' ? dark : light}</style>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MantineProvider defaultColorScheme="auto">
      <CodeTheme />
      <CodeHighlightAdapterProvider adapter={adapter}>{children}</CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

Place the Markdown component inside `Providers`. The colors change together with the Mantine color scheme.

<!-- /framework-tabs -->

- Output the theme once per page, not once per message.
- In React and Vue, pass the current `colorScheme` in both cases. It sets the background of the code block.
- `useColorScheme` follows the system setting. If your page has its own switch, use that value instead.
- [Shiki](#shiki) and [Pierre](#pierre) follow `colorScheme` and need no theme stylesheet.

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

| Option                      | Default | Mantine           | Description                               |
| --------------------------- | ------- | ----------------- | ----------------------------------------- |
| `highlighter`               | None    | From the provider | [Highlighter](#highlighters) for the code |
| `defaultExpanded`           | `true`  | `true`            | Start expanded                            |
| `autoDetectUnknownLanguage` | `true`  | `true`            | Detect the language of fences without one |
| `formatJson`                | `false` | `true`            | Indent complete JSON                      |
| `expandNestedJson`          | `false` | `true`            | Also expand JSON stored inside a string   |
| `highlightIntervalMs`       | `50`    | `50`              | Highlight interval for appended code (ms) |
| `labels`                    | English | English           | [Button labels](#button-labels)           |

`defaultExpanded: false` applies to every block, whatever its length:

- **Height** - collapsed code is at most 320 px high in Mantine, and 20 times the base font size in React and Vue, where it scrolls.
- **Short code** - keeps its Expand button. Mantine also fades the end of the code.

To share options across an application, set the `codeBlock` group of `AIMarkdownBehaviorsProvider`. Options on the component take precedence. In Mantine, the `codeBlock` prop replaces the whole group.

## Highlighters

Replace the `highlighter` object to change the highlighter. In Mantine, pass it as `codeBlock.highlighter`.

| Highlighter  | Suited to          | Colors from                       |
| ------------ | ------------------ | --------------------------------- |
| highlight.js | Small setup        | A theme stylesheet                |
| Shiki        | Editor themes      | The loaded theme                  |
| Pierre       | Long streamed code | The light and dark theme you pass |

To show a toolbar without colors, register the ready-made `MarkdownCodeBlock` from the same path.

### Shiki

Create the highlighter in its own module, with the languages and themes you need:

<!-- framework-tabs -->

**React**

```bash
pnpm add shiki @ai-markdown/styles
```

```ts
// shiki-highlighter.ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/react/components/code/plain';

const shiki = await createHighlighter({
  langs: ['tsx', 'typescript', 'vue'],
  themes: ['github-light-high-contrast', 'github-dark-high-contrast'],
});
export const highlighter: CodeHighlightAdapter = {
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

````tsx
import AIMarkdown from '@ai-markdown/react';
import { createMarkdownCodeBlock } from '@ai-markdown/react/components/code/plain';
import { highlighter } from './shiki-highlighter';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const components = { pre: createMarkdownCodeBlock({ highlighter }) };
const content = '```ts\nconst answer: number = 42;\n```';

export function CodeAnswer({ colorScheme }: { colorScheme: 'light' | 'dark' }) {
  return <AIMarkdown content={content} colorScheme={colorScheme} customComponents={components} />;
}
````

**Vue**

```bash
pnpm add shiki @ai-markdown/styles
```

```ts
// shiki-highlighter.ts
import { createHighlighter } from 'shiki';
import { CodeLanguageFormat, type CodeHighlightAdapter } from '@ai-markdown/vue/components/code/plain';

const shiki = await createHighlighter({
  langs: ['tsx', 'typescript', 'vue'],
  themes: ['github-light-high-contrast', 'github-dark-high-contrast'],
});
export const highlighter: CodeHighlightAdapter = {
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

```ts
// markdown-code.ts
import { createMarkdownCodeBlock } from '@ai-markdown/vue/components/code/plain';
import { highlighter } from './shiki-highlighter';

export const AppCodeBlock = createMarkdownCodeBlock({ highlighter });
```

````vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

defineProps<{ colorScheme: 'light' | 'dark' }>();
const components = { pre: AppCodeBlock };
const content = '```ts\nconst answer: number = 42;\n```';
</script>

<template>
  <AIMarkdown :content="content" :color-scheme="colorScheme" :custom-components="components" />
</template>
````

**React + Mantine**

Mantine has its own Shiki adapter for the provider, with a light and a dark theme built in. `languageFormat` passes it the language names of Shiki:

```bash
pnpm add shiki
```

````tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createShikiAdapter } from '@mantine/code-highlight';
import MantineAIMarkdown, { MantineLanguageFormat } from '@ai-markdown/react-mantine';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createShikiAdapter(async () => {
  const { createHighlighter } = await import('shiki');
  return createHighlighter({ langs: ['tsx', 'typescript', 'vue'], themes: [] });
});
const codeBlock = { languageFormat: MantineLanguageFormat.Shiki };
const content = '```ts\nconst answer: number = 42;\n```';

export function CodeAnswer() {
  return (
    <MantineProvider defaultColorScheme="auto">
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} codeBlock={codeBlock} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
````

<!-- /framework-tabs -->

- Languages that are not loaded appear as plain text.
- Top-level `await` needs an ES2022 build target. This is the default in Vite 7.

<span id="pierre-highlights"></span>

### Pierre

Pierre highlights only the new part of code that is still growing.

```bash
pnpm add @pierre/highlights
```

<!-- framework-tabs -->

**React**

```ts
import { createMarkdownCodeBlock, createPierreHighlightAdapter } from '@ai-markdown/react/components/code/plain';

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
const components = { pre: createMarkdownCodeBlock({ highlighter }) };
```

**Vue**

```ts
import { createMarkdownCodeBlock, createPierreHighlightAdapter } from '@ai-markdown/vue/components/code/plain';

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
export const AppCodeBlock = createMarkdownCodeBlock({ highlighter });
```

**React + Mantine**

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
const codeBlock = { highlighter };
```

Pass `codeBlock` to `MantineAIMarkdown`.

<!-- /framework-tabs -->

- It loads in the browser. The server renders plain code.
- Set `streaming` to `false` when the content ends, so that memory is released.
- For content with many code blocks, `incremental: false` uses less memory.

### Custom highlighter

Implement `CodeHighlightAdapter`, as in the [first example](#highlighting-and-copying). `highlight` returns `html` or `tokens`. HTML must be escaped, because it is inserted as it is. See the [highlighter contract](component-toolkit.md#preparation-and-lifecycle).

<span id="highlighter-language-names"></span>

### Language names

The toolbar shows the fence name in lowercase, or the detected language when the fence has no name. `languageFormat` converts that name for the highlighter. For example, `ObjC` appears as `objc` in the toolbar and reaches highlight.js as `objectivec` or Shiki as `objective-c`.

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

- To switch languages at runtime, pass a function.
- For all entries and a complete translation, see [Localization and accessibility](interface-text.md#all-entries).

## Complete example

Highlighting, Mermaid diagrams and translated buttons in one component. React and Vue import it from `components/code`, which includes [Mermaid](diagrams.md):

<!-- framework-tabs -->

**React**

```bash
pnpm add highlight.js mermaid@^12.4.1 @ai-markdown/styles
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/react/components/code';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
const CodeBlock = createMarkdownCodeBlock({
  highlighter,
  labels: {
    copy: 'Copier',
    copied: 'Copié',
    expand: 'Déplier',
    collapse: 'Replier',
    showSource: 'Afficher le code',
    showPreview: 'Afficher le diagramme',
  },
  diagramLabels: { waiting: 'Diagramme en attente…', retry: 'Réessayer' },
});
const components = { pre: CodeBlock };

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} customComponents={components} />;
}
```

**Vue**

```bash
pnpm add highlight.js mermaid@^12.4.1 @ai-markdown/styles
```

```ts
// markdown-code.ts
import {
  CodeLanguageFormat,
  createMarkdownCodeBlock,
  type CodeHighlightAdapter,
} from '@ai-markdown/vue/components/code';
import hljs from 'highlight.js/lib/common';

const highlighter: CodeHighlightAdapter = {
  languageFormat: CodeLanguageFormat.HighlightJs,
  supports: (language) => Boolean(hljs.getLanguage(language)),
  highlight: ({ code, language }) => ({ html: hljs.highlight(code, { language }).value }),
};
export const AppCodeBlock = createMarkdownCodeBlock({
  highlighter,
  labels: {
    copy: 'Copier',
    copied: 'Copié',
    expand: 'Déplier',
    collapse: 'Replier',
    showSource: 'Afficher le code',
    showPreview: 'Afficher le diagramme',
  },
  diagramLabels: { waiting: 'Diagramme en attente…', retry: 'Réessayer' },
});
```

```vue
<script setup lang="ts">
import { AIMarkdown } from '@ai-markdown/vue';
import { AppCodeBlock } from './markdown-code';
import 'highlight.js/styles/github.css';
import '@ai-markdown/styles/markdown.css';
import '@ai-markdown/styles/components/code.css';

defineProps<{ content: string; streaming: boolean }>();
const components = { pre: AppCodeBlock };
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :custom-components="components" />
</template>
```

**React + Mantine**

The packages of the [quick start](quick-start.md?framework=mantine) are sufficient:

```tsx
import { MantineProvider } from '@mantine/core';
import { CodeHighlightAdapterProvider, createHighlightJsAdapter } from '@mantine/code-highlight';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import hljs from 'highlight.js/lib/common';
import 'highlight.js/styles/github.css';
import '@mantine/core/styles.css';
import '@mantine/code-highlight/styles.css';
import '@ai-markdown/react-mantine/styles.css';

const adapter = createHighlightJsAdapter(hljs);
const codeBlock = {
  labels: { copy: 'Copier', copied: 'Copié', copyTooltip: 'Copier', copiedTooltip: 'Copié' },
  mermaidLabels: { showCode: 'Afficher le code', showCodeTooltip: 'Afficher le code', retry: 'Réessayer' },
};

export function Answer({ content, streaming }: { content: string; streaming: boolean }) {
  return (
    <MantineProvider>
      <CodeHighlightAdapterProvider adapter={adapter}>
        <MantineAIMarkdown content={content} streaming={streaming} codeBlock={codeBlock} />
      </CodeHighlightAdapterProvider>
    </MantineProvider>
  );
}
```

<!-- /framework-tabs -->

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

Custom language previews use the React toolbar. Keep the providers and styles from the [quick start](quick-start.md?framework=mantine) and [install `@ai-markdown/styles`](troubleshooting.md#the-build-cannot-find-ai-markdownstyles) at the same version as `@ai-markdown/react`.

```bash
pnpm add @ai-markdown/styles
```

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import { createMarkdownCodeBlock, type CodeRendererInput } from '@ai-markdown/react-mantine/components';
import '@ai-markdown/styles/components/code.css';

function StatusPreview({ code, active }: CodeRendererInput) {
  return <output hidden={!active}>{code}</output>;
}
const components = { pre: createMarkdownCodeBlock({ renderers: { status: StatusPreview } }) };

export function StatusAnswer() {
  return <MantineAIMarkdown content={'~~~status\nReady\n~~~'} customComponents={components} />;
}
```

<!-- /framework-tabs -->

- The preview appears below the toolbar. Use the toolbar to switch back to the source.
- It receives `code`, `language`, `streaming`, `colorScheme`, `active` and `resetKey`.
- Stop timers and requests when `active` becomes `false`, `resetKey` changes or the component unmounts.
- Only an explicit fence name selects a renderer. Keys are trimmed and lowercased.
- A custom renderer replaces the built-in one for that language. `false` disables it and `undefined` keeps it.
- `mermaidEngine: false` disables both built-in and custom previews for `mermaid` fences.

For diagrams, use the built-in [diagram renderer](diagrams.md). To replace the whole code block, see [Custom code block](custom-components.md#custom-code-block).

<span id="copying-and-language-detection"></span>
<span id="language-auto-detection"></span>
<span id="streaming-code-source-display-and-asynchronous-work"></span>

## Behavior while streaming

- **Copy** always uses the latest source.
- **Highlighting** groups appends into 50 ms intervals by default. Set `highlightIntervalMs` to `0` to show every update. Language changes, replacements and completion bypass the interval.
- **Language detection** runs on unlabelled blocks as they grow and checks again after 300 ms without new code. Unidentified code stays plain. React and Vue label it `text` by default and Mantine omits the language tab.
- **Replaced content** resets the detection and the copied state.

Set `streaming` to `false` when the content ends. A language on the fence takes precedence over detection, which has [limited accuracy](verification.md#language-detection).

<span id="use-only-the-code-block"></span>

## Mantine code block on its own

For Mantine projects only. Use the Mantine code block with the base React component and your own typography:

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

Import `@ai-markdown/styles/components/code.css` in React and Vue. Mantine also needs it for [custom language previews](#custom-rendering-for-a-language).

### Code has no colors

Set a highlighter that supports the language, and load its theme.

### Colors are wrong in light or dark mode

Two highlight.js themes are active at once. See [Light and dark themes](#light-and-dark-themes).

### Blocks lose their state on every update

The component is created during render or in `<script setup>`. Create it once in a module.

### The build cannot find `mermaid`

Import from `components/code/plain`. For Mantine, see [Leave Mermaid out](diagrams.md?framework=mantine#leave-mermaid-out).

### A custom `code` component is ignored

Once a code block component is registered, `pre` handles fenced code. A custom `code` component still applies to inline code and to `<code>` inside unenhanced `<pre>` elements.
