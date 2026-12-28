import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlan } from './planning.mjs';
import { LEGS, SUITES } from './soak-contract.mjs';
import { estimate, observe, select } from './scheduler.mjs';

// Synthetic minutes, with a slow census and many shorter LaTeX segments.
const minutes = {
  census: 83,
  latex: 38,
  oracle: 26,
  'math-preview': 20,
  fuzz: 12,
  core: 9,
  state: 8,
  scanner: 8,
  vue: 5,
  react: 4,
  dir: 3,
};
function worker(slots, factor = 1) {
  return {
    slots,
    factor,
    ready: true,
    admitted: true,
    node: 'v24.22.3',
    history: { times: {} },
    active: [],
    completions: [],
    completed: 0,
  };
}
function simulate(local, remote) {
  const work = SUITES.flatMap((suite) => {
    const plan = makePlan({ batchId: 'test' }, suite, 'release', {});
    return plan.tasks.map((task) => ({ plan, task }));
  });
  const started = new Set(),
    trace = [],
    hosts = [local];
  let now = 0;
  while (work.length) {
    const next = select(work, hosts, started);
    if (next) {
      const { host, task } = next;
      const index = work.findIndex((item) => item.task === task);
      assert.ok(index >= 0);
      work.splice(index, 1);
      started.add(task.leg);
      const entry = { ...next, slots: host.slots, start: now, end: now + minutes[task.leg] * host.factor };
      host.active.push(entry);
      assert.ok(host.active.length <= host.slots);
      trace.push(entry);
      continue;
    }
    for (const h of hosts) assert.equal(h.active.length, h.slots);
    if (remote && hosts.length === 1) {
      hosts.push(remote);
      continue;
    }
    now = Math.min(...hosts.flatMap((h) => h.active.map((a) => a.end)));
    for (const h of hosts) {
      for (const a of h.active.filter((entry) => entry.end === now)) {
        if (estimate(h, a.plan, a.task).samples) continue;
        h.unsavedSamples = 0; // No timing cache writes in the simulation.
        observe(h, a, (now - a.start) * 60000);
      }
      h.active = h.active.filter((a) => a.end > now);
    }
  }
  assert.equal(trace.length, 196);
  assert.equal(trace[0].task.leg, 'math-preview');
  assert.deepEqual(new Set(trace.slice(0, LEGS.length).map((a) => a.task.leg)), new Set(LEGS));
  return trace;
}

test('early state and core work leaves room for long tasks on one host', () => {
  const trace = simulate(worker(11));
  for (const leg of ['core', 'state']) {
    assert.equal(trace.filter((a) => a.task.leg === leg && a.start < 60).length, 14);
  }
  // Longest-first alone starts just two session/state tasks in hour one.
  // Keep the finish within one short task of ideal occupancy.
  const ideal = trace.reduce((sum, a) => sum + a.end - a.start, 0) / 11;
  assert.ok(Math.max(...trace.map((a) => a.end)) <= ideal + minutes.dir);
  assert.ok(trace.filter((a) => a.task.leg === 'census').every((a) => a.start < 100));
});

test('a late cold host takes a mix of work and never waits for a timing sample', () => {
  for (const factor of [1, 3.5]) {
    const remote = worker(15, factor);
    const trace = simulate(worker(12), remote);
    const first = trace.filter((a) => a.host === remote && a.start === 0);
    assert.equal(first.length, 15);
    assert.equal(first.filter((a) => a.task.leg === 'census').length, 2);
    assert.ok(first.some((a) => a.task.leg === 'latex'));
  }
});

test('a measured slow slot prefers other work when a faster peer can drain the queue', () => {
  const plan = makePlan({ batchId: 'test' }, 'engine', 'release', {});
  const item = (leg) => ({ plan, task: plan.tasks.find((t) => t.leg === leg) });
  const long = item('latex'),
    short = item('dir');
  const fast = worker(2),
    slow = worker(2, 3);
  for (const h of [fast, slow]) {
    h.backlog = true;
    h.unsavedSamples = 0;
    observe(h, { ...long, slots: h.slots }, minutes.latex * h.factor * 60000);
  }
  fast.active = [{}, {}];
  const pick = (work) => select(work, [slow, fast], new Set(LEGS)).task;
  assert.equal(pick([long, short]), short.task);
  assert.equal(pick([long]), long.task);
  // Only LaTeX is measured. Avoid a second cold census while the first
  // is running on the slower host, without forcing a slot to wait.
  const cold = item('census');
  slow.active = [cold];
  assert.equal(pick([cold, short]), short.task);
  assert.equal(pick([cold]), cold.task);
  fast.removing = true;
  assert.equal(pick([cold, short]), cold.task);
  assert.equal(pick([long, short]), long.task);
});

test('asymmetric workers keep advancing through the tail in either admission order', () => {
  for (const [fastSlots, slowSlots] of [
    [12, 15],
    [4, 8],
  ]) {
    for (const slowFirst of [false, true]) {
      const fast = worker(fastSlots),
        slow = worker(slowSlots, 3.5);
      const trace = slowFirst ? simulate(slow, fast) : simulate(fast, slow);
      const cost = trace.reduce((sum, { task }) => sum + minutes[task.leg], 0);
      const ideal = cost / (fastSlots + slowSlots / slow.factor);
      const firstWave = Math.max(...trace.filter((a) => a.start === 0).map((a) => a.end));
      assert.ok(Math.max(...trace.map((a) => a.end)) <= Math.max(ideal, firstWave) + minutes.oracle);
    }
  }
});

test('one or two free slots make progress even when only long work remains', () => {
  for (const slots of [1, 2]) {
    const trace = simulate(worker(slots));
    assert.equal(trace[LEGS.length].task.leg, slots === 1 ? 'census' : 'core');
  }
});
