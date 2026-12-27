# Incremental rendering

React and Vue reuse finished blocks and the stable part of the parse tree by default. For app tuning, see [Performance](rendering-and-performance.md). The hooks and profiling examples below use React.

## Where the frameworks differ

| Stage                                | React                                                                | Vue                                                      |
| ------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------------- |
| Parsing and contribution preparation | Shared engine/core sessions                                          | Shared engine/core sessions                              |
| Block planning                       | Uses the core block planner with `blockMemo`                         | Uses the core block planner with `blockMemo`             |
| Framework conversion                 | Can reuse cached React blocks with `blockMemo` (default `true`)      | Skips unchanged blocks with `blockMemo` (default `true`) |
| Presentation                         | React typography and custom components; optional Mantine integration | Vue components, slots and application CSS                |

Both adapters ignore `incrementalParse` when `blockMemo` is false. Turning off `blockMemo` also disables shared references and footnotes across sections. Incremental parsing works independently of `streaming`.

## Block-level memoization

With `blockMemo` enabled, the React adapter takes these steps.

1. Parses the markdown to **mdast** (Markdown AST) and **hast** (HTML AST) in one unified pass.
2. Splits the hast into per-block units — each top-level child that maps 1:1 with an mdast block (paragraphs, headings, code blocks, lists, tables, …) plus an optional synthetic footnote section.
3. Memoizes each block's React subtree, keyed by:
   - `raw` (the source text of the block)
   - `occurrence` index (for blocks with identical text — e.g. multiple `---` HRs)
   - `ctx` digest (for blocks that depend on cross-block syntax like footnote refs / link defs)
   - `startOffset` and `startLine` (so identical content at different positions don't false-cache)

A cache hit returns the existing `ReactNode` and skips hast-to-JSX conversion. Descendants can still update through local state, context or external subscriptions.

### What invalidates a block

| Change                                                                   | Affects                                                                |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Block's raw text changes                                                 | Just that block                                                        |
| Block's position changes (lines/offset shift due to insertion before it) | Each repositioned block (position is part of the key)                  |
| A `customComponents` entry changes, such as a new component function     | All blocks                                                             |
| `urlTransform` reference changes                                         | All blocks                                                             |
| `sanitizeSchema` contents change                                         | All blocks                                                             |
| Footnote, link or image definition or reference changes                  | Blocks whose reference dependencies, footnote numbers or output change |
| Standard prose block (no refs/defs)                                      | Unaffected by ref/def changes elsewhere                                |

Appending a footnote leaves earlier plain paragraphs intact. Inserting text before an existing block can move it and invalidate its cache.

### Disabling block memoization

Set `blockMemo={false}` to opt out:

```tsx
<AIMarkdown content={c} blockMemo={false} />
```

Use this setting to diagnose a standalone renderer. Each new input is parsed in full. In the [React comparison](rendering-and-performance.md#compare-stable-and-inline-component-maps), switching from `stable` to `noMemo` keeps the component map fixed and increases `Link` renders per append from 0 to 100.

- **Standalone** - the completed Markdown should look the same. While a definition streams, disabling `blockMemo` also removes the hidden marker that positions the cursor.
- **Inside `AIMarkdownDocuments`** - the section renders independently. Keep `blockMemo` enabled for shared references and a single footnote list. To isolate parsing cost, disable only `incrementalParse`.

## Incremental parse (prefix-freeze)

> The `incrementalParse` prop (v1.x: `config.incrementalParseEnabled`) — default `true` since v1.8.0 (opt-in and experimental before that). Effective only when `blockMemo` is `true`.

With only block reuse enabled, `unified.parse` reads the full input on each content change. Incremental parsing can keep the trees for a stable prefix, parse the remaining text and join the results.

```tsx
// Disable only incremental parsing for comparison.
<AIMarkdown content={content} streaming={!done} incrementalParse={false} />
```

### The freeze boundary

A boundary is the last **confirmed blank line** (its terminating newline must exist — a trailing partial line may still receive characters) outside fenced code, additionally blocked by:

- **Unbalanced raw HTML / open `<!--` comment** — an unclosed container makes rehype-raw reparent every later sibling into it (the v1.5.1 swallow class), so prefix _text_ stability does not imply prefix _output_ stability.
- **Open `$$` flow math** — remark-math swallows blank lines until the closing delimiter.
- **List / footnote-definition / definition-list continuation context** — CommonMark lists are not terminated by blank lines (not even two); later indented lines retroactively extend them. With the `definitionList` plugin enabled, a `: description` line can additionally claim the paragraph above it **across one blank line**, so a single-blank candidate only settles once the next line is confirmed unable to become a `: ` line.
- **References** - a late `[label]:` or `[^label]:` definition can turn earlier text into a link or footnote. Link and footnote labels use separate namespaces and micromark's Unicode case folding.

React, Vue and the core session use optimistic references by default. An unresolved citation such as `[1]` can freeze. After each splice the engine compares the first effective definition of each label with the previous frame.

- If an append changes only a URL or title, the engine can re-render just the frozen blocks that cite that label. It checks that only those references changed and footnotes kept their numbering.
- If a definition appeared or disappeared, a citing block contains a definition, or the check fails, it parses the full input.
- With `incrementalParse: 'conservative'` (the L4 rule), the boundary stops before the first reference without a definition followed by a blank line. This is the default when calling the engine directly. Set `optimisticReferences: true` there to match the adapters.

The splice runs the tail through the same plugin chain and re-bases tail positions into document coordinates. Prefix link/image definitions are re-injected in front of the tail so its references still resolve, then stripped from the output. **Footnotes splice too** (v2): footnote numbering, footer membership/order, and backref ids are whole-document state inside mdast-util-to-hast, so the engine replays the prefix's footnote **event sequence** (definitions and references ×occurrence, in document order) at the tail head — the tail run's handlers rebuild that state exactly and regenerate the complete document footer, whose positions are then rewritten back into document coordinates (injected-def segments map per segment; tail-native ones take the ordinary shift). Sanitize-stripped prefix nodes (HTML comments, `<?…?>`, `<script>`) are handled by a separator-alignment model rather than a fallback. The contract — enforced by a dedicated falsification suite (`spliceEquivalence.test.ts`), not assumed — is that the spliced `{mdast, hast}` is **deep-equal, positions included**, to a full parse of the same content. Frozen blocks can still reuse their rendered output when their positions, dependencies and output shapes match.

**Split rendering** (`AIMarkdownDocuments`) appends placeholder definitions for labels supplied by other sections. The boundary scan reads only the section's own text.

- By default, adding or removing a placeholder triggers a full parse of this section. Changing only the URL for the same label in another section leaves the placeholder unchanged.
- Under L4, references to other sections always stay in the tail.

### Automatic fallback (when the flag does nothing)

Every frame re-checks a gate chain; any failure silently takes the ordinary full-parse path for that frame — output is always identical either way:

| Condition                                                                                                                                                                         | Why                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Earlier text changes, including [preprocessor](content-preprocessors.md) rewrites                                                                                                 | Usually requires a full parse. If opening a `$$` formula only removes trailing blank lines, a standalone message can still reuse its prefix |
| No freeze-safe boundary yet                                                                                                                                                       | e.g. one giant paragraph, an open fence/container since the start, or (L4 rule only) an unresolved reference pinning the taint              |
| A definition appeared or vanished, the phantom definitions changed, or a block citing a changed URL/title holds a definition or renders differently alone (optimistic references) | Frozen references were resolved against the previous frame's definitions                                                                    |
| A definition nested in a container (`> [a]: /url`, `> [^x]: …`) spanning the prefix                                                                                               | Its source cannot be re-injected verbatim with column fidelity — the frame full-parses (`uninjectable`)                                     |
| The prefix/tail hast layout falls outside the separator-alignment model                                                                                                           | Defensive escape hatch; the arbiter keeps the modeled set honest                                                                            |
| Plugin arrays / handlers / `documentId` changed identity                                                                                                                          | The engine's own deps check — wider than the block-memo cache flush                                                                         |

SSR always takes the full path (per-request state starts empty), so server output is untouched by the flag.

### Measured effect

In July 2026 the L4 experiment froze an average of 73–87% of the input across frames on the `llm-typical` fixtures and 64% on `cjk-mixed`.

In the [React 1.x development benchmarks](benchmark.md), incremental parsing reduced scan, parse and transform time by 83–94% on standalone inputs (84% with footnotes) and 26% on a short split message. With both optimizations enabled, median React commit time on the 16× input fell from 32.4 ms to 7.5 ms. For a later React and Vue measurement, see [Block reuse and incremental parsing](verification.md#block-reuse).

### Footguns

- **Boundary advancement lags one frame by design.** The splice boundary is `min(current, previous frame's)` — the previous boundary is the one whose stability the falsification property actually guarantees for the previous frame's trees. Don't "optimize" the `min` away: a shortcut reference rendered literal last frame must not be frozen the moment its definition arrives.
- **Under the L4 rule, unresolved references pin the boundary.** A `[text]` or `[^note]` whose definition hasn't arrived (and settled behind a blank line) holds the boundary below it — everything after re-parses each frame until it settles. In cross-chunk mode, refs to labels defined in OTHER chunks stay pinned permanently (their definitions never appear in this chunk's text). The optimistic default removes this cost; measured on 5/20/80 KB answers that cite `[1]` at the top without a definition, appended one block per frame, the last frame dropped from 4.5/18/74 ms to under 1 ms on the production build (Node 26, 2026-11; `scripts/review/optimistic-reference-evidence.mjs`).
- **Definitions written at the end cost little, except where they appear or vanish.** Under the optimistic default, a definition that streams in character by character changes its URL on every frame; the engine re-renders only the frozen blocks that cite it. On 20/80 KB answers whose reference list streams in at the end, such frames dropped from 22/78 ms (full parse) to 3.3/7.0 ms, and stay at 3.0–3.6 / 7.1–8.5 ms when the answer also holds a `<br>` in a table, inline HTML or footnotes, blocks the repair checks instead of parsing the frame in full (Node 26, 2026-11; `scripts/review/reference-url-experiment.mjs`). The frame where a definition first parses, and every frame of a title streamed on the definition's own line (the definition is void until its closing quote), are still full parses, as under L4. In cross-chunk mode, a frame where a sibling chunk introduces or drops a label this chunk references changes the phantom definitions and is a full parse, where L4 re-parses only the tail. The closer the suffix carries while this chunk ends inside an open code fence or `$$` block is not compared: it changes as each line ends but affects only the tail.
- The tail is parsed again on every update. Without a blank line, the tail may be the entire message.
- **Very long GFM tables parse quadratically, and a streaming table is one block.** The upstream table tokenizer (`micromark-extension-gfm-table` 2.1.1, pulled in by `remark-gfm`) rebuilds its event list per row, so parse time grows with the square of the row count. Measured in this repository with plain `remark-parse` + `remark-gfm` (Node 24, no ai-markdown code involved): 500 rows 69 ms, 1000 rows 151 ms, 2000 rows 533 ms, 4000 rows 2.1 s. The freeze boundary cannot split a table, so while a table is still streaming every appended row re-parses the whole table. The cost you see depends on row count, append cadence and device: at 500 rows each streamed row already re-parses for ~70 ms on a desktop CPU. If a model can emit long tables, split them into separate messages or documents (`<AIMarkdownDocuments>` chunks each parse only their own table) or paginate on the application side. The engine does not work around this upstream behaviour.

## Reference stability across props

React applies these policies before checking cache dependencies. A fresh object with equal contents can keep the previous reference.

| Prop                   | Stability-firewall policy                      | Best practice                                         |
| ---------------------- | ---------------------------------------------- | ----------------------------------------------------- |
| `content`              | Not in the table — strings deep-equal by value | Plain string, no special handling                     |
| `customComponents`     | `DEEP_EQUAL`                                   | Reuse component types and keep the map stable         |
| `contentPreprocessors` | `WARN_ONLY` — function array can't be compared | Module scope or dependency-correct memoization        |
| `urlTransform`         | `WARN_ONLY` — functions can't be deep-compared | Module scope or dependency-correct memoization        |
| `sanitizeSchema`       | `DEEP_EQUAL` backstop                          | Module scope **recommended**                          |
| `enginePlugins`        | `DEEP_EQUAL` (elements are module singletons)  | Module scope                                          |
| `metadata`             | `PASS_THROUGH` — deliberately exempted         | Doesn't affect block-memo (lives in separate context) |

(Policies come from the React adapter's `useStableRecord` table — the single stabilization boundary; see [Extending via a Sub-package](extending-via-subpackage.md) for how wrappers reuse it.)

### The function-valued exception (`urlTransform`, `contentPreprocessors`)

React passes `WARN_ONLY` values through unchanged. A new `urlTransform` function invalidates all rendered blocks. A new `contentPreprocessors` array reruns preprocessing, but equal output can preserve downstream caches. See [Keep options stable](rendering-and-performance.md#keep-options-stable).

Development builds emit a rate-limited `console.warn` after 3+ identity flips on a `WARN_ONLY` prop (and after 3+ deep-equal _restores_ on a `DEEP_EQUAL` prop — the caller is inlining objects and paying one comparison per frame). The warnings are dead-code-eliminated in production.

## The `useStableValue` hook

```ts
function useStableValue<T>(value: T): T;
```

Returns a referentially stable version of `value` by deep-comparing (via lodash `isEqual`) against the previous render's value. If equal, the previous reference is returned; otherwise the new value is captured.

Use it when you can't memoize a complex prop at the parent and want to break a chain of unnecessary re-renders downstream:

```tsx
import AIMarkdown, { useStableValue } from '@ai-markdown/react';

function MyChat({ content, rawMeta }: { content: string; rawMeta: { id: string } }) {
  const stableMeta = useStableValue(rawMeta);
  return <AIMarkdown content={content} metadata={stableMeta} />;
}
```

Cost: an `isEqual` on every render. Cheap for small objects; not cheap for arbitrary blobs. Don't apply blindly — use the existing reference if it's already stable.

## Profiling

Separate these stages when profiling; their cost depends on which paths are eligible:

1. Parsing and transforming — the full source on a fallback, or the unfrozen tail on a successful splice.
2. Walking mdast/hast to build the block plan — proportional to number of blocks.
3. Constructing React elements for cache misses, then React updates and browser layout. A small source delta can change a large block or reference context.

That is the full-parse baseline, not the complete current cost model. Incremental parsing can reduce (1) to the active tail, and retained-prefix planning can reduce repeated per-block work in (2). Top-level traversal, caller preprocessing, registry notifications, React work, and layout remain. A single growing paragraph can keep most of the source in the active tail.

If profiling shows `<AIMarkdown>` as the bottleneck:

1. Check that `customComponents`, `urlTransform`, `sanitizeSchema`, `enginePlugins`, `contentPreprocessors` are all module-scope or stable. Inline props are the most common cause of perf regressions.
2. Compare `incrementalParse={false}` first while keeping memoization enabled. Use `blockMemo={false}` only as a standalone diagnostic: it also disables incremental parsing and coordination, so it changes more than one variable.
3. Profile with React DevTools — a tree with most blocks under "Did not render" is healthy.

### Built-in stage timing (dev builds only)

React development builds with `blockMemo` enabled emit a [`performance.measure`](https://developer.mozilla.org/docs/Web/API/Performance/measure) entry for each stage that runs when the browser supports User Timing. Production builds omit these entries.

| Measure name                  | What it covers                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| `ai-markdown:stage:scan`      | Incremental-parse boundary detector, only when `incrementalParse` routes through the engine      |
| `ai-markdown:stage:parse`     | `unified.parse`: the full document, or only the tail when incremental parsing spliced this frame |
| `ai-markdown:stage:transform` | remark/rehype transformers, with the same full or tail split                                     |
| `ai-markdown:stage:build`     | Block-plan construction                                                                          |
| `ai-markdown:stage:render`    | Per-block render with cache lookup                                                               |

In the DevTools Performance panel, inspect the User Timing track. A `PerformanceObserver` can also filter `measure` entries by the `ai-markdown:stage:` prefix. The `render` stage covers block conversion and cache lookup only, so check React commits, layout and paint separately.

The engine leaves entries in the buffer, so `performance.getEntriesByType('measure')` can read them later. The Storybook profiler subscribes to stage timings directly and clears the buffer on reset.

### Validating output equivalence

`byteEquivalence.test.tsx` compares standalone HTML byte for byte on selected React fixtures. The `blockMemo` toggle tests use the baseline and default plugin configurations. For updates and shared references, see [Output consistency](verification.md#output-consistency).

## The streaming flag

```tsx
<AIMarkdown content={chunk} streaming={!done} />
```

`streaming` is a plain boolean exposed via the `useAIMarkdownState()` narrow hook. The React adapter uses the flag to mount the cursor slot, expose a source-tail signal, typeset unfinished formulas and, with [tail repair](incomplete-markdown.md#images), show the "Generating…" state of an unfinished image; custom components can also read it. Mantine uses it for code-display scheduling and diagram/language-detection behavior. The parser optimization gates are separate.

Since the v2 context split, a `streaming` flip wakes **only `useAIMarkdownState()` subscribers** — components that read other narrow hooks (`useAIMarkdownTheme()`, `useAIMarkdownBehaviors()`, …) no longer re-render on stream start/end. The aggregate `useAIMarkdown()` subscribes to all five contexts and _does_ re-render on every flip; keep it out of per-block components.

### Common uses

```tsx
import { useAIMarkdownState } from '@ai-markdown/react';

function CodeWithCopy({ children, onCopy }: { children?: React.ReactNode; onCopy: () => void }) {
  const { streaming } = useAIMarkdownState();
  return (
    <div>
      {!streaming && (
        <button type="button" onClick={onCopy}>
          Copy
        </button>
      )}
      <pre>{children}</pre>
    </div>
  );
}
```

- **Hide interactive UI while streaming** — copy buttons, edit buttons, expand buttons. Mid-stream code is rarely actionable.
- **Show typing/streaming cursor** at the end of partial content. Import `@ai-markdown/styles/markdown.css` or `@ai-markdown/styles/cursor.css` for the blinking dot and stalled ring. The cursor unmounts when `streaming === false`.
- **Throttle expensive renders and hold back errors** during streaming — e.g. the Mantine Mermaid block renders appended source at most once every `codeBlock.mermaidIntervalMs`, shows the source until the first successful render, keeps the last good diagram while a truncated source fails to parse, and reports a parse error only after one final render once streaming ends.
- **Defer heavy rehydration** — components that produce side effects (analytics, route prefetch) can skip while content is mutating.

### What `streaming` does NOT do

`streaming` leaves the Markdown grammar, plugins and sanitization rules unchanged. Block reuse and incremental parsing have their own controls. The cursor, formula previews, [unfinished image placeholders](incomplete-markdown.md#images) and Mantine code display respond to streaming state.

## Mantine code display cadence

Ordinary streaming code blocks coalesce appended display updates with `codeBlock.highlightIntervalMs` (default 50 ms). The first frame, static content, completion, replacements and language changes bypass the wait. A pending deadline is not postponed by further appends, so continuous input still makes progress. Set the interval to 0 for every input update; non-finite or negative values fall back to the default. Mermaid blocks have their own, longer interval, `codeBlock.mermaidIntervalMs` (default 300 ms), because each attempt is a synchronous diagram layout; once streaming ends, the final source renders unless the diagram on screen already came from it. Browser timers can fire later when the main thread is busy or a tab is backgrounded, so the interval is a scheduling target, not a hard latency guarantee.

The copy control reads the latest unformatted source independently of the displayed snapshot. Each block retains only its latest highlighting result, keyed by code, language, color scheme and highlighter function identity; outer adapter Provider renders therefore do not repeat identical highlighting. Adapter/theme changes still invalidate the result. Mermaid keeps its separate serial render queue.

Retained reference-bearing prefix blocks can reuse their block plans. Tail planning uses full-document reference context whenever the prefix contains references, preserving global context, ranks and occurrence counts. Raw HTML and definition ownership still use the conservative full planner. This reduces repeated per-block planning. The reference context is read from per-node lists the planner keeps across frames, so only new top-level nodes are walked; top-level array work remains.

## Separate performance from delivery semantics

Use the full accumulated source as `content`. If a network reader receives three pieces `"Hel"`, `"lo"`, and `" world"`, the renderer should normally receive `"Hel"`, `"Hello"`, and `"Hello world"`. Feeding only the latest piece is replacement, not append-only streaming. Likewise, a changing React key unmounts the instance and discards its caches even if the text is append-only.

Application batching can be a valid optimization when update frequency exceeds the useful paint cadence. It trades freshness for fewer updates; block memoization does not make that trade unnecessary. Measure arrival-to-display delay as well as pipeline time, and deliver the final accumulated value immediately when the transport completes. Do not use an unbounded debounce for a continuously active stream.

A smooth reveal intentionally adds visual updates between network arrivals. Its prefix often qualifies for incremental parsing, but a freeze-safe boundary is still required. A long unfinished fence, an unresolved early reference (under the L4 rule), a streaming definition, or a rewriting preprocessor can keep frames on the full path. “Append-only” is the first gate, not a guarantee that the whole frame is constant-time.

## Context and cache boundaries

Changing only `metadata` preserves the parse. React components that read it update. In Vue, blocks whose slots read it also render again.

Use `useStableRecord` to understand these policies, not to suppress real updates. `DEEP_EQUAL` restores a previous reference only for equal values; it cannot rescue a newly created component function. `WARN_ONLY` diagnoses identity churn without altering it. `PASS_THROUGH` leaves opaque metadata untouched. Keep expensive work inside custom renderers memoized by its actual input, and keep their subscriptions as narrow as practical.

## A repeatable investigation

1. Record package versions and the exact accumulated source sequence. Preserve replacements and completion events.
2. Measure the default standalone path with stable component and policy references.
3. Disable only `incrementalParse` to isolate parse reuse while keeping block memoization and coordination semantics available.
4. For standalone output, compare `blockMemo={false}` separately. Do not interpret this comparison as a coordinated-mode performance toggle.
5. Use stage timing to attribute parse/transform/plan/conversion cost, then a production browser workload to inspect layout and responsiveness.
6. Recheck correctness on the same frame sequence. A fast result that omitted content is a failed run.

The [historical benchmark tables](benchmark.md) record a specific development-build experiment. The [browser harness](../../../../benchmarks/README.md) measures published build entries and has explicit pacing and measurement limits. Neither supplies a universal frame-rate guarantee or proves that all cost is proportional to the newest token.
