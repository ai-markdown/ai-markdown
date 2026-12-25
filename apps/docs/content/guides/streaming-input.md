# Streaming input

Pass all text received so far as `content` on every update, and set `streaming` to `true` while more is coming.

- **One component per message** - do not create a component for every network packet. A packet can end inside a word, a code block or a formula.
- **Complete text** - `content` is always the whole message, not only the latest piece.
- **Any source** - Fetch, an SDK or a WebSocket. Requests, decoding, cancellation and retries stay in your application.

<span id="use-one-renderer-per-message"></span>

## Usage

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function Message({ content, streaming }: { content: string; streaming: boolean }) {
  return <AIMarkdown content={content} streaming={streaming} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

defineProps<{ content: string; streaming: boolean }>();
</script>

<template>
  <AIMarkdown :content="content" :streaming="streaming" />
</template>
```

**React + Mantine**

```tsx
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@ai-markdown/react-mantine/styles.css';

export function Message({ content, streaming }: { content: string; streaming: boolean }) {
  return <MantineAIMarkdown content={content} streaming={streaming} />;
}
```

<!-- /framework-tabs -->

- Start with an empty string and append decoded text to it.
- For a complete component with a request, see [Streaming chat](chat.md). To decode a response yourself, see [Read SSE events](reading-sse.md).

<span id="tell-deltas-from-snapshots"></span>

## Deltas and snapshots

SDKs send updates in one of two forms. Log two consecutive updates to see which one you have:

| Form     | First update | Second update | How to update |
| -------- | ------------ | ------------- | ------------- |
| Delta    | `Rain `      | `today`       | Append        |
| Snapshot | `Rain `      | `Rain today`  | Replace       |

```ts
// Each update contains only new text.
content += update;

// Each update contains all text received so far.
content = update;
```

Appending snapshots repeats text: "Rain Rain today". Replacing with deltas loses text: "today".

## Finish, cancel and start again

| Event       | `content`                                      | `streaming` |
| ----------- | ---------------------------------------------- | ----------- |
| Completed   | Keep                                           | `false`     |
| Failed      | Keep the text received so far                  | `false`     |
| Stopped     | Abort the request, then keep or clear the text | `false`     |
| Regenerated | Set to an empty string                         | `true`      |

- Ignore updates from an aborted request.
- `content` can be replaced at any time. The new text is shown at once.
- When you [reveal sections one after another](documents-and-references.md#reveal-sections-one-after-another), give the sections of a new message new keys.

<span id="separate-producer-state-from-displayed-state"></span>

## Producer state and displayed state

`streaming` describes the source. With [smooth output](smooth-streaming.md), text can still be appearing after the source has ended.

- Use your request state to save the message or allow the next request.
- Use the `streaming` value returned by the smooth hook or composable for controls that wait for the last visible text.
- `streaming` does not switch incremental parsing. [`incrementalParse`](api/react-props.md) controls it and is on by default.

<span id="choose-the-framework-recipe"></span>

## Related pages

- [Smooth output](smooth-streaming.md)
- [Streaming cursor](streaming-cursor.md)
- [Incomplete Markdown](incomplete-markdown.md)
- [Mantine code blocks while streaming](../reference/react-mantine.md#streaming-code-source-display-and-asynchronous-work)
