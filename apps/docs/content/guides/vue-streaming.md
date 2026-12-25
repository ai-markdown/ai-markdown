# Vue chat over SSE and smooth streaming

Start with the [Vue quick start](vue-quick-start.md). Keep the complete Markdown and the request status in separate refs. Pass the full text to `content` on every update.

- For an SSE endpoint, jump to [ChatMessage.vue](#stream-a-chat-response-over-sse) for cancellation, retries and errors.
- If your SDK already returns text, [check for deltas or snapshots](streaming-input.md#tell-deltas-from-snapshots), then follow the next section.
- If the text appears too quickly, [pace the output](#smooth-the-visible-output) without changing the request.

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

## Stream a chat response over SSE

Start with the [Vue quick start](vue-quick-start.md), then place three files together:

1. Copy [`chat-protocol.ts`](reading-sse.md#chat-protocol). It checks the response and each event.
2. Copy [`read-sse.ts`](reading-sse.md#read-sse-data). It reads complete events from the response bytes.
3. Save the component below as `ChatMessage.vue`.

The component sends `{ "prompt": "…" }` to `POST /api/chat` and expects `delta` events followed by `done` or `error`. See the [full request and response](reading-sse.md#request-and-events). If you have no endpoint yet, use the [mock server and Vite proxy](reading-sse.md#try-the-component-without-a-model).

Pass a new `id` for each answer, including when you retry the same prompt. This component waits for mount before sending a request. Changing either prop cancels the previous request. The Stop button keeps the text already received.

```vue
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import AIMarkdown, { AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';
import 'katex/dist/katex.min.css';
import { parseChatEvent, requireEventStream } from './chat-protocol';
import { readSseData } from './read-sse';

const props = defineProps<{ id: string; prompt: string }>();
const content = ref('');
const pending = ref(false);
const error = ref('');
let current: AbortController | undefined;

function stop() {
  current?.abort();
  pending.value = false;
}

onMounted(() => {
  watch(
    [() => props.id, () => props.prompt],
    async ([, prompt], _, onCleanup) => {
      const controller = new AbortController();
      current = controller;
      const { signal } = controller;
      onCleanup(() => controller.abort());
      content.value = '';
      error.value = '';
      pending.value = true;

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
          body: JSON.stringify({ prompt }),
          signal,
        });
        for await (const data of readSseData(requireEventStream(response))) {
          if (signal.aborted) return;
          const event = parseChatEvent(data);
          if (event.type === 'done') return;
          if (event.type === 'error') throw new Error(event.message);
          content.value += event.text;
        }
        throw new Error('Stream ended before the done event');
      } catch (cause) {
        if (!signal.aborted) error.value = cause instanceof Error ? cause.message : 'Chat request failed';
      } finally {
        if (current === controller) {
          current = undefined;
          pending.value = false;
        }
      }
    },
    { immediate: true }
  );
});
</script>

<template>
  <article :aria-busy="pending">
    <AIMarkdown :content="content" :streaming="pending" :streaming-cursor="AIMarkdownStreamingCursor" />
  </article>
  <button v-if="pending" type="button" @click="stop">Stop</button>
  <p v-if="error" role="alert">{{ error }}</p>
</template>
```

The watcher also aborts on unmount. Checking the signal prevents late text from reaching a new answer. The identity check in `finally` keeps a previous request from clearing the new answer’s loading state. A failed request, a response that isn’t SSE, or a connection that closes without `done` reports an error and keeps any text already received.

Render it with a new `id` for each request:

```vue
<ChatMessage :id="requestId" :prompt="prompt" />
```

Use the [component checks](reading-sse.md#check-the-component) to try Stop, a changed prompt and an incomplete answer. To pace this answer, replace `AIMarkdown` in the component with the smooth version below and leave the request code unchanged.

To download a table in the answer as CSV, [register the Vue table component](rich-components.md#table-in-vue). For server rendering, [check hydration and request timing](vue-ssr.md).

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
    smooth-pacing="balanced"
  />
</template>
```

Pacing accepts `smooth`, `balanced` (the component default), or `responsive`. Initial content is shown completely, including SSR and remounts. Future appends animate while streaming; replacements snap. When the source finishes, displayed streaming state remains active until the visible output drains.

The component emits [`smoothDrained`](../reference/vue.md#smoothdrained) (`@smooth-drained` in a template) once when a reveal backlog drains. Both smooth composables accept the `onDrained` callback.

## Build a custom wrapper with a live getter

Call composables during setup. A plain object supplies fixed inputs. To follow updates, pass a reactive object, a ref or a getter. This wrapper reads the latest values from the refs on each run.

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

To share turns, mount the chunks inside an `AIMarkdownDocuments` wrapper with `smoothTurnTaking` enabled (the default). Return the same nonempty `documentId` from each chunk’s `useDocumentSmoothStream` getter. Omit it to pace independently. While queued, the composable returns empty `content` and `streaming` is false. See [Vue documents](vue-documents.md).

## Finish, replace and unmount

`flush()` reveals the content that can be released now. On a live stream it may still hold back the last unconfirmed grapheme, and it does not abort the transport. Initial content and SSR output are not replayed from an empty string. Replacing the source snaps to the new content. Unmounting releases the controller, watchers and coordination membership. A change of document identity or coordination eligibility releases the previous subscription.

See the [Vue reference](../reference/vue.md#composable-reference) for composable inputs and return values.

## Customize the cursor

The cursor is opt-in in both React and Vue. In Vue, pass `:streaming-cursor="AIMarkdownStreamingCursor"` to show the default indicator while streaming. Without `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css`, the dot and stalled ring are visible and static. Import either stylesheet to animate them. The default animation respects reduced motion. Code, math, images and unsupported tails hide the measured cursor instead of anchoring it to an earlier paragraph; an unfinished image hides it like a finished one. A component of yours can [declare whether the cursor may enter it](../reference/vue.md#cursor-behavior).

For a custom look, bind your indicator with the shell’s `indicator` prop and pass the bound shell to `streamingCursor`. See [Custom indicators](streaming-cursor.md#custom-indicators).

A queued chunk renders empty and keeps its place in the document until its turn. Set `smoothWaiting` to reserve its turn before input arrives, then clear it when input begins or an empty result completes.

Explore [Vue examples](storybook:vue/) and the [complete Vue reference](../reference/vue.md#smooth-streaming-and-turn-taking) for the component and composable contracts.
