# Performance

While content grows, `AIMarkdown` keeps finished blocks and parses mainly the new end. Block reuse and incremental parsing are on by default in React and Vue.

- **Block reuse** (`blockMemo`) - skips rendering blocks whose inputs are unchanged.
- **Incremental parsing** (`incrementalParse`) - reuses the stable prefix when possible.
- **Independent of `streaming`** - both also apply to other appended text.
- **Stable options** - keep component types and `urlTransform` stable between updates.

<span id="find-the-expensive-stage"></span>

## Diagnose performance problems

| Symptom                                    | Cause                                         | Solution                                                          |
| ------------------------------------------ | --------------------------------------------- | ----------------------------------------------------------------- |
| Finished paragraphs render on every update | A new component type, callback or message key | [Keep options stable](#keep-options-stable)                       |
| Work grows with the whole message          | Earlier text changes                          | [Append only](#append-only)                                       |
| Appends alone get slower                   | A custom preprocessor scans the whole string  | [Check full-text operations](content-preprocessors.md#guidelines) |
| A long table or paragraph is slow          | One growing block is parsed again             | [Avoid very long blocks](#avoid-very-long-blocks)                 |
| More updates than the browser can paint    | Many small network packets                    | [Batch updates](#batch-updates)                                   |
| Parsing is fast, rendering is slow         | Your components, highlighter or diagrams      | [Measure each separately](#measure-performance)                   |
| DOM updates are fast, scrolling stutters   | Browser layout or paint                       | Check the Performance panel                                       |

<span id="per-render-closure-as-prop"></span>
<span id="footguns-1"></span>

## Keep options stable

Create component maps, plugin lists and functions outside render. For [custom protocols](url-sanitization.md#custom-protocols), keep both `sanitizeSchema` and `urlTransform` stable.

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/react';

const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} sanitizeSchema={schema} urlTransform={allowAppLinks} />;
}

// This wrapper creates a new function on every render.
export function SlowAnswer({ content }: { content: string }) {
  return (
    <AIMarkdown
      content={content}
      sanitizeSchema={schema}
      urlTransform={(url, key, node) => allowAppLinks(url, key, node)}
    />
  );
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { defaultUrlTransform, extendSanitizeSchema, type UrlTransform } from '@ai-markdown/vue';

defineProps<{ content: string }>();
const schema = extendSanitizeSchema((draft) => {
  draft.protocols!.href!.push('myapp');
});
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);
</script>

<template>
  <AIMarkdown :content="content" :sanitize-schema="schema" :url-transform="allowAppLinks" />
</template>
```

<!-- /framework-tabs -->

| Option created on every render        | Effect                                                                            |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| `urlTransform`                        | All finished blocks render again                                                  |
| `contentPreprocessors`                | The functions run again. Blocks stay if the result is equal                       |
| `customComponents`, same components   | Compared on every update, blocks stay                                             |
| `customComponents`, inline components | Elements are created again and lose their state and focus                         |
| `sanitizeSchema`, `enginePlugins`     | Equal values keep the cache but require a comparison                              |
| `metadata`                            | [Consumers](metadata-context.md) update, including Vue blocks whose slots read it |

In React, `useStableValue` reuses the previous object when its contents are equal. Development builds warn about repeated changes to certain options.

```tsx
import { useStableValue } from '@ai-markdown/react';

function useMessageMetadata(message: { id: string; source: string }) {
  return useStableValue({ id: message.id, source: message.source });
}
```

<span id="compare-stable-and-inline-component-maps"></span>

### Comparison

Mount one copy of this React example in a production build. Click **Append** and check the console for the number of links rendered again.

```tsx
import { useEffect, useState } from 'react';
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

let linkRenders = 0;

const Link = (({ node, ...props }) => {
  linkRenders += 1;
  return <a {...props} />;
}) satisfies NonNullable<AIMarkdownCustomComponents['a']>;

const STABLE: AIMarkdownCustomComponents = { a: Link };
const LONG_MESSAGE = Array.from({ length: 100 }, (_, i) => `Paragraph ${i} has a [link](/page/${i}).`).join('\n\n');

type Mode = 'stable' | 'newMap' | 'newComponent' | 'noMemo';

export function CompareComponentMaps({ mode = 'stable' }: { mode?: Mode }) {
  const [content, setContent] = useState(LONG_MESSAGE);
  let components = STABLE;
  if (mode === 'newMap') components = { a: Link };
  if (mode === 'newComponent') components = { a: (props) => <Link {...props} /> };

  useEffect(() => {
    console.log(mode, linkRenders);
    linkRenders = 0;
  });

  return (
    <>
      <button type="button" onClick={() => setContent((text) => text + '\n\nOne more paragraph.')}>
        Append
      </button>
      <AIMarkdown content={content} streaming customComponents={components} blockMemo={mode !== 'noMemo'} />
    </>
  );
}
```

| `mode`         | What changes on each render                 | Link renders per append | Existing DOM links |
| -------------- | ------------------------------------------- | ----------------------- | ------------------ |
| `stable`       | Same map and component                      | 0                       | Kept               |
| `newMap`       | New map, same `Link`                        | 0                       | Kept               |
| `newComponent` | New component function                      | 100                     | Replaced           |
| `noMemo`       | Same map and component, `blockMemo={false}` | 100                     | Kept               |

<span id="streaming-patterns"></span>
<span id="approach-a--single-aimarkdown-with-growing-content"></span>
<span id="approach-b--chunked-with-aimarkdowndocuments"></span>
<span id="variant-streaming-cursor"></span>
<span id="disabling-block-memo-as-a-perf-fix"></span>

## Append only

Pass all text received so far to the same component. Changing its `key` on each update discards the cache. For messages with tool cards, see [When to split](documents-and-references.md#when-to-split).

- A preprocessor that changes earlier text makes the whole message parse again.
- An open code fence or list stays in the part that is parsed again.
- Do not append a cursor character. Use the [streaming cursor](streaming-cursor.md#usage).
- Keep `blockMemo` and `incrementalParse` on. Turning off `blockMemo` also turns off incremental parsing and [shared references](documents-and-references.md).

<span id="building-a-giant-single-block-document"></span>

## Avoid very long blocks

A growing block is parsed again on every update.

- **Long tables** - every new row parses the whole table again, and the time for one parse grows with the square of the row count. The parser alone took 69 ms for one parse of 500 rows, 151 ms for 1,000 and 533 ms for 2,000. Ask the model for shorter tables, or for several tables that each have a header.
- **Text without blank lines** - several thousand words in one paragraph are one block. Ask the model for paragraphs.

<span id="mistaking-streaming-for-an-in-progress-signal-that-pauses-rendering"></span>

## Batch updates

Use a separate timer for each request with `const { push, dispose } = createBatcher(show)`. Pass all text received so far to `push(content)`. After 50 ms the timer displays the latest value.

```ts
export function createBatcher(show: (content: string) => void) {
  let latest = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  function dispose() {
    closed = true;
    clearTimeout(timer);
  }

  function push(content: string, done = false) {
    if (closed) return;
    latest = content;
    if (done) {
      dispose();
      show(latest);
      return;
    }
    timer ??= setTimeout(() => {
      timer = undefined;
      show(latest);
    }, 50);
  }

  return { push, dispose };
}
```

- Call `push(content, true)` on completion to show the final text immediately. Call `dispose()` before retrying or unmounting to discard pending work.
- Keep the first deadline. Restarting the timer on every piece can delay display indefinitely.
- For text that appears evenly, use [smooth output](smooth-streaming.md) instead.
- Code highlighting and diagrams are already batched, with `highlightIntervalMs` and `mermaidIntervalMs`.

<span id="measure-your-app"></span>
<span id="measure-one-real-message"></span>

## Measure performance

### 1. Replay the same input

Save the text and arrival time of each update from a real answer, and replay them at the same pace:

```ts
export interface Frame {
  at: number; // milliseconds since the first update
  content: string; // everything received so far, not the latest piece
}

export async function replay(frames: Frame[], show: (content: string) => void | Promise<void>) {
  const times: number[] = [];
  const start = performance.now();
  for (const [index, { at, content }] of frames.entries()) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, start + at - performance.now())));
    performance.mark(`answer-update-${index}`);
    const before = performance.now();
    await show(content);
    times.push(performance.now() - before);
  }
  return times;
}

export function summarize(times: number[]) {
  const total = times.reduce((sum, time) => sum + time, 0);
  const later = times.slice(1).sort((a, b) => a - b);
  const mid = Math.floor(later.length / 2);
  const median = later.length ? (later[mid]! + later[Math.floor((later.length - 1) / 2)]!) / 2 : null;
  const p95 = later[Math.ceil(later.length * 0.95) - 1] ?? null;
  return { first: times[0] ?? null, total, median, p95 };
}
```

`show` must finish when the page is updated:

<!-- framework-tabs -->

**React**

```tsx
import { flushSync } from 'react-dom';

const times = await replay(frames, (content) => flushSync(() => setContent(content)));
console.log(summarize(times));
```

**Vue**

```ts
import { nextTick } from 'vue';

const times = await replay(frames, async (next) => {
  content.value = next;
  await nextTick();
});
console.log(summarize(times));
```

<!-- /framework-tabs -->

Set `streaming` to `false` afterwards. `total` sums all updates through the DOM commit, including `first`. Median and P95 cover later updates. Measure deferred previews, layout, paint and smooth output separately.

### 2. Keep everything else fixed

- Use a production build, the same device and the same browser.
- Include your CSS, custom components and highlighter.
- Change one thing at a time. Discard the first run and repeat several times.

<span id="3-find-where-the-time-goes"></span>

### 3. Analyze the timing

Record the replay in the browser's Performance panel. The `answer-update-*` marks show where each update starts. Then change one factor:

| To measure          | Change                                             |
| ------------------- | -------------------------------------------------- |
| Incremental parsing | `incrementalParse={false}`                         |
| Highlighting        | Remove the highlighter                             |
| Diagrams            | Disable diagram rendering and keep the same fences |
| Your components     | Remove `customComponents`                          |

Do not start with `blockMemo={false}`, because it changes several things at once. In React development builds, [stage timing](incremental-rendering.md#built-in-stage-timing-dev-builds-only) separates parsing from rendering.

### 4. Check the output, then record the times

For equivalent settings, check that the final text, links, footnotes and code match. Disabling a feature helps locate the cost, but changes the output. Record the following for each run.

- adapter version, features, device, browser and build
- first visible result in the Performance panel
- later updates, median and P95
- longest blocking task
- number of runs and their spread

A difference smaller than the spread between runs is not a result.

### 5. Compare with a reference

For the [20,000-character message](verification.md#block-reuse), the median update took 1.6–1.7 ms and P95 was about 6 ms. With block reuse off, those times were about 11 ms and 20 ms.

At 60 Hz, layout, paint and other scripts share the same 16.7 ms frame budget. Check actual frame intervals in the Performance panel.

<span id="what-incremental-parsing-saves"></span>
<span id="what-the-adapters-share"></span>
<span id="where-the-frameworks-differ"></span>
<span id="keep-update-costs-visible"></span>
<span id="continue-with-measured-guidance"></span>

## Related pages

- [Validation and measurements](verification.md)
- [Incremental rendering](incremental-rendering.md)
- [Run benchmarks](benchmarking.md)
