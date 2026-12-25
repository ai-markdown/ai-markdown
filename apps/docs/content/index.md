# Introduction

AI Markdown renders Markdown in React and Vue while an AI model is still writing it. Pass all text received so far to one component on every update.

<nav class="framework-paths not-content" aria-label="Quick start">
  <a href="guides/quick-start.md?framework=react"><strong>React 19</strong><span>@ai-markdown/react</span></a>
  <a href="guides/quick-start.md?framework=vue"><strong>Vue 3.5</strong><span>@ai-markdown/vue</span></a>
  <a href="guides/quick-start.md?framework=mantine"><strong>React + Mantine 9</strong><span>@ai-markdown/react-mantine</span></a>
</nav>

## Streaming Markdown

Text from a model arrives in pieces, and a piece can end anywhere. This causes problems in a renderer made for finished documents:

- **Incomplete syntax** - `**This is bol` has no closing marker yet, and `$\frac{a+b}{c` is half a formula.
- **Repeated work** - a long message is parsed and rendered again for every new piece.
- **Uneven arrival** - several words appear at once, followed by a pause.
- **Split content** - a tool card in the middle of a message separates links from their definitions.

<span id="customize-rendering"></span>
<span id="customize-your-renderer"></span>
<span id="make-it-fit-your-application"></span>
<span id="add-one-thing-to-an-existing-page"></span>

## Features

- **[Incremental rendering](guides/rendering-and-performance.md)** - finished blocks are reused, and only the end of the message is parsed again. On by default.
- **[Formula preview](guides/incomplete-markdown.md)** - unfinished formulas are typeset while streaming. Unfinished bold text, links and images can be completed as well.
- **[Smooth output](guides/smooth-streaming.md)** - reveals bursts of text at an even pace. Optional.
- **[Streaming cursor](guides/streaming-cursor.md)** - shows an indicator after the last character. Optional.
- **[Split rendering](guides/documents-and-references.md)** - sections of one message share links and footnotes.
- **[Markdown and math](guides/markdown-features.md)** - GFM, KaTeX, chemistry, emoji and definition lists.
- **[CJK typography](guides/cjk-typography.md)** - spacing, quotes and emphasis for Chinese, Japanese and Korean text.
- **Content components** - [code blocks](guides/code-blocks.md), [diagrams](guides/diagrams.md), [tables](guides/tables.md) and [images](guides/images.md) with copy buttons, highlighting, CSV download and fullscreen preview.
- **[Custom components](guides/custom-components.md)** - replace any element. Vue also supports slots.
- **[Safe HTML](guides/url-sanitization.md)** - scripts, event handlers and unknown URL protocols are removed by default.
- **Server rendering** - for [React](guides/react-ssr.md) and [Vue](guides/vue-ssr.md).

<span id="build-a-streaming-experience"></span>
<span id="keep-it-updated-while-the-answer-arrives"></span>

## Streaming updates

Append each new piece to the same string and update the same component:

| New text    | `content`        | Display        |
| ----------- | ---------------- | -------------- |
| `Rain **to` | `Rain **to`      | Rain \*\*to    |
| `day**`     | `Rain **today**` | Rain **today** |

For text that is already complete, such as a saved message, pass it once. See [Streaming chat](guides/chat.md) for a complete component with stop, retry and errors.

<span id="choose-your-framework"></span>
<span id="show-one-answer"></span>
<span id="decide-whether-it-fits"></span>
<span id="build-an-adapter"></span>

## Packages

| Package                                                                                     | Description                                  |
| ------------------------------------------------------------------------------------------- | -------------------------------------------- |
| [`@ai-markdown/react`](reference/react.md)                                                  | React components and hooks                   |
| [`@ai-markdown/vue`](reference/vue.md)                                                      | Vue components and composables               |
| [`@ai-markdown/react-mantine`](reference/react-mantine.md)                                  | Mantine typography, code blocks and diagrams |
| [`@ai-markdown/styles`](../../../packages/styles/README.md)                                 | Default stylesheets                          |
| [`@ai-markdown/core`](../../../packages/core/README.md)                                     | Building blocks for framework adapters       |
| [`@ai-markdown/engine`](../../../packages/engine/README.md)                                 | Markdown processing without a framework      |
| [`@ai-markdown/rehype-katex`](../../../packages/rehype-katex/README.md)                     | Math plugin for rehype                       |
| [`@ai-markdown/remark-mark-highlight`](../../../packages/remark-mark-highlight/README.md)   | `==mark==` plugin for remark                 |
| [`@ai-markdown/code-language-detector`](../../../packages/code-language-detector/README.md) | Language detection for code                  |

The last three work without React, Vue or the other packages. See the [overview](guides/getting-started.md) for versions and installation.

<span id="find-the-right-level-of-detail"></span>
<span id="go-deeper"></span>
<span id="find-a-specific-answer"></span>

## Next steps

- [Quick start](guides/quick-start.md): install a package and render the first message.
- [Interactive examples](examples:): try your own Markdown.
- [Validation and measurements](guides/verification.md): what has been tested, with conditions and limits.
- [FAQ](guides/troubleshooting.md): common problems and their fixes.
- [Framework adapters](guides/building-an-adapter.md): support another framework.
