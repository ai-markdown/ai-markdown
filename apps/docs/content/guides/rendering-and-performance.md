# Performance

A long answer grows many times a second. The renderer therefore keeps finished blocks as they are and parses mainly the new end. Both are on by default. This page helps you find what is slow in your own page and keep those savings.

<span id="find-the-expensive-stage"></span>

## Diagnose performance problems

Record one slow update in the browser's Performance panel, then start with the row that matches:

| What you see                                       | Likely cause                                          | What to do                                                                     |
| -------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------ |
| Finished paragraphs render again on every update   | An option is a new object or function each time       | [Keep options stable](#keep-options-stable)                                    |
| Only a long table or an unbroken paragraph is slow | One growing block is parsed again and again           | [Limit very long blocks](#avoid-very-long-blocks)                              |
| Work grows with the whole message                  | The text is changed before its end, not only extended | [Append only](#append-only)                                                    |
| Markdown is fast, but the page still stutters      | Highlighting, diagrams, layout or your own components | [Measure one message](#measure-one-real-message) and remove one part at a time |
| The page updates far more often than it can paint  | Many small network packets                            | [Update less often](#batch-updates)                                            |

<span id="per-render-closure-as-prop"></span>
<span id="footguns-1"></span>

## Keep options stable

Finished blocks are reused only while the options stay the same. Create component maps, plugin lists and functions once, outside render:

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

| Option                                             | If you create it on every render                                                             |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `urlTransform`                                     | All finished blocks render again, because functions cannot be compared                       |
| `contentPreprocessors`                             | Your functions run again over the whole text. Finished blocks stay if the result is the same |
| `customComponents` with the same components        | Recognized as equal, but compared on every update                                            |
| `customComponents` with a component defined inline | Every element is created anew, and state and focus inside it are lost                        |
| `sanitizeSchema`, `enginePlugins`                  | Recognized as equal, but compared on every update                                            |
| `metadata`                                         | Updates only the [components that read it](metadata-context.md)                              |

Development builds print a warning when an option keeps changing. If you cannot keep a value stable in the parent, `useStableValue` returns the previous one while the content is equal.

<span id="compare-stable-and-inline-component-maps"></span>

### Comparison

This React component renders 100 paragraphs with one link each, and counts how often a link renders:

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

Press Append in both versions, outside Strict Mode:

| Component map           | Link renders for each append | Existing links |
| ----------------------- | ---------------------------- | -------------- |
| Created once            | 0                            | Kept           |
| Created on every render | 100                          | Replaced       |

The HTML is the same in both, so comparing the output does not reveal the extra work.

<span id="disabling-block-memo-as-a-perf-fix"></span>

## Append only

Pass the complete text so far, and only add to its end. A change near the start, such as a preprocessor that rewrites the whole text, means that the whole message is parsed again. Text that is not finished, such as an open code fence, also stays in the part that is parsed again. Never add a cursor character to `content`; use the [streaming cursor](streaming-cursor.md).

Keep `blockMemo` and `incrementalParse` on. Turning off `blockMemo` also turns off incremental parsing and [shared references](documents-and-references.md). It is a tool for finding a bug, not a way to speed up a page.

<span id="building-a-giant-single-block-document"></span>

## Avoid very long blocks

A block that is still growing cannot be reused. Two cases matter:

- **Long tables.** The time to parse a table grows with the square of its rows. In a test with the underlying parser alone, 500 rows took 69 ms, 1,000 rows 151 ms and 2,000 rows 533 ms, and that repeats for every new row. Ask your model for shorter tables, or [split the answer](documents-and-references.md) between tables.
- **Text without blank lines.** A single paragraph of many thousand words is one block. Ask for paragraphs.

<span id="mistaking-streaming-for-an-in-progress-signal-that-pauses-rendering"></span>
<span id="streaming-patterns"></span>
<span id="approach-a--single-aimarkdown-with-growing-content"></span>
<span id="approach-b--chunked-with-aimarkdowndocuments"></span>
<span id="variant-streaming-cursor"></span>

## Batch updates

If text arrives in many tiny pieces, collect them for a short, fixed time, such as 50 ms, and always pass on the last piece at once when the answer ends. Don't use a debounce that restarts with every piece, or a steady stream shows nothing. To make text appear evenly instead, use [smooth output](smooth-streaming.md).

Code blocks already do this for highlighting, with `highlightIntervalMs`, and diagrams with `mermaidIntervalMs`.

<span id="measure-your-app"></span>
<span id="measure-one-real-message"></span>

## Measure performance

### 1. Replay the same input

Save the accumulated text and arrival time of each update from a real answer. Then feed them back at the same pace. Changing the pace changes how many updates the browser handles, so two runs with different pacing cannot be compared.

```ts
export interface Frame {
  at: number; // milliseconds since the first update
  content: string; // everything received so far, not the latest piece
}

export async function replay(frames: Frame[], show: (content: string) => void) {
  const start = performance.now();
  for (const [index, { at, content }] of frames.entries()) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, start + at - performance.now())));
    performance.mark(`answer-update-${index}`);
    show(content);
  }
}
```

In `show`, set the state that you pass to `content`. Keep `streaming` on during the replay and turn it off after `replay` resolves, as your app does. If you use smooth output, also wait for the text to finish appearing.

### 2. Keep everything else fixed

Use a production build, the same device and browser, and the same enabled features. Include your real CSS, custom components, highlighter and providers. Change one thing at a time, such as the adapter version. Discard a warm-up run, then repeat several times.

<span id="3-find-where-the-time-goes"></span>

### 3. Analyze the timing

Record the replay in the browser's Performance panel. The `answer-update-*` marks show where each update starts, and the panel separates scripting from layout and paint. Then change one factor and replay:

| Question                               | Change only this                              | What the difference shows                                                         |
| -------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------- |
| Does reusing earlier parsing help?     | Set `incrementalParse` to `false`             | The cost of parsing the whole message on each update                              |
| Is highlighting the slow part?         | Remove your highlighter                       | The highlighter and the extra elements it creates                                 |
| Are diagrams the slow part?            | Replay the message without its diagram fences | Diagram loading, drawing and layout                                               |
| Are your own components the slow part? | Remove `customComponents`                     | Your components, and any repeated work from passing a new mapping on every render |

Do not start by turning off `blockMemo`. That also disables incremental parsing and shared references, so it changes several things at once. In React development builds, [stage timing](incremental-rendering.md#built-in-stage-timing-dev-builds-only) splits parsing from planning and rendering. Use it to locate a cost, not as a production time.

### 4. Check the output, then record the times

First confirm that the final text, links, footnotes and code are the same. If they differ, the two runs did different work and their times cannot be compared.

| Record                           | Before | After |
| -------------------------------- | ------ | ----- |
| Adapter version and features     |        |       |
| Device, browser and build        |        |       |
| Final output matches expectation |        |       |
| First visible result             |        |       |
| Later updates, median and P95    |        |       |
| Longest blocking task            |        |       |
| Number of runs and their spread  |        |       |

If the difference is smaller than the spread between repeated runs, treat the result as undecided and collect more runs.

<span id="what-incremental-parsing-saves"></span>
<span id="what-the-adapters-share"></span>
<span id="where-the-frameworks-differ"></span>
<span id="keep-update-costs-visible"></span>
<span id="continue-with-measured-guidance"></span>

## Related pages

- [Validation and measurements](verification.md): what the project has measured, with conditions and limits.
- [Incremental rendering](incremental-rendering.md): how reuse works, when it falls back, and stage timing.
- [Run benchmarks](benchmarking.md): compare two builds with the repository's tools.
