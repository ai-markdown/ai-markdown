/**
 * Random operation sequences over the smooth-stream controller: appends,
 * clock ticks, finish and resume, flush, dispose and revive, replacement.
 *
 * The invariants are the ones a host relies on, checked after every step:
 * the visible text is a prefix of the source, never shrinks between
 * replacements, never ends inside a grapheme cluster while the stream runs,
 * at most one frame is scheduled, and a finished stream drains completely
 * within its budget.
 *
 * An ordinary unit test, not a soak leg: the controller sits upstream of the
 * parser and has no stateless twin to compare long random streams with.
 * Scale with FUZZ_RUNS / FUZZ_SEED.
 */

import { expect, test } from 'vitest';
import fc from 'fast-check';

import { testEnv } from '../incrementalParse/spliceArbiterHarness';
import { createSmoothStreamController, SMOOTH_STREAM_PACING_PRESETS, type SmoothStreamPacing } from './controller';

const RUNS = Number(testEnv('FUZZ_RUNS') ?? 400);
const SEED = Number(testEnv('FUZZ_SEED') ?? 20261223);

/** Clusters and pieces of clusters: combining marks, joiners, regional
 *  indicators, lone surrogate halves, modifiers, Hangul jamo, conjuncts and
 *  CRLF halves, so a piece often completes a cluster an earlier one began. */
const PIECES = [
  ...['a', 'b ', '中', '**x**', '$', '\r', '\n', '\r\n', 'é', 'e\u0301', '\u0301', '\u200d', '\ufe0f', '❤', '0️⃣'],
  ...['👩\u200d👩\u200d👧', '👩', '🇨🇳', '🇨', '🇳', '👍🏽', '\ud83d', '\ude00', '\ud83c', '\udffd', '\udde8', '\uddf3'],
  ...['\u{1d165}', '\ud834', '\udd65', '각', '\u1100', '\u1161', '\u11a8', 'क्ष', '\u094d', 'ष', '\u0600', 'نص'],
];

type Step =
  | { kind: 'append' | 'replace'; text: string }
  | { kind: 'tick'; ms: number }
  | { kind: 'finish' | 'flush' | 'revive' | 'repeat' };

const textArb = (maxLength: number) =>
  fc.array(fc.constantFrom(...PIECES), { minLength: 1, maxLength }).map((parts) => parts.join(''));

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  { weight: 6, arbitrary: fc.record({ kind: fc.constant('append' as const), text: textArb(5) }) },
  { weight: 6, arbitrary: fc.record({ kind: fc.constant('tick' as const), ms: fc.constantFrom(1, 8, 16, 33, 120) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constantFrom('finish', 'flush', 'revive', 'repeat') }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('replace' as const), text: textArb(4) }) }
);

/** A backlog long enough for the pending queue to be compacted. */
const backlogArb = fc.oneof(
  { weight: 9, arbitrary: fc.constant('') },
  { weight: 1, arbitrary: fc.integer({ min: 200, max: 600 }).map((n) => 'ab\u{1d165}中'.repeat(n)) }
);

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const isClusterEnd = (text: string, at: number): boolean =>
  at === 0 || at === text.length || segmenter.segment(text).containing(at)?.index === at;

const FRAME_MS = 8;

test(`random operation sequences keep the reveal contract (runs=${RUNS} seed=${SEED})`, { timeout: 120_000 }, () => {
  let reveals = 0;
  let resumes = 0;
  fc.assert(
    fc.property(
      fc.constantFrom<SmoothStreamPacing>('smooth', 'balanced', 'responsive'),
      textArb(5),
      backlogArb,
      fc.array(stepArb, { minLength: 10, maxLength: 60 }),
      (pacing, first, backlog, steps) => {
        let clock = 0;
        const frames: Array<() => void> = [];
        const controller = createSmoothStreamController({
          pacing,
          now: () => clock,
          schedule: (callback) => {
            frames.push(callback);
            return () => {
              const index = frames.indexOf(callback);
              if (index !== -1) frames.splice(index, 1);
            };
          },
        });
        let source = first;
        let finished = false;
        // Text shown at once (the first update, a replacement, the end of a
        // finished round) may end anywhere. The cluster rule starts after it.
        let shownWhole = first.length;
        let visible = '';

        const check = (step: string): void => {
          const next = controller.getVisible();
          const at = `after ${step}: source=${JSON.stringify(source)} visible=${next.length}`;
          if (!source.startsWith(next)) expect.fail(`not a prefix ${at}`);
          if (next.length < visible.length) expect.fail(`the visible text shrank ${at}`);
          if (frames.length > 1) expect.fail(`${frames.length} frames scheduled ${at}`);
          const complete = finished && next.length === source.length;
          if (next.length > shownWhole && !complete) {
            // The last cluster can still grow, so reaching the end is early too.
            if (next.length === source.length) expect.fail(`an unconfirmed cluster shown ${at}`);
            if (!isClusterEnd(source, next.length)) expect.fail(`cut inside a cluster ${at}`);
          }
          if (step === 'tick' && !finished && next.length > visible.length) reveals += 1;
          visible = next;
        };
        const tick = (ms: number): void => {
          clock += ms;
          frames.shift()?.();
        };
        const append = (text: string): void => {
          if (finished) {
            resumes += 1;
            shownWhole = Math.max(shownWhole, visible.length);
            finished = false;
          }
          source += text;
          controller.update(source);
        };

        controller.update(source);
        check('the first update');
        if (backlog) append(backlog);
        for (const step of steps) {
          switch (step.kind) {
            case 'append':
              append(step.text);
              break;
            case 'replace':
              source = step.text;
              controller.snap(source);
              visible = '';
              shownWhole = source.length;
              finished = false;
              break;
            case 'tick':
              tick(step.ms);
              break;
            case 'finish':
              controller.finish();
              finished = true;
              break;
            case 'flush':
              controller.flush();
              break;
            case 'revive':
              controller.dispose();
              controller.update(source);
              break;
            case 'repeat':
              controller.update(source);
              break;
          }
          check(step.kind);
        }

        controller.finish();
        finished = true;
        const start = clock;
        const budget = 3 * SMOOTH_STREAM_PACING_PRESETS[pacing].drainMs + 2 * FRAME_MS;
        while (!controller.isDrained() && clock - start <= budget) {
          tick(FRAME_MS);
          check('a drain frame');
        }
        if (!controller.isDrained() || controller.getVisible() !== source)
          expect.fail(`not drained ${clock - start} ms after finish: source=${JSON.stringify(source)}`);
      }
    ),
    { numRuns: RUNS, seed: SEED }
  );
  // Per run at the lowest of 10 seeds: 2.5 reveals, 0.2 resumes.
  expect(reveals, 'ticks that revealed text while the stream ran').toBeGreaterThan(RUNS);
  expect(resumes, 'streams resumed after a finish').toBeGreaterThan(RUNS / 20);
});
