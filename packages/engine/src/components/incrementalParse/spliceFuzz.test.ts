/**
 * FUZZ ARBITER — property-based generalization of spliceEquivalence.test.ts.
 *
 * Every generated document × append schedule × plugin config must satisfy,
 * on every frame:
 *   P1  splice ≡ fresh full parse (hast+mdast deep-equal, positions
 *       included) — via the shared arbiter harness;
 *   P2  checkpoint-resumed boundary scan ≡ fresh scan (boundary values
 *       only; checkpoints legitimately differ internally). The differential
 *       runs its OWN scan lineage — checkpoints are single-consumer mutable
 *       state, and sharing the engine's would corrupt both.
 * Cross-chunk samples additionally splice under churning phantom suffixes
 * (oracle: full parse of content+suffix, same options).
 *
 * Two document families with separate engagement floors: benign-biased docs
 * must keep the incremental path HOT (aggregate floor asserted — a fuzz
 * suite that only exercises the full-parse fallback proves nothing), while
 * hazard-dense docs legitimately splice less and only owe equivalence.
 * Generator coverage meters (COVERAGE_MARKERS) assert the adversarial
 * constructs actually occur, so a generator edit can't hollow the corpus.
 *
 * Determinism: fixed default seed; override scale/seed via env for soak —
 *   FUZZ_RUNS=50000 FUZZ_SEED=42 pnpm --filter @ai-markdown/react fuzz:splice
 * On failure fast-check prints the SHRUNK minimal counterexample + seed;
 * copy the shrunk doc/schedule into spliceEquivalence.test.ts as a fixed
 * regression fixture (that suite is the permanent record, this one hunts).
 */

import { describe, expect, test, vi } from 'vitest';
import fc from 'fast-check';
import { failCoverage, soakParams, soakTimeout } from './soakTelemetry';

import { computeFreezeBoundary, type FreezeScanCheckpoint } from './computeFreezeBoundary';
import {
  adapterGrammar,
  buildCrossChunkAdvanceOptions,
  CATALOG,
  MATH_OFF_CATALOG,
  REFERENCE_MODE,
  scannerProfile,
  type CatalogConfig,
} from './testPluginCatalog';
import type { FreezeBoundaryOptions, FreezeScanCheckpointInternal } from './computeFreezeBoundary';
import {
  assertStreamEquivalence,
  fallbackOracleSampleFromEnv,
  runCrossChunk,
  testEnv,
  type FramePair,
} from './spliceArbiterHarness';
import { benignDocArb, hazardDocArb, scheduleSnapshots, COVERAGE_MARKERS, type FuzzDoc } from './fuzzGenerators';
import { soakBeat } from './soakHeartbeat';

// A real repair returns a new tree. Observe that call once: invoking the
// transform again would change the history of the stream under test.
let repairs = 0;
vi.mock('./referenceRepair', async (importOriginal) => {
  const real = await importOriginal<typeof import('./referenceRepair')>();
  return {
    ...real,
    repairReferenceValues(input: Parameters<typeof real.repairReferenceValues>[0]) {
      const result = real.repairReferenceValues(input);
      if (result !== null && result !== input.hast) repairs++;
      return result;
    },
  };
});

// The default is what CI and `pnpm preflight` run; the soak overrides it.
// 300 is kept for CI cost. At this size the coverage floor below can only
// detect a generator family disappearing: the thinnest family
// (`outdentedCloser`) appears in about
// 1.7% of documents, 5.2 per 300 on average, so the floor is set well under
// that. See coverageFloor.evidence.ts for the measured distribution.
const RUNS = Number(testEnv('FUZZ_RUNS') ?? 300);
const SEED = Number(testEnv('FUZZ_SEED') ?? 20260717);
/** ~30-40ms per sample (2 schedules × ~25 frames × oracle+engine) plus slack. */
const TIMEOUT_MS = soakTimeout(Math.max(300_000, RUNS * 300));

/** Fallback-frame oracle sample denominator; 1 unless FALLBACK_ORACLE_SAMPLE
 *  is set (the soak passes 20). See the harness header. */
const FALLBACK_SAMPLE = fallbackOracleSampleFromEnv();

const FC_PARAMS = { numRuns: RUNS, seed: SEED } as const;

/** The all-defaults-on config, the shape a standalone consumer actually
 *  ships: highlight + def-list + the three display plugins. */
const DEFAULTS_ALL_ON = CATALOG.find((c) => c.label === 'defaults-all-on')!;

/** Cross-chunk options as the adapters assemble them: the chain of `config`
 *  (no plugins without one) and the grammar they always declare. */
const crossChunkOptions = (frame: FramePair, config?: CatalogConfig) => ({
  ...buildCrossChunkAdvanceOptions(new Set(frame.footnotes), new Set(frame.links), config),
  ...adapterGrammar(config ?? CATALOG[0]),
});

function insufficient(group: string, message: string): never {
  failCoverage(group, SEED, `fuzz ${group} coverage: ${message} (FUZZ_SEED=${SEED} FUZZ_RUNS=${RUNS})`);
}

/** Splices with math off, and repaired frames where the engine can repair
 *  them. Both paths are a small share of the stream, so the aggregate
 *  engagement floors say nothing about them. Measured per run: 1.5-2.4
 *  math-off splices, 0.003 to 0.03 repairs. */
function assertRarePaths(group: string, totals: Totals): void {
  if (!totals.mathOff.incrementalFrames) insufficient(group, 'no incremental frames with math off');
  const repairFloor = Math.floor(RUNS / 2500);
  if (REFERENCE_MODE === 'optimistic' && totals.repairedFrames < repairFloor)
    insufficient(group, `reference repairs=${totals.repairedFrames}, minimum=${repairFloor}`);
  const floor = Math.max(1, Math.floor(RUNS / 200));
  if (totals.taskReleased < floor) insufficient(group, `task boxes released=${totals.taskReleased}, minimum=${floor}`);
}

interface Totals {
  frames: number;
  incrementalFrames: number;
  /** Incremental frames that also repaired frozen references. */
  repairedFrames: number;
  /** The same count of frames and splices for the math-off siblings. */
  mathOff: { frames: number; incrementalFrames: number };
  markerHits: Record<string, number>;
  /** Documents whose FIRST task box the scanner released from the
   *  reference taint (its candidate present under the conservative
   *  profile, gone under the production one). A structural marker only
   *  proves the shape was drawn; this proves the certification path ran,
   *  so a tracker that silently fell back to "unknown" on every sample
   *  cannot pass on equivalence alone. */
  taskReleased: number;
}

const newTotals = (): Totals => ({
  frames: 0,
  incrementalFrames: 0,
  repairedFrames: 0,
  mathOff: { frames: 0, incrementalFrames: 0 },
  markerHits: Object.fromEntries(Object.keys(COVERAGE_MARKERS).map((name) => [name, 0])),
  taskReleased: 0,
});

function meterMarkers(doc: string, totals: Totals): void {
  for (const [name, pattern] of Object.entries(COVERAGE_MARKERS)) {
    if (pattern.test(doc)) totals.markerHits[name]++;
  }
}

function meterTaskRelease(doc: string, profile: FreezeBoundaryOptions, totals: Totals): void {
  const box = COVERAGE_MARKERS.taskBox.exec(doc);
  if (box === null) return;
  const offset = box.index + box[0].indexOf('[');
  const tainted = (options: FreezeBoundaryOptions): boolean =>
    (computeFreezeBoundary(doc, options).checkpoint as FreezeScanCheckpointInternal).unresolvedRefs.some(
      (ref) => ref.offset === offset
    );
  // The box's own candidate, not the document boundary (which the other
  // generated references block on their own): live under the conservative
  // profile — otherwise the sample never exercised the release — and gone
  // under the production one.
  if (tainted({ ...profile, gfmTaskListItems: false }) && !tainted(profile)) totals.taskReleased += 1;
}

/** The engagement numbers on the real stream (`console.*` is intercepted
 *  and dropped on a passing run; same cast as boundaryDiff.test.ts). */
function emitTotals(family: string, totals: Totals): void {
  (process as unknown as { stdout?: { write(text: string): void } }).stdout?.write(
    `[spliceFuzz] ${family}: frames=${totals.frames} incremental=${totals.incrementalFrames} ` +
      `repaired=${totals.repairedFrames} mathOff=${totals.mathOff.incrementalFrames}/${totals.mathOff.frames} ` +
      `taskBoxDocs=${totals.markerHits.taskBox ?? 0} taskReleased=${totals.taskReleased}\n`
  );
}

/** Drive one sample through P1+P2 on two schedules (forward + reversed
 *  chunk sizes — extra splice-path coverage, same oracle), and one sample
 *  in four once more with math switched off. */
function driveSample(fuzz: FuzzDoc, tag: string, totals: Totals): void {
  const config = CATALOG[fuzz.configIndex % CATALOG.length];
  meterMarkers(fuzz.doc, totals);
  meterTaskRelease(fuzz.doc, scannerProfile(config), totals);
  driveConfig(fuzz.doc, [fuzz.sizes, [...fuzz.sizes].reverse()], config, tag, totals);
  // `math={false}` changes both the chain and what the scanner may assume
  // about `$$`. It is driven on top of the sample, not in place of a config.
  if (Math.floor(fuzz.configIndex / CATALOG.length) % 4 === 0) {
    const mathOff = MATH_OFF_CATALOG[fuzz.configIndex % CATALOG.length];
    driveConfig(fuzz.doc, [fuzz.sizes], mathOff, tag, totals.mathOff);
  }
}

function driveConfig(
  doc: string,
  schedules: number[][],
  config: CatalogConfig,
  tag: string,
  totals: { frames: number; incrementalFrames: number; repairedFrames?: number }
): void {
  const profile = scannerProfile(config);
  for (const sizes of schedules) {
    const snapshots = scheduleSnapshots(doc, sizes);

    // P1 — per-frame splice ≡ full parse. The engagement floor is an
    // AGGREGATE here (asserted per family below): an individual generated
    // document may legitimately poison to boundary 0 on every frame.
    const before = repairs;
    const stats = assertStreamEquivalence(tag, snapshots, config, {
      minIncrementalFrames: 0,
      fallbackOracleSample: FALLBACK_SAMPLE,
    });
    totals.frames += stats.frames;
    totals.incrementalFrames += stats.incrementalFrames;
    if (totals.repairedFrames !== undefined) totals.repairedFrames += repairs - before;

    // P2 — resumed scan ≡ fresh scan, own lineage, boundary values only.
    //
    // WHAT P2 DOES NOT LICENSE. This loop is LINEAR: one checkpoint, one
    // successor, the shape a stream has. A checkpoint is CONSUMED by the
    // call it is passed to — `computeFreezeBoundary` returns the very
    // object it was handed, with `confirmedOffset` advanced in place — so
    // handing one checkpoint to two calls resumes the second from a state
    // the first already moved. P2 says nothing about that, and "resumed
    // equals fresh" without the word LINEAR invites the reading that it
    // does. A state-directed SEARCH is the counterexample: one node, many
    // children, one checkpoint.
    //
    // Audited 2026-08-28 across the repo — every other resume is a linear
    // loop, `engineProbe` builds a fresh chain per probe rather than
    // sharing one, and `MarkdownContent`'s catch already nulls its state
    // ref for this exact reason. The same paragraph sits at the census
    // leg's P2 in `spliceExhaustive.test.ts`; two identical loops with the
    // warning on only one of them is how a local fix hides a global
    // hazard.
    // With and without the taint: optimistic references scan without it.
    for (const referenceTaint of [true, false]) {
      const scan = { ...profile, referenceTaint };
      let checkpoint: FreezeScanCheckpoint | null = null;
      for (const snapshot of snapshots) {
        const fresh = computeFreezeBoundary(snapshot, scan);
        const resumed = computeFreezeBoundary(snapshot, scan, checkpoint);
        if (resumed.boundary !== fresh.boundary) {
          expect.fail(
            `${tag} resume/fresh boundary divergence (taint=${referenceTaint}) at len=${snapshot.length}: resumed=${resumed.boundary} fresh=${fresh.boundary} doc=${JSON.stringify(snapshot)}`
          );
        }
        checkpoint = resumed.checkpoint;
      }
    }
  }
}

describe(`splice fuzz arbiter (runs=${RUNS} seed=${SEED} fallbackOracleSample=${FALLBACK_SAMPLE})`, () => {
  test('benign-biased family: equivalence + hot splice path', { timeout: TIMEOUT_MS }, () => {
    const totals = newTotals();
    const beat = soakBeat('benign', RUNS);
    fc.assert(
      fc.property(benignDocArb, (fuzz) => {
        beat.tick();
        driveSample(fuzz, 'fuzz-benign', totals);
      }),
      soakParams('benign', FC_PARAMS, () => totals)
    );
    beat.finish();
    // Anti-vacuity floor: aggregate engagement across the family. The floor
    // exists to catch the path COLLAPSING — a change that makes the splice
    // stop engaging — not to track a few points of drift.
    //
    // It was 0.3, which sat ON the mean rather than under it: measured
    // 2026-08-21 across twelve seeds at 300 samples each, the ratio lands
    // between 0.29 and 0.32, so three of twelve seeds failed at 0.292-0.295.
    // Raising the sample count does not help — that IS the converged value.
    // A floor sitting on the mean fails half the time by construction, and
    // the soak deliberately runs FRESH seeds, so it would teach everyone
    // to ignore a red leg. 0.2 keeps a collapse unmissable with real margin.
    emitTotals('benign', totals);
    assertRarePaths('benign', totals);
    if (!totals.frames || !(totals.incrementalFrames / totals.frames > 0.2))
      insufficient('benign', `incremental frames=${totals.incrementalFrames}/${totals.frames}, need >20%`);
  });

  test('hazard-dense family: equivalence + generator coverage meters', { timeout: TIMEOUT_MS }, () => {
    const totals = newTotals();
    const beat = soakBeat('hazard', RUNS);
    fc.assert(
      fc.property(hazardDocArb, (fuzz) => {
        beat.tick();
        driveSample(fuzz, 'fuzz-hazard', totals);
      }),
      soakParams('hazard', FC_PARAMS, () => totals)
    );
    beat.finish();
    emitTotals('hazard', totals);
    assertRarePaths('hazard', totals);
    // Hazard docs legitimately splice less — only demand the path is alive.
    if (!totals.incrementalFrames) insufficient('hazard', 'no incremental frames');
    // Every adversarial construct family must occur. The floor is RUNS/200,
    // about a third of the thinnest family's mean rate (1.7%), so it catches
    // a family disappearing from the generator without failing on ordinary
    // seed variance. Measurement: coverageFloor.evidence.ts.
    const floor = Math.max(1, Math.floor(RUNS / 200));
    for (const [name, hits] of Object.entries(totals.markerHits))
      if (hits < floor) insufficient('hazard', `${name}=${hits}, minimum=${floor}`);
  });

  test('cross-chunk family: phantom-suffix churn under fuzzed docs', { timeout: TIMEOUT_MS }, () => {
    const numRuns = Math.max(20, Math.floor(RUNS / 4));
    const totals = {
      frames: 0,
      changes: 0,
      incremental: 0,
      baseline: { frames: 0, changes: 0, incremental: 0 },
      defaults: { frames: 0, changes: 0, incremental: 0 },
    };
    const beat = soakBeat('cross-chunk', numRuns);
    fc.assert(
      fc.property(
        benignDocArb,
        fc.integer({ min: 1, max: 8 }),
        fc.subarray(['A1', 'A2', 'B7'] as string[], { minLength: 1 }),
        fc.subarray(['SPEC', 'GFM'] as string[]),
        (fuzz, churnDenom, footPool, linkPool) => {
          beat.tick();
          // Refs to phantom labels make the suffix load-bearing, not inert.
          const doc = `${fuzz.doc}\ncross refs [^${footPool[0]}] and [${linkPool[0] ?? 'SPEC'}] appear.\n`;
          const snapshots = scheduleSnapshots(doc, fuzz.sizes);
          const churnAt = Math.max(1, Math.floor(snapshots.length / churnDenom));
          const frames: FramePair[] = snapshots.map((content, i) => ({
            content,
            footnotes: i < churnAt ? footPool.slice(0, 1) : footPool,
            links: i < churnAt ? [] : linkPool,
          }));
          // Predict from the draw, independently of the actual frame builder.
          // A denominator of one leaves the switch beyond the final frame.
          totals.frames += snapshots.length;
          if (snapshots.length > 1 && churnDenom > 1 && (footPool.length > 1 || linkPool.length > 0)) totals.changes++;
          // Production also runs def-list alongside phantom definitions.
          // Its `: desc` claim can reach backward across the suffix's blank.
          for (const config of [undefined, DEFAULTS_ALL_ON]) {
            const cell = config ? totals.defaults : totals.baseline;
            const label = config ? 'fuzz-cross-chunk-defaults' : 'fuzz-cross-chunk';
            const stats = runCrossChunk(label, frames, (f) => crossChunkOptions(f, config));
            cell.frames += stats.results.length;
            cell.changes += stats.changes;
            cell.incremental += stats.incrementalFrames;
            totals.incremental += stats.incrementalFrames;
          }
        }
      ),
      soakParams('cross-chunk', { ...FC_PARAMS, numRuns }, () => totals)
    );
    beat.finish();
    if (!totals.incremental) insufficient('cross-chunk', 'no incremental frames');
    for (const name of ['baseline', 'defaults'] as const) {
      const cell = totals[name];
      if (cell.frames !== totals.frames || cell.changes !== totals.changes)
        insufficient(
          'cross-chunk',
          `${name} frames=${cell.frames}/${totals.frames}, changes=${cell.changes}/${totals.changes}`
        );
    }
  });
});
