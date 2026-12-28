import fc from 'fast-check';
import { afterEach, expect, test, vi } from 'vitest';
import { drive, newMeters, seamDocArb, shortSeamDocArb, soupDocArb } from '../../preprocessors/latexEntryFuzz';
import { failCoverage, inputDigest, soakParams, soakTimeout } from './soakTelemetry';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function observe() {
  const coverage = vi.fn();
  const failure = vi.fn();
  vi.stubGlobal('__aimdSoak', { coverage, failure });
  return { coverage, failure };
}

test('slow inputs report advances without waiting for a group of 16', async () => {
  vi.stubEnv('SOAK_HEARTBEAT', '30');
  vi.resetModules();
  const { soakBeat } = await import('./soakHeartbeat');
  const stderr = (process as unknown as { stderr: { write(text: string): void } }).stderr;
  const output = vi.spyOn(stderr, 'write').mockImplementation(() => {});
  let now = 0;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    const beat = soakBeat('slow', 20);
    for (let i = 1; i <= 15; i++) {
      now += 60_000;
      beat.tick();
      expect(output).toHaveBeenLastCalledWith(expect.stringContaining('done=' + i + '/20 '));
    }
    beat.tick();
    expect(output).toHaveBeenCalledTimes(15);
  } finally {
    clock.mockRestore();
    output.mockRestore();
    vi.resetModules();
  }
});

test('only an installed supervisor disables the Vitest timeout, including smoke and probe', () => {
  vi.stubEnv('SOAK_SUPERVISED', '1');
  expect(soakTimeout(42)).toBe(42);
  observe();
  for (const profile of ['release', 'baseline', 'smoke', 'probe']) {
    vi.stubEnv('SOAK_PROFILE', profile);
    expect(soakTimeout(42)).toBe(0);
  }
  vi.stubEnv('SOAK_SUPERVISED', undefined);
  expect(soakTimeout(42)).toBe(42);
});

test('coverage failures stop the test without inventing a failing sample', () => {
  const message = 'markdown=4, minimum=5';
  expect(() => failCoverage('negative', 42, message)).toThrow(message);
  const { failure } = observe();
  expect(() => failCoverage('negative', 42, message)).toThrow(message);
  expect(failure.mock.calls).toEqual([[{ kind: 'coverage', group: 'negative', seed: 42, message }]]);
});

test('original failure and absolute sample index are delivered before any shrink', () => {
  const { failure, coverage } = observe();
  const priorReports: number[] = [];
  const params = soakParams('original', { seed: 9212500, numRuns: 20, path: '11' }, () => ({}));
  const result = fc.check(
    fc.property(fc.integer({ min: 1, max: 1000000 }), (value) => {
      priorReports.push(failure.mock.calls.length);
      throw new Error('input ' + value);
    }),
    params
  );
  expect(result.failed).toBe(true);
  expect(result.numShrinks).toBeGreaterThan(0);
  expect(priorReports[0]).toBe(0);
  expect(priorReports.slice(1).every((n) => n === 1)).toBe(true);
  expect(failure).toHaveBeenCalledTimes(2);
  expect(failure.mock.calls[0][0]).toMatchObject({ kind: 'assertion', index: 11, group: 'original', seed: 9212500 });
  expect(failure.mock.calls[0][0].sample).not.toEqual([1]);
  expect(failure.mock.calls[1][0]).toMatchObject({
    kind: 'counterexample',
    sample: [1],
    path: result.counterexamplePath,
  });
  expect(coverage.mock.calls[0][0]).toMatchObject({ driven: 1, failed: true });
});

test('fast-check replacement of a skipped input cannot satisfy the planned budget', () => {
  const { failure } = observe();
  let calls = 0;
  const p = fc.property(fc.integer(), () => {
    fc.pre(calls++ !== 0);
  });
  expect(() =>
    fc.check(
      p,
      soakParams('skip', { seed: 9212500, numRuns: 3 }, () => ({}))
    )
  ).toThrow(/skipped soak/);
  expect(calls).toBe(1);
  expect(failure.mock.calls[0][0]).toMatchObject({ kind: 'coverage', index: 0 });
  for (const path of ['1:0', '-1', '1e2', '01', ''])
    expect(() => soakParams('bad', { seed: 1, numRuns: 1, path }, () => ({}))).toThrow(/interval/);
});

test('the reported interval and generator settings come from the effective fast-check run', () => {
  const { coverage } = observe();
  const property = fc.property(fc.integer(), () => true);
  const params = () => soakParams('seam', { seed: 7, numRuns: 3, path: '10' }, () => ({}));
  for (const change of [
    { path: '0' },
    { seed: 8 },
    { numRuns: 1 },
    { randomType: 'mersenne' as const },
    { unbiased: true },
    { examples: [[1]] as [number][] },
    { skipEqualValues: true },
    { ignoreEqualValues: true },
  ]) {
    expect(() => fc.assert(property, { ...params(), ...change })).toThrow(/unexpected fast-check configuration/);
  }
  expect(coverage).not.toHaveBeenCalled();
  fc.assert(property, params());
  expect(coverage.mock.calls[0][0]).toMatchObject({
    seed: 7,
    numRuns: 3,
    start: 10,
    randomType: 'xorshift128plus',
    unbiased: false,
  });
});

test('async adapters also persist the first failure before shrinking', async () => {
  const { failure } = observe();
  const result = await fc.check(
    fc.asyncProperty(fc.string(), async () => {
      throw new Error('mount failed');
    }),
    soakParams('sessions', { seed: 9211300, numRuns: 2 }, () => ({}))
  );
  expect(result.failed).toBe(true);
  expect(failure.mock.calls[0][0]).toMatchObject({ kind: 'assertion', index: 0, message: 'Error: mount failed' });
});

test('four numeric paths preserve ordered inputs, every output frame and raw meters', { timeout: 30000 }, () => {
  for (const [group, arb, seed] of [
    ['soup', soupDocArb, 9210900],
    ['seam', seamDocArb, 9210900],
    ['short', shortSeamDocArb, 9212500],
  ] as const) {
    const n = 19;
    function exercise(parts: number) {
      vi.unstubAllGlobals();
      const output = parts > 1 ? observe() : undefined;
      const meters = newMeters();
      const trace = inputDigest();
      for (let i = 0; i < parts; i++) {
        const start = Math.floor((n * i) / parts);
        const numRuns = Math.floor((n * (i + 1)) / parts) - start;
        const samples = inputDigest();
        const prop = fc.property(arb, (sample) => {
          trace.append(sample);
          samples.append([sample]);
          drive(sample, group, meters, trace.append);
        });
        fc.assert(
          prop,
          parts === 1 ? { numRuns, seed } : soakParams(group, { numRuns, seed, path: String(start) }, () => meters)
        );
        if (output)
          expect(output.coverage.mock.calls[i][0]).toMatchObject({
            group,
            start,
            seed,
            numRuns,
            numSkips: 0,
            failed: false,
            interrupted: false,
            fastCheck: '4.11.1',
            ...samples.finish(),
          });
      }
      expect(meters.samples).toBe(n);
      return { trace: trace.finish(), meters };
    }
    expect(exercise(4)).toEqual(exercise(1));
  }
});

test('a first failure at a segment boundary keeps the global index and shrink path', () => {
  for (const [group, arb, seed] of [
    ['soup', soupDocArb, 9210900],
    ['seam', seamDocArb, 9210900],
    ['short', shortSeamDocArb, 9212500],
  ] as const) {
    function inject(start: number) {
      const { failure } = observe();
      let position = start;
      const run = fc.check(
        fc.property(arb, () => {
          if (position++ >= 14) throw new Error('injected divergence');
        }),
        soakParams(group, { seed, numRuns: 19 - start, path: String(start) }, () => ({}))
      );
      expect(run.failed).toBe(true);
      expect(failure.mock.calls[0][0]).toMatchObject({ group, index: 14, seed, kind: 'assertion' });
      expect(run.counterexamplePath).toMatch(/^14(:|$)/);
      return failure.mock.calls;
    }
    expect(inject(14)).toEqual(inject(0));
  }
});

test('recorded input replay only replaces the selected group and absolute index', () => {
  const record = vi.fn();
  vi.stubGlobal('__aimdSoak', {
    coverage: vi.fn(),
    failure: vi.fn(),
    replay: { group: 'seam', index: 11, sample: ['recorded'], record },
  });
  const trace: string[] = [];
  for (const group of ['soup', 'seam', 'short']) {
    const property = fc.property(fc.constant(group), (sample) => {
      trace.push(sample);
    });
    fc.assert(
      property,
      soakParams(group, { seed: 9210900, numRuns: 3, path: '10' }, () => ({}))
    );
  }
  expect(trace).toEqual(['soup', 'soup', 'soup', 'seam', 'recorded', 'seam', 'short', 'short', 'short']);
  expect(record).toHaveBeenCalledExactlyOnceWith(true);
});
