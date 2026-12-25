# Performance

While content grows, `AIMarkdown` keeps finished blocks and parses mainly the new end. Block reuse and incremental parsing are on by default in React and Vue.

- **Block reuse** (`blockMemo`) - a finished block is not rendered again.
- **Incremental parsing** (`incrementalParse`) - only text that can still change is parsed.
- **Independent of `streaming`** - both also apply to other appended text.
- **Stable options required** - a new function or component on every render cancels the benefit.

<span id="find-the-expensive-stage"></span>

## Diagnose performance problems

| Symptom                                    | Cause                                             | Solution                                          |
| ------------------------------------------ | ------------------------------------------------- | ------------------------------------------------- |
| Finished paragraphs render on every update | An option is created during render                | [Keep options stable](#keep-options-stable)       |
| Work grows with the whole message          | Earlier text changes, not only the end            | [Append only](#append-only)                       |
| A long table or paragraph is slow          | One growing block is parsed again                 | [Avoid very long blocks](#avoid-very-long-blocks) |
| More updates than the browser can paint    | Many small network packets                        | [Batch updates](#batch-updates)                   |
| Markdown is fast, the page is slow         | Highlighting, diagrams, layout or your components | [Measure performance](#measure-performance)       |

<span id="per-render-closure-as-prop"></span>
<span id="footguns-1"></span>

## Keep options stable

Create component maps, plugin lists and functions once, outside render:

<!-- framework-tabs -->

**React**

```tsx
import AIMarkdown, { defaultUrlTransform, type UrlTransform } from '@ai-markdown/react';
import { AnswerLink } from './AnswerLink';

// ✅ Created once, when the module loads.
const components = { a: AnswerLink };
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);

export function Answer({ content }: { content: string }) {
  return <AIMarkdown content={content} customComponents={components} urlTransform={allowAppLinks} />;
}

// ⚠️ A new function on every render: all finished blocks render again.
export function SlowAnswer({ content }: { content: string }) {
  return <AIMarkdown content={content} urlTransform={(url, key, node) => defaultUrlTransform(url, key, node)} />;
}
```

**Vue**

```vue
<script setup lang="ts">
import AIMarkdown, { defaultUrlTransform, type UrlTransform } from '@ai-markdown/vue';
import AnswerLink from './AnswerLink.vue';

defineProps<{ content: string }>();
// ✅ Created once for this component.
const components = { a: AnswerLink };
const allowAppLinks: UrlTransform = (url, key, node) =>
  key === 'href' && url.startsWith('myapp:') ? url : defaultUrlTransform(url, key, node);
</script>

<template>
  <!-- ⚠️ Writing the function here instead would create a new one on every render. -->
  <AIMarkdown :content="content" :custom-components="components" :url-transform="allowAppLinks" />
</template>
```

<!-- /framework-tabs -->

| Option created on every render        | Effect                                                         |
| ------------------------------------- | -------------------------------------------------------------- |
| `urlTransform`                        | All finished blocks render again                               |
| `contentPreprocessors`                | The functions run again. Blocks stay if the result is equal    |
| `customComponents`, same components   | Compared on every update, blocks stay                          |
| `customComponents`, inline components | Elements are created again and lose their state and focus      |
| `sanitizeSchema`, `enginePlugins`     | Compared on every update, blocks stay                          |
| `metadata`                            | Only the [components that read it](metadata-context.md) update |

Development builds warn when an option keeps changing. If a value cannot be created outside render, keep it stable with `useStableValue`:

```tsx
import { useStableValue } from '@ai-markdown/react';

const metadata = useStableValue({ id: message.id, source: message.source });
```

<span id="compare-stable-and-inline-component-maps"></span>

### Comparison

This component renders 100 links and logs how many render again:

```tsx
import { useEffect, useState } from 'react';
import AIMarkdown, { type AIMarkdownCustomComponents } from '@ai-markdown/react';

let linkRenders = 0;

function Link({ href, children }: { href?: string; children?: React.ReactNode }) {
  linkRenders += 1;
  return <a href={href}>{children}</a>;
}

const STABLE: AIMarkdownCustomComponents = { a: Link };
const LONG_MESSAGE = Array.from({ length: 100 }, (_, i) => `Paragraph ${i} has a [link](/page/${i}).`).join('\n\n');

export function CompareComponentMaps({ inline }: { inline: boolean }) {
  const [content, setContent] = useState(LONG_MESSAGE);
  const components: AIMarkdownCustomComponents = inline ? { a: (props) => <Link {...props} /> } : STABLE;

  useEffect(() => {
    console.log(inline ? 'inline' : 'stable', linkRenders);
    linkRenders = 0;
  });

  return (
    <>
      <button type="button" onClick={() => setContent((text) => text + '\n\nOne more paragraph.')}>
        Append
      </button>
      <AIMarkdown content={content} streaming customComponents={components} />
    </>
  );
}
```

| Component map           | Link renders per append | Existing links |
| ----------------------- | ----------------------- | -------------- |
| Created once            | 0                       | Kept           |
| Created on every render | 100                     | Replaced       |

The HTML is the same in both cases. Turn Strict Mode off first, because it renders twice and changes the counts.

<span id="disabling-block-memo-as-a-perf-fix"></span>

## Append only

Pass the complete text so far and add only to its end.

- A preprocessor that changes earlier text makes the whole message parse again.
- An open code fence or list stays in the part that is parsed again.
- Do not append a cursor character. Use the [streaming cursor](streaming-cursor.md).
- Keep `blockMemo` and `incrementalParse` on. Turning off `blockMemo` also turns off incremental parsing and [shared references](documents-and-references.md).

<span id="building-a-giant-single-block-document"></span>

## Avoid very long blocks

A growing block is parsed again on every update.

- **Long tables** - every new row parses the whole table again, and the time for one parse grows with the square of the row count. The parser alone took 69 ms for one parse of 500 rows, 151 ms for 1,000 and 533 ms for 2,000. Ask the model for shorter tables, or for several tables that each have a header.
- **Text without blank lines** - several thousand words in one paragraph are one block. Ask the model for paragraphs.

<span id="mistaking-streaming-for-an-in-progress-signal-that-pauses-rendering"></span>
<span id="streaming-patterns"></span>
<span id="approach-a--single-aimarkdown-with-growing-content"></span>
<span id="approach-b--chunked-with-aimarkdowndocuments"></span>
<span id="variant-streaming-cursor"></span>

## Batch updates

Collect small pieces for a fixed time, and show the last one at once:

```ts
let latest = '';
let timer: ReturnType<typeof setTimeout> | undefined;

export function push(content: string, done: boolean, show: (content: string) => void) {
  latest = content;
  if (done) {
    clearTimeout(timer);
    timer = undefined;
    show(latest);
  } else {
    timer ??= setTimeout(() => {
      timer = undefined;
      show(latest);
    }, 50);
  }
}
```

- Do not use a debounce that restarts with every piece. A steady stream would show nothing.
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
  const sorted = times.slice(1).sort((a, b) => a - b); // The first update also mounts the component.
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
  return { total: sorted.reduce((sum, time) => sum + time, 0), median: at(0.5), p95: at(0.95) };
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

Set `streaming` to `false` afterwards. The times cover parsing and rendering, not layout, paint or smooth output.

### 2. Keep everything else fixed

- Use a production build, the same device and the same browser.
- Include your CSS, custom components and highlighter.
- Change one thing at a time. Discard the first run and repeat several times.

<span id="3-find-where-the-time-goes"></span>

### 3. Analyze the timing

Record the replay in the browser's Performance panel. The `answer-update-*` marks show where each update starts. Then change one factor:

| To measure          | Change                                     |
| ------------------- | ------------------------------------------ |
| Incremental parsing | `incrementalParse={false}`                 |
| Highlighting        | Remove the highlighter                     |
| Diagrams            | Remove the diagram fences from the content |
| Your components     | Remove `customComponents`                  |

Do not start with `blockMemo={false}`, because it changes several things at once. In React development builds, [stage timing](incremental-rendering.md#built-in-stage-timing-dev-builds-only) separates parsing from rendering.

### 4. Check the output, then record the times

Compare the final text, links, footnotes and code first. Different output means that the times cannot be compared. Then record:

- adapter version, features, device, browser and build
- time to the first visible result
- later updates, median and P95
- longest blocking task
- number of runs and their spread

A difference smaller than the spread between runs is not a result.

### 5. Compare with a reference

A [test message of 20,000 characters](verification.md#block-reuse) took 1.6–1.7 ms per update (median) and about 6 ms (P95) on a fast laptop. With block reuse off, it took about 11 ms and 20 ms. An update that stays below 16 ms fits into one frame at 60 Hz.

<span id="what-incremental-parsing-saves"></span>
<span id="what-the-adapters-share"></span>
<span id="where-the-frameworks-differ"></span>
<span id="keep-update-costs-visible"></span>
<span id="continue-with-measured-guidance"></span>

## Related pages

- [Validation and measurements](verification.md)
- [Incremental rendering](incremental-rendering.md)
- [Run benchmarks](benchmarking.md)
