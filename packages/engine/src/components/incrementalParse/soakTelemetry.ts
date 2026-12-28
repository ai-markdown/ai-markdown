/** Test-only instrumentation. Vitest installs the sink before collecting a
 * supervised task. No evidence or unbounded timeouts on a normal test run. */
import fc from 'fast-check';

export type CensusWitness = {
  group: string;
  ordinal: number;
  config: string;
  sample: string;
} & (
  | { stage: 'P1' | 'P2'; schedule: { cuts: number[]; snapshots: string[] }; frame: number }
  | { stage: 'P3'; probe: string; tail?: string }
);

interface Sink {
  replay?:
    | { group: string; index: number; sample: unknown; record(passed: boolean): void }
    | (CensusWitness & { record(passed: boolean, witness: CensusWitness): void });
  coverage(record: object): void;
  failure(record: object): void;
}

const sink = () => (globalThis as { __aimdSoak?: Sink }).__aimdSoak;
const env = (process as unknown as { env: Record<string, string | undefined> }).env;

export function soakTimeout(ordinary: number): number {
  // All supervised profiles have a separate process watching actual progress.
  return sink() && env.SOAK_SUPERVISED === '1' ? 0 : ordinary;
}

export function recordCoverage(record: object): void {
  sink()?.coverage(record);
}

export function recordFailure(group: string, message: string, details: object): void {
  sink()?.failure({ group, kind: 'assertion', message, ...details });
}

// A coverage floor concerns the whole input stream. There is no failing
// sample to shrink or replay individually.
export function failCoverage(group: string, seed: number | undefined, message: string): never {
  sink()?.failure({ group, kind: 'coverage', message, ...(seed === undefined ? {} : { seed }) });
  throw new Error(message);
}

export function replayAt(group: string, index: number) {
  const replay = sink()?.replay;
  return replay?.group === group && 'index' in replay && replay.index === index ? replay : undefined;
}

export function censusReplay(group: string) {
  const replay = sink()?.replay;
  return replay?.group === group && 'ordinal' in replay ? replay : undefined;
}

export function inputDigest() {
  // The engine package intentionally does not require the Node type library.
  const host = process as unknown as {
    getBuiltinModule(name: 'node:crypto'): {
      createHash(algorithm: 'sha256'): { update(value: string): void; digest(encoding: 'hex'): string };
    };
  };
  const hash = host.getBuiltinModule('node:crypto').createHash('sha256');
  let driven = 0;
  return {
    append(value: unknown) {
      hash.update(JSON.stringify(value) + '\n');
      driven++;
    },
    finish() {
      return { digest: hash.digest('hex'), driven };
    },
  };
}

/** Observe the existing predicate rather than regenerating its inputs. The
 * first failed call must reach the durable sink before fast-check shrinks it.
 * Shrink candidates are diagnostic and never count towards the budget. */
export function soakParams(
  group: string,
  params: { numRuns: number; seed: number; path?: string },
  metrics: () => object
) {
  const output = sink();
  if (!output) return params;
  const start = Number(params.path ?? 0);
  if (!Number.isSafeInteger(start) || start < 0 || (params.path !== undefined && params.path !== String(start)))
    throw new Error('invalid soak interval');
  const inputs = inputDigest();
  let failed = false;
  let position = start;
  const observe: fc.UniversalPlugin = () => ({
    decorateRun: (run) => (input) => {
      if (failed) return run(input);
      const index = position++;
      // A diagnostic can substitute the recorded input at its original
      // position. Earlier predicates still establish their module history.
      const replay = replayAt(group, index);
      if (replay) input = replay.sample as typeof input;
      inputs.append(input);
      const report = <R extends Awaited<ReturnType<typeof run>>>(result: R): R => {
        replay?.record(result === null);
        if (result !== null) {
          failed = true;
          const message = 'error' in result ? String(result.error) : 'skipped soak sample';
          output.failure({
            group,
            kind: 'error' in result ? 'assertion' : 'coverage',
            message,
            seed: params.seed,
            index,
            sample: input,
          });
          // A skipped input invalidates the original interval. Don't allow
          // fast-check to replace it with an input from the next segment.
          if (!('error' in result)) throw new Error(message);
        }
        return result;
      };
      const result = run(input);
      if (result && 'then' in result) return result.then(report);
      return report(result);
    },
    onAllRunsComplete(result) {
      // A caller can override returned parameters before invoking fc.assert.
      // A successful sample count alone would hide a replay of segment zero
      // or an injected example that displaced a generated input.
      const actual = result.runConfiguration;
      const randomType = typeof actual.randomType === 'function' ? actual.randomType.name : actual.randomType;
      if (
        actual.path !== (params.path ?? '') ||
        actual.seed !== params.seed ||
        actual.numRuns !== params.numRuns ||
        randomType !== 'xorshift128plus' ||
        actual.unbiased !== false ||
        actual.examples?.length !== 0 ||
        actual.skipEqualValues !== false ||
        actual.ignoreEqualValues !== false
      ) {
        throw new Error('unexpected fast-check configuration for ' + group);
      }
      if (result.failed && result.counterexamplePath) {
        output.failure({
          group,
          kind: 'counterexample',
          message: String(result.errorInstance),
          seed: result.seed,
          path: result.counterexamplePath,
          shrinks: result.numShrinks,
          sample: result.counterexample,
        });
      }
      const record = {
        group,
        start: Number(actual.path),
        seed: result.seed,
        fastCheck: fc.__version,
        randomType,
        unbiased: actual.unbiased,
        ...inputs.finish(),
        numRuns: result.numRuns,
        numSkips: result.numSkips,
        interrupted: result.interrupted,
        failed: result.failed,
        metrics: metrics(),
      };
      output.coverage(record);
      if (
        !result.failed &&
        (failed ||
          result.interrupted ||
          result.numSkips !== 0 ||
          result.numRuns !== params.numRuns ||
          record.driven !== params.numRuns)
      ) {
        failCoverage(group, params.seed, 'incomplete or skipped soak samples in ' + group);
      }
    },
  });
  return { ...params, randomType: 'xorshift128plus' as const, unbiased: false, plugins: [observe] };
}
