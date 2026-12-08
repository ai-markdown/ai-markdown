# Vue streaming

Use reactive application state for the complete Markdown source and producer status. Complete the [Vue setup](getting-started.md#vue-35) first. For transport terminology and cancellation semantics, see [Streaming input](streaming-input.md). Pass the complete `content` for plain updates; use `AIMarkdownSmoothStream` when you want paced output.

## Render incoming text

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const content = ref('');
const streaming = ref(false);

function start() {
  content.value = '';
  streaming.value = true;
}

function append(decodedText: string) {
  if (streaming.value) content.value += decodedText;
}

function finish() {
  streaming.value = false;
}

// Connect these functions to your transport's start, decoded-text and finish events.
// Abort that transport as well when cancelling; finish() only updates renderer state.
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
</template>
```

`streaming` shows the cursor and reaches components through `useAIMarkdownState()` and the `streaming` prop. The library does not set `aria-busy`; mark your own message container. It does not enable incremental parsing; `incrementalParse` already defaults to `true` on the client. Import KaTeX's stylesheet as described in setup when rendering math.

## Smooth the visible output

Replace `AIMarkdown` with `AIMarkdownSmoothStream` to pace future appends:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const content = ref('');
const streaming = ref(true);
// Append decoded text to content.value; set streaming.value = false when finished.
</script>

<template>
  <AIMarkdownSmoothStream
    :content="content"
    :streaming="streaming"
    :streaming-cursor="AIMarkdownStreamingCursor"
    pacing="balanced"
  />
</template>
```

Pacing accepts `smooth`, `balanced` (the component default), or `responsive`. Initial content is shown completely, including SSR and remounts. Future appends animate while streaming; replacements snap. When the source finishes, displayed streaming state remains active until the visible output drains.

The component exposes `flush()` through its template ref. While the producer is live, flush still respects the engine's grapheme hold-back. It is not a signal that the producer has finished.

## Build a custom wrapper with a live getter

Call composables during setup. Pass a getter that reads the current reactive values, not a snapshot object:

```vue
<script setup lang="ts">
import { ref } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const source = ref('');
const producing = ref(true);
const { content, streaming, flush } = useSmoothStream(() => ({
  content: source.value,
  streaming: producing.value,
  pacing: 'responsive',
}));
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
  <button type="button" @click="flush">Reveal available text</button>
</template>
```

Returned `content` and `streaming` are read-only computed refs. Templates unwrap the top-level refs above; render functions must read `.value`. The composable releases its watcher and controller on unmount.

For a document-aware wrapper, use `useDocumentSmoothStream` with a live getter that also supplies `documentId` and optionally `coordinate`. Set `coordinate: false` when the wrapper should not queue. It adds a computed `pending` ref. See [Vue documents](vue-documents.md) for queue ownership and waiting behavior.

## Finish, replace and unmount

`flush()` reveals the content that can be released now. On a live stream it may still hold back the last unconfirmed grapheme, and it does not abort the transport. Initial content and SSR output are not replayed from an empty string. Replacing the source snaps to the new content. Unmounting releases the controller, watchers and coordination membership. A change of document identity or coordination eligibility releases the previous subscription.

Call the composables during component setup. They create their controllers and watchers after mount. The component emits no completion event. To observe when the visible output has finished, use a custom wrapper and watch the returned state. See the [Vue reference](../reference/vue.md).

## Customize the cursor

The cursor is opt-in in both React and Vue. In Vue, pass `:streaming-cursor="AIMarkdownStreamingCursor"` to show the default indicator while streaming. Without `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`, the dot and stalled ring are visible and static. Import either stylesheet to animate them. The default animation respects reduced motion. Code, math, images and unsupported tails hide the measured cursor instead of anchoring it to an earlier paragraph; an unfinished image hides it like a finished one. A component of yours can [declare whether the cursor may enter it](../reference/vue.md#cursor-behavior).

For a custom look, bind your indicator with the shell’s `indicator` prop and pass the bound shell to `streamingCursor`. See [Custom indicators](streaming-cursor.md#custom-indicators).

The `waiting` slot belongs to document turn-taking: it appears only inside `AIMarkdownDocuments` when an earlier smooth participant has not finished. A standalone smooth component does not wait for another message.

Explore [Vue examples](storybook:vue/) and the [complete Vue reference](../reference/vue.md#smooth-streaming-and-turn-taking) for the component and composable contracts.
