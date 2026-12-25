# @ai-markdown/vue

[Documentation](https://ai-markdown.github.io/docs/vue/) · [Examples](https://ai-markdown.github.io/examples/) · [Website](https://ai-markdown.github.io/)

[![@ai-markdown/vue stable](https://img.shields.io/npm/v/@ai-markdown/vue?label=npm&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue?activeTab=versions)
[![@ai-markdown/vue monthly downloads](https://img.shields.io/npm/dm/@ai-markdown/vue?label=downloads%2Fmonth&color=blue)](https://www.npmjs.com/package/@ai-markdown/vue)
[![TypeScript declarations included](https://img.shields.io/badge/TypeScript-included-3178c6?logo=typescript&logoColor=white)](https://github.com/ai-markdown/ai-markdown/tree/main/packages/vue)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](https://github.com/ai-markdown/ai-markdown/blob/main/LICENSE)

[![Vue ^3.5](https://img.shields.io/badge/Vue-%5E3.5-42b883?logo=vuedotjs&logoColor=white)](#requirements-and-dependencies)

Render Markdown as Vue VNodes, including streaming responses, shared references, scoped slots and smooth reveal. The adapter shares parsing with React while following Vue's component and lifecycle APIs.

## Requirements and dependencies

- Vue `^3.5.13`, including `useId()` for server/hydration identity.
- Node `>=22.12.0` for server/build consumers.
- ESM and CJS with TypeScript declarations. Core and engine are exact-version dependencies; applications do not install them separately.
- KaTeX is a required peer. Install it in your application and import its CSS when displaying math.
- See the [full environment and browser requirements](https://ai-markdown.github.io/docs/vue/#requirements-and-dependencies) for browser APIs and verification scope.

## Installation

```bash
pnpm add @ai-markdown/vue @ai-markdown/styles vue@^3.5.13 katex
```

## Minimal component

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';

const content = ref('# Answer\n\n**Markdown**, $x^2$ and 中文.');
</script>

<template>
  <AIMarkdown :content="content" />
</template>
```

Pass the complete accumulated string as `content`. Your application owns transport framing, cancellation and retries. React and Vue share the default typography and design tokens. KaTeX CSS is separate.

The cursor is opt-in in both React and Vue. In Vue, pass `:streaming-cursor="AIMarkdownStreamingCursor"` to show the default indicator while streaming. The default cursor blinks as a dot. After five seconds without content mutations it becomes a spinning ring, then returns to a dot when content changes. Without `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`, the dot and stalled ring are visible and static. Import either stylesheet to animate them. To customize it, bind your component to the shell’s `indicator` prop and pass that shell to `streamingCursor`.

Use `fontSize`, `variant` and `colorScheme` to theme a renderer. The default typography and each rich component set `data-aimd-variant`, `data-aimd-color-scheme` and inline `--aimd-font-size-root` from the instance theme. Create `const theme = defineTheme({ Typography: ArticleShell, ExtraStyles: QuoteScope })` and pass `<AIMarkdown v-bind="theme" :content="source" />`. Each wrapper renders its default slot. See the [Vue migration guide](https://ai-markdown.github.io/docs/guides/framework-transition/#vue-adapter-migration) for updated imports, types and composables.

Vue uses `customComponents` and named element slots for customization. Use `defineTheme`, `definePipeline` and `defineBehaviors` to share props. Import plugins from `@ai-markdown/vue/plugins`. Wrap the renderer in `AIMarkdownStateProvider` or `AIMarkdownBehaviorsProvider` to supply application groups. In a descendant’s setup, `useAIMarkdown()` exposes the document, metadata, state, theme and behaviors. Nuxt-specific packaging requires separate verification.

Vue supports `<KeepAlive>` and `<Suspense>`. A cached chunk leaves the document, giving up its footnote numbers, the shared footer and its smooth-stream turn. On activation it returns to its page position. A chunk already admitted to the stream resumes from its retained progress. A queued chunk still waits for admission. An async chunk under `<Suspense>` joins in page order when its branch resolves.

A standalone `AIMarkdown` preserves unreferenced footnote definitions by default. Under `AIMarkdownDocuments`, the wrapper’s `preserveOrphanReferences` setting applies to every chunk and also defaults to `true`.

## Documentation

- [Component and composable reference](https://ai-markdown.github.io/docs/vue/).
- [Streaming](https://ai-markdown.github.io/docs/guides/chat/?framework=vue): reactive input, smooth reveal and live getters.
- [Documents and references](https://ai-markdown.github.io/docs/guides/documents-and-references/): sections, ordering and isolation.
- [Custom rendering and styling](https://ai-markdown.github.io/docs/guides/custom-components/?framework=vue).
- [SSR and lifecycle](https://ai-markdown.github.io/docs/guides/vue-ssr/): hydration and mounted contributions.

The independent site owns the detailed API and guides. This README provides the package's minimal installation and usage path.

## Optional diagram engines

Mermaid remains the default; Pele and Ondine are optional adapters. Set `mermaidEngine`
to a loader or `false` to disable diagrams. Normal entries default to Mermaid fallback
only for an identified unsupported type; `mermaidFallback: false` disables it.
Engine-specific options belong to `createPeleLoader` / `createOndineLoader`.

Use `components/code/independent` to supply an engine without importing Mermaid.
`mermaidTheme` and `mermaidLook` set the theme and look of Mermaid diagrams.
React/Vue expose `useDiagram` and `DiagramViewport` at `components/diagram`.
Mantine's `independent` entry exports `createMantineAIMarkdown` for the same dependency isolation.
See the [complete guide](https://github.com/ai-markdown/ai-markdown/blob/main/apps/docs/content/guides/rich-components.md#mermaid-pele-and-ondine)
for setup, themes, lifetime contracts and support boundaries.

## License

MIT
