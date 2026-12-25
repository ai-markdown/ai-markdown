# Vue documents and references

Use this pattern only when one logical document needs several independently parsed renderers, for example text sections with tool cards between them. Read [Documents and references](documents-and-references.md) first; arbitrary network chunks should remain one accumulated source.

## Share definitions across sections

Put the sections inside one `AIMarkdownDocuments` and give them the same `document-id`. This example lets a source arrive after the text that cites it, and be withdrawn again:

```vue
<script setup lang="ts">
import { computed, ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const sections = ref([{ id: 'claim', content: 'A claim[^source] and [site][url].' }]);
const hasSource = computed(() => sections.value.some((section) => section.id === 'source'));

function addSource(title: string, url: string) {
  sections.value.push({ id: 'source', content: `[^source]: ${title}\n\n[url]: ${url}` });
}
function withdrawSource() {
  sections.value = sections.value.filter((section) => section.id !== 'source');
}
</script>

<template>
  <button type="button" :disabled="hasSource" @click="addSource('Draft report', 'https://example.com/draft')">
    Add draft
  </button>
  <button type="button" :disabled="!hasSource" @click="withdrawSource">Withdraw</button>
  <button type="button" :disabled="hasSource" @click="addSource('Final report', 'https://example.com/final')">
    Add final
  </button>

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

## Add and withdraw a late source

Click the buttons in order. The text of the first section never changes, but its references do:

| Step      | First section                                     | Footnote list |
| --------- | ------------------------------------------------- | ------------- |
| Start     | Shows `[^source]` and `[site][url]` as plain text | None          |
| Add draft | Footnote mark 1. “site” links to `/draft`         | Draft report  |
| Withdraw  | Plain text again                                  | None          |
| Add final | Footnote mark 1. “site” links to `/final`         | Final report  |

A source counts only while its section is mounted. Removing it with `v-if`, scrolling it out of a virtualized list or caching it with `KeepAlive` has the same effect as **Withdraw**. If a citation must survive, keep its definition in a section that stays mounted.

Changing a section’s `document-id` releases its previous registration, and its definitions then belong to the new document.

## Give each section a stable identity

Use a key that belongs to the section, such as its database ID. In the example, the key identifies the section and the index tracks its current position even if the array is reordered.

By default, a chunk takes its place among the connected DOM nodes when it registers. This puts a remounted row back in page order, even in a virtualized list.

Set `documentIndex` on every chunk if the roots cannot be compared, keyed sections move without remounting, the typography node is missing at registration, or `<Teleport>` displays the content elsewhere.

## Vue-specific behavior

Each component parses its own source. Keep `blockMemo` enabled for shared references and footnotes. Unreferenced footnotes are preserved by default. Inside a wrapper, its `preserveOrphanReferences` setting wins over each chunk’s prop.

Nesting `AIMarkdownDocuments` throws in development. In production it logs an error and uses the outer wrapper. Use sibling wrappers for separate scopes or distinct document IDs within one wrapper. Only chunks sharing a nonempty ID inside the same wrapper coordinate.

To read the registered definitions from your own component, such as a source panel, use [`useDocumentRegistry`](../reference/vue.md#usedocumentregistry).

## Coordinate smooth sections

Inside the same provider, use `AIMarkdownSmoothStream` for each paced section and give the participants the same explicit document ID. `smoothCoordination` defaults to `true`. A custom wrapper can join the same turns through [`useDocumentSmoothStream`](../reference/vue.md#usedocumentsmoothstream).

- An empty-at-mount section waits for earlier registered smooth sections to finish producing and draining.
- A section mounted with existing content keeps that content visible.
- Smooth turns follow registration order. Chunks that mount or reactivate in the same update register in page order, with disconnected or missing anchors last. `documentIndex` controls reference ordering only.
- Completion stays sticky within a registration. Use fresh component identities for a new sequence that should queue again.
- `:smooth-coordination="false"` opts out of smooth turn-taking without removing the base renderer's document reference identity.

A queued chunk renders empty and keeps its place in the document until its turn. Use `smoothWaiting` to reserve a turn before input arrives. Set `:smooth-turn-taking="false"` on the wrapper to let all its chunks reveal independently. See [Vue streaming](vue-streaming.md).

If later sections stay empty, check that `streaming` turns `false` on every earlier one. A section that never finishes holds the queue.

## Cache and restore a section

A section cached by `<KeepAlive>` leaves the document. The remaining footnotes are renumbered, and the next smooth section can take its turn. When the section returns, it goes back to its place on the page and a partly revealed one continues where it stopped. Try the [KeepAlive example](vue-ssr.md#keepalive).

## Account for server rendering

SSR and initial hydration render local content and local footnotes without publishing contributions. Cross-section definitions become available after mounted contributions commit. The [first two frames](vue-ssr.md#first-two-frames) show the difference. Render one complete document through one component when server-only output must contain resolved references.

See [Vue SSR and lifecycle](vue-ssr.md) for the supported boundary and [Vue examples](storybook:vue/) for late definitions, definition replacement, document switching and isolation.
