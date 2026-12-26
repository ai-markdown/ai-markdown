# Streaming input

Pass all text received so far as `content` on every update, and set `streaming` to `true` while more is coming.

- **Reuse the component** - a network packet can end inside a word, a code block or a formula. Keep updating the same component.
- **Complete text** - use one component per message. With [split rendering](documents-and-references.md), pass each component all text received so far for its section.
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

- Start with an empty string. Append deltas and replace the text with each snapshot.
- For a complete component with a request, see [Streaming chat](chat.md). To decode a response yourself, see [Read SSE events](reading-sse.md).

<span id="tell-deltas-from-snapshots"></span>

## Deltas and snapshots

Check how the SDK defines each field. For example, in the [Vercel AI SDK](chat.md#vercel-ai-sdk), append the `delta` of each `text-delta` event. With `useChat`, use `part.text` directly as a snapshot of that text part.

| Form     | First update | Second update | How to update                   |
| -------- | ------------ | ------------- | ------------------------------- |
| Delta    | `Rain `      | `today`       | Append with `content += update` |
| Snapshot | `Rain `      | `Rain today`  | Replace with `content = update` |

Logs alone can be ambiguous. The same two values, `a` and `aa`, produce `aaa` as deltas and `aa` as snapshots.

## Finish, cancel and start again

| Event       | `content`                                      | `streaming` |
| ----------- | ---------------------------------------------- | ----------- |
| Completed   | Keep                                           | `false`     |
| Failed      | Keep the text received so far                  | `false`     |
| Stopped     | Abort the request, then keep or clear the text | `false`     |
| Regenerated | Set to an empty string                         | `true`      |

- Ignore updates from an aborted request.
- You can replace `content` at any time. The new text appears immediately unless the section is still queued. A queued section reveals the new text when its turn starts.
- When you [reveal sections one after another](documents-and-references.md#reveal-sections-one-after-another), give the sections of a new message new keys.

<span id="separate-producer-state-from-displayed-state"></span>

## Producer state and displayed state

`streaming` describes the source. With [smooth output](smooth-streaming.md), text can still be appearing after the source has ended.

- Use your request state to save the message or allow the next request.
- For controls that wait for the last visible text, check the [completion state](smooth-streaming.md#completion-state). Queued sections also return `streaming: false`.
- [Incremental parsing](rendering-and-performance.md#append-only) is independent of `streaming`. In the browser, React and Vue enable it by default. Setting either `incrementalParse` or `blockMemo` to `false` disables it.

<span id="choose-the-framework-recipe"></span>

## Related pages

- [Smooth output](smooth-streaming.md)
- [Streaming cursor](streaming-cursor.md)
- [Incomplete Markdown](incomplete-markdown.md)
- [Mantine code blocks while streaming](../reference/react-mantine.md#streaming-code-source-display-and-asynchronous-work)
