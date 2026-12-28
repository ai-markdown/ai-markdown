import { afterEach, expect, test, vi } from 'vitest';
import type { Point } from 'unist';
import * as engine from './advanceIncrementalParse';
import { CensusCursor } from './censusHarness';
import { engineProbe } from './conformanceOracles';
import { failCoverage, replayAt } from './soakTelemetry';
import { assertStreamEquivalence, diffLocation, runFull } from './spliceArbiterHarness';
import { CATALOG } from './testPluginCatalog';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const doc = { group: 'fragment', ordinal: 413, config: 'baseline', sample: '<d-->' };
const schedule = { cuts: [3], snapshots: ['<d-', doc.sample] };
const point = { ...doc, stage: 'P1', schedule, frame: 1 };

function setup(target?: object) {
  const failure = vi.fn();
  const record = vi.fn();
  vi.stubGlobal('__aimdSoak', { failure, replay: target && { ...target, record } });
  const cursor = Object.assign(new CensusCursor(doc.group), point);
  return { cursor, failure, record };
}

test('an exception during advance records the current frame before comparison', () => {
  const { cursor, failure } = setup();
  cursor.frame = 0;
  const advance = engine.advanceIncrementalParse;
  vi.spyOn(engine, 'advanceIncrementalParse').mockImplementation((...args) => {
    if (args[1] === doc.sample) throw new Error('advance failed');
    return advance(...args);
  });
  try {
    assertStreamEquivalence('census', schedule.snapshots, CATALOG[0], { minIncrementalFrames: 0, progress: cursor });
  } catch (error) {
    cursor.failure(error);
  }
  expect(failure.mock.calls).toEqual([[{ ...point, kind: 'assertion', message: 'Error: advance failed' }]]);
});

test('only the exact original check can witness the replay', () => {
  for (const change of [
    { group: 'name' },
    { ordinal: 414 },
    { config: 'display-only' },
    { sample: 'changed' },
    { stage: 'P2' },
    { frame: 0 },
    { schedule: { ...schedule, cuts: [2] } },
    { schedule: { ...schedule, snapshots: ['<d', doc.sample] } },
  ]) {
    const { cursor, record } = setup({ ...point, ...change });
    cursor.onPass?.();
    cursor.failure('mismatch');
    expect(record).not.toHaveBeenCalled();
  }
  const { cursor, record } = setup(point);
  expect(replayAt(doc.group, doc.ordinal)).toBeUndefined();
  cursor.failure('same failure');
  expect(record.mock.calls).toEqual([[false, point]]);
});

test('an unchecked fallback frame cannot certify a repaired comparison', () => {
  const { cursor, record } = setup(point);
  const run = (fallbackOracleSample: number) =>
    assertStreamEquivalence('census', schedule.snapshots, CATALOG[0], {
      minIncrementalFrames: 0,
      fallbackOracleSample,
      progress: cursor,
    });
  run(20);
  expect(record).not.toHaveBeenCalled();
  run(1);
  expect(record.mock.calls).toEqual([[true, point]]);
});

test('a raw probe cannot stand in for its engine check', () => {
  const target = { ...doc, stage: 'P3', probe: 'engine:plain', tail: 'probe tail text\n' };
  const { cursor, record } = setup(target);
  cursor.stage = 'P3';
  cursor.probe = 'plain';
  cursor.tail = target.tail;
  cursor.onPass?.();
  expect(record).not.toHaveBeenCalled();
  cursor.probe = 'engine:plain';
  cursor.tail = 'changed';
  cursor.onPass?.();
  expect(record).not.toHaveBeenCalled();
  cursor.tail = target.tail;
  cursor.onPass?.();
  expect(record.mock.calls).toEqual([[true, target]]);
});

test('different root defects at the same frame retain different diagnostics even after repair', () => {
  const config = CATALOG[0];
  const reference = runFull(doc.sample, config);
  const advance = engine.advanceIncrementalParse;
  let delta = 1;
  let previous: Point | undefined;
  const errors: string[] = [];
  vi.spyOn(engine, 'advanceIncrementalParse').mockImplementation((...args) => {
    if (previous) {
      previous.offset = doc.sample.length;
      previous = undefined;
    }
    const result = advance(...args);
    if (args[1] === doc.sample) {
      previous = result.mdast.position!.end;
      previous.offset = doc.sample.length + delta;
      errors.push(diffLocation(result.mdast, reference.mdast));
    }
    return result;
  });
  const first = engineProbe(doc.sample, 'tail', config, reference).disagreement;
  delta++;
  const second = engineProbe(doc.sample, 'tail', config, reference).disagreement;
  expect(first).toContain('INTERMEDIATE frame');
  expect(second).toContain('INTERMEDIATE frame');
  expect(errors).toEqual([
    'root.position.end.offset actual=6 expected=5',
    'root.position.end.offset actual=7 expected=5',
  ]);
  expect(first).toContain('mdast ' + errors[0]);
  expect(second).toContain('mdast ' + errors[1]);
  expect(first).not.toBe(second);
});

test('long child diagnostics distinguish two offsets at the same frame', () => {
  const reference = runFull('>a', CATALOG[0]).mdast;
  const actual = structuredClone(reference) as { children: { position: { end: Point } }[] };
  const last = actual.children[0].position.end;
  for (const offset of [3, 4]) {
    last.offset = offset;
    expect(diffLocation(actual, reference)).toBe(`root.children[0].position.end.offset actual=${offset} expected=2`);
  }
});

test('an unseeded census coverage failure has no fictional input', () => {
  const { failure } = setup();
  expect(() => failCoverage('fragment', undefined, 'no probes')).toThrow('no probes');
  expect(failure.mock.calls).toEqual([[{ group: 'fragment', kind: 'coverage', message: 'no probes' }]]);
});
