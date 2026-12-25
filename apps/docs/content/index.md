# Introduction

AI Markdown is a Markdown component for React and Vue that displays a message while an AI model is still writing it. Formulas are typeset as they arrive, finished blocks are not rendered again, and footnotes and links still work when a tool card splits the message.

<span id="streaming-markdown"></span>

## Problems it solves

Most Markdown renderers expect a finished document. A model sends text in pieces, and a piece can end anywhere.

| Problem                                    | Solution                                                                                                              | How to use                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Long messages become slow                  | [Finished blocks are kept](guides/rendering-and-performance.md), and mainly the new end is parsed                     | On by default                              |
| A formula is half written                  | [The part received so far is typeset](guides/incomplete-markdown.md#formulas): `$\frac{a` already shows the numerator | Set `streaming`                            |
| Bold text or a link is not closed yet      | [It is closed for display](guides/incomplete-markdown.md), and the original text stays unchanged                      | Add a preprocessor                         |
| Text arrives in bursts                     | [Text appears at an even pace](guides/smooth-streaming.md) that follows the source, without splitting emoji           | Use `AIMarkdownSmoothStream`               |
| A tool card splits a message into sections | [All sections share link definitions](guides/documents-and-references.md), and footnotes are numbered in one list     | Wrap the sections in `AIMarkdownDocuments` |
| The code of a diagram is incomplete        | [The last valid diagram stays](guides/diagrams.md) until the next one is ready                                        | Register the code block component          |

### Measured effect

A message of 20,000 characters, received in 334 updates:

| Framework | Block reuse on (default) | Block reuse off | Difference |
| --------- | ------------------------ | --------------- | ---------- |
| React     | 0.76 s                   | 3.58 s          | 4.7×       |
| Vue       | 0.79 s                   | 3.64 s          | 4.6×       |

The time is the sum of all updates in one test page. The final text is the same. See the [conditions](guides/verification.md#block-reuse). Repository tests also compare the reused page with a [full render of the same input](guides/verification.md#output-consistency) after every step.

<span id="streaming-updates"></span>
<span id="build-a-streaming-experience"></span>
<span id="keep-it-updated-while-the-answer-arrives"></span>

## Usage

Append each new piece to one string, and pass the whole string to the same component:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

export function Message({ text, done }: { text: string; done: boolean }) {
  return <AIMarkdown content={text} streaming={!done} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

defineProps<{ text: string; done: boolean }>();
</script>

<template>
  <AIMarkdown :content="text" :streaming="!done" />
</template>
```

<!-- /framework-tabs -->

- Set `streaming` to `false` when the message is complete, stopped or failed.
- For text that is already complete, such as a saved message, leave `streaming` out.
- [Streaming chat](guides/chat.md) has a complete component with stop, retry and error handling.

<nav class="framework-paths not-content" aria-label="Quick start">
  <a href="guides/quick-start.md?framework=react"><strong>React 19</strong><span>@ai-markdown/react</span></a>
  <a href="guides/quick-start.md?framework=vue"><strong>Vue 3.5</strong><span>@ai-markdown/vue</span></a>
  <a href="guides/quick-start.md?framework=mantine"><strong>React + Mantine 9</strong><span>@ai-markdown/react-mantine</span></a>
</nav>

<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="make-it-fit-your-application"></span>
<span id="add-one-thing-to-an-existing-page"></span>

## Features

- **[Markdown and math](guides/markdown-features.md)** - GFM, footnotes, KaTeX, chemistry, emoji and definition lists.
- **[CJK typography](guides/cjk-typography.md)** - adds spaces between CJK and Latin text, pairs quotes, and recognizes bold text next to CJK punctuation.
- **[Optional components](guides/optional-components.md)** - [code blocks](guides/code-blocks.md), [Mermaid diagrams](guides/diagrams.md), [tables](guides/tables.md) with CSV download and [images](guides/images.md) with preview. Only the ones you import are bundled.
- **[Custom components](guides/custom-components.md)** - replace any element. Vue also supports slots.
- **[Safe HTML](guides/url-sanitization.md)** - removes scripts, event handlers and URL protocols outside the allowlist.
- **Server rendering** - for [React](guides/react-ssr.md) and [Vue](guides/vue-ssr.md).
- **One engine** - React and Vue support the same syntax, streaming features and options.

<span id="decide-whether-it-fits"></span>

## When to use it

It fits AI chat, search and document assistants, above all with long messages, math, CJK text or cited sources. For a finished page that never changes, such as a blog post, a static Markdown renderer is enough.

| Requirement | Version                                         |
| ----------- | ----------------------------------------------- |
| Framework   | React 19, or Vue 3.5.13 and later 3.x versions  |
| KaTeX       | `^0.19`, also for messages without formulas     |
| Node.js     | 22.12 or later, for builds and server rendering |

## Limits

- **Plugins** - other remark and rehype plugins cannot be added. Use [custom components](guides/custom-components.md) or [preprocessors](guides/content-preprocessors.md) instead.
- **Text changes** - by default, spaces are added between CJK and Latin text, and straight quotes and `--` become typographic characters. [Turn them off](guides/markdown-features.md#optional-plugins) if the text must stay exact.
- **Images** - images from any `https:` address load by default. For untrusted content, [limit the hosts](guides/url-sanitization.md).
- **Long blocks** - a very long table or paragraph is parsed again on every update. See [long blocks](guides/rendering-and-performance.md#avoid-very-long-blocks).

<span id="choose-your-framework"></span>
<span id="show-one-answer"></span>
<span id="build-an-adapter"></span>

## Packages

| Package                                                                                     | Description                                  |
| ------------------------------------------------------------------------------------------- | -------------------------------------------- |
| [`@ai-markdown/react`](reference/react.md)                                                  | React components and hooks                   |
| [`@ai-markdown/vue`](reference/vue.md)                                                      | Vue components and composables               |
| [`@ai-markdown/react-mantine`](reference/react-mantine.md)                                  | Mantine typography, code blocks and diagrams |
| [`@ai-markdown/styles`](../../../packages/styles/README.md)                                 | Default stylesheets                          |
| [`@ai-markdown/core`](../../../packages/core/README.md)                                     | Building blocks for framework adapters       |
| [`@ai-markdown/engine`](../../../packages/engine/README.md)                                 | Markdown engine without a framework          |
| [`@ai-markdown/rehype-katex`](../../../packages/rehype-katex/README.md)                     | Math plugin for rehype                       |
| [`@ai-markdown/remark-mark-highlight`](../../../packages/remark-mark-highlight/README.md)   | `==mark==` plugin for remark                 |
| [`@ai-markdown/code-language-detector`](../../../packages/code-language-detector/README.md) | Language detection for code                  |

The last three also work without React, Vue or the other packages. See the [overview](guides/getting-started.md) for versions and installation.

<span id="find-the-right-level-of-detail"></span>
<span id="go-deeper"></span>
<span id="find-a-specific-answer"></span>

## Next steps

- [Quick start](guides/quick-start.md): install a package and render the first message.
- [Interactive examples](examples:): try your own Markdown.
- [Validation and measurements](guides/verification.md): what is tested, with conditions.
- [FAQ](guides/troubleshooting.md): find a solution by symptom.
- [Framework adapters](guides/building-an-adapter.md): support another framework.
