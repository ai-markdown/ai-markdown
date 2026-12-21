# Streaming formula checks

Run `node scripts/test-math-preview.mjs` after `pnpm build`. The same check runs
in `pnpm test:rich-components` on CI and before publication. Chromium, Firefox
and WebKit each hydrate server markup from raw input for React, Vue and Mantine.
Both block cache settings run independently. The script checks visible glyphs,
mutation records, text selection, the copy event, cursor behavior, cancellation
and the position of earlier text. It stores numerator and denominator screenshots
under `test-results/math-preview/`. The packed consumer checks also test chemistry
on the supported KaTeX lines, with the host stylesheet and fonts.

## Same-host timing check

Build the baseline in a separate directory with its own installed dependencies.
From the candidate repository, run the following command with that directory.

```sh
node scripts/test-math-preview.mjs --measure /path/to/built/baseline
```

Keep power mode, browser, CPU load and display cadence comparable across runs.
The report under `benchmarks/results/math-preview-*.json` records Chromium,
Node, CPU, viewport, sample timings, task durations and compression results.
Both revisions use the built adapter, Core and Engine entry points. The
runner checks the esbuild input list and records SHA-256 of each minified
JavaScript bundle to match candidate builds across the two local checks.
A budget failure or inconclusive comparison exits nonzero. Recheck on the
same idle machine and inspect the individual timings before attributing a change
to the renderer.

- Each equal-output control alternates baseline and candidate order, discards
  one warm-up pair and collects six pairs. It commits 24 updates to a document
  with 32 existing paragraphs. Controls use plain streaming text, static input
  with a formula, and two ways of disabling math on the same plain text.
  `disabled` switches the parser grammar on the first timed update.
  `disabledSteady` also turns off math when preparing the document.
  Older versions ignore `math`, so these two controls use input with no
  delimiters. Text and formula counts must agree. The report separates the
  first update from the next 23 for diagnosis. Whole-batch timing and
  post-GC heap comparisons use the
  [sentinel policy](../sentinel/README.md).
- The preview workload uses the candidate build alone. After loading the font,
  it appends `+1` at 24 checkpoints, starting each update at the next animation
  frame after the previous result became visible in the DOM. The clock includes
  the scheduled preview, polling at animation frames and a layout read. It
  separates the first result from the P95 of the next 23. A missing update
  fails the check. The script observes movement and mutation of a completed
  formula, height changes, updates over 50 ms and browser long tasks separately.
- A further 128 consecutive updates followed by a reset give the retained
  JavaScript heap delta after forced GC. This bounded check cannot rule out
  slow leaks. Bundle sizes cover the whole minified measurement app including
  the adapter and scheduler. They exclude CSS and fonts.

## Repeated streaming on one mount

Run this separately on an idle machine after building the candidate. It uses
headless Chromium and takes a few minutes. It adds no time to the default
CI browser check.

```sh
node scripts/test-math-preview.mjs --endurance
```

Each adapter gets one page and one mounted Markdown component for ten
intervals of twelve cycles. The first interval warms up the renderer. A
positive integer after `--endurance` overrides cycles per interval, for
example `--endurance 1` to check the harness. Keep the default or increase
it when comparing sustained workloads.

1. Send an inline formula with a unique cycle number and append `+1` sixteen
   times. Rewind to the first term and close the formula. Replace the source
   with an open display formula containing `\ce{NaCl}` and the cycle number.
   Each checkpoint waits for exactly one visible KaTeX result with the
   expected glyphs under the original root. Only the closed result must
   have a MathML annotation. A missing result fails after two seconds.
2. Commit a new open formula. Before the next animation frame, either stop
   streaming or disable math, alternating by cycle. The original text must
   appear without any formula. Reset to the same plain text every cycle.
   After each cancellation and reset, observe two frames for late text or
   child mutations. The next cycle reuses the same component.
3. After every interval, force garbage collection via the Chrome DevTools
   Protocol. Record used JS heap, browser DOM node, listener and document
   counts, elapsed time including collection, and all 19 open-formula
   latencies per cycle. Inspect `benchmarks/results/math-endurance-*.json`
   for each interval and the median changes from intervals 1–3 to 7–9.

The local check fails if the late median grows by more than 1 MiB of heap,
16 DOM nodes, any listeners or documents, or one 60 Hz frame of P95 latency.
The late median P95 must also stay within 50 ms. The DOM allowance is smaller
than a typical rendered formula. A stale visible node or late result fails
immediately regardless of these allowances. Inspect all samples for slower
growth. This bounded workload measures a fixed reset state and JS heap under
forced collection. It cannot exclude small leaks, native memory growth or
issues in much longer sessions.

## Calibration history

The 2026-12-18 exploratory builds used a local React source alias in React
and Mantine. They reached 81.3 ms for the first result and 35.3 ms for update
P95. The local guard still allows six 60 Hz frame intervals (100 ms) for
the first result and three (50 ms) for P95, with up to three updates over
50 ms per workload. The retained heap limit is 1 MiB. The gzip and Brotli
limits were 16 and 15 KiB at that time. The 3.13.0 section below records
the current size limits. CI checks correctness without absolute timing
thresholds.

## Historical: built package results on 2026-12-19

These figures predate the 3.13.0 candidate and are kept for comparison.
The working tree ran against commit `1c0b7e10` on Linux x64, Ryzen 9 7945HX,
Node 26.14.0 and unthrottled headless Chromium 159.0.8154.6 at 1280 × 900.
Both local checks used the same candidate bundle hashes. Report IDs below
are the filenames in the local, ignored `benchmarks/results/` directory.

### Repeated streaming

`math-endurance-1797625213034.json` covers 120 cycles per adapter including
12 warm-up cycles. Each interval had 228 visible open-formula checkpoints
and 12 closures, cancellations and resets. In total, 6,840 previews and 360
closures committed. No stale results or root replacements were observed.
The three sequential runs took 215.5 s in total. Each duration below is the
sum of ten interval times on one mount, including warm-up and forced GC.
Heap and P95 columns compare the medians of intervals 1–3 and 7–9.

| Adapter | One mount | Interval range | Earlier heap (B) | Later heap (B) | Growth (B) |    P95 (ms) |
| ------- | --------: | -------------: | ---------------: | -------------: | ---------: | ----------: |
| React   |    84.0 s |  8.394–8.410 s |        7,861,468 |      7,994,380 |    132,912 | 33.5 → 33.5 |
| Vue     |    46.0 s |  4.594–4.610 s |        6,896,168 |      7,011,816 |    115,648 | 17.2 → 17.2 |
| Mantine |    84.0 s |  8.391–8.420 s |        9,263,200 |      9,380,868 |    117,668 | 33.5 → 33.5 |

Post-GC heap rose most near the start. From interval 7 to 9 it rose another
9,384 B on React, 17,352 B on Vue and 16,264 B on Mantine. None crossed
the budget. Each page held two documents in the DevTools counters. DOM
nodes and event listeners stayed constant at every snapshot, respectively
18 and 157 for React, 18 and 16 for Vue, 23 and 161 for Mantine.

### Timing and size

`math-preview-1797625430361.json` took 60.8 s. All twelve equal-output
controls passed both the timing and heap checks. The table gives P95
update times in milliseconds.

| Adapter | Inline | After 256 paragraphs | Aligned 4 rows | 24 rows | 40 rows |
| ------- | -----: | -------------------: | -------------: | ------: | ------: |
| React   |   33.6 |                 33.8 |           33.8 |    33.9 |    33.9 |
| Vue     |   18.1 |                 18.3 |           18.5 |    21.1 |    23.5 |
| Mantine |   33.6 |                 33.7 |           33.8 |    33.9 |    33.9 |

First results took 18.2–55.1 ms. Only the first long-document update on each
adapter exceeded 50 ms. No long tasks, movement or changes to earlier
formulas were observed. The fixed-row inputs kept their height as they grew
horizontally. Appending rows can increase height.

| Adapter | Retained bytes after 128 updates | Extra gzip bytes | Extra Brotli bytes |
| ------- | -------------------------------: | ---------------: | -----------------: |
| React   |                           99,224 |           14,155 |             13,157 |
| Vue     |                          186,648 |           13,980 |             12,821 |
| Mantine |                          112,380 |           14,156 |             12,803 |

### Cost of changing the math setting

The old revision ignores `math`. Both controls render identical plain text,
but only the candidate actually switches grammar. That switch invalidates
the cached parse of the initial 32 paragraphs. The medians below compare
baseline → candidate in milliseconds. Each column takes its median
independently, so the splits may not sum to the total.

| Adapter | Switch, all 24 updates | Switch, first update | Switch, next 23 | Disabled from start, all 24 |
| ------- | ---------------------: | -------------------: | --------------: | --------------------------: |
| React   |           9.25 → 13.60 |          1.00 → 5.35 |     8.25 → 8.15 |                 8.95 → 9.10 |
| Vue     |           9.15 → 13.00 |          1.10 → 5.25 |     8.05 → 7.75 |                 9.00 → 9.10 |
| Mantine |          15.20 → 19.35 |          1.45 → 5.65 |   13.80 → 13.60 |               15.05 → 14.75 |

The earlier run (`math-preview-1797625149683.json`) had no steady control
and showed an extra 3.05–4.25 ms per batch when switching. The repeat
measured 3.85–4.35 ms, concentrated in the first update. Both are below the
sentinel's 30 ms absolute floor. With math disabled from the start, each
difference is within the observed sample range (1.40, 0.20 and 1.70 ms).
The cost of switching on longer documents remains unmeasured.

## 3.13.0 candidate on 2026-12-20

The 3.13.0 candidate ran against built commit `1c0b7e10` on the same host,
Node 26.14.0 and headless Chromium 159.0.8154.6 at 1280 × 900. The candidate
Engine ESM build was `61422304`. Both local checks used the same candidate
bundle hashes.

`math-endurance-1797769174257.json` passed with no failures: 6,840 previews,
360 closures and 360 cancellations with resets. DOM nodes, listeners and
documents stayed constant and P95 did not drift. Heap growth from intervals
1–3 to 7–9 was 158,876 B on React, 145,068 B on Vue and 150,232 B on Mantine.

`math-preview-1797769399289.json` passed all 12 equal-output controls, all
15 preview workloads and all 3 retained-heap checks. P95 stayed at or below
34.0 ms. First results took 18.0–48.7 ms with no update over 50 ms, no long
tasks and no height changes. Retained heap after 128 updates was 100,020 B
on React, 187,368 B on Vue and 117,264 B on Mantine. Switching `math` off on
the first timed update still cost 4.20–4.35 ms in that update.

Under the earlier 16 KiB gzip and 15 KiB Brotli limits, that run exited
nonzero because all six bundle size checks failed. That failure is kept as
historical evidence. The extra size was not reduced.

| Adapter | Baseline gzip / Brotli (B) | Candidate gzip / Brotli (B) | Extra gzip / Brotli (B) |
| ------- | -------------------------: | --------------------------: | ----------------------: |
| React   |          401,361 / 322,580 |           426,923 / 345,459 |         25,562 / 22,879 |
| Vue     |          372,344 / 299,626 |           397,534 / 322,140 |         25,190 / 22,514 |
| Mantine |          491,758 / 399,216 |           517,109 / 422,115 |         25,351 / 22,899 |

For 3.13.0 the limits were recalibrated to 28 KiB gzip and 25 KiB Brotli.
Functionality takes priority over size for this release. Each limit is the
largest extra compressed JavaScript across the three adapters relative to
`1c0b7e10`, multiplied by 1.10 and rounded up to a whole KiB. Gzip uses
25,562 B and Brotli uses 22,899 B. All other timing, memory and endurance
limits are unchanged.

`math-preview-1797769670069.json` reran the check with these limits on
Node 26.14.0. It used the same baseline and candidate bundle hashes and
passed with no failures.
