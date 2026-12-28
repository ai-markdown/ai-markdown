/**
 * Scanner-profile fuzz: the def-label scanner (frozen-prefix caching over
 * `computeFreezeBoundary` with `mathFlow`/`referenceTaint` off) must equal
 * a full `collectDefLabels` parse at EVERY snapshot of EVERY append
 * schedule. The engine's soak battery has zero coverage of this switch
 * combination — this suite is its safety net (Phase B design review).
 *
 * Every sample runs under all four grammars the scanner can be created
 * with. The adapters pass both switches on by default; the no-argument form
 * is the documented CommonMark + GFM grammar. Each switch changes the
 * boundary profile and the definition-line probe together with the parser,
 * so a cell nobody drives can disagree with its parser unnoticed.
 *
 * Reuses the engine's fuzz corpora: `hazardDocArb` biases toward the
 * constructs the boundary blockers exist for (fences, raw HTML, math,
 * defs/refs, containers), which under the scanner's PINNED grammar are
 * exactly the ghost-def hazards. Tune with FUZZ_RUNS / FUZZ_SEED; on a
 * failure, shrink and copy the doc/schedule into collectDefLabels.test.ts
 * as a fixed regression (that suite is the permanent record, this hunts).
 */

import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import isEqual from 'lodash-es/isEqual';
import { failCoverage, soakParams, soakTimeout } from './incrementalParse/soakTelemetry';

import {
  collectDefLabels,
  createDefLabelScanner,
  type DefLabelGrammarOptions,
  type DefLabels,
} from './collectDefLabels';
import { testEnv } from './incrementalParse/spliceArbiterHarness';
import { benignDocArb, hazardDocArb, scheduleSnapshots, type FuzzDoc } from './incrementalParse/fuzzGenerators';
import { soakBeat } from './incrementalParse/soakHeartbeat';

const RUNS = Number(testEnv('FUZZ_RUNS') ?? 100);
const SEED = Number(testEnv('FUZZ_SEED') ?? 20260805);
const TIMEOUT_MS = soakTimeout(Math.max(120_000, RUNS * 600));

const FC_PARAMS = { numRuns: RUNS, seed: SEED } as const;

const GRAMMARS: DefLabelGrammarOptions[] = [
  {},
  { math: true },
  { definitionList: true },
  { math: true, definitionList: true },
];

/** How the scanner answered, per grammar. Equality alone
 *  cannot tell a cached answer from a parse of the whole document. */
interface Paths {
  scans: number;
  /** Answered without any parse, per grammar. */
  skipped: number[];
  /** Returned a label that this scan did not parse, so it came from the
   *  frozen set, per grammar. */
  resumed: number[];
}

const newPaths = (): Paths => ({ scans: 0, skipped: GRAMMARS.map(() => 0), resumed: GRAMMARS.map(() => 0) });

const asPlain = (l: DefLabels) => ({ fn: [...l.footnoteLabels].sort(), link: [...l.linkLabels].sort() });

/** One sample: replay the doc on two schedules (forward + reversed chunk
 *  sizes) under every grammar, asserting scanner == full parse at every
 *  snapshot. */
function driveSample(fuzz: FuzzDoc, paths: Paths): void {
  GRAMMARS.forEach((grammar, cell) => {
    for (const sizes of [fuzz.sizes, [...fuzz.sizes].reverse()]) {
      let parses = 0;
      let parsedLabels = new Set<string>();
      const scanner = createDefLabelScanner({
        ...grammar,
        parse: (source) => {
          const labels = collectDefLabels(source, grammar);
          parses += 1;
          for (const label of [...asPlain(labels).fn.map((l) => '^' + l), ...labels.linkLabels])
            parsedLabels.add(label);
          return labels;
        },
      });
      // Keep the detached, sorted snapshot too: mutating the previous sets
      // in place must not make a changed answer look reference-stable.
      let previous: { result: DefLabels; labels: ReturnType<typeof asPlain> } | undefined;
      for (const snapshot of scheduleSnapshots(fuzz.doc, sizes)) {
        parses = 0;
        parsedLabels = new Set();
        const result = scanner.scan(snapshot);
        const labels = asPlain(result);
        paths.scans += 1;
        if (parses === 0) paths.skipped[cell] += 1;
        else if (labels.fn.length + labels.link.length > parsedLabels.size) paths.resumed[cell] += 1;
        expect(labels, JSON.stringify(grammar)).toEqual(asPlain(collectDefLabels(snapshot, grammar)));
        if (previous && (previous.result === result) !== isEqual(previous.labels, labels))
          expect.fail(`scanner identity disagrees with label changes: ${JSON.stringify({ grammar, snapshot })}`);
        previous = { result, labels };
      }
    }
  });
}

/** Both shortcuts must have answered scans under every grammar: a scanner that
 *  always parsed the whole source would pass the equality above. Benign
 *  documents define too few labels to require the second one. Measured over
 *  several seeds: 70-88% of scans skip the parse, and a hazard document takes
 *  labels from the frozen set 0.5 to 0.9 times per grammar. */
function assertShortcutsRan(family: string, runs: number, paths: Paths): void {
  (process as unknown as { stdout?: { write(text: string): void } }).stdout?.write(
    `[def-labels] ${family}: scans=${paths.scans} skipped=${paths.skipped.join('/')} resumed=${paths.resumed.join('/')}\n`
  );
  GRAMMARS.forEach((grammar, cell) => {
    const scans = paths.scans / GRAMMARS.length;
    const shortfall = (detail: string) =>
      failCoverage(
        family,
        SEED,
        `def-labels ${family} coverage ${JSON.stringify(grammar)}: ${detail} (FUZZ_SEED=${SEED} FUZZ_RUNS=${RUNS})`
      );
    if (!(paths.skipped[cell] / scans > 0.3)) shortfall(`skipped=${paths.skipped[cell]}/${scans}, required >30%`);
    const minimum = Math.max(1, Math.floor(runs / 10));
    if (family === 'hazard' && paths.resumed[cell] < minimum)
      shortfall(`resumed=${paths.resumed[cell]}, minimum=${minimum}`);
  });
}

describe('def-label scanner — fuzz equivalence under the scanner boundary profile', () => {
  test(
    'hazard corpus: scanner equals full parse at every snapshot',
    () => {
      const paths = newPaths();
      const beat = soakBeat('hazard', RUNS);
      fc.assert(
        fc.property(hazardDocArb, (fuzz) => {
          beat.tick();
          driveSample(fuzz, paths);
        }),
        soakParams('hazard', FC_PARAMS, () => paths)
      );
      beat.finish();
      assertShortcutsRan('hazard', RUNS, paths);
    },
    TIMEOUT_MS
  );

  test(
    'benign corpus: scanner equals full parse at every snapshot',
    () => {
      const runs = Math.max(20, Math.floor(RUNS / 2));
      const paths = newPaths();
      const beat = soakBeat('benign', runs);
      fc.assert(
        fc.property(benignDocArb, (fuzz) => {
          beat.tick();
          driveSample(fuzz, paths);
        }),
        soakParams('benign', { ...FC_PARAMS, numRuns: runs }, () => paths)
      );
      beat.finish();
      assertShortcutsRan('benign', runs, paths);
    },
    TIMEOUT_MS
  );
});
