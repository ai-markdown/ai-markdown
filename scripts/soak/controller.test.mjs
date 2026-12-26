import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { tmpdir } from 'node:os';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { Ledger, atomic, locations } from './ledger.mjs';
import { Controller, newBatch, control, remaining } from './controller.mjs';
import { commitPlans } from './planning.mjs';
import { SUITES, seedKeys } from './soak-contract.mjs';
import { initializeSeeds, importedSeeds } from './seeds.mjs';
import { configure, adjust, select, estimate, limitHost, calibrated, observe, eta } from './scheduler.mjs';
import { listen, forward } from './daemon.mjs';
import { indexFile } from './worker-attempt.mjs';
import { replayEvidence } from './replay.mjs';
import { Pool } from './pool.mjs';
const root = fileURLToPath(new URL('../..', import.meta.url));
const build = 'b'.repeat(64);
const resources = {
  cores: 12,
  memory: 32 * 2 ** 30,
  available: 16 * 2 ** 30,
  disk: 32 * 2 ** 30,
  platform: 'darwin',
  arch: 'arm64',
  pressure: 'normal',
};
function fixture(t, suites = SUITES) {
  const dir = mkdtempSync(join(tmpdir(), 'soak-ctl-'));
  const ledger = new Ledger(dir, true);
  t.after(() => {
    ledger.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const input = newBatch({ commit: '1'.repeat(40), tree: '2'.repeat(40), dirty: false }, null, suites);
  ledger.create(input);
  const host = {
    alias: 'local',
    hostId: 'one',
    hostEpoch: 1,
    node: 'v24.22.3',
    root,
    ready: true,
    admitted: true,
    resources,
  };
  configure(host, dir, null);
  const plans = () => new Map(commitPlans(ledger, input.batchId, root, build).map((p) => [p.runId, p]));
  return { dir, ledger, input, plans, host, batch: () => ledger.batch(input.batchId) };
}

test('single writer, independent readers and a controller socket', async (t) => {
  const { dir, ledger, input } = fixture(t);
  assert.throws(() => new Ledger(dir, true), /locked/);
  const other = new Ledger(dir);
  assert.equal(other.batch(input.batchId).phase, 'preparing');
  input.phase = 'paused';
  ledger.save(input);
  assert.equal(other.batch(input.batchId).phase, 'paused');
  other.close();
  const socket = join(dir, 'active');
  const close = await listen(socket, (request) => ({ outcome: 'accepted', request }));
  try {
    assert.deepEqual(await forward(socket, { command: 'pause' }), {
      outcome: 'accepted',
      request: { command: 'pause' },
    });
  } finally {
    await close();
  }
  assert.ok(locations(root).project);
  writeFileSync(socket, 'unrelated');
  await assert.rejects(
    listen(socket, () => {}),
    /already in use/
  );
  assert.equal(readFileSync(socket, 'utf8'), 'unrelated');
});

test('stale receipts and sequence conflicts cannot hide a confirmed failure', async (t) => {
  const { ledger, plans, batch, host } = fixture(t, ['engine']);
  const p = plans(),
    plan = [...p.values()][0];
  const controller = new Controller(ledger, batch(), p, {
    executeTask({ identity, onEvent }) {
      onEvent({ identity, seq: 1, kind: 'accepted' });
      onEvent({ identity, seq: 3, kind: 'stopped' });
      assert.equal(batch().runs[0].attempts[0].lastSeq, 1);
      onEvent({ identity, seq: 2, kind: 'started' });
      assert.equal(batch().runs[0].attempts[0].lastSeq, 3);
      onEvent({ identity, seq: 3, kind: 'failed', message: 'late difference' });
    },
  });
  await controller.start(host, plan, plan.tasks[0]);
  assert.match(controller.fatal.message, /Conflicting event/);
  const saved = batch();
  assert.equal(saved.stopped, true);
  assert.equal(saved.issues.find((i) => i.kind === 'failed').message, 'late difference');
  assert.equal(saved.runs[0].status, 'failed');
});

test('a valid sidecar still stops the batch when the notification pipe and final report are lost', async (t) => {
  const { ledger, plans, batch, host } = fixture(t, ['core']);
  const p = plans(),
    plan = [...p.values()][0];
  const c = new Controller(ledger, batch(), p, {
    executeTask({ identity, dir }) {
      atomic(join(dir, 'failure.json'), { identity, message: 'first mismatch' });
      return { status: 'unresolved' };
    },
  });
  await c.start(host, plan, plan.tasks[0]);
  assert.ifError(c.fatal);
  assert.equal(batch().stopped, true);
  assert.equal(batch().issues.find((i) => i.kind === 'failed').message, 'first mismatch');
  assert.ok(batch().issues.some((i) => i.kind === 'unresolved'));
});

test('optional repair replay requires the exact reproduced witness and original attempt', () => {
  const selected = { identity: { attemptId: 'a' } };
  const issue = { failureId: 'id', kind: 'failed', commit: 'base' };
  const source = { group: 'seam', seed: 3, index: 5, sample: ['original'] };
  const shrunk = { group: 'seam', seed: 3, sample: ['small'] };
  const original = { issue, originals: { 'failure.json': source, 'counterexample.json': shrunk } };
  const { triggerDigest, diagnostic } = replayEvidence(original, selected, []);
  assert.ok(diagnostic);
  const row = { triggerDigest, attempts: ['a'], commit: 'base', failureId: 'id', reproduced: true };
  assert.equal(replayEvidence(original, selected, [row]).baseline, row);
  assert.equal(replayEvidence(original, selected, [{ ...row, attempts: ['b'] }]).baseline, undefined);
  shrunk.sample = ['other'];
  assert.equal(replayEvidence(original, selected, [row]).baseline, undefined);
  shrunk.group = 'soup';
  assert.throws(() => replayEvidence(original, selected, [row]), /Shrunk witness/);
  issue.kind = 'unresolved';
  assert.equal(replayEvidence(original, selected, [row]).diagnostic, false);
});

test('reservations are atomic, once per plan and insensitive to retries or cancellation', (t) => {
  const { dir, ledger, plans, batch } = fixture(t);
  const count = () => ledger.db.prepare('SELECT count(*) n FROM seeds').get().n;
  assert.equal(count(), 0);
  ledger.db.exec(
    "CREATE TRIGGER fail BEFORE INSERT ON plans WHEN (SELECT count(*) FROM plans)=2 BEGIN SELECT RAISE(ABORT,'simulated crash'); END;"
  );
  assert.throws(plans, /simulated crash/);
  assert.equal(count(), 0);
  assert.deepEqual(batch().runs, []);
  ledger.db.exec('DROP TRIGGER fail');
  const p = plans();
  assert.equal([...p.values()].flatMap((p) => p.tasks).length, 196);
  const keys = [...p.values()].flatMap(seedKeys);
  assert.equal(count(), keys.length);
  assert.equal(new Set(keys).size, keys.length);
  rmSync(join(dir, 'runs'), { recursive: true });
  assert.deepEqual(plans(), p);
  assert.equal(count(), keys.length);
  const b = batch();
  control(b, { command: 'cancel', runId: b.runs[0].runId });
  ledger.save(b);
  assert.equal(count(), keys.length);
});

test('imports registry-only, reservation-only and report-only seeds once without depending on old reports', (t) => {
  const { dir, ledger } = fixture(t);
  const src = join(dir, 'old');
  mkdirSync(join(src, 'seed-reservations', '3111-oracle'), { recursive: true });
  atomic(join(src, 'report', 'manifest.json'), { seedBase: 1313, legs: ['latex'], shards: 1 });
  writeFileSync(join(src, 'seed-registry.jsonl'), JSON.stringify({ seedBase: 8000, legs: ['core'], shards: 1 }) + '\n');
  const keys = importedSeeds([src, src]);
  for (const key of ['soup/1713', 'hazard/3511', 'session/8700', 'seam/3000011']) assert.ok(keys.has(key), key);
  initializeSeeds(ledger, [src]);
  rmSync(src, { recursive: true });
  initializeSeeds(ledger, [src]);
  assert.equal(ledger.db.prepare('SELECT count(*) n FROM seeds').get().n, keys.size);
});

test('math-preview first, every leg once before repeats, no late tail on a slower machine', (t) => {
  const { plans, batch, host } = fixture(t);
  const p = plans(),
    queue = remaining(batch(), p),
    started = new Set();
  for (let i = 0; i < 11; i++) {
    const { task } = select(queue, [host], started);
    if (!i) assert.equal(task.leg, 'math-preview');
    assert.ok(!started.has(task.leg));
    started.add(task.leg);
  }
  const slow = { ...host, speed: 0.1 };
  host.slots = 1;
  host.active = [{ startedAt: Date.now(), expectedMs: 2000 }];
  assert.equal(select(queue.slice(0, 1), [slow, host], started), undefined);
  assert.equal(select(queue.slice(0, 1), [slow], started).host, slow);
});

test('only the original host can retire a retained checkout after the last receipt is reconciled', async (t) => {
  const { dir, ledger, input, host } = fixture(t);
  const pool = new Pool({ ledger, batch: input, paths: { stateDir: dir }, root });
  const fresh = () => mkdtempSync(join(dir, 'work', input.batchId + '-'));
  const old = fresh();
  const attempt = { status: 'unresolved', identity: { hostId: host.hostId, hostEpoch: 1 } };
  input.runs.push({ attempts: [attempt] });
  input.checkouts = [{ root: old, local: true, ...attempt.identity }];
  const close = (checkout, hostId, hostEpoch) => pool.close({ ...host, hostId, hostEpoch, root: checkout, close() {} });
  await close(old, host.hostId, 1);
  assert.ok(existsSync(old));
  const second = fresh();
  await close(second, host.hostId, 2);
  assert.ok(existsSync(old));
  assert.ok(!existsSync(second));
  Object.assign(attempt, { status: 'passed', groupGone: true });
  await close(fresh(), 'another', 3);
  assert.ok(existsSync(old));
  await close(fresh(), host.hostId, 3);
  assert.ok(!existsSync(old));
  assert.deepEqual(input.checkouts, []);
  assert.equal(await pool.discard({ alias: 'local', root: dir }), false);
  assert.ok(existsSync(dir));
});

test('mixed runtimes keep DOM work on supported hosts without holding back Engine or Core', (t) => {
  const { plans, batch, host, ledger } = fixture(t);
  const p = plans(),
    b = batch();
  const c = new Controller(ledger, b, p);
  const queue = remaining(b, p);
  const worker = { ...host, node: 'v24.11.0', speed: 2, cacheHit: true };
  const other = { ...host, node: 'v26.15.1', speed: 0.25 };
  for (const suite of SUITES) {
    const work = queue.filter((item) => item.plan.suite === suite);
    if (suite === 'react' || suite === 'vue') {
      assert.equal(select(work, [worker], new Set()), undefined);
      assert.equal(eta(work, [worker]), null);
      assert.equal(select(work, [worker, other], new Set()).host, other);
      assert.throws(() => c.start(worker, work[0].plan, work[0].task), /dispatchable/);
    } else assert.equal(select(work, [worker], new Set()).host, worker);
  }
});

test('full-budget cold deadlines cover whole shards and yield to verified timings', (t) => {
  const { host, plans } = fixture(t, ['engine']);
  const plan = [...plans().values()][0];
  const task = (leg) => plan.tasks.find((item) => item.leg === leg);
  host.speed = 2;
  const minute = 60_000;
  const census = task('census');
  const cold = estimate(host, plan, census);
  assert.equal(cold.samples, 0);
  assert.equal(cold.expectedMs, 50 * minute);
  assert.equal(cold.timeoutMs, 250 * minute);
  assert.equal(estimate(host, plan, task('oracle')).timeoutMs, 80 * minute);
  const baseline = { ...plan, profile: 'baseline' };
  assert.deepEqual(estimate(host, baseline, census), cold);
  assert.equal(estimate(host, baseline, task('latex')).expectedMs, 4 * estimate(host, plan, task('latex')).expectedMs);
  host.backlog = true;
  observe(host, { plan, task: census, generation: host.generation, slots: host.slots }, 42 * minute);
  assert.equal(estimate(host, plan, census).timeoutMs, 210 * minute);
  assert.equal(cold.timeoutMs, 250 * minute);
});

test('resource pressure is incremental, ceilings are live and calibration never changes task inputs', (t) => {
  const { host, dir, plans } = fixture(t);
  const plan = [...plans().values()][0],
    task = plan.tasks[0];
  calibrated(host, { ms: 4000, slots: 1 }, { ms: 4500, slots: 2 });
  configure(host, dir, null);
  assert.equal(host.cacheHit, true);
  const changedNode = { ...host, node: 'v26.15.1' };
  configure(changedNode, dir, null);
  assert.equal(changedNode.cacheHit, false);
  assert.equal(host.slots, 2);
  assert.equal(estimate(host, plan, task).timeoutMs, estimate(host, plan, task).expectedMs * 5);
  limitHost(host, 1);
  assert.equal(host.slots, 1);
  adjust(host, { ...resources, swapOut: 2 ** 33, swapOutDelta: 0 });
  assert.equal(host.slots, 1);
  limitHost(host, null);
  adjust(host, { ...resources, disk: 10 });
  assert.equal(host.slots, 0);
  adjust(host, resources);
  assert.equal(host.slots, 1);
  configure({ ...host, resources: { ...resources, cores: 3 } }, dir, null);
  const corrupt = { ...host };
  writeFileSync(host.cacheFile, 'broken');
  configure(corrupt, dir, null);
  assert.equal(corrupt.cacheHit, false);
});

test('failure immediately fences all packages before shrink, even while draining, without losing concurrent failures', async (t) => {
  const { ledger, plans, batch, host } = fixture(t);
  const p = plans(),
    b = batch(),
    running = [];
  const executeTask = (options) => new Promise((resolve) => running.push({ ...options, resolve }));
  const controller = new Controller(ledger, b, p, { executeTask });
  host.slots = 11;
  controller.dispatch([host]);
  await setImmediate();
  assert.equal(running.length, 11);
  controller.change({ command: 'pause', runId: b.runs[1].runId });
  assert.ok(running.every((r) => !r.signal.aborted));
  const fail = (r) => r.onEvent({ identity: r.identity, kind: 'failed', seq: 1, message: 'counterexample' });
  fail(running[0]);
  assert.ok(running.every((r) => r.signal.aborted));
  assert.equal(batch().stopped, true);
  fail(running[0]);
  fail(running[1]);
  assert.equal(batch().issues.length, 2);
  assert.throws(() => controller.change({ command: 'resume' }), /repair/);
  assert.deepEqual(remaining(b, p), []);
  for (const r of running) r.resolve({ status: 'unresolved' });
  await Promise.all([...controller.inflight.values()].map((e) => e.done));
  assert.equal(batch().issues.filter((i) => i.kind === 'failed').length, 2);
  assert.equal(b.runs[1].paused, true);
});

test('batch and run pauses are independent and cancellation is final', (t) => {
  const { plans, batch } = fixture(t);
  const p = plans(),
    b = batch(),
    runId = b.runs[1].runId;
  control(b, { command: 'pause', runId });
  control(b, { command: 'pause' });
  assert.throws(() => control(b, { command: 'resume', runId }));
  control(b, { command: 'resume' });
  assert.equal(remaining(b, p).length, 182);
  control(b, { command: 'cancel', runId });
  assert.throws(() => control(b, { command: 'resume', runId }));
});

function interrupt({ dir, identity, onEvent }, status) {
  mkdirSync(dir, { recursive: true });
  const events = ['accepted', 'started', 'stopping', 'stopped'].map((kind, i) => ({
    identity,
    kind,
    seq: i + 1,
    at: new Date().toISOString(),
    ...(i >= 2 ? { status } : {}),
  }));
  events.forEach(onEvent);
  writeFileSync(join(dir, 'events.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  writeFileSync(
    join(dir, 'task.log'),
    JSON.stringify({ identity }) +
      '\n' +
      (status === 'oom' ? 'FATAL ERROR: Allocation failed - JavaScript heap out of memory\n' : '')
  );
  const receipt = {
    identity,
    lastSeq: 4,
    status,
    groupGone: true,
    exitCode: null,
    signal: status === 'oom' ? 'SIGABRT' : 'SIGTERM',
    files: ['events.jsonl', 'task.log'].map((file) => indexFile(dir, file)),
  };
  atomic(join(dir, 'attempt.json'), receipt);
  return receipt;
}
for (const first of ['oom', 'timeout'])
  for (const second of ['oom', 'timeout'])
    test('only one retry, including across restart: ' + first + ' then ' + second, async (t) => {
      const { ledger, plans, batch, host } = fixture(t, ['engine']);
      const p = plans(),
        plan = [...p.values()][0],
        task = plan.tasks[0];
      for (const status of [first, second]) {
        const c = new Controller(ledger, batch(), p, { executeTask: async (opts) => interrupt(opts, status) });
        await c.start(host, plan, task);
        assert.ifError(c.fatal);
      }
      const b = batch(),
        run = b.runs[0];
      assert.equal(run.status, 'blocked');
      assert.equal(run.attempts.length, 2);
      assert.notEqual(run.attempts[0].identity.attemptId, run.attempts[1].identity.attemptId);
      assert.deepEqual(remaining(b, p), []);
    });

test('unresolved dispatch is neither repeated nor counted on another host', async (t) => {
  const { ledger, plans, batch, host } = fixture(t, ['core']);
  const p = plans(),
    plan = [...p.values()][0],
    task = plan.tasks[0];
  const c = new Controller(ledger, batch(), p, { executeTask: () => ({ status: 'unresolved' }) });
  await c.start(host, plan, task);
  assert.equal(batch().runs[0].verified, 0);
  assert.equal(remaining(batch(), p).length, 13);
  assert.throws(() => c.start({ ...host, hostId: 'two' }, plan, task));
  assert.equal(dirname(host.cacheFile), ledger.stateDir);
});

test('resuming a single package leaves other runnable plans untouched until selected', (t) => {
  const { ledger, plans, batch, host } = fixture(t);
  const p = plans(),
    b = batch(),
    c = new Controller(ledger, b, p);
  c.selected = new Set([b.runs[1].runId]);
  const queue = () => remaining(b, p, c.selected);
  assert.equal(queue().length, 14);
  const other = p.get(b.runs[2].runId);
  assert.throws(() => c.start(host, other, other.tasks[0]), /dispatchable/);
  c.change({ command: 'resume', runId: b.runs[2].runId });
  assert.equal(queue().length, 28);
  c.change({ command: 'pause', runId: b.runs[1].runId });
  c.change({ command: 'resume' });
  assert.equal(queue().length, 182);
  assert.equal(b.runs[1].paused, true);
});

test('trials compare only matching workloads and do not treat heartbeats as completed work', (t) => {
  const { host, plans } = fixture(t);
  const plan = [...plans().values()][0];
  const done = (leg, elapsed) =>
    observe(
      host,
      { plan, task: plan.tasks.find((t) => t.leg === leg), generation: host.generation, slots: host.slots },
      elapsed
    );
  const windows = () => {
    for (let i = 0; i < 4; i++) adjust(host, resources);
  };
  host.backlog = true;
  const initial = host.slots;
  windows();
  assert.equal(host.slots, initial);
  done('dir', 4000);
  done('dir', 4000);
  windows();
  assert.equal(host.slots, initial + 1);
  done('latex', 300000);
  done('latex', 300000);
  windows();
  assert.equal(host.slots, initial + 1);
  assert.equal(host.trial.samples, 0);
  done('dir', 8000);
  done('dir', 8000);
  windows();
  assert.equal(host.slots, initial);
  assert.equal(host.trial, null);
  assert.equal(host.reason, 'no measurable gain');
});

test('only relevant budgets invalidate estimates; pressure pauses stale work, and quota changes reset capacity', (t) => {
  const { host, plans } = fixture(t);
  const plan = [...plans().values()][0],
    task = plan.tasks.find((t) => t.leg === 'dir');
  host.backlog = true;
  const measure = () => observe(host, { plan, task, generation: host.generation, slots: host.slots }, 3000);
  measure();
  measure();
  measure();
  const other = { ...plan, seedBase: 2000, parameters: { ...plan.parameters, oracle: 25000 } };
  assert.equal(estimate(host, other, task).samples, 3);
  assert.equal(estimate(host, { ...plan, parameters: { ...plan.parameters, fuzz2: 30001 } }, task).samples, 0);
  const timing = estimate(host, plan, task);
  host.active = [{ startedAt: Date.now() - 9000, expectedMs: timing.expectedMs, attempt: { timing } }];
  const paging = { ...resources, swapInDelta: 1024 };
  adjust(host, paging);
  assert.ok(host.slots > 0);
  adjust(host, paging);
  assert.equal(host.slots, 0);
  host.active = [];
  adjust(host, paging);
  assert.equal(host.slots, 0);
  adjust(host, resources);
  assert.equal(host.slots, 1);
  adjust(host, { ...resources, cores: 2, quota: 2 });
  assert.equal(host.slots, 1);
  assert.equal(host.cacheHit, false);
  assert.deepEqual(host.history.times, {});
});

test('ETA includes the longest live task when a machine is limited while busy', (t) => {
  const { host } = fixture(t);
  host.completed = 1;
  host.active = [
    { startedAt: 0, expectedMs: 1 },
    { startedAt: 0, expectedMs: 600000 },
  ];
  limitHost(host, 1);
  assert.deepEqual(eta([], [host], 0), [7, 15]);
});

test('a timed out speed probe falls back to one slot but never hides a simultaneous mismatch', async (t) => {
  const { finishCalibration } = await import('./pool.mjs');
  const { host } = fixture(t);
  const good = { status: 'fulfilled' },
    bad = { status: 'rejected', reason: new Error('Behavior changed') };
  assert.throws(() => finishCalibration(host, 3000, 27000, [bad, good], true), /Behavior changed/);
  finishCalibration(host, 3000, 27000, [good, good], true);
  assert.equal(host.slots, 1);
  assert.equal(host.suggestion, 1);
  assert.equal(host.history.probe, undefined);
});
