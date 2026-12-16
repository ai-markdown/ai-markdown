import { afterEach, expect, test, vi } from 'vitest';
import { createDocumentScopeCache } from '../documentScopeCache';
import { createSmoothCoordinator } from './coordinator';

// One final release of A, one B/C commit, one B disconnect and return.
// Only yield between host actions. The hook tests cover how React detects
// a stale render, reports completion and presents C after release.
const cases = ['before read', 'between read and commit', 'after commit'].flatMap((cleanup) =>
  [true, false].flatMap((finished) =>
    ['same batch', 'after cleanup'].map((returns) => ({ cleanup, finished, returns }))
  )
);

afterEach(() => vi.unstubAllGlobals());

test.each(cases)('A cleanup $cleanup, B finished=$finished, B returns $returns', ({ cleanup, finished, returns }) => {
  const tasks: (() => void)[] = [];
  vi.stubGlobal('queueMicrotask', (task: () => void) => tasks.push(task));
  const events: string[] = [];
  const cache = createDocumentScopeCache((evict) => {
    const queue = createSmoothCoordinator(() => {
      expect(queue.order).toHaveLength(0);
      expect(tasks).toHaveLength(1); // notification already queued or coalesced
      events.push('empty');
      evict();
    });
    queue.subscribe(() => events.push('notify ' + (queue.order.join('') || 'empty')));
    return queue;
  });
  // Each step consumes exactly one FIFO task. Missing or extra work fails
  // the trace instead of passing after an arbitrary number of ticks.
  function step(...expected: string[]) {
    expect(events).toHaveLength(0);
    const next = tasks.shift();
    expect(next).toBeDefined();
    next!();
    expect(events.splice(0)).toEqual(expected);
  }
  function reclaimA() {
    step('empty');
    step('notify empty');
  }

  const old = cache.get('doc');
  old.register('A');
  step('notify A');
  old.release('A');
  if (cleanup === 'before read') reclaimA();
  const read = cache.get('doc');
  if (cleanup === 'between read and commit') reclaimA();

  const live = cache.get('doc');
  expect(read === old).toBe(cleanup !== 'before read');
  expect(live === old).toBe(cleanup === 'after commit');
  live.register('B');
  if (finished) live.markDone('B');
  live.register('C');
  if (cleanup === 'after commit') step(); // A leaves, sharing B/C's pending notification.
  step('notify BC');
  expect(tasks).toHaveLength(0);
  expect(live.earliestBlockerOf('C')).toBe(finished ? null : 'B');
  expect(live.isReleased('C')).toBe(finished);

  // B reconnects with no fresh completion report. Only revival keeps done.
  live.release('B');
  if (returns === 'same batch') {
    live.register('B');
    step(); // revived, no removal or notification
    expect(live.order).toEqual(['B', 'C']);
    expect(live.done.has('B')).toBe(finished);
    expect(live.isReleased('C')).toBe(finished);
    if (!finished) {
      live.markDone('B');
      step('notify BC');
    }
  } else {
    step();
    step('notify C');
    live.register('B');
    step('notify CB');
    expect(live.done.has('B')).toBe(false);
    expect(live.earliestBlockerOf('B')).toBe('C');
  }
  expect(live.isReleased('C')).toBe(true);
  expect(live.earliestBlockerOf('C')).toBeNull();
  expect(cache.get('doc')).toBe(live);

  live.release('B');
  live.release('C');
  step();
  step('empty');
  step('notify empty');
  expect(tasks).toHaveLength(0);
  expect(cache.get('doc')).not.toBe(live);
});
