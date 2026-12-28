# Introduction

AI Markdown is a Markdown component for React and Vue that displays a message while an AI model is still writing it. Formulas are typeset as they arrive, finished blocks are normally not rendered again, and footnotes and links still work when a tool card splits the message.

<span id="choose-your-adapter"></span>
<span id="by-scenario-start-here"></span>
<span id="full-topic-index"></span>

## Quick start by framework

<nav class="framework-paths not-content" aria-label="Quick start">
  <a href="guides/quick-start.md?framework=react"><strong>React 19</strong><span>@ai-markdown/react</span></a>
  <a href="guides/quick-start.md?framework=vue"><strong>Vue 3.5.13+</strong><span>@ai-markdown/vue</span></a>
  <a href="guides/quick-start.md?framework=mantine"><strong>React + Mantine 9</strong><span>@ai-markdown/react-mantine</span></a>
</nav>

For scripts and workers, see [Engine and Core without a framework](guides/engine-and-core.md).

<span id="api-reference"></span>

| Task        | Examples                                                                                                        | API reference                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| React chat  | [Streaming chat](guides/chat.md?framework=react) · [Read SSE](guides/reading-sse.md)                            | [Props](guides/api/react-props.md) · [Hooks](guides/api/react-hooks.md)                          |
| Vue chat    | [Streaming chat](guides/chat.md?framework=vue) · [Custom components](guides/custom-components.md?framework=vue) | [Props](reference/vue.md#component-props) · [Composables](reference/vue.md#composable-reference) |
| Mantine app | [Code blocks](guides/code-blocks.md?framework=mantine) · [Diagrams](guides/diagrams.md?framework=mantine)       | [Mantine props](reference/react-mantine.md#props)                                                |

<span id="streaming-markdown"></span>

## Problems it solves

Most Markdown renderers expect a finished document. A model sends text in pieces, and a piece can end anywhere.

| Problem                                    | Solution                                                                                                              | How to use                                     |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Long messages become slow                  | [Finished blocks are kept](guides/rendering-and-performance.md), and mainly the new end is parsed                     | On by default                                  |
| A formula is half written                  | [The part received so far is typeset](guides/incomplete-markdown.md#formulas): `$\frac{a` already shows the numerator | Set `streaming`                                |
| Bold text or a link is not closed yet      | [It is closed for display](guides/incomplete-markdown.md), and the original text stays unchanged                      | Add a preprocessor                             |
| Text arrives in bursts                     | [Smooth output](guides/smooth-streaming.md) adjusts the display speed to the rate of incoming text                    | Use `AIMarkdownSmoothStream`                   |
| A tool card splits a message into sections | [All sections share link definitions](guides/documents-and-references.md), and footnotes are numbered in one list     | Use `AIMarkdownDocuments` and one `documentId` |
| The code of a diagram is incomplete        | [The last valid diagram stays](guides/diagrams.md) until the next one is ready                                        | Register the code block component              |

### Measured effect

A message of 20,000 characters, received in 334 updates:

| Framework | Optimizations on (default) | Optimizations off | Difference |
| --------- | -------------------------- | ----------------- | ---------- |
| React     | 0.76 s                     | 3.58 s            | 4.7×       |
| Vue       | 0.79 s                     | 3.64 s            | 4.6×       |

The table compares total parsing and rendering time for all 334 updates in the same version of AI Markdown. Both settings produce the same final text, with smaller gains for shorter messages. See the [test conditions](guides/verification.md#block-reuse) and [output checks after each update](guides/verification.md#output-consistency).

<span id="streaming"></span>
<span id="streaming-updates"></span>
<span id="build-a-streaming-experience"></span>
<span id="keep-it-updated-while-the-answer-arrives"></span>

## Usage

Pass all text received so far as `text`. [Append each delta or replace the text with each snapshot](guides/streaming-input.md). Set `done` to `true` when the message finishes, stops or fails.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export function Message({ text, done }: { text: string; done: boolean }) {
  return <AIMarkdown content={text} streaming={!done} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

defineProps<{ text: string; done: boolean }>();
</script>

<template>
  <AIMarkdown :content="text" :streaming="!done" />
</template>
```

<!-- /framework-tabs -->

- For text that is already complete, such as a saved message, leave `streaming` out.
- [Streaming chat](guides/chat.md) has a complete component with stop, retry and error handling.

<span id="content-and-styling"></span>
<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="make-it-fit-your-application"></span>
<span id="add-one-thing-to-an-existing-page"></span>

## Features

- **[Markdown and math](guides/markdown-features.md)** - GFM, footnotes, KaTeX, chemistry, emoji and definition lists.
- **[CJK typography](guides/cjk-typography.md)** - adds spacing around Han characters and kana, pairs quotes and recognizes bold text next to CJK punctuation.
- **[Optional components](guides/optional-components.md)** - [code blocks](guides/code-blocks.md), [Mermaid diagrams](guides/diagrams.md), [tables](guides/tables.md) with CSV download and [images](guides/images.md) with preview. Only the ones you import are bundled.
- **[Custom components](guides/custom-components.md)** - replace any element. Vue also supports slots.
- **[Safe HTML](guides/url-sanitization.md)** - removes scripts, event handlers and URL protocols outside the allowlist.
- **[Styling](guides/custom-typography.md)** - adjust font sizes, colors and spacing with [design tokens](guides/design-tokens.md).
- **One engine** - React and Vue support the same syntax, streaming features and options.

<span id="decide-whether-it-fits"></span>

## When to use it

It fits AI chat, search and document assistants, above all with long messages, math, CJK text or cited sources. For a finished page that never changes, such as a blog post, a static Markdown renderer is enough.

| Requirement | Version                                                                |
| ----------- | ---------------------------------------------------------------------- |
| Framework   | React 19, or Vue 3.5.13 and later 3.x versions                         |
| KaTeX       | 0.16 to 0.19 (for 0.18, 0.18.2 or later). Also needed without formulas |
| Node.js     | 22.12 or later, for builds and server rendering                        |

## Limits

- **Plugins** - other remark and rehype plugins cannot be added. [Custom components](guides/custom-components.md) and [preprocessors](guides/content-preprocessors.md) cover many cases, but not new syntax that must be parsed.
- **Text changes** - by default, spaces are added where Han characters or kana meet Latin letters or digits, and straight quotes and `--` become typographic characters. Both [can be turned off](guides/markdown-features.md#optional-plugins).
- **Stopped formulas** - a top-level formula starting with `$$` on its own line is hidden if the message stops before it closes. See [formulas](guides/incomplete-markdown.md#formulas).
- **Images** - images from any `https:` address load by default. For untrusted content, [limit the hosts](guides/url-sanitization.md).
- **Long blocks** - a long table, paragraph, list or open code block is parsed again on every update until it ends. If a repair changes earlier text, the parser usually processes the whole message again. See [long blocks](guides/rendering-and-performance.md#avoid-very-long-blocks).

## Compared with react-markdown

`react-markdown` parses the whole text on every update and accepts any remark or rehype plugin. AI Markdown keeps finished blocks, shows unfinished formulas and connects the sections of a message, but its plugin list is fixed.

- **Choose AI Markdown** for messages that arrive in pieces.
- **Stay with react-markdown** for finished documents, or if you depend on your own plugins.

<span id="choose-your-framework"></span>
<span id="show-one-answer"></span>
<span id="build-an-adapter"></span>

## Packages

| Package                                                                                     | Description                                         |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| [`@ai-markdown/react`](reference/react.md)                                                  | React components and hooks                          |
| [`@ai-markdown/vue`](reference/vue.md)                                                      | Vue components and composables                      |
| [`@ai-markdown/react-mantine`](reference/react-mantine.md)                                  | Mantine typography, code blocks and diagrams        |
| [`@ai-markdown/styles`](../../../packages/styles/README.md)                                 | Default stylesheets                                 |
| [`@ai-markdown/core`](../../../packages/core/README.md)                                     | Parsing sessions, block plans and component helpers |
| [`@ai-markdown/engine`](../../../packages/engine/README.md)                                 | Markdown engine without a framework                 |
| [`@ai-markdown/rehype-katex`](../../../packages/rehype-katex/README.md)                     | Math plugin for rehype                              |
| [`@ai-markdown/remark-mark-highlight`](../../../packages/remark-mark-highlight/README.md)   | `==mark==` plugin for remark                        |
| [`@ai-markdown/code-language-detector`](../../../packages/code-language-detector/README.md) | Language detection for code                         |

The last three also work without React, Vue or the other packages. See the [overview](guides/getting-started.md) for versions and installation.

<span id="find-the-right-level-of-detail"></span>
<span id="go-deeper"></span>
<span id="find-a-specific-answer"></span>

## Next steps

<span id="integrations-and-performance"></span>

For server rendering, follow the [React](guides/react-ssr.md) or [Vue](guides/vue-ssr.md) guide. Check [performance](guides/rendering-and-performance.md) and try your own Markdown in the [interactive examples](examples:).

<span id="troubleshooting-and-upgrades"></span>

Find a symptom in the [FAQ](guides/troubleshooting.md). To upgrade, check the [migration guide](guides/framework-transition.md) and [release notes](guides/release-highlights.md).

<span id="build-an-integration"></span>

To support another framework, start with [framework adapters](guides/building-an-adapter.md) and the [Core and Engine contracts](guides/api/core-engine-contracts.md).

<span id="contributing"></span>

To contribute, see [development commands](guides/development-commands.md) and [architecture](guides/architecture.md).

<span id="release-maintenance"></span>

Follow the [release process](guides/releasing.md) to prepare a version and [verify published packages](guides/releasing.md#repeatable-published-artifact-verification).
