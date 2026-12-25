# Vue chat

Show a chat answer in Vue while it is being generated. The reader can stop it, try again, and sees an error when the connection fails.

Start from a page that already renders Markdown with the [Vue quick start](quick-start.md?framework=vue). If your SDK gives you text instead of an HTTP stream, go to [text from an SDK](#render-incoming-text).

<span id="stream-a-chat-response-over-sse"></span>

## Build the chat message

Place three files together:

1. [`chat-protocol.ts`](reading-sse.md#chat-protocol) checks the response and each event.
2. [`read-sse.ts`](reading-sse.md#read-sse-data) reads complete events from the network.
3. `ChatMessage.vue`, shown here, sends the request and displays the answer.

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

Use it with a new `id` for every answer:

```vue
<ChatMessage :id="requestId" :prompt="prompt" />
```

The component sends `{ "prompt": "…" }` to `POST /api/chat`. It expects `delta` events with text, then `done` or `error`. The [request and response format](reading-sse.md#request-and-events) has a complete example. No endpoint yet? Try it with the [mock server](reading-sse.md#try-the-component-without-a-model).

## Stop, retry and errors

| What happens                              | What the reader sees                       | What the component does                          |
| ----------------------------------------- | ------------------------------------------ | ------------------------------------------------ |
| The reader presses Stop                   | The received text stays, the cursor leaves | Aborts the request and sets `pending` to `false` |
| You pass a new `id`, even with one prompt | An empty answer that fills again           | Aborts the old request and starts a new one      |
| The server sends `error`                  | The received text and the error message    | Ends the answer                                  |
| The connection closes before `done`       | The received text and an error message     | Treats the answer as incomplete                  |
| The component is removed                  | Nothing                                    | Aborts the request                               |

To retry, change `id` and keep the same `prompt`.

Late text cannot reach a newer answer, because each request checks its own abort signal. `streaming` follows `pending`, so it turns `false` after Stop, an error or a broken connection. The library does not set `aria-busy`; the example sets it on the message.

Go through the [component checks](reading-sse.md#check-the-component) with your own endpoint, in particular Stop and a connection that breaks halfway.

<span id="render-incoming-text"></span>

## Text from an SDK

If your SDK already decodes the stream, keep the full text in one ref and the request status in another:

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

This assumes that each callback delivers new text only. Some SDKs deliver the whole answer every time; [tell them apart](streaming-input.md#tell-deltas-from-snapshots) before you append.

<span id="smooth-the-visible-output"></span>
<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="finish-replace-and-unmount"></span>
<span id="customize-the-cursor"></span>

## Improve the answer

| You want to                                 | Change                                                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Reveal text at a steady pace                | Replace `AIMarkdown` with `AIMarkdownSmoothStream`. See [smooth output in Vue](smooth-streaming.md#in-vue) |
| Change the cursor                           | Pass your own [indicator](streaming-cursor.md#custom-indicators)                                           |
| Highlight code and copy it                  | Register a [code block](code-blocks.md)                                                                    |
| Download a table as CSV                     | Register the [Vue table](rich-components.md#table-in-vue)                                                  |
| Share footnotes between parts of one answer | Wrap the parts in [`AIMarkdownDocuments`](documents-and-references.md)                                     |
| Render the page on the server               | Check [hydration and request timing](vue-ssr.md)                                                           |

The request code stays the same in all of these.
