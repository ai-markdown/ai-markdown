# Validation and measurements

Use this page to decide whether a check or measurement applies to your framework, content and version. For chat answers that keep changing, start with update correctness. For an upgrade, start with the comparison of two versions of the same adapter. Each section states what was tested, what the result supports and what you still need to check in your own app.

<span id="choose-evidence"></span>
<span id="find-the-evidence-for-your-situation"></span>

## Overview

| What you are building                                | Read first                                                         | Then check on your own page                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| A chat whose answers can be stopped or regenerated   | [Does the text stay correct?](#update-correctness)                 | Text left over from the old answer, and footnotes or links that point into another message |
| An upgrade of the React or Vue adapter               | [Does an upgrade slow the same adapter down?](#version-comparison) | Interaction delay with long messages, code blocks and references shared across sections    |
| A math tutor or another formula-heavy interface      | [What formula previews gain and cost](#math-preview)               | Time to the first formula on your target devices, scroll jumps and added download size     |
| Code blocks that often arrive without a language tag | [How far language detection goes](#language-detection)             | How wrong guesses and undetected blocks look                                               |

Each section opens with a line that names its type:

- **Checking method** describes what the repository compares and how. It does not say that a particular version passed.
- **Measured result** reports numbers from a named build or dataset.
- **Historical record** keeps numbers from an older version for context. The [July 2026 benchmark](benchmark.md), run on 1.x development builds, is one.

A date is the date of the record, not of this page. If the source gives no version or date, the line says so. React + Mantine is listed only where that integration was run itself.

<span id="update-correctness"></span>
<span id="does-the-text-stay-correct-after-many-updates"></span>

## Output consistency

**Checking method** · Engine, Core, React and Vue · current repository source · no run result is quoted here

<span id="try-it-with-one-rewritten-answer"></span>

### Example: rewritten content

You can replay this example in your app. It is an illustration, separate from the automated tests. Answer A is one document shown in two sections, and answer B is another document. Each cell gives the Markdown for that frame.

| Frame | Answer A, section 1  | Answer A, section 2   | Answer B             | Expected result                               |
| ----- | -------------------- | --------------------- | -------------------- | --------------------------------------------- |
| 1     | `See the [route][r]` | `Details follow.`     | `Another [route][r]` | No links yet. The brackets show as text       |
| 2     | unchanged            | add `[r]: /route-a`   | unchanged            | Answer A links to `/route-a`. B is still text |
| 3     | unchanged            | use `[r]: /route-b`   | unchanged            | The link in A now goes to `/route-b`          |
| 4     | unchanged            | remove the definition | unchanged            | The link in A is gone and the brackets return |
| 5     | unchanged            | unchanged             | add `[r]: /only-b`   | B links to `/only-b`. A stays text            |

Leave a blank line before each definition. The result depends on four conditions:

- All three renderers sit inside one `AIMarkdownDocuments`.
- Both sections of A share an explicit `documentId`.
- B uses a different `documentId`.
- `blockMemo` stays on, which is the default.

[Split answers and shared references](documents-and-references.md) shows the setup. An ordinary chat message needs only one renderer.

<span id="why-compare-with-a-fresh-render"></span>

### Comparison method

The adapters keep finished blocks and reparse only what may have changed. A mistake there can leave old text or an old link on the page. The repository checks for this by rendering the same input in two ways:

| Render         | Input it receives                                                         | What is compared                          |
| -------------- | ------------------------------------------------------------------------- | ----------------------------------------- |
| Kept mounted   | Every step in order: appends, rewrites, added, removed or reordered parts | The page after each step                  |
| Mounted afresh | Only the current input, with a full parse and no block cache              | The same text, link targets and footnotes |

A comparison counts only if the kept page really reused blocks or took the incremental path. Otherwise two full renders would agree and prove nothing.

This method has a limit. Both renders share code, so they can share a mistake. Keep a few expected results written by hand, like the table above. These sessions also do not cover Mantine, server rendering or hydration, which have their own checks.

The [soak coverage map](soak-coverage.md) lists each optimization with its comparison and test leg. To state that a version passed, link the run report for that version. A test listed in the map is not a passing result.

<span id="version-comparison"></span>
<span id="does-an-upgrade-slow-the-same-adapter-down"></span>

## Performance between versions

**Checking method** · React against React, Vue against Vue · any two built revisions · no run result is quoted here

<span id="run-both-versions-under-the-same-conditions"></span>

### Test conditions

The repository's bounded performance check builds an old and a new revision and runs both on one machine in the same Chromium instance. Each pair receives the same bytes in the same 64 updates and must produce the same final text. The check covers four kinds of content: medium prose, long prose, a fenced code block, and references defined in another section.

<span id="what-the-result-can-tell-you"></span>

### Interpretation

| Result       | Meaning                                                                                         | What to do                                           |
| ------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Pass         | No large slowdown in these four cases. A smaller one may still exist                            | Measure your longest real message before you upgrade |
| Regression   | The new revision is over 30% and 30 ms slower, and the gap is more than twice the sample spread | Find out which content is affected before upgrading  |
| Inconclusive | The slowdown is over the limit, but the samples vary too much to confirm it                     | Run again on an idle machine                         |

React commits each update with `flushSync`, and Vue waits for `nextTick`. This fixes the amount of work so that two versions can be compared. It leaves out natural batching, network timing, smooth output, frame rate and input delay. It also gives no basis for ranking React against Vue.

The [comparison method](../../../../benchmarks/sentinel/README.md) documents the thresholds and memory check. [Run benchmarks](benchmarking.md) helps you pick a repository tool, and [Measure rendering costs](rendering-and-performance.md) covers your own app.

<span id="math-preview"></span>
<span id="what-formula-previews-gain-and-cost"></span>

## Formula preview

**Measured result** · React, Vue and React + Mantine · 3.13.0 candidate against commit `1c0b7e10` · 2026-12-20

<span id="what-the-reader-sees"></span>

### Display

With previews on, a formula is typeset while it is still being written. Without them, the reader waits for the closing delimiter.

| Moment                                       | What to look for                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| `$\frac{a` has arrived                       | The numerator is already typeset. This is the first visible result                     |
| It grows to `$\frac{a+b}{c`                  | The denominator joins in, and formulas above it do not move                            |
| The closing `$` arrives                      | The complete formula appears, with its accessible MathML                               |
| The user stops early and starts a new answer | No late formula from the old answer appears. An unclosed display formula may be hidden |

Some input has to wait for the next characters, such as a dollar sign that could be a price or a command name that is only half written. See [math and incomplete input](markdown-features.md#math-and-incomplete-input).

<span id="the-gain-and-the-size-increase"></span>

### Speed and size

Both columns come from the same candidate build.

| Measured                 | Result                                                                                     | Scope                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| First visible result     | 18.0–48.7 ms                                                                               | 15 workloads: five formula inputs on each of three adapters   |
| Later updates, P95       | At most 34.0 ms                                                                            | The 23 updates after the first in each workload               |
| Repeated streaming       | 6,840 previews, 360 closed formulas and 360 cancellations with resets, no reported failure | A separate run on one mounted component per adapter           |
| Added JavaScript, gzip   | React 25,562 B, Vue 25,190 B, React + Mantine 25,351 B                                     | Whole minified test app against the baseline, no CSS or fonts |
| Added JavaScript, Brotli | React 22,879 B, Vue 22,514 B, React + Mantine 22,899 B                                     | The same bundles                                              |

P95 is the time that about 95% of updates stayed within. The timing and repeated-streaming rows are two experiments, so do not add their samples together.

**The size check first failed.** The limits were 16 KiB for gzip and 15 KiB for Brotli, and all six size checks exceeded them. The limits were then raised to 28 KiB and 25 KiB, and the same bundles passed. The code did not get smaller. The project accepted the extra size in exchange for the feature.

Setting `math: false` turns off formula processing for a component but does not reduce the bundle.

<details>
<summary>Test environment and limits</summary>

- Linux x64, Ryzen 9 7945HX, Node 26.14.0
- Headless Chromium 159.0.8154.6 without CPU throttling, 1280 × 900 viewport
- Engine ESM build `61422304`, with the same candidate bundles in both size checks

The clock includes the wait for an animation frame. The results do not rank the adapters and do not predict times on a phone. Your formulas, input rhythm and device change them. The size is a difference between two builds of a test app, so measure the difference in your own bundle. The repeated run cannot rule out small leaks or problems in much longer sessions.

Versions 3.13.1 and 3.13.2 later changed how some streamed formulas are parsed. These numbers were not measured on those versions.

</details>

The [full record](../../../../benchmarks/runner/math-preview.md#3130-candidate-on-2026-12-20) has the memory results, bundle totals and report names.

<span id="language-detection"></span>
<span id="how-far-does-code-language-detection-go"></span>

## Code language detection

**Measured result** · `@ai-markdown/code-language-detector` · holdout table published 2026-09-18, exact package build not stated

<span id="which-snippets-get-an-answer"></span>

### Detection scope

The detector is used only when a code fence has no language. It returns `null` when the evidence is weak, and the block is shown as plain text.

| Input                                            | Language used for highlighting          |
| ------------------------------------------------ | --------------------------------------- |
| A fence marked `js`                              | JavaScript, as marked                   |
| An unmarked fence with enough distinctive syntax | The detected language, such as `python` |
| An unmarked fence with one short line            | Often none, so it stays plain text      |

```ts
import { detectLanguage } from '@ai-markdown/code-language-detector';

const code = `def greet(name):
    return f"Hello, {name}"

if __name__ == "__main__":
    print(greet("Ada"))`;

detectLanguage(code).language; // 'python'
detectLanguage('npm install foo').language; // null
```

Detection never overrides a language named in the fence. A missing answer is also different from a wrong one, so count them separately.

<span id="coverage-and-precision-use-different-totals"></span>

### Coverage and precision

The holdout set contains real project files that were never used to design the rules. Of its 504 files, 502 were long enough to count. Each snippet is the first 8 to 35 lines of a file, given to the detector in one piece.

| Question                                     | Result | Counted over                         |
| -------------------------------------------- | ------ | ------------------------------------ |
| How often does it give an answer?            | 74.7%  | All 502 snippets                     |
| How often is that answer the exact language? | 88.5%  | Only the snippets that got an answer |
| How often is it at least a close relative?   | 96.8%  | Only the snippets that got an answer |

A close relative is a language from the same family, such as JavaScript for a TypeScript file. Highlighting usually looks much the same. Multiplying the first two rates shows that about 66% of all snippets got the exact language, so 88.5% is not the share of all code blocks that will be right.

Code that arrives line by line was measured on a different sample and judged at different moments. Do not mix those numbers with the table above. They are in the [detector's accuracy section](../../../../packages/code-language-detector/README.md#accuracy-and-performance).

<span id="decide-whether-to-use-it"></span>

### Recommendations

Ask your model to name the language in the fence, and prefer that name when it is there. For the rest, collect short commands, mixed-language blocks and unfinished code from your own product. Record wrong answers, missing answers and changes of language while streaming.

Detection is on by default in the optional [React and Vue code blocks](optional-components.md) and in [Mantine code blocks](code-blocks.md?framework=mantine#behavior-while-streaming). If plain text suits your content better, set `autoDetectUnknownLanguage: false` in the `codeBlock` options.

<span id="verify-your-app"></span>
<span id="check-it-with-your-own-answers"></span>

## Verify with your own content

Pick one real answer that worries you, replay it with the same increments, and fill in this record. For an upgrade, make one copy for each version.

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

Check the output before you compare times. A run that lost text or a link is a failed run, however fast it was.

- To replay a message and separate parsing from highlighting and layout, continue with [Measure rendering costs](rendering-and-performance.md).
- To run the repository's own comparisons, see [Run benchmarks](benchmarking.md) and [Soak coverage](soak-coverage.md).
- To start building, open the [React](quick-start.md?framework=react), [Vue](quick-start.md?framework=vue) or [React + Mantine](quick-start.md?framework=mantine) quick start.
- To use only the language detector, go to its [package reference](../../../../packages/code-language-detector/README.md).
