# ai-markdown

[Documentation](https://ai-markdown.github.io/docs/) · [中文文档](https://ai-markdown.github.io/zh-cn/docs/) · [Interactive examples](https://ai-markdown.github.io/examples/) · [Release notes](https://ai-markdown.github.io/docs/guides/release-highlights/)

A Markdown component for **React and Vue** that displays a message while an AI model is still writing it. It previews unfinished formulas and reuses finished blocks. When a tool card splits a message, the sections can share footnotes and links.

[![CI on main](https://img.shields.io/github/actions/workflow/status/ai-markdown/ai-markdown/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/ai-markdown/ai-markdown/actions/workflows/ci.yml)
[![Latest stable GitHub release](https://img.shields.io/github/v/release/ai-markdown/ai-markdown?sort=semver&label=release)](https://github.com/ai-markdown/ai-markdown/releases)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

[![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](./packages/react#readme)
[![Vue ^3.5.13](https://img.shields.io/badge/Vue-%5E3.5.13-42b883?logo=vuedotjs&logoColor=white)](./packages/vue#readme)
[![Mantine 9](https://img.shields.io/badge/Mantine-9-339af0?logo=mantine&logoColor=white)](./packages/react-mantine#readme)

## Quick Start

For Node.js scripts and workers, see [Engine and Core without a framework](https://ai-markdown.github.io/docs/guides/engine-and-core/).

These examples assume an existing application. Server rendering and build tools require Node.js 22.12 or newer. See the [package overview](https://ai-markdown.github.io/docs/guides/getting-started/) for versions and peer dependencies.

Pass all text received so far as `text`. Set `done` to `true` when the stream finishes, stops or fails.

<a name="installation"></a>
<a name="react-any-ui-library"></a>
<a name="peer-dependencies"></a>
<a name="react-version--framework-compatibility"></a>
<a name="development-vs-production-builds"></a>
<a name="css-imports"></a>

### React

```bash
pnpm add @ai-markdown/react @ai-markdown/styles react@^19 react-dom@^19 katex
```

```tsx
import AIMarkdown from '@ai-markdown/react';
import 'katex/dist/katex.min.css';
import '@ai-markdown/styles/markdown.css';

export function Answer({ text, done }: { text: string; done: boolean }) {
  return <AIMarkdown content={text} streaming={!done} />;
}
```

[First render](https://ai-markdown.github.io/docs/guides/quick-start/?framework=react) · [Streaming chat](https://ai-markdown.github.io/docs/guides/chat/?framework=react) · [React props](https://ai-markdown.github.io/docs/guides/api/react-props/)

<a name="vue-adapter"></a>
<a name="vue-35"></a>

### Vue

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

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

[First render](https://ai-markdown.github.io/docs/guides/quick-start/?framework=vue) · [Streaming in Vue](https://ai-markdown.github.io/docs/guides/chat/?framework=vue) · [Vue props and composables](https://ai-markdown.github.io/docs/vue/)

<a name="mantine-integration"></a>

### Mantine

For React applications using Mantine 9, follow the [Mantine quick start](https://ai-markdown.github.io/docs/guides/quick-start/?framework=mantine). It includes the theme and highlighting providers, style imports and a complete component. Install matching versions of the React adapter and Mantine integration.

[Code blocks and diagrams](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine) · [Mantine API](https://ai-markdown.github.io/docs/react/mantine/#props-api-reference)

<a name="features"></a>

## Why ai-markdown?

- **Long messages stay fast.** Finished blocks are kept, and mainly the new end is parsed. For a 20,000-character message in 334 updates, this took 0.76 s in total in React and 0.79 s in Vue, against 3.6 s with block reuse off. See the [measurement](https://ai-markdown.github.io/docs/guides/verification/#block-reuse).
- **Unfinished text is readable.** Formulas are typeset while they arrive. Bold text and links can be closed for display with an optional preprocessor.
- **One message can have several parts.** Text before and after a tool card shares links and footnotes with `AIMarkdownDocuments`.
- **Text appears at an even pace.** Smooth output and the streaming cursor are optional.
- **Rich content.** GFM, KaTeX, footnotes and mixed CJK text. Code highlighting, Mermaid, image previews and table export are [optional components](https://ai-markdown.github.io/docs/guides/optional-components/).
- **React and Vue.** Both use the same engine, with the same syntax and options.

Other remark and rehype plugins cannot be added. The [introduction](https://ai-markdown.github.io/docs/) lists the requirements and limits.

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

| I want to…                                        | Start here                                                                                                                                                                          |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Handle incoming text, completion and cancellation | [Streaming input](https://ai-markdown.github.io/docs/guides/streaming-input/)                                                                                                       |
| Smooth bursty updates                             | [React](https://ai-markdown.github.io/docs/guides/smooth-streaming/?framework=react#usage) · [Vue](https://ai-markdown.github.io/docs/guides/smooth-streaming/?framework=vue#usage) |
| Display the cursor                                | [Streaming cursor](https://ai-markdown.github.io/docs/guides/streaming-cursor/)                                                                                                     |
| Share footnotes or localize accessible names      | [Documents and references](https://ai-markdown.github.io/docs/guides/documents-and-references/)                                                                                     |
| Replace Markdown elements                         | [React](https://ai-markdown.github.io/docs/guides/custom-components/?framework=react) · [Vue](https://ai-markdown.github.io/docs/guides/custom-components/?framework=vue)           |
| Render highlighted code and diagrams              | [Optional components](https://ai-markdown.github.io/docs/guides/optional-components/) · [Mantine](https://ai-markdown.github.io/docs/guides/code-blocks/?framework=mantine)         |
| Read message metadata in a child                  | [React context](https://ai-markdown.github.io/docs/guides/metadata-context/) · [Vue slots](https://ai-markdown.github.io/docs/vue/#custom-vue-components-and-slots)                 |
| Enable plugins or strip frontmatter               | [Markdown features](https://ai-markdown.github.io/docs/guides/markdown-features/) · [Preprocessors](https://ai-markdown.github.io/docs/guides/content-preprocessors/)               |
| Customize typography                              | [CSS variables](https://ai-markdown.github.io/docs/guides/design-tokens/) · [Mixed-language text](https://ai-markdown.github.io/docs/guides/cjk-typography/)                        |
| Configure URL schemes and HTML handling           | [Links and HTML safety](https://ai-markdown.github.io/docs/guides/url-sanitization/)                                                                                                |
| Coordinate several renderers                      | [Split answers and shared references](https://ai-markdown.github.io/docs/guides/documents-and-references/)                                                                          |
| Render on the server                              | [React SSR](https://ai-markdown.github.io/docs/guides/react-ssr/) · [Vue SSR](https://ai-markdown.github.io/docs/guides/vue-ssr/)                                                   |

<a name="advanced-customization--extension"></a>
<a name="aimarkdown-props"></a>
<a name="behavior-props"></a>
<a name="define-factories-optional"></a>
<a name="hooks"></a>
<a name="typescript"></a>

[Configuration](https://ai-markdown.github.io/docs/guides/configuration/) · [React props](https://ai-markdown.github.io/docs/guides/api/react-props/) · [React hooks](https://ai-markdown.github.io/docs/guides/api/react-hooks/) · [TypeScript generics](https://ai-markdown.github.io/docs/guides/typescript-generics/) · [Vue props and composables](https://ai-markdown.github.io/docs/vue/#component-props)

<a name="exported-api-at-a-glance"></a>
<a name="ai-markdownreact"></a>
<a name="ai-markdownreact-mantine"></a>

## Packages

| Package                                                                    | Use it for                                                              | Version                                                                                                                                                                                                                                      | Downloads                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@ai-markdown/react`](./packages/react)                                   | React components, hooks and providers                                   | [![@ai-markdown/react stable](https://img.shields.io/npm/v/@ai-markdown/react?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react?activeTab=versions)                                                                    | [![@ai-markdown/react monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react)                                                    |
| [`@ai-markdown/vue`](./packages/vue)                                       | Vue components, slots and composables                                   | [![@ai-markdown/vue stable](https://img.shields.io/npm/v/@ai-markdown/vue?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue?activeTab=versions)                                                                          | [![@ai-markdown/vue monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/vue?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue)                                                          |
| [`@ai-markdown/react-mantine`](./packages/react-mantine)                   | Mantine typography, highlighted code and diagrams                       | [![@ai-markdown/react-mantine stable](https://img.shields.io/npm/v/@ai-markdown/react-mantine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine?activeTab=versions)                                            | [![@ai-markdown/react-mantine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/react-mantine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/react-mantine)                            |
| [`@ai-markdown/styles`](./packages/styles)                                 | Shared typography, CSS variables and component styles                   | [![@ai-markdown/styles stable](https://img.shields.io/npm/v/@ai-markdown/styles?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles?activeTab=versions)                                                                 | [![@ai-markdown/styles monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/styles?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/styles)                                                 |
| [`@ai-markdown/core`](./packages/core)                                     | Framework-independent sessions, render plans and document coordination  | [![@ai-markdown/core stable](https://img.shields.io/npm/v/@ai-markdown/core?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/core?activeTab=versions)                                                                       | [![@ai-markdown/core monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/core?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/core)                                                       |
| [`@ai-markdown/engine`](./packages/engine)                                 | Markdown parsing, preprocessing, incremental updates and AST transforms | [![@ai-markdown/engine stable](https://img.shields.io/npm/v/@ai-markdown/engine?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine?activeTab=versions)                                                                 | [![@ai-markdown/engine monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/engine?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/engine)                                                 |
| [`@ai-markdown/rehype-katex`](./packages/rehype-katex)                     | Render math with your application's KaTeX in a unified pipeline         | [![@ai-markdown/rehype-katex latest](https://img.shields.io/npm/v/@ai-markdown/rehype-katex/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex?activeTab=versions)                               | [![@ai-markdown/rehype-katex monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/rehype-katex?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/rehype-katex)                               |
| [`@ai-markdown/remark-mark-highlight`](./packages/remark-mark-highlight)   | Add `==mark==` syntax to a remark pipeline                              | [![@ai-markdown/remark-mark-highlight latest](https://img.shields.io/npm/v/@ai-markdown/remark-mark-highlight/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight?activeTab=versions)    | [![@ai-markdown/remark-mark-highlight monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/remark-mark-highlight?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/remark-mark-highlight)    |
| [`@ai-markdown/code-language-detector`](./packages/code-language-detector) | Detect programming languages as code streams in                         | [![@ai-markdown/code-language-detector latest](https://img.shields.io/npm/v/@ai-markdown/code-language-detector/latest?label=npm%20latest&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector?activeTab=versions) | [![@ai-markdown/code-language-detector monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/code-language-detector?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/code-language-detector) |

React and Vue install core and engine automatically. Install `@ai-markdown/styles` at the adapter version when using its CSS. The two unified plugins and the language detector have independent versions.

Moving from `@ai-react-markdown` or an older Vue adapter? Read the [migration guide](https://ai-markdown.github.io/docs/guides/framework-transition/).

<a name="architecture"></a>
<a name="development"></a>
<a name="development-and-verification-workflow"></a>

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for local setup, tests and release checks. The [architecture guide](https://ai-markdown.github.io/docs/guides/architecture/) explains how the adapters, core and engine work together. To add an integration, start with [building an adapter](https://ai-markdown.github.io/docs/guides/building-an-adapter/).

## License

[MIT](./LICENSE) © [@AIEPhoenix](https://github.com/AIEPhoenix)
