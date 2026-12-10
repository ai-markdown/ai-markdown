# Vue documents and references

Use this pattern only when one logical document needs several independently parsed renderers. Read [Documents and references](documents-and-references.md) first; arbitrary network chunks should remain one accumulated source.

## Share definitions across sections

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const sections = ref([
  { id: 'claim', content: 'A claim[^source] and [site][url].' },
  { id: 'sources', content: '[^source]: Shared citation\n\n[url]: https://example.com' },
]);
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown
      v-for="(section, index) in sections"
      :key="section.id"
      :content="section.content"
      document-id="answer-1"
      :document-index="index"
    />
  </AIMarkdownDocuments>
</template>
```

By default, a chunk takes its place among the connected DOM nodes when it registers. This puts a remounted row back in page order, even in a virtualized list.

Set `documentIndex` on every chunk if the roots cannot be compared, keyed sections move without remounting, the typography node is missing at registration, or `<Teleport>` displays the content elsewhere.

In the example, the key identifies the section and the index tracks its current position even if the array is reordered. Only chunks sharing a nonempty ID inside the same wrapper coordinate.

A reader may appear before its definition. Mounted contributions provide canonical destinations, global footnote numbering and occurrence IDs. Changing `documentId` releases the previous registration. Unmounting releases contributions and subscriptions.

## Vue-specific behavior

Each component parses its own source. Keep `blockMemo` enabled for shared references and footnotes. Unreferenced footnotes are preserved by default. Inside a wrapper, its `preserveOrphanReferences` setting wins over each chunk’s prop.

Nesting `AIMarkdownDocuments` throws in development. In production it logs an error and uses the outer wrapper. Use sibling wrappers for separate scopes or distinct document IDs within one wrapper.

## Coordinate smooth sections

Inside the same provider, use `AIMarkdownSmoothStream` for each paced section and give the participants the same explicit document ID. `smoothCoordination` defaults to `true`. A custom wrapper can join the same turns through `useDocumentSmoothStream`.

- An empty-at-mount section waits for earlier registered smooth sections to finish producing and draining.
- A section mounted with existing content keeps that content visible.
- Smooth turns follow registration order. Chunks that mount or reactivate in the same update register in page order, with disconnected or missing anchors last. `documentIndex` controls reference ordering only.
- Completion stays sticky within a registration. Use fresh component identities for a new sequence that should queue again.
- `:smooth-coordination="false"` opts out of smooth turn-taking without removing the base renderer's document reference identity.

A queued chunk renders empty and keeps its place in the document until its turn. Use `smoothWaiting` to reserve a turn before input arrives. Set `:smooth-turn-taking="false"` on the wrapper to let all its chunks reveal independently. See [Vue streaming](vue-streaming.md).

## Account for server rendering

SSR and initial hydration render local content and local footnotes without publishing contributions. Cross-section definitions become available after mounted contributions commit. Render one complete document through one component when server-only output must contain resolved references.

See [Vue SSR and lifecycle](vue-ssr.md) for the supported boundary and [Vue examples](storybook:vue/) for late definitions, definition replacement, document switching and isolation.
