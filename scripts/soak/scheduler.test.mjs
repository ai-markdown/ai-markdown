/* global AbortController */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { makePlan } from './planning.mjs';
import { LEGS, SUITES } from './soak-contract.mjs';
import { configure, estimate, observe, projectReleaseMs, saveProbeHints, select } from './scheduler.mjs';

const minute = 60_000;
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
function hintedWorker(t, slots, factor = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'soak-scheduler-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const host = worker(slots, factor);
  host.alias = host.hostId = 'worker-' + factor;
  host.resources = { machineKey: host.alias, cores: slots + 1, memory: 64 * 2 ** 30, available: 32 * 2 ** 30 };
  const plans = SUITES.map((suite) => makePlan({ batchId: 'test' }, suite, 'release', {}));
  const legs = Object.fromEntries(LEGS.map((leg) => [leg, { releaseTaskMs: minutes[leg] * factor * minute }]));
  assert.ok(saveProbeHints(dir, host, plans, legs));
  configure(host, dir, slots);
  return host;
}
function running(host, plan, task, start) {
  const startedAt = start * minute;
  const timing = estimate(host, plan, task);
  return {
    host,
    plan,
    task,
    slots: host.slots,
    start,
    end: start + minutes[task.leg] * host.factor,
    startedAt,
    expectedMs: timing.expectedMs,
    attempt: { status: 'running', startedAt, timing },
    stop: new AbortController(),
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
    const next = select(work, hosts, started, undefined, now * minute);
    if (next) {
      const { host, task } = next;
      const index = work.findIndex((item) => item.task === task);
      assert.ok(index >= 0);
      work.splice(index, 1);
      started.add(task.leg);
      const entry = running(host, next.plan, task, now);
      host.active.push(entry);
      assert.ok(host.active.length <= host.slots);
      trace.push(entry);
      continue;
    }
    const idle = hosts.filter((h) => h.active.length < h.slots);
    for (const h of idle) {
      assert.ok(hosts.some((peer) => peer.factor < h.factor && peer.active.length === peer.slots));
      h.waited = true;
    }
    if (remote && hosts.length === 1) {
      hosts.push(remote);
      continue;
    }
    const active = hosts.flatMap((h) => h.active);
    let event = Math.min(...active.map((a) => a.end));
    // Reconsider a deferred dispatch if a forecast expires before the next completion.
    if (idle.length) {
      assert.ok(work.every(({ plan, task }) => plan.suite === 'engine' && task.shard >= 7));
      for (const a of active) {
        const expiry = (a.startedAt + a.expectedMs) / minute;
        if (expiry > now) event = Math.min(event, expiry);
      }
    }
    assert.ok(Number.isFinite(event) && event > now);
    now = event;
    for (const h of hosts) {
      for (const a of h.active.filter((entry) => entry.end === now)) {
        if (estimate(h, a.plan, a.task).samples) continue;
        h.unsavedSamples = 0; // No timing cache writes in the simulation.
        observe(h, a, (now - a.start) * minute);
      }
      h.active = h.active.filter((a) => a.end > now);
    }
  }
  assert.equal(trace.length, 196);
  assert.equal(new Set(trace.map((a) => a.task.taskId)).size, 196);
  return trace;
}

const shards = Array.from({ length: 14 }, (_, i) => i);
const adapters = shards.flatMap((i) => [`react-${i}-0`, `vue-${i}-0`]);
const prefix = [...adapters, ...shards.map((i) => `core-${i}-0`)];

test('adapter pairs precede Core, then seven reference-ordered Engine rounds precede the measured tail', () => {
  const trace = simulate(worker(1));
  const ids = trace.map((a) => a.task.taskId);
  assert.deepEqual(ids.slice(0, prefix.length), prefix);

  // With one slot each leg has a measurement by its second round.
  const cold = worker(1);
  const descending = (a, b) => b - a;
  const engine = trace.slice(prefix.length);
  for (const shard of shards.slice(0, 7)) {
    const round = engine.splice(0, 11);
    assert.ok(round.every(({ task }) => task.shard === shard));
    const costs = round.map(({ plan, task }) => estimate(cold, plan, task).expectedMs);
    assert.deepEqual(costs, costs.toSorted(descending));
    const latex = round.filter((a) => a.task.leg === 'latex');
    assert.deepEqual(
      latex.map((a) => a.task.segment),
      [0, 1, 2, 3]
    );
  }
  const costs = engine.map((a) => minutes[a.task.leg]);
  assert.deepEqual(costs, costs.toSorted(descending));
});

test('a free slot advances across suite and round boundaries without waiting for completion', () => {
  const trace = simulate(worker(2));
  for (const next of [adapters.length, prefix.length, prefix.length + 11, prefix.length + 7 * 11]) {
    assert.ok(
      trace.slice(0, next).some((a) => a.end > trace[next].start),
      trace[next].task.taskId
    );
  }
});

test('one host finishes within one short task of ideal occupancy', () => {
  const trace = simulate(worker(11));
  const ideal = trace.reduce((sum, a) => sum + a.end - a.start, 0) / 11;
  assert.ok(Math.max(...trace.map((a) => a.end)) <= ideal + minutes.dir);
  // Every leg is measured by the tail. Project from a different input order.
  const byLegMs = Object.fromEntries(Object.entries(minutes).map(([leg, cost]) => [leg, cost * minute]));
  assert.equal(projectReleaseMs(trace.toReversed(), 11, byLegMs), Math.max(...trace.map((a) => a.end)) * minute);
});

test('a late cold host fills its slots from the same alternating adapter queue', () => {
  for (const factor of [1, 3.5]) {
    const remote = worker(15, factor);
    const trace = simulate(worker(12), remote);
    const first = trace.filter((a) => a.host === remote && a.start === 0);
    assert.deepEqual(
      first.map((a) => a.task.taskId),
      adapters.slice(12, 27)
    );
  }
});

test('hints keep an oversized census off the slower host without crossing round boundaries', (t) => {
  const solo = Math.max(...simulate(worker(14)).map((a) => a.end));
  for (const slowFirst of [false, true]) {
    const fast = hintedWorker(t, 14);
    const slow = hintedWorker(t, 15, 6);
    const trace = slowFirst ? simulate(slow, fast) : simulate(fast, slow);
    const ids = trace.map((a) => a.task.taskId);
    assert.deepEqual(ids.slice(0, prefix.length), prefix);
    const engine = trace.slice(prefix.length);
    for (const shard of shards.slice(0, 7)) assert.ok(engine.splice(0, 11).every((a) => a.task.shard === shard));
    assert.ok(trace.every((a) => a.task.leg !== 'census' || a.host === fast));
    assert.ok(Math.max(...trace.map((a) => a.end)) < solo);
  }
});

test('a hint on either side can change priority but cannot make a slot wait', (t) => {
  const plan = makePlan({ batchId: 'test' }, 'engine', 'release', {});
  const item = (leg, shard) => ({ plan, task: plan.tasks.find((a) => a.leg === leg && a.shard === shard) });
  const census = item('census', 2);
  const short = item('dir', 2);
  const tail = item('census', 7);
  const tailShort = item('dir', 7);
  for (const measured of ['neither', 'fast', 'slow', 'both']) {
    const fast = hintedWorker(t, 1);
    const slow = hintedWorker(t, 1, 6);
    fast.backlog = slow.backlog = true;
    observe(fast, { ...item('dir', 0), slots: 1 }, minutes.dir * minute);
    fast.active.push(running(fast, plan, item('dir', 1).task, 0));
    const sample = { ...item('census', 0), slots: 1 };
    if (measured === 'fast' || measured === 'both') observe(fast, sample, minutes.census * minute);
    if (measured === 'slow' || measured === 'both') observe(slow, sample, minutes.census * 6 * minute);
    const pick = (...work) => select(work, [slow, fast], new Set(LEGS), undefined, 0)?.task;
    assert.equal(pick(census, short), short.task);
    assert.equal(pick(census, item('dir', 3)), census.task);
    assert.equal(pick({ ...census, avoidHostId: fast.hostId }, short), census.task);
    // A hinted task fills the slot even after a measured census was deferred.
    assert.equal(pick(tail, tailShort), tailShort.task);
    assert.equal(pick(tailShort), tailShort.task);
    assert.equal(pick(tail), measured === 'both' ? undefined : tail.task);
    fast.removing = true;
    assert.equal(pick(census, short), census.task);
  }
});

test('a deferred measured task outranks an equal or longer hinted tail task', (t) => {
  const plan = makePlan({ batchId: 'test' }, 'engine', 'release', {});
  const item = (leg, shard) => ({ plan, task: plan.tasks.find((a) => a.leg === leg && a.shard === shard) });
  const measured = item('dir', 7);
  const hinted = item('census', 7);
  const fast = hintedWorker(t, 1);
  fast.backlog = true;
  const sample = { ...item('dir', 0), slots: 1 };
  observe(fast, sample, minutes.dir * minute);
  fast.active.push(running(fast, plan, item('dir', 1).task, 0));
  for (const cost of [10, minutes.census * 6]) {
    const slow = hintedWorker(t, 1, 6);
    slow.backlog = true;
    observe(slow, sample, cost * minute);
    const pick = (...work) => select(work, [slow, fast], new Set(LEGS), undefined, minutes.dir * minute - 1000);
    assert.equal(pick(measured), undefined);
    assert.equal(pick(measured, hinted).task, measured.task);
  }
});

test('a measured slow slot prefers other work when a faster peer can drain the queue', () => {
  const plan = makePlan({ batchId: 'test' }, 'engine', 'release', {});
  const item = (leg) => ({ plan, task: plan.tasks.find((t) => t.leg === leg && t.shard === plan.shards / 2) });
  const long = item('latex'),
    short = item('dir');
  const fast = worker(2),
    slow = worker(2, 3);
  for (const h of [fast, slow]) {
    h.backlog = true;
    h.unsavedSamples = 0;
    observe(h, { ...long, slots: h.slots }, minutes.latex * h.factor * minute);
  }
  // Both census estimates are cold. Prefer the faster peer until its last slot fills.
  const cold = item('census');
  const target = () => select([cold], [slow, fast], new Set(LEGS)).host;
  fast.active.push({});
  assert.equal(target(), fast);
  fast.active.push({});
  assert.equal(target(), slow);

  const pick = (work) => select(work, [slow, fast], new Set(LEGS)).task;
  assert.equal(pick([long, short]), short.task);
  assert.equal(pick([long]), long.task);
  // Only LaTeX is measured. Avoid a second cold census while the first
  // is running on the slower host, without forcing a slot to wait.
  slow.active = [cold];
  assert.equal(pick([cold, short]), short.task);
  assert.equal(pick([cold]), cold.task);
  fast.removing = true;
  assert.equal(pick([cold, short]), cold.task);
  assert.equal(pick([long, short]), long.task);
});

test('a slow slot waits only for a faster peer with a live, unexpired forecast', () => {
  const plan = makePlan({ batchId: 'test' }, 'engine', 'release', {});
  const [sample, busy, ...pending] = plan.tasks.filter((t) => t.leg === 'latex' && t.shard >= 7);
  const cold = plan.tasks.find((t) => t.leg === 'dir' && t.shard === 7);
  const work = pending.slice(0, 3).map((task) => ({ plan, task }));
  const fast = worker(1),
    slow = worker(1, 3);
  for (const h of [fast, slow]) {
    h.backlog = true;
    h.unsavedSamples = 0;
    observe(h, { plan, task: sample, slots: h.slots }, minutes.latex * h.factor * minute);
  }
  const active = running(fast, plan, busy, 1);
  fast.active.push(active);
  const now = active.startedAt + active.expectedMs - 1;
  const pick = (time = now, occupied) => select(work, [slow, fast], new Set(LEGS), occupied, time);
  // Only two segments can finish sooner on the one busy slot.
  assert.equal(pick().host, slow);
  work.pop();
  assert.equal(pick()?.task, undefined);
  // A cold candidate cannot jump the original LPT order.
  work.push({ plan, task: cold });
  assert.equal(pick().task, work[0].task);
  work.pop();
  assert.equal(pick(now + 1).host, slow);
  fast.removing = true;
  assert.equal(pick().host, slow);
  fast.removing = false;
  active.slots = 2;
  assert.equal(pick().host, slow);
  active.slots = fast.slots;
  active.stop.abort();
  assert.equal(pick().host, slow);
  fast.active[0] = running(fast, plan, cold, active.end - 1);
  assert.equal(pick().host, slow);
  fast.active.pop();
  assert.equal(pick(now, (h) => Number(h === fast)).host, slow);
  assert.equal(pick().host, fast);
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

test('on two asymmetric 14-slot hosts the tail finishes by the last first-half shard', () => {
  for (const slowFirst of [false, true]) {
    const fast = worker(14),
      slow = worker(14, 3.5);
    const trace = slowFirst ? simulate(slow, fast) : simulate(fast, slow);
    const rounds = trace.filter((a) => a.plan.suite === 'engine' && a.task.shard < 7);
    assert.equal(Math.max(...trace.map((a) => a.end)), Math.max(...rounds.map((a) => a.end)));
    assert.ok(slow.waited);
  }
});

test('one or two free slots make progress even when only long work remains', () => {
  const plan = makePlan({ batchId: 'test' }, 'engine', 'release', {});
  const work = plan.tasks.filter((t) => t.leg === 'census').map((task) => ({ plan, task }));
  for (const slots of [1, 2]) {
    const host = worker(slots);
    const queue = work.slice();
    while (host.active.length < slots) {
      const next = select(queue, [host], new Set(LEGS));
      assert.equal(next.task, queue.shift().task);
      host.active.push(next);
    }
  }
});
