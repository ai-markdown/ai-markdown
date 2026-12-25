# Measure rendering costs in your app

To find out why a long answer feels slow, or whether an upgrade helped, replay one real message under fixed conditions. Record the final output, the first visible result and the later updates. This page covers measurements in your own app. For results the project has already recorded, see [Validation and measurements](verification.md). To run the repository's tools, see [Run benchmarks](benchmarking.md).

<span id="measure-your-app"></span>

## Measure one real message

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

### 3. Find where the time goes

Record the replay in the browser's Performance panel. The `answer-update-*` marks show where each update starts, and the panel separates scripting from layout and paint. Then change one factor and replay:

| Question                               | Change only this                              | What the difference shows                                                         |
| -------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------- |
| Does reusing earlier parsing help?     | Set `incrementalParse` to `false`             | The cost of parsing the whole message on each update                              |
| Is highlighting the slow part?         | Remove your highlighter                       | The highlighter and the extra elements it creates                                 |
| Are diagrams the slow part?            | Replay the message without its diagram fences | Diagram loading, drawing and layout                                               |
| Are your own components the slow part? | Remove `customComponents`                     | Your components, and any repeated work from passing a new mapping on every render |

Do not start by turning off `blockMemo`. That also disables incremental parsing and shared references, so it changes several things at once. In React development builds, [stage timing](streaming-and-performance.md#built-in-stage-timing-dev-builds-only) splits parsing from planning and rendering. Use it to locate a cost, not as a production time.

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

## What incremental parsing saves

Incremental parsing reduces repeated parsing work while a document grows. It does not make all rendering work proportional to the newest transport delta. Measure parsing, framework rendering and application work separately.

## What the adapters share

React and Vue use the same engine and core pipeline sessions. The client adapters enable `incrementalParse` by default. A verified prefix can be retained while an unfinished tail is parsed again; configuration changes or source replacement can invalidate retained state. Server rendering uses the full pipeline.

Built-in preprocessing has append-aware paths, but a custom content preprocessor receives the complete string. A whole-string regular expression still scans a growing document even when parsing can reuse its prefix.

## Where the frameworks differ

| Stage                                | React                                                                | Vue                                                      |
| ------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------------- |
| Parsing and contribution preparation | Shared engine/core sessions                                          | Shared engine/core sessions                              |
| Block planning                       | Uses the core block planner                                          | Uses the core block planner with `blockMemo`             |
| Framework conversion                 | Can reuse cached React blocks with `blockMemo` (default `true`)      | Skips unchanged blocks with `blockMemo` (default `true`) |
| Presentation                         | React typography and custom components; optional Mantine integration | Vue components, slots and application CSS                |

Both adapters ignore `incrementalParse` when `blockMemo` is false. Turning off `blockMemo` also disables cross-chunk reference and footnote coordination. Incremental parsing works independently of the `streaming` flag.

## Keep update costs visible

1. Start with one accumulated string per message. Extra renderers introduce coordination and framework work; they are a layout decision, not an automatic optimization.
2. Keep plugin arrays, schemas and callbacks stable until their meaning changes. Treat shared policy objects as immutable.
3. Watch for a growing table or another unfinished construct. It can leave a large tail to process on each update.

## Continue with measured guidance

- [Validation and measurements](verification.md): what the project has checked, with the conditions and limits of each result.
- [Run benchmarks](benchmarking.md): the repository's tools for comparing two builds.
- [React incremental rendering](streaming-and-performance.md): cache invalidation, stable props and profiling.
- [Mantine streaming code](../reference/react-mantine.md#streaming-code-source-display-and-asynchronous-work): source, displayed code and asynchronous presentation work.
- [Benchmark record](benchmark.md): measurements for the specific historical versions and workloads recorded there; these are not current-version performance promises.
- [Soak coverage](soak-coverage.md): how contributors check equivalence and exercise stateful optimizations.
