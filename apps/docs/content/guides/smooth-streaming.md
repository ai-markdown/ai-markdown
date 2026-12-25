# Smooth output

Model output arrives unevenly: 40 characters at once, a pause of 300 ms, then three more bursts. Rendering each burst as it lands makes the answer jump. `AIMarkdownSmoothStream` takes the same accumulated text you would pass to `<AIMarkdown>` and reveals it at a steadier pace.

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

```tsx
import { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';
import MantineAIMarkdown from '@ai-markdown/react-mantine';

export function PacedMessage({ markdown, producing }: { markdown: string; producing: boolean }) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return <MantineAIMarkdown {...smooth} streamingCursor={AIMarkdownStreamingCursor} />;
}
```

`AIMarkdownSmoothStream` renders the base React component, so with Mantine you call the hook and pass its result on.

<!-- /framework-tabs -->

Pass the full text received so far as `content`, and keep `streaming` true until the source finishes, fails or is stopped. The component accepts every `<AIMarkdown>` prop. Plugins, custom components, sanitization and shared references work the same way.

<span id="decide-whether-to-smooth"></span>

## When to use it

| Input                                                                 | Use                                                       |
| --------------------------------------------------------------------- | --------------------------------------------------------- |
| A live answer that arrives in visible bursts                          | `AIMarkdownSmoothStream`                                  |
| A saved answer, or one that arrives whole                             | `<AIMarkdown>`                                            |
| Text your SDK already releases word by word                           | `<AIMarkdown>`, or feed the smooth component the raw text |
| A reader who asks the system for [less motion](#reduced-motion-users) | `<AIMarkdown>`                                            |

Use one pacing layer. If a transport helper already types the text out, a second layer chases the first and the speed becomes uneven.

<span id="choose-the-lifecycle-deliberately"></span>
<span id="what-animates-and-what-appears-at-once"></span>

## Reveal rules

The text present at the first render is shown in full. Only text appended after that animates. Compare two ways to show the same sentence:

| First render                     | Next update                                     | What the reader sees                     |
| -------------------------------- | ----------------------------------------------- | ---------------------------------------- |
| `content="It rains today."`      | None                                            | The whole sentence immediately           |
| `content=""`, `streaming={true}` | `content="It rains today."`, `streaming={true}` | The sentence grows from the first letter |

This keeps server HTML and hydration in agreement. It also means that a message scrolled back into a virtualized list does not type itself out again.

| Change                                           | What the reader sees                                                        | Drained callback                         |
| ------------------------------------------------ | --------------------------------------------------------------------------- | ---------------------------------------- |
| Mount with existing text                         | All of it, including the last character                                     | No                                       |
| Append while `streaming` is true                 | The text grows; the last character waits until more text or the end arrives | No, even when the reveal catches up      |
| `streaming` becomes false with text still hidden | The rest is revealed over a short finishing window                          | Once, when the last character is visible |
| Replace or shorten `content`                     | The new text at once                                                        | No. The replaced round never completed   |
| Append after an earlier finish                   | The reveal resumes from the current text                                    | Once more, when that round finishes      |
| Append while `streaming` stays false             | The new text at once                                                        | No                                       |

A replacement reaches the screen one commit after the new prop, because the hook synchronizes in an effect. This matters only to same-frame screenshots or DOM assertions.

To animate a regenerated answer, set `content` to an empty string and `streaming` to true before the first new text. If the new text replaces the old text directly, its first part appears at once.

<span id="how-pacing-works"></span>
<span id="set-the-pace"></span>

## Pacing presets

`smoothPacing` selects one of three presets. You can change it during a stream without restarting the reveal.

| Preset               | Room between bursts                 | Largest planned lag | Choose it when                                       |
| -------------------- | ----------------------------------- | ------------------- | ---------------------------------------------------- |
| `balanced` (default) | About one expected arrival interval | 2.5 s               | You have no reason to prefer another                 |
| `smooth`             | About 1.7 intervals                 | 3.5 s               | Bursts are far apart and an even pace matters most   |
| `responsive`         | About 0.45 of an interval           | 0.8 s               | Staying close to the source matters more than pauses |

The controller measures the gaps between recent arrivals, estimates when the next burst is due, and aims to have the current text on screen by then. The speed stays even within one burst. Two slow gaps are enough to adapt to a slower source. Once a stream has settled, a single long pause does not change the rhythm.

If the source sends text less often than the preset's largest planned lag, the reveal finishes the current burst and waits. `responsive` can pause at shorter gaps too. Send smaller chunks more often to fix that; a larger buffer only adds delay.

These are scheduling targets. A background tab or a busy main thread can delay a frame, and the reveal catches up on the next one.

Text advances by grapheme cluster, so an emoji or a combined character appears whole. Without `Intl.Segmenter` the fallback advances by code point, and a joined emoji may appear in steps.

<span id="the-streaming-prop-shifts-one-step"></span>
<span id="when-the-source-has-finished-but-text-is-still-appearing"></span>

## Completion state

There are two states to track. Your `streaming` prop says whether the source is still producing. The renderer inside keeps `streaming === true` until the visible text has also caught up, so the cursor stays with the text. `useAIMarkdownState().streaming` reports this second state to custom components.

After the source ends, the remaining text is revealed within a finishing window sized from the stream's recent speed. The window is at least 320 ms for `smooth`, 240 ms for `balanced` and 150 ms for `responsive`, and at most three times that value. Hiding a React `<Activity>` pauses this window until the view returns.

Suppose the server sends its last event at 10.0 s with two sentences still hidden:

| Time           | Source   | Your `streaming` | Renderer `streaming` | What to do then                                 |
| -------------- | -------- | ---------------- | -------------------- | ----------------------------------------------- |
| 10.0 s         | Finished | `false`          | `true`               | Save the full text and allow a new request      |
| A moment later | Finished | `false`          | `false`              | Show the answer's actions, move focus or scroll |

<span id="know-when-all-text-is-visible"></span>

### Completion callback

| Where you are                                                | Name to use                                                                   |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| React component, `<AIMarkdownSmoothStream>`                  | `onSmoothDrained` prop                                                        |
| React hooks, `useSmoothStream` and `useDocumentSmoothStream` | `onDrained` option                                                            |
| Vue template, `<AIMarkdownSmoothStream>`                     | `@smooth-drained` event                                                       |
| Vue composables of the same names                            | `onDrained` in the input, which should be a [live getter](#custom-components) |

The callback reports that hidden text finished appearing. It does not report that the request succeeded. It stays silent when there was nothing to reveal: an empty answer, text present at mount, or a direct replacement. It does fire after Stop or a failed request if received text was still hidden.

For state that must settle in every case, such as showing a Copy button, read the `streaming` value returned by the hook. Use the callback for a one-time effect. Save the answer when your transport reports success, and save your own full text rather than the visible prefix.

## Stop, show now or replace

These actions are independent. Stopping ends production. Showing now ends the animation. Replacing changes the text.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/react';

interface PacedAnswerProps {
  markdown: string;
  producing: boolean;
  onStop: () => void;
}

export function PacedAnswer({ markdown, producing, onStop }: PacedAnswerProps) {
  const { flush, ...smooth } = useSmoothStream({ content: markdown, streaming: producing });
  return (
    <article aria-busy={smooth.streaming}>
      <AIMarkdown {...smooth} streamingCursor={AIMarkdownStreamingCursor} />
      {producing && (
        <button type="button" onClick={onStop}>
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
import AIMarkdown, { AIMarkdownStreamingCursor, useSmoothStream } from '@ai-markdown/vue';
import '@ai-markdown/styles/markdown.css';

const props = defineProps<{ markdown: string; producing: boolean }>();
const emit = defineEmits<{ stop: [] }>();
const { content, streaming, flush } = useSmoothStream(() => ({
  content: props.markdown,
  streaming: props.producing,
}));
</script>

<template>
  <article :aria-busy="streaming">
    <AIMarkdown :content="content" :streaming="streaming" :streaming-cursor="AIMarkdownStreamingCursor" />
    <button v-if="producing" type="button" @click="emit('stop')">Stop</button>
    <button v-if="streaming" type="button" @click="flush">Show now</button>
  </article>
</template>
```

**React + Mantine**

Use the React example with `MantineAIMarkdown` in place of `AIMarkdown`.

<!-- /framework-tabs -->

Stopping belongs to your application. Abort the request and set `producing` to false there. Then choose what happens to text that has arrived but is not visible yet:

| After Stop                 | What to do                                                                                           | Result                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Let received text finish   | Abort and set `producing` to false                                                                   | The text continues briefly, then the cursor leaves               |
| Show received text now     | Also call `flush()`                                                                                  | Everything appears; the last character may follow a moment later |
| Keep only what was visible | Store the `content` that the hook or composable returned as the answer, and set `producing` to false | Hidden text is dropped and no callback fires                     |

`flush()` never stops the request. While the source is open it leaves out the last character, which might still be the first half of an emoji. That character appears when more text arrives or `streaming` becomes false. While a React `<Activity>` hides the component, `flush()` has no effect.

<span id="composing-with-wrappers"></span>
<span id="use-the-hook-with-mantine-or-your-own-wrapper"></span>
<span id="in-vue"></span>
<span id="smooth-the-visible-output"></span>
<span id="build-a-custom-wrapper-with-a-live-getter"></span>
<span id="finish-replace-and-unmount"></span>

## Custom components

Use `useSmoothStream` for a [Show now button](#stop-show-now-or-replace), a wrapper of your own or Mantine. It returns the visible `content`, a `streaming` value that stays true while text is still appearing, and `flush`. Keep your own complete text for copying and saving.

In Vue, call it in setup and pass a getter as in the example above, so that it follows your props. A plain object suits fixed input only. The returned `content` and `streaming` are read-only computed refs, so use `.value` in script.

<span id="multi-chunk-documents-turn-taking"></span>

## Reveal sections in order

Use this only when one answer is already [split into independent sections](documents-and-references.md), for example around a tool card. Inside `<AIMarkdownDocuments>`, smooth sections with the same `documentId` reveal one after another. A section starts when every earlier section has finished producing and all its text is visible.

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

With a wrapper of your own, call `useDocumentSmoothStream` and give the hook and the component the same ID:

<!-- framework-tabs -->

**React**

```tsx
const smooth = useDocumentSmoothStream({ documentId: id, content, streaming });
return <MantineAIMarkdown {...smooth} documentId={id} />;
```

**Vue**

```ts
const { content, streaming } = useDocumentSmoothStream(() => ({
  documentId: props.id,
  content: props.markdown,
  streaming: props.producing,
}));
```

Pass the same ID to `AIMarkdown` when you render it.

<!-- /framework-tabs -->

**Mount a later section empty.** Only a section whose first render has no text waits for its turn. If you create the section when its first text arrives, that text is visible at once and can overlap the section before it. Create it when the section or tool call starts, with `content=""` and [`smoothWaiting`](#empty-chunks-awaiting-their-first-input), then add text.

- A waiting section shows no text and no cursor. When its turn comes, the text received in the meantime is revealed at pace. If its source has already ended, the finishing window applies.
- A section mounted with text shows it immediately. Later empty sections still wait for it.
- Completion is remembered. If a finished section streams again, sections that already started keep going.
- Removing a section releases the ones behind it.
- Each `documentId` has its own queue, so two answers can stream side by side.
- Tool cards and plain `<AIMarkdown>` sections are not in the queue. They appear as soon as you render them.

Set `smoothCoordination={false}` on one section to let it reveal on its own, or `smoothTurnTaking={false}` on `<AIMarkdownDocuments>` to turn the queue off. A waiting section is released immediately. If its source has already ended, its text appears in one step.

[Reveal sections one after another](documents-and-references.md#reveal-sections-one-after-another) has a complete React and Vue example. The queue works the same way in both.

## API reference

This section uses the React names. The Vue props, event and composables do the same; see the [Vue reference](../reference/vue.md#composable-reference) for their types.

### `<AIMarkdownSmoothStream>` extra props

| Prop                 | Type                                     | Default      | Description                                                                                                        |
| -------------------- | ---------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------ |
| `smoothPacing`       | `'smooth' \| 'balanced' \| 'responsive'` | `'balanced'` | Pacing preset; may change during a stream                                                                          |
| `onSmoothDrained`    | `() => void`                             | —            | Called once per finished round that had hidden text. An inline function is safe but defeats the component's `memo` |
| `smoothWaiting`      | `boolean`                                | `false`      | Holds an empty section's place in the queue until input starts or completes empty                                  |
| `smoothCoordination` | `boolean`                                | `true`       | Takes turns with other smooth sections of the same document; `false` reveals independently                         |

All other props go to `<AIMarkdown>`. Turn-taking also needs an explicit `documentId` and an [`<AIMarkdownDocuments>`](documents-and-references.md#aimarkdowndocuments-props) wrapper whose `smoothTurnTaking` is on (the default).

### `useSmoothStream(options)`

```ts
function useSmoothStream(options: UseSmoothStreamOptions): UseSmoothStreamResult;

interface UseSmoothStreamResult {
  content: string;
  streaming: boolean;
  flush: () => void;
}
```

Import the hook and both types from `@ai-markdown/react`.

| Option      | Type                                   | Default and behavior                                                                                                    |
| ----------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `content`   | `string`                               | Required. The complete text received so far                                                                             |
| `streaming` | `boolean`                              | `false`. Whether the source is still producing                                                                          |
| `pacing`    | `SmoothStreamPacing`                   | `'balanced'`. May change during a stream                                                                                |
| `onDrained` | `() => void`                           | Called once per finished round that had hidden text. The latest function is used                                        |
| `now`       | `() => number`                         | Clock for tests, read when the hook first runs                                                                          |
| `schedule`  | `(callback: () => void) => () => void` | Frame scheduler for tests, read when the hook first runs. It must call back asynchronously and return a cancel function |

`content` is the visible prefix. `streaming` is true while the source is producing or text remains hidden. `flush` keeps the same identity and reveals the available text without stopping the source.

### `useDocumentSmoothStream(options)`

```ts
function useDocumentSmoothStream(options: UseDocumentSmoothStreamOptions): UseSmoothStreamResult;

interface UseDocumentSmoothStreamOptions extends UseSmoothStreamOptions {
  documentId?: string | undefined;
  waiting?: boolean | undefined;
}
```

The hook behind the component. It joins the document's queue when it has a non-empty `documentId` and runs under `<AIMarkdownDocuments>`. Otherwise it behaves like `useSmoothStream`. `waiting` is the hook form of `smoothWaiting`.

Keep `documentId` unchanged while mounted. While the section waits for its turn, `flush()` does nothing and `onDrained` cannot fire. If the text is regenerated during that wait, the reader only ever sees the final version, so its reveal does fire the callback.

<span id="outside-react"></span>

### `createSmoothStreamController(options)`

The hooks use a controller that needs neither React nor the DOM. Use it directly in another host:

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

`@ai-markdown/react` exports the same function and types.

| Member                | Effect                                                                                               |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `update(source)`      | Sets the full accumulated text. An append animates; the first call and any other change show at once |
| `finish()`            | Marks the end of the source and starts the finishing window. A later `update` resumes the stream     |
| `snap(source)`        | Shows `source` at once                                                                               |
| `flush()`             | Reveals the text that can be shown now, leaving out the last character of an open stream             |
| `subscribe(listener)` | Calls `listener` when the visible text changes and returns an unsubscribe function                   |
| `getVisible()`        | Returns the visible prefix                                                                           |
| `isDrained()`         | Whether the visible text equals the source                                                           |
| `dispose()`           | Cancels the pending frame and removes subscribers. A later call starts the controller again          |

<span id="advanced-numeric-control"></span>

#### Numeric options

Besides `pacing`, `now` and `schedule`, the controller accepts each `SmoothStreamPacingParams` field as an override: `bufferFactor`, `correctionTauMs`, `minCharsPerSecond`, `drainMs` and `maxLagMs`. `SMOOTH_STREAM_PACING_PRESETS` exports the preset values. `NaN` and `Infinity` fall back to the preset. A new `drainMs` applies the next time a stream finishes. `emaTauMs` is deprecated and has no effect.

<span id="why-this-composes-well-here"></span>
<span id="rendering-cost"></span>

## Performance

A reveal can update the text on every animation frame, more often than the network does. Each visible prefix extends the previous one, so the renderer can reuse finished blocks and parse mainly the unfinished end. Keep `blockMemo` and `incrementalParse` on (both are defaults).

A frame can still be expensive. A very long unfinished block, a `contentPreprocessors` function that scans the whole text, syntax highlighting, layout and your own components all add work. Some syntax forces a full parse. See [when incremental parsing falls back](incremental-rendering.md#incremental-parse-prefix-freeze), and [profile](incremental-rendering.md#profiling) with a message shaped like yours.

<span id="behavior-details"></span>
<span id="footguns"></span>
<span id="fix-common-problems"></span>

## Common problems

<span id="forgetting-to-flip-streaming-to-false"></span>

### The last character or the cursor never settles

`streaming` is still true. Set it to false on completion, error and cancellation, using the actual events of your transport. In a document with several smooth sections, one section that never finishes also keeps every later section hidden. Development builds warn when a section has waited about ten seconds behind another that shows no progress.

### Empty chunks awaiting their first input

An empty section with `streaming={false}` counts as a completed empty result and gives up its turn. If you mount sections before their input starts, set `smoothWaiting` from the first render:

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

Clear it when input starts, or when the request ends with no text. It shows no cursor and does not hold back text that arrives. It cannot reopen a section that has already finished; mount a new section with a new key for that.

### Chunks inserted out of mount order

Turns follow the order in which sections mounted. [`documentIndex`](documents-and-references.md#reorder-and-remove-sections) orders references and footnotes, not turns. A section inserted into the middle later joins the end of the queue and leaves a gap until the others finish. Give that section `smoothCoordination={false}`.

### `documentId` written twice on the manual path

`useDocumentSmoothStream` and the component you render each take a `documentId`. If they differ, nothing throws, but the section takes turns in one document and shares references in another. `AIMarkdownSmoothStream` passes one value to both.

### Recycling the actively-streaming chunk in a virtualized list

Unmounting the section that is currently revealing releases the next one. Scrolling back can then show both growing at once. Keep the active section mounted.

### Registry fanout with many sibling chunks

While a definition or footnote body is being revealed, each step updates the shared references of that document. Links and footnote marks update only when their own target or number changes, but every section renderer and the shared footer observe the update. Waiting sections add nothing. If this shows up in a profile with many mounted sections, use fewer sections, or a single renderer when the layout allows it.

### Disabling block-memo while smoothing

`blockMemo={false}` also turns off incremental parsing. Every frame then parses the whole message again.

<span id="stacking-a-second-pacing-layer"></span>

### Uneven pace

Uneven, elastic motion usually means the input is already paced. Feed the component the text as your transport received it.

<span id="reduced-motion-users"></span>

### Reduced motion

The library does not turn pacing off for `prefers-reduced-motion`, because the changing text is ordinary content. Choose the plain component when the reader prefers less motion:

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

The text still updates as it arrives. The [built-in cursor](streaming-cursor.md#check-reduced-motion) handles this preference in its own CSS.

<span id="asserting-on-wall-clock-timing-in-tests"></span>

### Control time in tests

Pass `now` and `schedule` to the hook or controller and advance time yourself. Waiting on real timers makes the test depend on the machine's speed.

Source: [controller](../../../../packages/engine/src/components/smoothStream/controller.ts), [React hook](../../../../packages/react/src/components/smoothStream/useSmoothStream.ts) and [document-aware hook](../../../../packages/react/src/components/smoothStream/useDocumentSmoothStream.ts).
