# Vue server rendering

`AIMarkdown` renders on the server and hydrates in the browser with Vue `^3.5.13`. No option is needed.

- **Real elements** - the server returns rendered VNodes, not `v-html`.
- **Matching IDs** - generated IDs come from `useId()` and agree on both sides.
- **No replay** - existing content appears at once, also with [smooth output](smooth-streaming.md). Only later additions animate.
- **Automatic cleanup** - watchers, controllers and cursor observers are released on unmount.

<span id="what-the-server-renders"></span>

## Server output

Use the same `content`, `documentId`, `fontSize`, `variant` and `colorScheme` on the server and in the first client render. Create the application and its state for each request, as in `createSSRApp` inside the request handler. A `ref` at module level is shared by all visitors.

<span id="own-state-at-the-right-lifetime"></span>

## State and lifecycle

Render the saved text in `setup` and start the request in `onMounted`:

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AIMarkdown from '@ai-markdown/vue';
import { resumeAnswer } from './resume-answer';

const props = defineProps<{ id: string; initialContent: string; complete: boolean }>();
const content = ref(props.initialContent);
const streaming = ref(!props.complete);
const controller = new AbortController();

onMounted(async () => {
  if (props.complete) return;
  try {
    await resumeAnswer(props.id, controller.signal, (fullText) => (content.value = fullText));
  } finally {
    streaming.value = false;
  }
});
onBeforeUnmount(() => controller.abort());
</script>

<template>
  <AIMarkdown :content="content" :document-id="id" :streaming="streaming" />
</template>
```

`resumeAnswer` is a function of your application. It calls the third argument with the full text so far. Set a `:key` on the component if the answer can change.

| Work                                      | Place                                       |
| ----------------------------------------- | ------------------------------------------- |
| Initial content, IDs and theme            | `setup`, with the same values on both sides |
| [Smooth composables](smooth-streaming.md) | `setup`, with a getter                      |
| Requests and browser storage              | `onMounted`                                 |
| Cancelling requests                       | `onBeforeUnmount`                           |

The component never cancels your request. In wrappers around [core](api/core-engine-contracts.md), keep trees and registries in `shallowRef`.

<span id="first-two-frames"></span>
<span id="compare-the-first-two-frames"></span>

## Hydration

With [split rendering](documents-and-references.md), references to another section resolve after mounting:

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';
</script>

<template>
  <AIMarkdownDocuments>
    <AIMarkdown document-id="report" content="A claim[^source] and [site][url]." />
    <AIMarkdown document-id="report" :content="'[^source]: Shared citation\n\n[url]: https://example.com'" />
  </AIMarkdownDocuments>
</template>
```

|              | Server HTML and first client render         | After mounting                            |
| ------------ | ------------------------------------------- | ----------------------------------------- |
| Section 1    | `A claim[^source] and [site][url].` as text | Footnote mark 1 and a link on “site”      |
| Section 2    | Its own footnote list, without a backlink   | The shared footnote list, with a backlink |
| Footnote IDs | Temporary, separate for each section        | Shared by the document                    |

- Vue reports no hydration mismatch.
- Do not save the temporary footnote IDs as permalinks.
- To resolve every reference in the server HTML, pass the complete content to one component.

<span id="hide-and-restore-a-section-with-keepalive"></span>

## KeepAlive

A cached section leaves the document and returns to its place:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownDocuments } from '@ai-markdown/vue';

const showBeta = ref(true);
</script>

<template>
  <button type="button" @click="showBeta = !showBeta">Toggle Beta</button>
  <AIMarkdownDocuments>
    <AIMarkdown document-id="notes" :content="'Alpha[^a].\n\n[^a]: Note A'" />
    <KeepAlive>
      <AIMarkdown v-if="showBeta" document-id="notes" :content="'Beta[^b].\n\n[^b]: Note B'" />
    </KeepAlive>
    <AIMarkdown document-id="notes" :content="'Gamma[^c].\n\n[^c]: Note C'" />
  </AIMarkdownDocuments>
</template>
```

| Moment        | Text                | Footnote list          |
| ------------- | ------------------- | ---------------------- |
| Start         | Alpha¹ Beta² Gamma³ | Note A, Note B, Note C |
| Beta hidden   | Alpha¹ Gamma²       | Note A, Note C         |
| Beta restored | Alpha¹ Beta² Gamma³ | Note A, Note B, Note C |

With `AIMarkdownSmoothStream`:

- **Partly revealed** - hiding stops the reveal and lets the next section start. It continues from the same text on return.
- **Still waiting** - the section keeps waiting for its turn after it returns.
- **Changed after its stream finished** - the new text appears in full, without `smoothDrained`.
- **Cursor** - it stops while hidden and is measured again on return.

Content keeps arriving in your state while a section is hidden. Use `onDeactivated` to stop it.

<span id="load-a-section-behind-suspense"></span>

## Suspense

An async section joins the document when it resolves, and the footnote numbers are updated. With smooth output, text that arrived behind the fallback appears at once.

## Unmount and switch documents

Unmounting a section releases its definitions, footnote numbers and turn. Changing `documentId` does the same for the old document and registers with the new one. Neither cancels a request.

## Supported integration evidence

- Tests cover hydration, shared references, switching documents, smooth output and the cursor in Chromium, Firefox and WebKit.
- The published packages are tested with ESM, CJS, type declarations, CSS and server rendering.
- The tests use Vue's own server renderer. Nuxt and other frameworks are not covered: check the server HTML, hydration and one update in your application.

See the [Vue reference](../reference/vue.md#verification-and-scope).
