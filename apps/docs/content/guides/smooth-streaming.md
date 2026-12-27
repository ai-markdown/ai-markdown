# Smooth output

`AIMarkdownSmoothStream` reveals text that arrives in bursts at an even pace. It takes the same text and props as `AIMarkdown`.

- **Adaptive pace** - follows the rhythm of the source, with three presets.
- **Whole characters** - an emoji or combined character appears in one step.
- **New text only** - saved messages, server HTML and remounted components show at once.
- **Same rendering** - plugins, custom components and shared references work unchanged.

<span id="smooth-the-visible-output"></span>
<span id="decide-whether-to-smooth"></span>

## Usage

<!-- framework-tabs -->

**React**

```tsx
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

export function PacedMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  return (
    <AIMarkdownSmoothStream content={markdown} streaming={producing} streamingCursor={AIMarkdownStreamingCursor} />
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { AIMarkdownSmoothStream, AIMarkdownStreamingCursor } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

defineProps<{ markdown: string; producing: boolean }>();
</script>

<template>
  <AIMarkdownSmoothStream :content="markdown" :streaming="producing" :streaming-cursor="AIMarkdownStreamingCursor" />
</template>
```

**React + Mantine**

Set up the Mantine providers and styles as shown in [Render Markdown](quick-start.md?framework=mantine#render-markdown).

```tsx
import { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

export function PacedMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return <MantineAIMarkdown {...smooth} streamingCursor={AIMarkdownStreamingCursor} />;
}
```

<!-- /framework-tabs -->

- Pass the complete text received so far, and keep `streaming` on until the source completes, fails or is stopped.
- Use `AIMarkdown` for saved messages and for text that your SDK already releases word by word.

<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="in-vue"></span>

## Complete example

This component adds [syntax repair](incomplete-markdown.md), a cursor, and buttons for Stop and Show now. It uses the `useSmoothStream` hook, because the repair and the buttons depend on whether text is still appearing.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor, createRemendPreprocessor, useSmoothStream } from '@ai-markdown/react';
import '@ai-markdown/styles/markdown.css';

const REPAIR = [createRemendPreprocessor()];

interface StreamingMessageProps {
  markdown: string;
  producing: boolean;
  onStop: (visible: string) => void;
}

export function StreamingMessage({ markdown, producing, onStop }: StreamingMessageProps) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return (
    <article aria-busy={smooth.streaming}>
      <AIMarkdown
        {...smooth}
        contentPreprocessors={smooth.streaming ? REPAIR : undefined}
        streamingCursor={AIMarkdownStreamingCursor}
      />
      {producing && (
        <button type="button" onClick={() => onStop(smooth.content)}>
          Stop
        </button>
      )}
      {smooth.streaming && (
        <button type="button" onClick={flush}>
          Show now
        </button>
      )}
    </article>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { AIMarkdownStreamingCursor, createRemendPreprocessor, useSmoothStream } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const REPAIR = [createRemendPreprocessor()];

const props = defineProps<{ markdown: string; producing: boolean }>();
const emit = defineEmits<{ stop: [visible: string] }>();
const { content, streaming, flush } = useSmoothStream(() => ({
  content: props.markdown,
  streaming: props.producing,
}));
</script>

<template>
  <article :aria-busy="streaming">
    <AIMarkdown
      :content="content"
      :streaming="streaming"
      :content-preprocessors="streaming ? REPAIR : undefined"
      :streaming-cursor="AIMarkdownStreamingCursor"
    />
    <button v-if="producing" type="button" @click="emit('stop', content)">Stop</button>
    <button v-if="streaming" type="button" @click="flush">Show now</button>
  </article>
</template>
```

**React + Mantine**

Set up the Mantine providers and styles as shown in [Render Markdown](quick-start.md?framework=mantine#render-markdown).

```tsx
import { AIMarkdownStreamingCursor, createRemendPreprocessor, useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';
import '@ai-markdown/react-mantine/styles.css';

const REPAIR = [createRemendPreprocessor()];

interface StreamingMessageProps {
  markdown: string;
  producing: boolean;
  onStop: (visible: string) => void;
}

export function StreamingMessage({ markdown, producing, onStop }: StreamingMessageProps) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return (
    <article aria-busy={smooth.streaming}>
      <MantineAIMarkdown
        {...smooth}
        contentPreprocessors={smooth.streaming ? REPAIR : undefined}
        streamingCursor={AIMarkdownStreamingCursor}
      />
      {producing && (
        <button type="button" onClick={() => onStop(smooth.content)}>
          Stop
        </button>
      )}
      {smooth.streaming && (
        <button type="button" onClick={flush}>
          Show now
        </button>
      )}
    </article>
  );
}
```

<!-- /framework-tabs -->

`streaming` returned by the hook stays `true` until the last text is visible, so repair and the cursor stay on until then.

<span id="how-pacing-works"></span>
<span id="set-the-pace"></span>

## Pacing presets

Choose a preset with `smoothPacing`. It can change during a stream.

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownSmoothStream content={markdown} streaming={producing} smoothPacing="responsive" />
```

**Vue**

```vue
<AIMarkdownSmoothStream :content="markdown" :streaming="producing" smooth-pacing="responsive" />
```

<!-- /framework-tabs -->

| Preset               | Buffer (in arrival intervals) | Maximum scheduling window | Use it for                   |
| -------------------- | ----------------------------- | ------------------------- | ---------------------------- |
| `balanced` (default) | About 1                       | 2.5 s                     | Most messages                |
| `smooth`             | About 1.7                     | 3.5 s                     | Pieces that arrive far apart |
| `responsive`         | About 0.45                    | 0.8 s                     | Staying close to the source  |

- The controller measures the gaps between recent arrivals and adapts after two slower ones.
- These times are scheduling targets. The final character waits for more text or the end of the stream.
- If the gap between pieces exceeds the window, the text pauses. Send smaller pieces more often.
- A background tab or a busy main thread can delay a frame. The next frame catches up.

## Stop, show now or replace

To stop, abort your request and set `producing` to `false`. Then choose what happens to received text that is not visible yet:

| Result                | What to do                                                     |
| --------------------- | -------------------------------------------------------------- |
| It finishes appearing | Nothing more                                                   |
| It appears at once    | Call `flush()` after the hook has processed `streaming: false` |
| It is dropped         | Replace your text with the `content` returned by the hook      |

The [complete example](#complete-example) passes the visible text to `onStop` or `@stop`. This handler drops the rest. To keep it, remove the line that uses `visible`.

<!-- framework-tabs -->

**React**

```tsx
function stop(visible: string) {
  request.abort();
  setProducing(false);
  setMarkdown(visible);
}

<StreamingMessage markdown={markdown} producing={producing} onStop={stop} />;
```

**Vue**

```ts
function stop(visible: string) {
  request.abort();
  producing.value = false;
  markdown.value = visible;
}
```

```vue
<StreamingMessage :markdown="markdown" :producing="producing" @stop="stop" />
```

<!-- /framework-tabs -->

`flush()` does not stop the request. While the source is open, it holds back the final character, which may be part of an emoji. To show everything on Stop, wait for `StreamingMessage` to process the change to `producing` before calling `flush()`.

- **React** - record the click in a ref. In a `useEffect` declared after `useSmoothStream`, check the ref when `producing` becomes `false`. If set, clear it and call `flush()`.
- **Vue** - have the parent set `producing` to `false` synchronously in `@stop`. In the child, emit the event, then `await nextTick()` before calling `flush()`.

<span id="know-when-all-text-is-visible"></span>

## Completion callback

If there is text left to reveal when the source ends, `onSmoothDrained` runs once just before the last characters are added to the page. Before scrolling or measuring, wait for the next frame with `requestAnimationFrame` in React or for the update with `nextTick` in Vue.

<!-- framework-tabs -->

**React**

```tsx
import { useRef } from 'react';
import { AIMarkdownSmoothStream } from '@ai-markdown/react';

export function ScrollingMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  const scrollToEnd = () => requestAnimationFrame(() => end.current?.scrollIntoView({ block: 'end' }));
  return (
    <>
      <AIMarkdownSmoothStream content={markdown} streaming={producing} onSmoothDrained={scrollToEnd} />
      <div ref={end} />
    </>
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue';
import { AIMarkdownSmoothStream } from '@ai-markdown/vue';

defineProps<{ markdown: string; producing: boolean }>();
const end = useTemplateRef<HTMLElement>('end');
const scrollToEnd = () => nextTick(() => end.value?.scrollIntoView({ block: 'end' }));
</script>

<template>
  <AIMarkdownSmoothStream :content="markdown" :streaming="producing" @smooth-drained="scrollToEnd" />
  <div ref="end" />
</template>
```

<!-- /framework-tabs -->

- The hooks and composables call it `onDrained`.
- Empty messages, text present at mount and replacements shown immediately do not trigger the callback.
- If you replace text while a section waits in the queue, its turn starts from an empty string. The callback still runs when the final version finishes appearing, provided there was text to reveal.
- Any remaining text you keep after Stop or an error also triggers the callback when it finishes appearing. Check the request status for success.

<span id="the-streaming-prop-shifts-one-step"></span>
<span id="when-the-source-has-finished-but-text-is-still-appearing"></span>

### Completion state

| Moment                             | Your `streaming`  | Renderer `streaming` | Suitable actions                                                           |
| ---------------------------------- | ----------------- | -------------------- | -------------------------------------------------------------------------- |
| Section waiting in the queue       | `true` or `false` | `false`              | Keep focus where it is. No visible text or cursor. `flush()` has no effect |
| Source ended, text still appearing | `false`           | `true`               | Save the message, allow a new request                                      |
| All text is visible                | `false`           | `false`              | Show message actions, move focus                                           |

- For a nonempty message, check that the source has ended and that the hook’s `content` matches all text received. For an empty result, check the request status.
- The [streaming cursor](streaming-cursor.md) and `useAIMarkdownState().streaming` follow the renderer value.
- The finishing window is based on 320 ms for `smooth`, 240 ms for `balanced` and 150 ms for `responsive`. The controller targets one to three times that duration. Actual timing depends on frame scheduling.
- Hiding the component with React `<Activity>` or Vue `<KeepAlive>` pauses the text until it is shown again.

<span id="finish-replace-and-unmount"></span>
<span id="choose-the-lifecycle-deliberately"></span>
<span id="what-animates-and-what-appears-at-once"></span>

## Reveal rules

| Change                                               | Display                                                             | Callback                      |
| ---------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------- |
| Mount with text                                      | All of it at once                                                   | No                            |
| Append while `streaming` is `true`                   | Revealed at pace. The last character waits for more text or the end | No                            |
| `streaming` becomes `false` with text left to reveal | The rest appears at pace                                            | Once when it finishes         |
| Replace or shorten `content` after the reveal starts | The new text as soon as the hook processes the update               | No                            |
| Append after turning `streaming` back on             | Revealed from the current text                                      | Once when this round finishes |
| Append while `streaming` stays `false`               | The new text at once                                                | No                            |

- To animate a new message, mount it with an empty string.
- To animate a regenerated message, render once with empty `content` before appending text. Unmounting cleans up the controller and subscriptions.
- Without `Intl.Segmenter`, a joined emoji may appear in several steps.

<span id="composing-with-wrappers"></span>
<span id="use-the-hook-with-mantine-or-your-own-wrapper"></span>

## Custom components

`useSmoothStream` returns the visible `content`, `streaming` and `flush` for a component of your own. Keep your complete text for copying and saving.

In Vue, read the latest props with a getter as in the [complete example](smooth-streaming.md?framework=vue#complete-example). Copying props into a plain object captures only the initial values. Read the returned computed refs `content` and `streaming` with `.value` in script.

<span id="multi-chunk-documents-turn-taking"></span>

## Reveal sections in order

In [split rendering](documents-and-references.md), smooth sections with the same `documentId` appear one after another:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownDocuments>
  <AIMarkdownSmoothStream documentId={id} content={a} streaming={aLive} />
  <AIMarkdownSmoothStream documentId={id} content={b} streaming={bLive} />
</AIMarkdownDocuments>
```

**Vue**

```vue
<AIMarkdownDocuments>
  <AIMarkdownSmoothStream :document-id="id" :content="a" :streaming="aLive" />
  <AIMarkdownSmoothStream :document-id="id" :content="b" :streaming="bLive" />
</AIMarkdownDocuments>
```

<!-- /framework-tabs -->

A section takes its turn when all earlier sections have ended and are fully visible. Sections join in mount order, except that Vue uses DOM order for sections mounted or activated in the same batch. [`documentIndex`](documents-and-references.md#reorder-and-remove-sections) does not change the queue.

- Mount later sections with empty `content`. A section that mounts with text shows it at once. See [events to sections](documents-and-references.md#from-events-to-sections) for the data handling.
- Set both `streaming` and `smoothWaiting` to `false` when a section finishes, stops or fails. Otherwise later sections stay hidden.
- Each `documentId` has its own queue. Tool cards and plain `AIMarkdown` sections are not part of it.
- Later sections stop waiting for a removed section. A finished section that resumes does not block them again. Use a new `key` to queue a new message.

<span id="empty-chunks-awaiting-their-first-input"></span>

### Empty sections

By default, an empty section with `streaming` off counts as finished. Set `smoothWaiting` to `true` from mount while waiting for the first piece. Clear it when text starts arriving or if the request ends, stops or fails without returning text.

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownSmoothStream
  documentId="answer"
  content={text}
  streaming={status === 'streaming'}
  smoothWaiting={status === 'waiting'}
/>
```

**Vue**

```vue
<AIMarkdownSmoothStream
  document-id="answer"
  :content="text"
  :streaming="status === 'streaming'"
  :smooth-waiting="status === 'waiting'"
/>
```

<!-- /framework-tabs -->

### Independent sections

Set `smoothCoordination` to `false` to take one section out of the queue:

<!-- framework-tabs -->

**React**

```tsx
<AIMarkdownSmoothStream documentId={id} content={note} streaming={noteLive} smoothCoordination={false} />
```

**Vue**

```vue
<AIMarkdownSmoothStream :document-id="id" :content="note" :streaming="noteLive" :smooth-coordination="false" />
```

<!-- /framework-tabs -->

To turn the queue off for all sections, set `smoothTurnTaking` to `false` on `AIMarkdownDocuments`. In a Vue template, write `:smooth-turn-taking="false"`. Turning off coordination shows all the text of a waiting section at once if its source has already ended.

<span id="documentid-written-twice-on-the-manual-path"></span>

### Sections in your own component

`useDocumentSmoothStream` puts your own component in the queue. This one also adds [syntax repair](incomplete-markdown.md), a cursor and a Show now button. It works with sources that deliver several sections at once, such as [`useChat`](chat.md#smooth-sections):

<!-- framework-tabs -->

**React**

```tsx
// TextPart.tsx
import { useEffect, useState } from 'react';
import AIMarkdown, {
  AIMarkdownStreamingCursor,
  createRemendPreprocessor,
  useDocumentSmoothStream,
} from '@ai-markdown/react';

const REPAIR = [createRemendPreprocessor()];

interface TextPartProps {
  documentId: string;
  text: string;
  live: boolean; // the message arrived after the page was opened
  streaming: boolean; // this part still receives text
}

export function TextPart({ documentId, text, live, streaming }: TextPartProps) {
  // A live section mounts empty and joins the queue. A saved one shows its text at once.
  const [ready, setReady] = useState(!live);
  useEffect(() => setReady(true), []);

  const { flush, ...smooth } = useDocumentSmoothStream({
    documentId,
    content: ready ? text : '',
    streaming: streaming || !ready,
  });

  return (
    <>
      <AIMarkdown
        {...smooth}
        documentId={documentId}
        contentPreprocessors={smooth.streaming ? REPAIR : undefined}
        streamingCursor={AIMarkdownStreamingCursor}
      />
      {smooth.streaming && smooth.content && (
        <button type="button" onClick={flush}>
          Show now
        </button>
      )}
    </>
  );
}
```

**Vue**

```vue
<!-- TextPart.vue -->
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AIMarkdown, {
  AIMarkdownStreamingCursor,
  createRemendPreprocessor,
  useDocumentSmoothStream,
} from '@ai-markdown/vue';

const REPAIR = [createRemendPreprocessor()];

const props = defineProps<{
  documentId: string;
  text: string;
  live: boolean; // the message arrived after the page was opened
  streaming: boolean; // this part still receives text
}>();

// A live section mounts empty and joins the queue. A saved one shows its text at once.
const ready = ref(!props.live);
onMounted(() => (ready.value = true));

const { content, streaming, flush } = useDocumentSmoothStream(() => ({
  documentId: props.documentId,
  content: ready.value ? props.text : '',
  streaming: props.streaming || !ready.value,
}));
</script>

<template>
  <AIMarkdown
    :content="content"
    :document-id="documentId"
    :streaming="streaming"
    :content-preprocessors="streaming ? REPAIR : undefined"
    :streaming-cursor="AIMarkdownStreamingCursor"
  />
  <button v-if="streaming && content" type="button" @click="flush">Show now</button>
</template>
```

<!-- /framework-tabs -->

- Pass the same nonempty `documentId` to the hook and the renderer. Remount with a new `key` when switching documents. With Mantine, render `MantineAIMarkdown` instead of `AIMarkdown`.
- `content` stays empty while earlier sections are appearing, and `flush` has no effect during that time. The button is therefore hidden.

## API reference

Vue templates use the kebab-case names, such as `smooth-pacing`, and the `@smooth-drained` event. For all Vue types, see the [Vue reference](../reference/vue.md#composable-reference).

<span id="aimarkdownsmoothstream-extra-props"></span>

### `<AIMarkdownSmoothStream>` props

It accepts all `AIMarkdown` props and:

| Prop                 | Type                                     | Default      | Description                                                                        |
| -------------------- | ---------------------------------------- | ------------ | ---------------------------------------------------------------------------------- |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | Pacing preset                                                                      |
| `onSmoothDrained`    | `() => void`                             | —            | Runs once per completed reveal, before the last DOM update                         |
| `smoothWaiting`      | `boolean`                                | `false`      | [Reserves a turn](#empty-sections) until input starts or an empty result completes |
| `smoothCoordination` | `boolean`                                | `true`       | Takes turns with other sections of the document                                    |

### `useSmoothStream(options)`

| Option      | Type                                   | Default      | Description                                                                           |
| ----------- | -------------------------------------- | ------------ | ------------------------------------------------------------------------------------- |
| `content`   | `string`                               | Required     | The complete text received so far                                                     |
| `streaming` | `boolean`                              | `false`      | Whether the source is still active                                                    |
| `pacing`    | `SmoothStreamPacing`                   | `'balanced'` | Pacing preset                                                                         |
| `onDrained` | `() => void`                           | —            | Same as `onSmoothDrained`                                                             |
| `now`       | `() => number`                         | —            | Clock for tests                                                                       |
| `schedule`  | `(callback: () => void) => () => void` | —            | Frame scheduler for tests. It calls back asynchronously and returns a cancel function |

`now` and `schedule` are read once, when the hook first runs.

<!-- framework-tabs -->

**React**

```ts
interface UseSmoothStreamResult {
  content: string;
  streaming: boolean;
  flush: () => void;
}
```

**Vue**

Pass the options as a getter. The composable returns refs:

```ts
import type { ComputedRef } from 'vue';

interface UseSmoothStreamResult {
  content: ComputedRef<string>;
  streaming: ComputedRef<boolean>;
  flush: () => void;
}
```

<!-- /framework-tabs -->

### `useDocumentSmoothStream(options)`

Accepts the same options and:

| Option       | Type      | Description                                                            |
| ------------ | --------- | ---------------------------------------------------------------------- |
| `documentId` | `string`  | The queue to join. Without it, the hook behaves like `useSmoothStream` |
| `waiting`    | `boolean` | Same as `smoothWaiting`                                                |

Turns require a nonempty `documentId` inside `AIMarkdownDocuments`. While waiting for earlier sections, `content` is empty, `streaming` is `false` and `flush()` does nothing. See [Completion callback](#completion-callback) for timing.

<span id="outside-react"></span>

### `createSmoothStreamController(options)`

The controller behind the hooks works without a framework or DOM. Import it from `@ai-markdown/react` or `@ai-markdown/vue` if you already use that package. For the standalone import below, run `pnpm add @ai-markdown/engine katex`.

```ts
import { createSmoothStreamController } from '@ai-markdown/engine';

const controller = createSmoothStreamController({ pacing: 'balanced' });
controller.update(''); // Initialize empty if the first append should animate.
const unsubscribe = controller.subscribe(() => render(controller.getVisible()));
render(controller.getVisible()); // subscribe does not emit the initial snapshot.
socket.on('token', (accumulated) => controller.update(accumulated));
socket.on('done', () => controller.finish());
// On host teardown: remove socket listeners, unsubscribe(), controller.dispose().
```

| Member                | Description                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `update(source)`      | Sets the complete text. The first call and any change other than an append show at once           |
| `finish()`            | Confirms the final character and starts the drain. A later append with `update` resumes streaming |
| `snap(source)`        | Shows `source` at once                                                                            |
| `flush()`             | Shows confirmed text. Call `finish()` first to include the final character                        |
| `subscribe(listener)` | Runs on every visible change. Returns an unsubscribe function                                     |
| `getVisible()`        | Returns the visible text                                                                          |
| `isDrained()`         | Whether all text is visible                                                                       |
| `dispose()`           | Cancels the pending frame and removes subscribers                                                 |

<span id="advanced-numeric-control"></span>

#### Numeric options

The controller also accepts `bufferFactor`, `correctionTauMs`, `minCharsPerSecond`, `drainMs` and `maxLagMs`. They override the preset. `SMOOTH_STREAM_PACING_PRESETS` contains the preset values. `emaTauMs` is deprecated and has no effect.

<span id="why-this-composes-well-here"></span>
<span id="rendering-cost"></span>
<span id="registry-fanout-with-many-sibling-chunks"></span>
<span id="disabling-block-memo-while-smoothing"></span>

## Performance

- The text can update on every animation frame, more often than the network does.
- Keep `blockMemo` and `incrementalParse` on. Both are defaults. Without `blockMemo`, every frame parses the whole message.
- Many sections that share references update together. Use fewer sections if this shows up in a [profile](rendering-and-performance.md).

<span id="behavior-details"></span>
<span id="footguns"></span>
<span id="fix-common-problems"></span>

## FAQ

<span id="the-last-character-or-the-cursor-never-settles"></span>
<span id="forgetting-to-flip-streaming-to-false"></span>

### The last character is missing or the cursor stays

`streaming` is still `true`. Set it to `false` on completion, errors and stop.

<span id="chunks-inserted-out-of-mount-order"></span>

### An inserted section stays hidden

Check that earlier sections have cleared both `streaming` and [`smoothWaiting`](#empty-sections) on completion. A section inserted later joins the end of the queue. Set its `smoothCoordination` to `false` to show it independently.

<span id="recycling-the-actively-streaming-chunk-in-a-virtualized-list"></span>

### Two sections appear at the same time in a virtualized list

The section being revealed was unmounted, which released the next one. Keep the active section mounted.

<span id="stacking-a-second-pacing-layer"></span>

### Uneven pace

Other code, such as your SDK, already smooths the text. Pass the text as it arrives from the network.

<span id="reduced-motion-users"></span>

### Reduced motion

The library does not turn pacing off for `prefers-reduced-motion`. Use the plain component for these users:

<!-- framework-tabs -->

**React**

```tsx
import { useSyncExternalStore } from 'react';
import AIMarkdown, { AIMarkdownSmoothStream, type AIMarkdownProps } from '@ai-markdown/react';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(notify: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function MotionAwareMessage(props: AIMarkdownProps) {
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
  return reduced ? <AIMarkdown {...props} /> : <AIMarkdownSmoothStream {...props} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AIMarkdown, { AIMarkdownSmoothStream } from '@ai-markdown/vue';

defineProps<{ content: string; streaming: boolean }>();
const reduced = ref(false);
let media: MediaQueryList | undefined;
const update = () => (reduced.value = Boolean(media?.matches));

onMounted(() => {
  media = window.matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', update);
  update();
});
onBeforeUnmount(() => media?.removeEventListener('change', update));
</script>

<template>
  <component :is="reduced ? AIMarkdown : AIMarkdownSmoothStream" :content="content" :streaming="streaming" />
</template>
```

<!-- /framework-tabs -->

<span id="asserting-on-wall-clock-timing-in-tests"></span>

### Control time in tests

Pass `now` and `schedule` to the hook or controller, and advance time in the test.
