/** Bounded, opt-in calibration. Run once per seed with vitest.evidence.config.ts.
 * The two fixed training streams (3100005, 3100006) are disjoint from the
 * two holdouts (9212500, 9212501). All four are reserved for diagnostics.
 * The CI and smoke budgets are prefixes of the 40,000-sample stream.
 *
 * Observed minima for profiles/latex.json v1 (fast-check 4.11.1, Node
 * 24.22.3, latex.ts blob ae56a0e0213e, latexEntryFuzz.ts blob 7b589bb106b8).
 * The four streams exercised 3,840,486 frames. Forced is the smaller
 * of the two threshold-zero counts. Counts are per group,
 * with no credit for the long seam or soup assertions.
 *
 *   budget  streams   defaults forced pluginOff mathFlow disqualified rewinds
 *      400  training         6    109        57       25           37      89
 *      400  holdout          7    112        66       20           40     115
 *     1000  training        18    291       160       61           98     243
 *     1000  holdout         18    290       175       56           94     262
 *    40000  training      1038  11455      6409     1939         3755    9738
 *    40000  holdout        998  11600      6486     1982         3807    9471
 */
import fc from 'fast-check';
import { expect, test } from 'vitest';
import { testEnv } from '../components/incrementalParse/spliceArbiterHarness';
import { drive, newMeters, shortSeamDocArb } from './latexEntryFuzz';

const seed = Number(testEnv('EVIDENCE_SHORT_SEED'));
test.skipIf(!Number.isSafeInteger(seed))('short seam coverage at each logical budget', { timeout: 3_600_000 }, () => {
  const meters = newMeters();
  const out = (process as unknown as { stdout: { write(line: string): void } }).stdout;
  const result = fc.check(
    fc.property(shortSeamDocArb, (sample) => {
      drive(sample, 'short', meters);
      if ([400, 1000, 10000, 20000, 30000, 40000].includes(meters.samples))
        out.write('[short-calibration] ' + JSON.stringify({ seed, meters }) + '\n');
    }),
    { seed, numRuns: 40000, endOnFailure: true }
  );
  expect(result.failed, fc.defaultReportMessage(result) ?? '').toBe(false);
  expect(result.interrupted).toBe(false);
  expect(result.numSkips).toBe(0);
  expect(meters.samples).toBe(40000);
});
