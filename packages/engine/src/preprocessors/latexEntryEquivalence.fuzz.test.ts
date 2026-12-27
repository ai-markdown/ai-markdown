/**
 * ENTRY-POINT EQUIVALENCE FUZZ — the soak's sixth leg.
 *
 * The contract: `createIncrementalLatexPreprocessor()` returns exactly
 * `preprocessLaTeX(full)` on every call of every append stream, under every
 * option combination. One property, and no oracle to build — the stateless
 * entry point IS the oracle.
 *
 * WHY THIS LEG EXISTS. The five-leg gate had no coverage of this pair. The
 * `fuzz` leg fuzzes incremental *parsing* (`spliceParse` against a fresh
 * parse); these two entry points sit a layer below it, and were fuzzed only
 * by the hand-rolled generator in `latex.incremental.test.ts`. On 2026-09-02
 * commit `1e0af4e` changed `truncateUnclosedLatexBlock`'s condition without
 * changing `truncatedAtSeamStart`, the incremental path ate a newline the
 * stateless path keeps, and the five-leg soak ran ALL CLEAN over it. It
 * surfaced while someone was designing an unrelated fix.
 *
 * WHY THE OLD GENERATOR COULD NOT FIND IT — stated precisely, because "add
 * more random strings" is the wrong lesson. Two independent reasons:
 *
 *  1. GRAMMAR, not probability. The divergence needs a `$$` behind an indent
 *     that disqualifies it as a math-flow opener: four or more spaces, or a
 *     tab. That generator's alphabet has no whitespace-only piece, and its
 *     one indented piece (`'   indented\n'`) puts letters after the spaces,
 *     so no concatenation of its pieces can produce the shape. Measured
 *     2026-09-03: zero hits in 200 000 documents, and zero across ALL one-,
 *     two- and three-piece concatenations. Not rare — unreachable.
 *
 *  2. CONJUNCTION DEPTH. Even with the shape available, the divergence is
 *     observable only when three things hold at once: a freeze has happened,
 *     the frozen OUTPUT ends in whitespace (otherwise the seam correction's
 *     `replace(/\s+$/, '')` is a no-op and the defect is invisible), and the
 *     active region begins with the disqualified opener. Independent piece
 *     draws meet a three-way conjunction at the product of three small
 *     probabilities.
 *
 * So the generators here do two things that one does not: indentation is an
 * ORTHOGONAL axis carried by every line rather than a property of a few
 * pieces, and a second family COMPOSES the conjunction directly. The
 * `seamSamples` meter then asserts the conjunction ITSELF was reached, not
 * its conjuncts separately — a suite that produced the shape and the freeze
 * in disjoint samples would be as blind as the gate this leg replaces, and
 * would say so in neither meter.
 *
 * Failures print the document, the option cell and the frame. Copy the
 * shrunk counterexample into `latex.incremental.test.ts` as a fixed pin:
 * that suite is the permanent record, this one hunts.
 *
 * Scale for the soak with FUZZ_RUNS / FUZZ_SEED.
 */

import { describe, expect, test } from 'vitest';
import fc from 'fast-check';

import { testEnv } from '../components/incrementalParse/spliceArbiterHarness';
import { soakBeat } from '../components/incrementalParse/soakHeartbeat';
import { soakParams, soakTimeout } from '../components/incrementalParse/soakTelemetry';
import floors from '../../../../scripts/soak/profiles/latex.json';
import {
  CATALOG,
  drive,
  newMeters,
  seamDocArb,
  shortSeamDocArb,
  soupDocArb,
  type Meters,
  type Sample,
} from './latexEntryFuzz';

/** The default is what CI and `pnpm preflight` run; the soak overrides it.
 *  Indented code candidates can require a Markdown parse, but no sample
 *  runs the renderer’s transforms. */
const RUNS = Number(testEnv('FUZZ_RUNS') ?? 400);
const SEED = Number(testEnv('FUZZ_SEED') ?? 20260903);
const SHORT_SEED = Number(testEnv('SOAK_SHORT_SEED') ?? 20261903);
const SHORT_RUNS = Number(testEnv('SOAK_SHORT_RUNS') ?? RUNS);
const PARTS = Number(testEnv('SOAK_SEGMENTS') ?? 1);
const PART = Number(testEnv('SOAK_SEGMENT') ?? 0);
if (
  !Number.isInteger(PART) ||
  PART < 0 ||
  PART >= PARTS ||
  !(PARTS === 1 || (PARTS === 4 && testEnv('SOAK_PROFILE') === 'release' && testEnv('SOAK_TASK')))
)
  throw new Error('invalid LaTeX partition');
const TIMEOUT_MS = soakTimeout(Math.max(300_000, Math.max(RUNS, SHORT_RUNS) * 200));

/**
 * Every option cell must actually reach the frozen path, or its samples
 * proved only that the fallback works.
 *
 * A floor here catches a cell going STRUCTURALLY dead — an option renamed, a
 * threshold no generated document reaches — and is deliberately not a target
 * to track drift against. The thinnest cell is `defaults`, which used a uniform
 * 512-character threshold when the floors were established. Measured
 * 2026-09-03 over 60 seeds x 400 runs, mean 45.5 and min 31 in the soup
 * family, against this floor of 8. Full table in
 * `latexEntryFloor.evidence.ts`.
 */
const frozeFloor = (): number => Math.max(1, Math.floor(RUNS / 50));

function assertEveryConfigFroze(m: Meters): void {
  for (const { label } of CATALOG) {
    expect(m.frozeSamples[label] ?? 0, `config cell never froze: ${label}`).toBeGreaterThanOrEqual(frozeFloor());
  }
  expect(m.frozeWithoutDefinitionList, 'never froze without the definition-list plugin').toBeGreaterThanOrEqual(
    frozeFloor()
  );
}

function assertShort(m: Meters): void {
  // Calibrated separately by latexShortFloor.evidence.ts. Small diagnostics
  // below the CI budget are deliberately not presented as coverage evidence.
  const rule = floors.short.findLast((r) => SHORT_RUNS >= r.budget);
  if (!rule) return;
  const min = (n: number) => Math.floor((n * SHORT_RUNS) / rule.budget);
  for (const { label } of CATALOG)
    expect(m.frozeSamples[label] ?? 0, label).toBeGreaterThanOrEqual(
      min(label === 'defaults' ? rule.defaults : rule.forced)
    );
  expect(m.frozeWithoutDefinitionList).toBeGreaterThanOrEqual(min(rule.pluginOff));
  expect(m.seamSamples.mathFlow).toBeGreaterThanOrEqual(min(rule.mathFlow));
  expect(m.seamSamples.disqualified).toBeGreaterThanOrEqual(min(rule.disqualified));
  expect(m.rewinds).toBeGreaterThanOrEqual(min(rule.rewinds));
}

function exercise(group: 'soup' | 'seam' | 'short', arb: fc.Arbitrary<Sample>): void {
  const m = newMeters();
  // A segment can legitimately miss a cell. Preserve that zero separately
  // from a lost counter when verifying the reassembled stream.
  for (const { label } of CATALOG) m.frozeSamples[label] = 0;
  const budget = group === 'short' ? SHORT_RUNS : RUNS;
  const seed = group === 'short' ? SHORT_SEED : SEED;
  const start = Math.floor((PART * budget) / PARTS);
  const length = Math.floor(((PART + 1) * budget) / PARTS) - start;
  const beat = soakBeat(group, length);
  fc.assert(
    fc.property(arb, (sample) => {
      beat.tick();
      drive(sample, group, m);
    }),
    soakParams(group, { numRuns: length, seed, path: String(start) }, () => m)
  );
  beat.finish();
  expect(m.samples).toBe(length);
  expect(m.frames).toBeGreaterThan(0);
  // No per-segment ratios. The verifier reassembles each group's original
  // logical stream and applies its floor when all four intervals are present.
  if (PARTS !== 1) return;
  if (group === 'short') return assertShort(m);
  assertEveryConfigFroze(m);
  if (group === 'soup') {
    expect(m.rewinds, 'non-append rewinds').toBeGreaterThan(0);
    return;
  }
  // Both sides of opensMathFlow must have been reached by samples that
  // already froze. Separate marginal counts would miss the 1e0af4e defect.
  expect(m.seamSamples.disqualified, 'frozen samples whose seam $$ cannot open').toBeGreaterThanOrEqual(frozeFloor());
  expect(m.seamSamples.mathFlow, 'frozen samples whose seam $$ opens').toBeGreaterThanOrEqual(
    Math.max(1, Math.floor(RUNS / 100))
  );
}

describe('latex entry-point equivalence fuzz (runs=' + RUNS + ' seed=' + SEED + ')', () => {
  test('line soup: incremental equals stateless at every append', { timeout: TIMEOUT_MS }, () =>
    exercise('soup', soupDocArb)
  );
  test('composed seam: freeze, whitespace seam, whole-string tail', { timeout: TIMEOUT_MS }, () =>
    exercise('seam', seamDocArb)
  );
  test(
    'short seam: independent one-to-three-line prefixes (runs=' + SHORT_RUNS + ' seed=' + SHORT_SEED + ')',
    { timeout: TIMEOUT_MS },
    () => exercise('short', shortSeamDocArb)
  );
});
