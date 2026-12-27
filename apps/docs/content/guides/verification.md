# Validation and measurements

What the repository tests, the numbers it has measured, and the conditions of each result.

| Topic                                                         | Type            | Version                               | Covers                               |
| ------------------------------------------------------------- | --------------- | ------------------------------------- | ------------------------------------ |
| [Output consistency](#output-consistency)                     | Test method     | Current source                        | Engine, Core, React, Vue             |
| [Performance between versions](#performance-between-versions) | Test method     | Any two builds                        | React against React, Vue against Vue |
| [Block reuse](#block-reuse)                                   | Measured result | Source after 3.13.2, 2026-12-25       | React, Vue                           |
| [Formula preview](#formula-preview)                           | Measured result | 3.13.0 candidate, 2026-12-20          | React, Vue, React + Mantine          |
| [Code language detection](#code-language-detection)           | Measured result | Table of 2026-09-18, build not stated | `code-language-detector`             |

A test method does not state that a version passed. The [July 2026 benchmark](benchmark.md) is a historical record of 1.x development builds.

<span id="update-correctness"></span>
<span id="does-the-text-stay-correct-after-many-updates"></span>
<span id="choose-evidence"></span>
<span id="find-the-evidence-for-your-situation"></span>

## Output consistency

React and Vue session tests render the same input in two ways. After each step, they compare the visible output, including text, link targets and footnotes.

| Render         | Input                                                                     |
| -------------- | ------------------------------------------------------------------------- |
| Kept mounted   | Every step: appends, rewrites, added, removed and moved sections          |
| Mounted afresh | Current input only, with `incrementalParse` off and no cache carried over |

- The fresh render disables `blockMemo` only for standalone messages. Inside `AIMarkdownDocuments` it stays on so sections can share definitions and footnotes.
- The suite also checks the share of blocks reused across all sessions.
- Both renders share code, so they can share a mistake. Some expected results are written by hand.
- Mantine, server rendering and hydration have separate tests.

The [soak coverage map](soak-coverage.md) lists each optimization with its test.

<span id="try-it-with-one-rewritten-answer"></span>
<span id="why-compare-with-a-fresh-render"></span>

### Example: rewritten content

Replay these frames to test your own setup. Message A has two sections with one `documentId`, and message B has another ID. All are inside one `AIMarkdownDocuments`.

| Frame | Message A, section 1 | Message A, section 2  | Message B            | Expected result                     |
| ----- | -------------------- | --------------------- | -------------------- | ----------------------------------- |
| 1     | `See the [route][r]` | `Details follow.`     | `Another [route][r]` | No links, the brackets show as text |
| 2     | unchanged            | add `[r]: /route-a`   | unchanged            | A links to `/route-a`, B is text    |
| 3     | unchanged            | use `[r]: /route-b`   | unchanged            | A links to `/route-b`               |
| 4     | unchanged            | remove the definition | unchanged            | The brackets return in A            |
| 5     | unchanged            | unchanged             | add `[r]: /only-b`   | B links to `/only-b`, A stays text  |

Leave a blank line before each definition.

<span id="version-comparison"></span>
<span id="does-an-upgrade-slow-the-same-adapter-down"></span>

## Performance between versions

`pnpm bench:sentinel` compares two builds on the same machine in the same Chromium instance.

<span id="run-both-versions-under-the-same-conditions"></span>

### Test conditions

- Both receive the same content in the same 64 updates and must produce the same text.
- The content is medium prose, long prose, a fenced code block, and references defined in another section.
- React commits each update with `flushSync` and Vue waits for `nextTick`. Timing includes pending effects and layout.
- After a warm-up, the check compares median total time across six runs per build. The spread is the larger of the two sample ranges.
- Network timing, smooth output, frame rate and input delay are excluded.

<span id="what-the-result-can-tell-you"></span>

### Interpretation

| Result       | Meaning                                          | Next step                                  |
| ------------ | ------------------------------------------------ | ------------------------------------------ |
| Pass         | No large slowdown in these four cases            | Measure your longest message               |
| Regression   | Slowdown exceeds 30%, 30 ms and twice the spread | Find the affected content before upgrading |
| Inconclusive | Over the limit, but the samples vary too much    | Run again on an idle machine               |

The numbers do not compare React with Vue. See the [method](../../../../benchmarks/sentinel/README.md) and [Run benchmarks](benchmarking.md).

<span id="block-reuse"></span>

## Block reuse and incremental parsing

On 2026-12-25 a local test replayed one growing message with the defaults and with `blockMemo={false}`, which also disables incremental parsing. The exact input and runner are not in the repository, so the benchmark commands cannot reproduce this table.

| Framework | Setting         | All updates | Range of 3 runs | Median per update | P95 per update |
| --------- | --------------- | ----------- | --------------- | ----------------- | -------------- |
| React     | Default         | 763 ms      | 753–774 ms      | 1.7 ms            | 6.1 ms         |
| React     | `blockMemo` off | 3,576 ms    | 3,549–3,679 ms  | 10.5 ms           | 20.0 ms        |
| Vue       | Default         | 794 ms      | 719–819 ms      | 1.6 ms            | 5.9 ms         |
| Vue       | `blockMemo` off | 3,637 ms    | 3,504–3,673 ms  | 11.0 ms           | 19.8 ms        |

- **Content** - 20,000 characters with headings, paragraphs, lists, formulas, code blocks, tables and footnotes, added 60 characters at a time in 334 updates.
- **Time** - from the state change until the DOM is updated, with `flushSync` in React and `nextTick` in Vue. Network, layout, paint, highlighting and diagrams are not included.
- **Environment** - production build of the source after 3.13.2, headless Chromium 160 without CPU throttling, Ryzen 9 7945HX, Linux.
- **Output** - the final text and the size of the HTML were equal in both settings.
- **Limits** - shorter messages gain less, and a single very long table gains little. The numbers do not compare React with Vue, or AI Markdown with another library.

<span id="math-preview"></span>
<span id="what-formula-previews-gain-and-cost"></span>

## Formula preview

An unfinished formula is typeset while it streams. Measured on the 3.13.0 candidate against commit `1c0b7e10`, on 2026-12-20.

<span id="what-the-reader-sees"></span>

### Display

| Received               | Display                                                    |
| ---------------------- | ---------------------------------------------------------- |
| `$\frac{a`             | The numerator                                              |
| `$\frac{a+b}{c`        | The fraction. Formulas above it do not move                |
| `$\frac{a+b}{c}$`      | The complete formula with accessible MathML                |
| Stopped before the end | See [incomplete formulas](incomplete-markdown.md#formulas) |

<span id="the-gain-and-the-size-increase"></span>

### Speed and size

| Measured                 | Result                                                             | Conditions                                              |
| ------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------- |
| First visible result     | 18.0–48.7 ms                                                       | Five formulas on each of three adapters                 |
| Later updates, P95       | At most 34.0 ms                                                    | 23 updates after the first                              |
| Repeated streaming       | 6,840 previews, 360 closed formulas, 360 cancellations, no failure | Separate run, one mounted component per adapter         |
| Added JavaScript, gzip   | React 25,562 B, Vue 25,190 B, React + Mantine 25,351 B             | Minified test app against the baseline, no CSS or fonts |
| Added JavaScript, Brotli | React 22,879 B, Vue 22,514 B, React + Mantine 22,899 B             | The same bundles                                        |

- `math: false` turns off formulas, but does not reduce the bundle.
- Versions 3.13.1 and 3.13.2 changed the parsing of some streamed formulas and were not measured.

<details>
<summary>Test environment</summary>

- Linux x64, Ryzen 9 7945HX, Node 26.14.0
- Headless Chromium 159.0.8154.6 without CPU throttling, 1280 × 900 viewport
- Engine ESM build `61422304`, with the same candidate bundles in both size checks
- Times include the wait for an animation frame

The results do not rank the adapters or predict times on a phone.

</details>

The [full record](../../../../benchmarks/runner/math-preview.md#3130-candidate-on-2026-12-20) has the memory results and bundle totals.

<span id="language-detection"></span>
<span id="how-far-does-code-language-detection-go"></span>

## Code language detection

The [detector](../../../../packages/code-language-detector/README.md) guesses the language of code fences without a tag. It returns `null` when the evidence is weak.

<span id="which-snippets-get-an-answer"></span>

### Detection scope

| Input                                     | Result                              |
| ----------------------------------------- | ----------------------------------- |
| A fence marked `js`                       | JavaScript. A tag is never changed  |
| An unmarked fence with distinctive syntax | The language, such as `python`      |
| An unmarked fence with one short line     | Usually `null`, shown as plain text |

```ts
import { detectLanguage } from '@ai-markdown/code-language-detector';

const code = `def greet(name):
    return f"Hello, {name}"

if __name__ == "__main__":
    print(greet("Ada"))`;

detectLanguage(code).language; // 'python'
detectLanguage('npm install foo').language; // null
```

<span id="coverage-and-precision-use-different-totals"></span>

### Coverage and precision

Measured on 502 snippets from real project files that were not used to design the rules. Each is the first 8 to 35 lines of a file.

| Measured                 | Result | Counted over            |
| ------------------------ | ------ | ----------------------- |
| Snippets with an answer  | 74.7%  | All 502 snippets        |
| Exact language           | 88.5%  | Snippets with an answer |
| Exact or closely related | 96.8%  | Snippets with an answer |

About 66% of all snippets got the exact language. A related language is, for example, JavaScript for a TypeScript file. Results for code that arrives line by line are in the [accuracy section](../../../../packages/code-language-detector/README.md#accuracy-and-performance).

<span id="decide-whether-to-use-it"></span>

### Recommendations

- Ask the model to name the language in the fence.
- Test short commands, mixed-language blocks and unfinished code from your own product.
- Turn detection off with `autoDetectUnknownLanguage: false` in the options of the [code block](code-blocks.md).

<span id="verify-your-app"></span>
<span id="check-it-with-your-own-answers"></span>

## Verify with your own content

Replay one real message with the same updates several times on each version. Discard the warm-up and record the results.

```text
Framework, adapter version and enabled features:
Device, browser, production build (yes/no):
Message sample, order of increments, when it completed or was cancelled:
Expected text, links and footnotes:
Final output matches (yes/no):
First visible result, later updates (median and P95), number of runs:
Added JavaScript, CSS and fonts:
Differences seen, open questions, how to reproduce:
```

Compare the output before the times. See [Measure performance](rendering-and-performance.md#measure-performance).
