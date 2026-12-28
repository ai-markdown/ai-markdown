/**
 * Shared splice-equivalence ARBITER harness — the oracle every incremental
 * verification suite drives (spliceEquivalence fixtures, the fuzz arbiter,
 * the bounded-exhaustive sweep, the sensitivity meta-tests).
 *
 * Contract enforced: for every streaming frame, the `{mdast, hast}` that
 * `advanceIncrementalParse` returns (spliced or not) is DEEP-EQUAL —
 * positions included, no normalization — to a fresh full-pipeline run over
 * the same snapshot (plus phantom suffix in cross-chunk mode).
 *
 * Two cost controls in the arbiter loop:
 *
 * - The oracle result is memoized per config, bounded to 256 entries. The
 *   exported `runFull` is not cached; it has many callers outside this
 *   module. The cached trees were deep-frozen through a full fuzz run and a
 *   census shard on 2026-09-03 with no writes, so nothing in the loop
 *   mutates them. Hit rate: 66% on the census leg (each cut schedule
 *   re-parses the full document), about 8% on the fuzz legs.
 *
 * - On fallback frames the oracle comparison can be sampled, via
 *   `StreamOptions.fallbackOracleSample`. On a fallback frame the engine ran
 *   `runPipeline(content)` and returned its trees unchanged, and the oracle
 *   runs the same pipeline on the same content, so the comparison only
 *   verifies the engine's `usedIncremental` report. Sampling keeps that
 *   check at a fixed fraction. Incremental frames are always compared. The
 *   default is every frame; only the soak legs pass a denominator.
 *
 * TEST-ONLY module: imports vitest's `expect` and must never be exported
 * from the package index. Deliberately assertion-minimal — it reports
 * StreamStats and lets each call site pin its own incremental-engagement
 * floor (corpora demand >50%, hazard-dense fuzz families legitimately sit
 * far lower; a floor baked in here would fight one of them).
 *
 * @module components/incrementalParse/spliceArbiterHarness
 */

import { expect } from 'vitest';
import isEqual from 'lodash-es/isEqual';

import { parseStage, transformStage } from '../markdown';
import { buildPhantomSuffix, createPhantomSuffixCloser, phantomSuffixCloser } from '../remarkInjectPhantomDefs';
import { advanceIncrementalParse, type AdvanceOptions, type IncrementalParseState } from './advanceIncrementalParse';
import { adapterGrammar, buildAdvanceOptions, type CatalogConfig } from './testPluginCatalog';

/** Test-only env access: the package's ambient `process` shim deliberately
 *  types only NODE_ENV (browser-shippable code must not grow env deps);
 *  vitest runs under real node where arbitrary keys are fine. */
export const testEnv = (key: string): string | undefined => (process.env as Record<string, string | undefined>)[key];

/** Fresh full-pipeline run — the reference the splice must match. */
export function runFull(content: string, config: CatalogConfig): { mdast: unknown; hast: unknown } {
  const options = buildAdvanceOptions(config);
  const parsed = parseStage({
    children: content,
    remarkPlugins: options.remarkPlugins,
    rehypePlugins: options.rehypePlugins,
    remarkRehypeOptions: options.remarkRehypeOptions,
  });
  const hast = transformStage(parsed);
  return { mdast: parsed.mdast, hast };
}

type OracleRun = ReturnType<typeof runFull>;

/** Per-config FIFO cap. 256 gives 65.7% hits on the census leg against 66.4%
 *  unbounded, at about 1 MB per shard. Keyed by config object rather than
 *  label so two configs with the same label cannot share entries. */
const ORACLE_MEMO_CAP = 256;
const oracleMemo = new WeakMap<CatalogConfig, Map<string, OracleRun>>();

function memoizedOracle(snapshot: string, config: CatalogConfig): OracleRun {
  let bucket = oracleMemo.get(config);
  if (!bucket) {
    bucket = new Map();
    oracleMemo.set(config, bucket);
  }
  const hit = bucket.get(snapshot);
  if (hit) return hit;
  const run = runFull(snapshot, config);
  if (bucket.size >= ORACLE_MEMO_CAP) bucket.delete(bucket.keys().next().value!);
  bucket.set(snapshot, run);
  return run;
}

/** FNV-1a over the snapshot text. Sampling is keyed on content so the set of
 *  compared frames depends only on the document and is the same under shrink
 *  replay and across machines. */
function snapshotHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Fallback-sample denominator from `FALLBACK_ORACLE_SAMPLE`. Unset means 1
 * (every frame), so CI, preflight and a bare `vitest run` are unchanged;
 * `pnpm soak run` sets 20. Shared by the fuzz and census legs so
 * they use the same default.
 */
export function fallbackOracleSampleFromEnv(): number {
  const raw = testEnv('FALLBACK_ORACLE_SAMPLE');
  if (raw === undefined) return 1;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`FALLBACK_ORACLE_SAMPLE must be a positive integer, got ${JSON.stringify(raw)}`);
  }
  return n;
}

function showDifference(value: unknown): string {
  const text = JSON.stringify(value) ?? String(value);
  return text.length <= 300 ? text : `${text.slice(0, 300)}… (length=${text.length} hash=${snapshotHash(text)})`;
}

/** On failure only, find the first differing field before shortening its
 * value. Replay must distinguish different defects at the same frame, even
 * if they occur beyond the first 300 characters of a serialized node. */
export function diffLocation(actual: unknown, expected: unknown, path = 'root'): string {
  if (actual && expected && typeof actual === 'object' && typeof expected === 'object') {
    const a = actual as Record<string, unknown>;
    const b = expected as Record<string, unknown>;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (Object.hasOwn(a, key) === Object.hasOwn(b, key) && isEqual(a[key], b[key])) continue;
      const child = Array.isArray(a) ? `${path}[${key}]` : `${path}.${key}`;
      return diffLocation(a[key], b[key], child);
    }
  }
  return `${path} actual=${showDifference(actual)} expected=${showDifference(expected)}`;
}

export interface StreamStats {
  frames: number;
  incrementalFrames: number;
  /** Incremental frames that also re-rendered frozen blocks whose link
   *  definition values changed (referenceRepair.ts) — optimistic mode only. */
  repairedFrames: number;
}

export interface StreamOptions {
  /**
   * Anti-vacuity floor on incremental engagement across the driven
   * schedule. DEFAULT 1: a stream pin that never once splices compares the
   * full path against the full path and pins nothing — the empty-pin class
   * the 2026-08-26 review found twice (bogusWindowRecovery's member-steal
   * schedules, type7Interrupt's container battery).
   *
   * Pass 0 EXPLICITLY where zero engagement is the asserted outcome —
   * poison-to-boundary-0 fixtures — or where the floor lives in an
   * aggregate the caller owns (the fuzz families, the bounded census).
   * Vacuity stays possible; it stops being invisible.
   */
  minIncrementalFrames?: number;
  /**
   * Run the oracle on every Nth fallback frame, selected by content hash.
   * Default 1: every frame. Incremental frames are always compared. See the
   * module header. Only the soak legs set this.
   */
  fallbackOracleSample?: number;
  /** Set before advancing, including frames that throw. Only an actual
   *  comparison can witness a passing census replay. */
  progress?: { frame: number; onPass?: () => void };
}

/**
 * Chain the state machine across snapshots, asserting per-frame equivalence
 * against a fresh full parse. Returns how often the incremental path ran so
 * callers can assert they exercised what they claim to exercise.
 */
export function assertStreamEquivalence(
  name: string | (() => string),
  snapshots: string[],
  config: CatalogConfig,
  streamOptions?: StreamOptions
): StreamStats {
  // The production lineage: the adapters' grammar capability on top of the
  // catalog's chain (see adapterGrammar).
  const options = { ...buildAdvanceOptions(config), ...adapterGrammar(config) };
  return runStream(
    name,
    snapshots,
    options,
    (snapshot) => memoizedOracle(snapshot, config),
    config.label,
    streamOptions
  );
}

/** Fresh full-pipeline run over a caller-built option set. */
export function runFullWith(content: string, options: AdvanceOptions): OracleRun {
  const parsed = parseStage({
    children: content,
    remarkPlugins: options.remarkPlugins,
    rehypePlugins: options.rehypePlugins,
    remarkRehypeOptions: options.remarkRehypeOptions,
  });
  const hast = transformStage(parsed);
  return { mdast: parsed.mdast, hast };
}

const optionsOracleMemo = new WeakMap<AdvanceOptions, Map<string, OracleRun>>();

/**
 * `assertStreamEquivalence` for an option set that is not a catalog cell:
 * the oracle runs exactly the chain the engine is handed, so a pipeline
 * without remark-math, or one that leaves a grammar capability undeclared,
 * is arbitrated against itself. `label` names the cell in failure messages.
 * The oracle memo is keyed by the options object.
 */
export function assertStreamEquivalenceFor(
  name: string | (() => string),
  snapshots: string[],
  options: AdvanceOptions,
  label: string,
  streamOptions?: StreamOptions
): StreamStats {
  const oracle = (snapshot: string): OracleRun => {
    let bucket = optionsOracleMemo.get(options);
    if (!bucket) {
      bucket = new Map();
      optionsOracleMemo.set(options, bucket);
    }
    const hit = bucket.get(snapshot);
    if (hit) return hit;
    const run = runFullWith(snapshot, options);
    if (bucket.size >= ORACLE_MEMO_CAP) bucket.delete(bucket.keys().next().value!);
    bucket.set(snapshot, run);
    return run;
  };
  return runStream(name, snapshots, options, oracle, label, streamOptions);
}

function runStream(
  name: string | (() => string),
  snapshots: string[],
  options: AdvanceOptions,
  oracle: (snapshot: string) => OracleRun,
  label: string,
  streamOptions?: StreamOptions
): StreamStats {
  const fallbackSample = streamOptions?.fallbackOracleSample ?? 1;
  const progress = streamOptions?.progress;
  let state: IncrementalParseState | null = null;
  let incrementalFrames = 0;
  let repairedFrames = 0;
  // A splice transforms its tail once; a second transform on the same
  // incremental frame looks for references to repair. Finding none it returns
  // the tree it was given, the same on every call; a repair builds a new one.
  let transforms = 0;
  let repaired = false;
  const measured: AdvanceOptions = {
    ...options,
    measure: (stage, fn) => {
      const value = fn();
      if (stage === 'transform' && ++transforms === 2) repaired = value !== null && value !== fn();
      return value;
    },
  };

  snapshots.forEach((snapshot, frame) => {
    if (progress) progress.frame = frame;
    transforms = 0;
    repaired = false;
    const result = advanceIncrementalParse(state, snapshot, measured);
    state = result.nextState;
    if (result.usedIncremental) incrementalFrames += 1;
    if (result.usedIncremental && repaired) repairedFrames += 1;

    // The engine has already run for this frame; only the comparison is
    // sampled, and only on fallback frames.
    if (!result.usedIncremental && fallbackSample > 1 && snapshotHash(snapshot) % fallbackSample !== 0) {
      return;
    }

    const expected = oracle(snapshot);
    const where = () =>
      `${typeof name === 'function' ? name() : name} [${label}] frame=${frame} len=${snapshot.length} boundary=${result.boundary} incremental=${result.usedIncremental}`;
    if (!isEqual(result.hast, expected.hast)) {
      expect.fail(`${where()} — hast mismatch: ${diffLocation(result.hast, expected.hast)}`);
    }
    if (!isEqual(result.mdast, expected.mdast)) {
      expect.fail(`${where()} — mdast mismatch: ${diffLocation(result.mdast, expected.mdast)}`);
    }
    progress?.onPass?.();
  });

  const floor = streamOptions?.minIncrementalFrames ?? 1;
  if (incrementalFrames < floor) {
    expect.fail(
      `${typeof name === 'function' ? name() : name} [${label}] drove ${snapshots.length} frames with incrementalFrames=${incrementalFrames} ` +
        `(floor ${floor}) — the splice never ran, so this pin compared the full path against itself. ` +
        `If zero engagement IS the assertion here, pass { minIncrementalFrames: 0 }.`
    );
  }
  return { frames: snapshots.length, incrementalFrames, repairedFrames };
}

/** One cross-chunk frame: chunk content plus the registry's missing labels
 *  (which become the phantom suffix). */
export interface FramePair {
  content: string;
  footnotes: string[];
  links: string[];
}

/**
 * Cross-chunk (phantom suffix) arbiter loop. Reference = full parse of
 * `content + suffix` with the SAME options — the suffix is an always-tail
 * input, so the oracle sees exactly what a fresh coordinated parse sees.
 */
export function runCrossChunk(
  name: string,
  frames: FramePair[],
  optionsFor: (f: FramePair) => AdvanceOptions
): { incrementalFrames: number; results: boolean[] } {
  let state: IncrementalParseState | null = null;
  let incrementalFrames = 0;
  const results: boolean[] = [];
  let streamCloser: ReturnType<typeof createPhantomSuffixCloser> | null = null;
  frames.forEach((frame, i) => {
    const frameOptions = optionsFor(frame);
    streamCloser ??= createPhantomSuffixCloser(frameOptions.mathFlow);
    // Mirror production (core's pipeline memo): the phantom defs are
    // preceded by an output-neutral closer for a fence/math block left open
    // at the end of the frame, so a mid-block frame still registers them.
    const defs = buildPhantomSuffix({
      missingFootnotes: new Set(frame.footnotes),
      missingLinks: new Set(frame.links),
    });
    const closer = defs === '' ? '' : phantomSuffixCloser(frame.content, frameOptions.mathFlow);
    // Production uses the stateful closer (one per session, fed every
    // frame that has a suffix); it must return the same bytes.
    if (defs !== '') {
      const resumed = streamCloser(frame.content);
      if (resumed !== closer)
        throw new Error(
          `${name}: frame ${i}: stateful closer ${JSON.stringify(resumed)} != ${JSON.stringify(closer)}\n` +
            JSON.stringify(frame.content)
        );
    }
    const suffix = defs === '' ? '' : closer + defs;
    // The closer must be OUTPUT-NEUTRAL: `content + closer` parses to the
    // same mdast (positions aside) as `content` alone — the oracle below is
    // `content + suffix` on both sides, so it cannot see a closer that
    // opens a block by itself (v2.4.0 review R1). Assert it here.
    if (closer !== '') {
      const remarkPlugins = frameOptions.remarkPlugins;
      const bare = parseStage({
        children: frame.content,
        remarkPlugins,
        rehypePlugins: [],
        remarkRehypeOptions: {},
      }).mdast;
      const closed = parseStage({
        children: frame.content + closer,
        remarkPlugins,
        rehypePlugins: [],
        remarkRehypeOptions: {},
      }).mdast;
      const strip = (t: unknown) => JSON.stringify(t, (k, v) => (k === 'position' ? undefined : v));
      if (strip(bare) !== strip(closed)) {
        expect.fail(
          `${name} frame=${i} closer ${JSON.stringify(closer)} is not output-neutral for ${JSON.stringify(frame.content)}`
        );
      }
    }
    const options = { ...frameOptions, phantomSuffix: suffix };
    const result = advanceIncrementalParse(state, frame.content, options);
    state = result.nextState;
    if (result.usedIncremental) incrementalFrames += 1;
    results.push(result.usedIncremental);

    const full = parseStage({
      children: frame.content + suffix,
      remarkPlugins: options.remarkPlugins,
      rehypePlugins: options.rehypePlugins,
      remarkRehypeOptions: options.remarkRehypeOptions,
    });
    const fullHast = transformStage(full);
    const label = `${name} frame=${i} len=${frame.content.length} incremental=${result.usedIncremental}`;
    if (!isEqual(result.hast, fullHast)) {
      expect.fail(`${label} — hast mismatch: ${diffLocation(result.hast, fullHast)}`);
    }
    if (!isEqual(result.mdast, full.mdast)) {
      expect.fail(`${label} — mdast mismatch: ${diffLocation(result.mdast, full.mdast)}`);
    }
  });
  return { incrementalFrames, results };
}
