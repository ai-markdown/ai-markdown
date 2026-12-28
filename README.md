# ai-markdown

Render **streaming Markdown in React and Vue**. AI Markdown previews unfinished formulas, reuses completed blocks and keeps footnotes and links connected across tool calls.

[Documentation](https://ai-markdown.github.io/docs/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/) · [Interactive examples](https://ai-markdown.github.io/examples/) · [Packages](#packages) · [Release notes](https://ai-markdown.github.io/docs/guides/release-highlights/)

[![CI on main](https://img.shields.io/github/actions/workflow/status/ai-markdown/ai-markdown/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/ai-markdown/ai-markdown/actions/workflows/ci.yml)
[![Latest stable GitHub release](https://img.shields.io/github/v/release/ai-markdown/ai-markdown?sort=semver&label=release)](https://github.com/ai-markdown/ai-markdown/releases)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](./packages/react#readme)
[![Vue ^3.5.13](https://img.shields.io/badge/Vue-%5E3.5.13-42b883?logo=vuedotjs&logoColor=white)](./packages/vue#readme)
[![Mantine 9](https://img.shields.io/badge/Mantine-9-339af0?logo=mantine&logoColor=white)](./packages/react-mantine#readme)

## Quick Start

[React](#react) · [Vue](#vue) · [React + Mantine](#mantine) · [Node.js and workers](https://ai-markdown.github.io/docs/guides/engine-and-core/)

Start in an existing app. Builds and server rendering require Node.js 22.12 or later. Install `katex` even for plain text. Only formulas need its stylesheet.

<a name="installation"></a>
<a name="react-any-ui-library"></a>
<a name="peer-dependencies"></a>
<a name="react-version--framework-compatibility"></a>
<a name="development-vs-production-builds"></a>
<a name="css-imports"></a>

### React

Requires React 19 and React DOM 19.

```bash
pnpm add @ai-markdown/react @ai-markdown/styles katex
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export function Answer({ content, streaming = false }: { content: string; streaming?: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} />;
}
```

Save this as `Answer.tsx`. Try `<Answer content="Hello **world**!" />` or [stream a message](#streaming-updates).

[Quick start](https://ai-markdown.github.io/docs/guides/quick-start/?framework=react) · [Streaming chat](https://ai-markdown.github.io/docs/guides/chat/?framework=react) · [React props](https://ai-markdown.github.io/docs/guides/api/react-props/)

<a name="vue-adapter"></a>
<a name="vue-35"></a>

### Vue

Requires Vue 3.5.13 or a later 3.x release.

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles katex
```

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

defineProps<{ content: string; streaming?: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" />
</template>
```

Save this as `Answer.vue`. Try `<Answer content="Hello **world**!" />` or [stream a message](#streaming-updates).

[Quick start](https://ai-markdown.github.io/docs/guides/quick-start/?framework=vue) · [Streaming chat](https://ai-markdown.github.io/docs/guides/chat/?framework=vue) · [Vue props and composables](https://ai-markdown.github.io/docs/vue/)

<a name="mantine-integration"></a>

### Mantine

Use [`@ai-markdown/react-mantine`](./packages/react-mantine/README.md#quick-start) for Mantine 9 typography, highlighted code and Mermaid diagrams. It accepts the same `content` and `streaming` props as the React component.

Use React 19 and React DOM 19 versions supported by your Mantine release.

```bash
pnpm add @ai-markdown/react-mantine @ai-markdown/react \
  @mantine/core @mantine/hooks @mantine/code-highlight \
  highlight.js katex mermaid@^12.4.1
```

Match `@ai-markdown/react-mantine` to `@ai-markdown/react`. If you already use Mantine, add only the missing Mantine packages at the same version as `@mantine/core`. Follow the [Mantine quick start](https://ai-markdown.github.io/docs/guides/quick-start/?framework=mantine) for providers and CSS import order.

[Streaming chat](https://ai-markdown.github.io/docs/guides/chat/?framework=mantine) · [Code blocks](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine) · [Mantine props](https://ai-markdown.github.io/docs/react/mantine/#props)

### Streaming updates

Use one component per message. Pass **all text received so far** as `content`. Append each new piece, or replace the text if your SDK sends a full snapshot.

| Event                            | `content`          | `streaming` |
| -------------------------------- | ------------------ | ----------- |
| First piece                      | `Hello **wo`       | `true`      |
| Next piece                       | `Hello **world**!` | `true`      |
| Request finishes, stops or fails | `Hello **world**!` | `false`     |

Your app handles requests and cancellation. The [chat guide](https://ai-markdown.github.io/docs/guides/chat/) includes a mock server, stop and retry controls, and a [Vercel AI SDK example](https://ai-markdown.github.io/docs/guides/chat/#vercel-ai-sdk).

<a name="features"></a>

## Why ai-markdown?

| When a message is still arriving  | What you can do                                                                                                                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A formula ends at `$\frac{a+b`    | Set `streaming` to [preview the numerator](https://ai-markdown.github.io/docs/guides/incomplete-markdown/#formulas).                                                                                            |
| A link or bold text is unfinished | Use [`createRemendPreprocessor()`](https://ai-markdown.github.io/docs/guides/incomplete-markdown/) while streaming to close it for display without changing the source.                                         |
| Updates arrive in bursts          | Use [`AIMarkdownSmoothStream`](https://ai-markdown.github.io/docs/guides/smooth-streaming/) to even out the pace. Add a [cursor](https://ai-markdown.github.io/docs/guides/streaming-cursor/) to show activity. |
| A tool card splits the answer     | Give both sections the same `documentId` under [`AIMarkdownDocuments`](https://ai-markdown.github.io/docs/guides/documents-and-references/) to share links and footnotes.                                       |
| A diagram is incomplete           | The [code block component](https://ai-markdown.github.io/docs/guides/diagrams/) keeps the last valid diagram visible.                                                                                           |

By default, React and Vue reuse finished blocks. In a [benchmark with 20,000 characters and 334 updates](https://ai-markdown.github.io/docs/guides/verification/#block-reuse), the updates took a total of 0.76 s in React and 0.79 s in Vue. Disabling `blockMemo` also disabled incremental parsing, bringing the totals to 3.58 s and 3.64 s respectively.

<a name="stream-from-an-llm"></a>
<a name="render-chunked-chat-messages-with-cross-chunk-references"></a>
<a name="mermaid-diagrams-via-mantine-package"></a>
<a name="cjk-text-with-auto-pangu-spacing"></a>
<a name="allow-a-custom-url-scheme-eg-myapp"></a>
<a name="replace-specific-html-element-renderers"></a>
<a name="pass-metadata-to-nested-custom-components"></a>
<a name="adapt-rendering-based-on-streaming-state"></a>
<a name="strip-frontmatter-or-any-other-transform-before-rendering"></a>
<a name="engine-plugins"></a>
<a name="typography--theming"></a>
<a name="security-two-gate-url-sanitization"></a>
<a name="cross-chunk-coordination-reference"></a>

## Recipes

| Task                               | Guides                                                                                                                                                                                                                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connect a stream                   | [Deltas and snapshots](https://ai-markdown.github.io/docs/guides/streaming-input/) · [Read SSE events](https://ai-markdown.github.io/docs/guides/reading-sse/)                                                                                                                      |
| Configure Markdown                 | [GFM, math and built-in plugins](https://ai-markdown.github.io/docs/guides/markdown-features/) · [Preprocess text](https://ai-markdown.github.io/docs/guides/content-preprocessors/)                                                                                                |
| Add interactive components         | [Code blocks](https://ai-markdown.github.io/docs/guides/code-blocks/) · [Diagrams](https://ai-markdown.github.io/docs/guides/diagrams/) · [Tables and CSV](https://ai-markdown.github.io/docs/guides/tables/) · [Image previews](https://ai-markdown.github.io/docs/guides/images/) |
| Replace an element                 | [React components](https://ai-markdown.github.io/docs/guides/custom-components/?framework=react) · [Vue slots](https://ai-markdown.github.io/docs/guides/custom-components/?framework=vue) · [Message metadata](https://ai-markdown.github.io/docs/guides/metadata-context/)        |
| Style the message                  | [Typography](https://ai-markdown.github.io/docs/guides/custom-typography/) · [CSS variables](https://ai-markdown.github.io/docs/guides/design-tokens/) · [CJK text](https://ai-markdown.github.io/docs/guides/cjk-typography/)                                                      |
| Control links, images and raw HTML | [URL schemes and HTML safety](https://ai-markdown.github.io/docs/guides/url-sanitization/)                                                                                                                                                                                          |
| Render on the server               | [React SSR](https://ai-markdown.github.io/docs/guides/react-ssr/) · [Vue SSR](https://ai-markdown.github.io/docs/guides/vue-ssr/)                                                                                                                                                   |

React and Vue support a fixed set of remark and rehype plugins. See [limits](https://ai-markdown.github.io/docs/#limits) and [troubleshooting](https://ai-markdown.github.io/docs/guides/troubleshooting/).

<a name="advanced-customization--extension"></a>
<a name="aimarkdown-props"></a>
<a name="behavior-props"></a>
<a name="define-factories-optional"></a>
<a name="hooks"></a>
<a name="typescript"></a>

### API reference

- **React** · [Props](https://ai-markdown.github.io/docs/guides/api/react-props/) · [Hooks](https://ai-markdown.github.io/docs/guides/api/react-hooks/) · [Mantine](https://ai-markdown.github.io/docs/react/mantine/#props)
- **Vue** · [Props](https://ai-markdown.github.io/docs/vue/#component-props) · [Composables](https://ai-markdown.github.io/docs/vue/#composable-reference)
- **Shared guides** · [Configuration](https://ai-markdown.github.io/docs/guides/configuration/) · [TypeScript](https://ai-markdown.github.io/docs/guides/typescript-generics/) · [Docs for coding agents](https://ai-markdown.github.io/docs/guides/coding-agents/)

<a name="exported-api-at-a-glance"></a>
<a name="ai-markdownreact"></a>
<a name="ai-markdownreact-mantine"></a>

## Packages

`@ai-markdown/react` and `@ai-markdown/vue` install Core and Engine automatically. For the default CSS, use `@ai-markdown/styles` at the same version as the adapter. See [versions and peer dependencies](https://ai-markdown.github.io/docs/guides/getting-started/).

| Package                                                                    | Use it for                            | Version                                                                                                                                                                                                                                      | Downloads                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@ai-markdown/react`](./packages/react)                                   | React components and hooks            | [![@ai-markdown/react stable](https://img.shields.io/npm/v/@ai-markdown/react?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react?activeTab=versions)                                                                    | [![@ai-markdown/react monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react)                                                    |
| [`@ai-markdown/vue`](./packages/vue)                                       | Vue components, slots and composables | [![@ai-markdown/vue stable](https://img.shields.io/npm/v/@ai-markdown/vue?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue?activeTab=versions)                                                                          | [![@ai-markdown/vue monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/vue?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue)                                                          |
| [`@ai-markdown/react-mantine`](./packages/react-mantine)                   | Mantine typography, code and diagrams | [![@ai-markdown/react-mantine stable](https://img.shields.io/npm/v/@ai-markdown/react-mantine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine?activeTab=versions)                                            | [![@ai-markdown/react-mantine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react-mantine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine)                            |
| [`@ai-markdown/styles`](./packages/styles)                                 | Typography and component CSS          | [![@ai-markdown/styles stable](https://img.shields.io/npm/v/@ai-markdown/styles?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles?activeTab=versions)                                                                 | [![@ai-markdown/styles monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/styles?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles)                                                 |
| [`@ai-markdown/core`](./packages/core)                                     | Parsing sessions and block plans      | [![@ai-markdown/core stable](https://img.shields.io/npm/v/@ai-markdown/core?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/core?activeTab=versions)                                                                       | [![@ai-markdown/core monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/core?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/core)                                                       |
| [`@ai-markdown/engine`](./packages/engine)                                 | Markdown parsing and syntax trees     | [![@ai-markdown/engine stable](https://img.shields.io/npm/v/@ai-markdown/engine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine?activeTab=versions)                                                                 | [![@ai-markdown/engine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/engine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine)                                                 |
| [`@ai-markdown/rehype-katex`](./packages/rehype-katex)                     | Math in a rehype pipeline             | [![@ai-markdown/rehype-katex latest](https://img.shields.io/npm/v/@ai-markdown/rehype-katex/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex?activeTab=versions)                               | [![@ai-markdown/rehype-katex monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/rehype-katex?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex)                               |
| [`@ai-markdown/remark-mark-highlight`](./packages/remark-mark-highlight)   | `==mark==` syntax for remark          | [![@ai-markdown/remark-mark-highlight latest](https://img.shields.io/npm/v/@ai-markdown/remark-mark-highlight/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight?activeTab=versions)    | [![@ai-markdown/remark-mark-highlight monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/remark-mark-highlight?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight)    |
| [`@ai-markdown/code-language-detector`](./packages/code-language-detector) | Language detection for code blocks    | [![@ai-markdown/code-language-detector latest](https://img.shields.io/npm/v/@ai-markdown/code-language-detector/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector?activeTab=versions) | [![@ai-markdown/code-language-detector monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/code-language-detector?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector) |

The two unified plugins and the language detector work independently and have their own versions.

Moving from `@ai-react-markdown` or an older Vue adapter? Read the [migration guide](https://ai-markdown.github.io/docs/guides/framework-transition/).

<a name="architecture"></a>
<a name="development"></a>
<a name="development-and-verification-workflow"></a>

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for local setup, tests and release checks. The [architecture guide](https://ai-markdown.github.io/docs/guides/architecture/) explains how the adapters, core and engine work together. To add an integration, start with [building an adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/).

## License

[MIT](./LICENSE) © [@AIEPhoenix](https://github.com/AIEPhoenix)
