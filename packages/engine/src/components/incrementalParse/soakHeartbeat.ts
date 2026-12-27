/**
 * The supervisor watches advances of each phase counter with a monotonic clock.
 * Each input can trigger a report. A timestamp alone cannot prove progress.
 * Write to stderr directly because Vitest may suppress console output.
 */

import { testEnv } from './spliceArbiterHarness';

/** Seconds between beats; unset or 0 disables the mechanism entirely. */
const INTERVAL_MS = Math.max(0, Number(testEnv('SOAK_HEARTBEAT') ?? 0)) * 1000;

const ENABLED = INTERVAL_MS > 0;

const write = (line: string): void => {
  (process as unknown as { stderr?: { write(text: string): void } }).stderr?.write(line);
};

export interface SoakBeat {
  /** Record `units` of work (default 1) and emit a line if the interval has
   *  elapsed, including when a single unit takes longer than the interval. */
  tick(units?: number): void;
  /** Emit a final line unconditionally, so a finished shard is visibly
   *  finished rather than merely stale. */
  finish(): void;
}

const INERT: SoakBeat = { tick: () => {}, finish: () => {} };

/** Pass 0 for a phase with no known total, such as a breadth-first search. */
export function soakBeat(phase: string, total: number): SoakBeat {
  if (!ENABLED) return INERT;
  const started = Date.now();
  let done = 0;
  let next = started + INTERVAL_MS;
  return {
    tick(units = 1): void {
      done += units;
      // One slow input can span the reporting interval.
      const now = Date.now();
      if (now < next) return;
      next = now + INTERVAL_MS;
      emit(phase, done, total, started, now);
    },
    finish(): void {
      const now = Date.now();
      emit(phase, done, total, started, now, ' final');
    },
  };
}

function emit(phase: string, done: number, total: number, started: number, now: number, suffix = ''): void {
  const pct = total > 0 ? ` pct=${((done / total) * 100).toFixed(1)}` : '';
  const elapsed = Math.round((now - started) / 1000);
  write(
    `[hb] phase=${phase} done=${done}${total > 0 ? `/${total}` : ''}${pct}` +
      ` elapsed=${elapsed}s epoch=${Math.floor(now / 1000)} at=${new Date(now).toISOString()}${suffix}\n`
  );
}
