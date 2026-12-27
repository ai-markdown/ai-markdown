/** Use vitest.evidence.config.ts with EVIDENCE_SEGMENTS=1 for the fast
 * generator and failure checks. EVIDENCE_SEGMENT_FRAMES=1 separately opts
 * into two complete preprocessing passes over each of the three streams.
 * EVIDENCE_SEGMENT_CASE=soup:37245 drives just that original input, without
 * the preceding frame history. None of these modes produces release evidence. */
import fc from 'fast-check';
import { expect, test, vi } from 'vitest';
import { testEnv } from '../components/incrementalParse/spliceArbiterHarness';
import { inputDigest, soakParams } from '../components/incrementalParse/soakTelemetry';
import {
  CATALOG,
  drive,
  newMeters,
  soupDocArb,
  seamDocArb,
  shortSeamDocArb,
  type Meters,
  type Sample,
} from './latexEntryFuzz';

const streams = [
  ['soup', soupDocArb, 9210900],
  ['seam', seamDocArb, 9210900],
  ['short', shortSeamDocArb, 9212500],
] as const;
const budget = 40000;
const quick = testEnv('EVIDENCE_SEGMENTS') === '1';
const single = testEnv('EVIDENCE_SEGMENT_CASE');
const live = single === undefined && testEnv('EVIDENCE_SEGMENT_FRAMES') === '1';
const out = (process as unknown as { stdout: { write(line: string): void } }).stdout;

function accumulate(total: Meters, part: Meters): void {
  total.samples += part.samples;
  total.frames += part.frames;
  total.rewinds += part.rewinds;
  total.frozeWithoutDefinitionList += part.frozeWithoutDefinitionList;
  total.seamSamples.mathFlow += part.seamSamples.mathFlow;
  total.seamSamples.disqualified += part.seamSamples.disqualified;
  for (const [label, count] of Object.entries(part.frozeSamples))
    total.frozeSamples[label] = (total.frozeSamples[label] ?? 0) + count;
}

type Mode = 'inputs' | 'frames' | { failAt: number };

function exercise([group, arb, seed]: (typeof streams)[number], parts: 1 | 4, mode: Mode, singleIndex?: number) {
  const inputs = inputDigest();
  const frames = inputDigest();
  const total = newMeters();
  const numRuns = singleIndex === undefined ? budget / parts : 1;
  const coverage = vi.fn();
  // Use the real plugin for both runs, including its pinned RNG, bias,
  // pre-shrink observation and segment-relative path handling.
  try {
    for (let part = 0; part < parts; part++) {
      const start = singleIndex ?? part * numRuns;
      const meters = newMeters();
      let next = start;
      let first: Sample | undefined;
      let reportsBeforeFirstShrink: number | undefined;
      // The assertion callback runs before any shrink candidate. Write it now
      // so a stalled shrink cannot hide the original witness or change its index.
      const failure = vi.fn((record: { path?: string; sample?: [Sample]; shrinks?: number }) => {
        if (typeof mode === 'object') return;
        const index = next - 1;
        const sample = record.sample?.[0];
        const details = {
          ...record,
          group,
          seed,
          start,
          numRuns,
          index,
          path: record.path ?? String(index),
          config: sample && CATALOG[sample.configIndex % CATALOG.length],
          fastCheck: fc.__version,
          replay: 'EVIDENCE_SEGMENT_CASE=' + group + ':' + index,
        };
        out.write('[latex-failure] ' + JSON.stringify(details) + '\n');
      });
      vi.stubGlobal('__aimdSoak', { coverage, failure });
      const result = fc.check(
        fc.property(arb, (sample) => {
          // Real shrink candidates still need the exact predicate, but their
          // frames, counters and inputs do not belong to the original prefix.
          if (first) {
            reportsBeforeFirstShrink ??= failure.mock.calls.length;
            if (typeof mode === 'object') throw new Error('injected boundary divergence');
            if (mode === 'frames') drive(sample, group, newMeters());
            return;
          }
          const index = next++;
          inputs.append(sample);
          try {
            if (typeof mode === 'object' && index === mode.failAt) throw new Error('injected boundary divergence');
            if (mode === 'frames') drive(sample, group, meters, (frame) => frames.append([index, frame]));
          } catch (error) {
            first = sample;
            throw error;
          }
        }),
        soakParams(group, { seed, numRuns, path: String(start) }, () => meters)
      );
      if (result.failed && !(typeof mode === 'object' && first)) {
        throw new Error(
          `LaTeX ${group} seed=${seed} index=${next - 1} path=${result.counterexamplePath}\n` +
            (fc.defaultReportMessage(result) ?? 'unexpected stream failure'),
          { cause: result.errorInstance }
        );
      }
      expect(result.numSkips).toBe(0);
      expect(result.interrupted).toBe(false);
      expect(coverage).toHaveBeenCalledTimes(part + 1);
      expect(coverage.mock.calls[part][0]).toMatchObject({
        group,
        seed,
        start,
        fastCheck: '4.11.1',
        failed: result.failed,
        interrupted: false,
        numSkips: 0,
        driven: next - start,
        numRuns: next - start,
      });
      if (typeof mode === 'object' && first) {
        expect(result.failed).toBe(true);
        expect(result.numShrinks).toBeGreaterThan(0);
        expect(reportsBeforeFirstShrink).toBe(1);
        expect(result.counterexamplePath?.split(':')[0]).toBe(String(mode.failAt));
        expect(failure).toHaveBeenCalledTimes(2);
        const [original, shrunk] = failure.mock.calls.map(([record]) => record);
        expect(original).toMatchObject({ kind: 'assertion', group, seed, index: mode.failAt, sample: [first] });
        expect(shrunk).toMatchObject({
          kind: 'counterexample',
          group,
          seed,
          path: result.counterexamplePath,
          shrinks: result.numShrinks,
          sample: result.counterexample,
        });
        const prefix = inputs.finish();
        expect(prefix.driven).toBe(mode.failAt + 1);
        return { prefix, original, shrunk };
      }
      expect(result.numRuns).toBe(numRuns);
      expect(failure).not.toHaveBeenCalled();
      if (mode === 'frames') {
        expect(meters.samples).toBe(numRuns);
        accumulate(total, meters);
      }
    }
    if (typeof mode === 'object') throw new Error('injection point never reached');
    const ordered = inputs.finish();
    expect(ordered.driven).toBe(singleIndex === undefined ? budget : 1);
    if (mode === 'inputs') return { ordered };
    const trace = frames.finish();
    expect(total.samples).toBe(singleIndex === undefined ? budget : 1);
    expect(total.frames).toBeGreaterThan(0);
    expect(trace.driven).toBe(total.frames);
    return { ordered, trace, total };
  } finally {
    vi.unstubAllGlobals();
  }
}

test.skipIf(single === undefined)('replay one original frame input', { timeout: 180000 }, () => {
  const [group, raw] = (single ?? '').split(':');
  const stream = streams.find(([name]) => name === group);
  const index = Number(raw);
  if (!stream || !Number.isInteger(index) || index < 0 || index >= budget || single !== group + ':' + index)
    throw new Error('Expected EVIDENCE_SEGMENT_CASE=<soup|seam|short>:<0..39999>');
  const result = exercise(stream, 1, 'frames', index);
  out.write('[latex-case] ' + JSON.stringify({ group, seed: stream[2], index, ...result }) + '\n');
});

test.skipIf(!quick)('release boundaries preserve input order and bias', { timeout: 180000 }, () => {
  for (const stream of streams) {
    const whole = exercise(stream, 1, 'inputs');
    expect(exercise(stream, 4, 'inputs')).toEqual(whole);
    out.write('[latex-segments] ' + JSON.stringify({ group: stream[0], seed: stream[2], ...whole.ordered }) + '\n');
  }
});

test.skipIf(!quick)(
  'each first failure keeps its original sample, global index and shrink path',
  { timeout: 180000 },
  () => {
    for (const stream of streams) {
      for (const failAt of [10000, 20000, 30000]) {
        const whole = exercise(stream, 1, { failAt });
        expect(exercise(stream, 4, { failAt })).toEqual(whole);
        out.write(
          '[latex-failure] ' +
            JSON.stringify({
              group: stream[0],
              seed: stream[2],
              index: failAt,
              path: whole.shrunk?.path,
              shrinks: whole.shrunk?.shrinks,
            }) +
            '\n'
        );
      }
    }
  }
);

for (const stream of streams) {
  test.skipIf(!live)(stream[0] + ' preserves live frame traces and raw counters', { timeout: 86400000 }, () => {
    const whole = exercise(stream, 1, 'frames');
    expect(exercise(stream, 4, 'frames')).toEqual(whole);
    out.write('[latex-frames] ' + JSON.stringify({ group: stream[0], seed: stream[2], ...whole }) + '\n');
  });
}
