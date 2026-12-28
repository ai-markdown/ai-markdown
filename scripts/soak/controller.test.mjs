import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { tmpdir } from 'node:os';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import timers, { setImmediate } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { Ledger, atomic, locations } from './ledger.mjs';
import { Controller, newBatch, control, finalPhase, remaining } from './controller.mjs';
import { commitPlans } from './planning.mjs';
import { SUITES, seedKeys } from './soak-contract.mjs';
import { initializeSeeds, importedSeeds } from './seeds.mjs';
import { configure, select, estimate, limitHost, observe, eta, flushHistory } from './scheduler.mjs';
import { listen, forward } from './daemon.mjs';
import { indexFile } from './worker-attempt.mjs';
import { claimHost, dispatch } from './worker-state.mjs';
import { reconcileTask } from './transport.mjs';
import { LEASE_MS, PROBE_MS } from './worker-heartbeat.mjs';
import { replayEvidence } from './review.mjs';
import { Pool } from './pool.mjs';
import { capacity } from './resources.mjs';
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

test('live progress and repeated snapshots never commit or authorize work', async (t) => {
  const { dir, ledger, input, host } = fixture(t);
  const pool = new Pool({ ledger, batch: input, root, paths: { stateDir: dir } });
  pool.hosts.set(host.alias, host);
  const before = ledger.snapshot();
  const socket = join(dir, 'active');
  const close = await listen(socket, () => pool.live());
  try {
    for (let i = 0; i < 10; i++) {
      host.lastRoundTripAt = new Date(i).toISOString();
      const view = await forward(socket, { command: 'status' });
      assert.equal(view.hosts[0].lastRoundTripAt, host.lastRoundTripAt);
    }
    assert.equal(ledger.snapshot(), before);
    pool.request({ command: 'pause' });
    const saved = ledger.batch(input.batchId);
    assert.equal(saved.paused, true);
    assert.equal(saved.hosts[0].lastRoundTripAt, undefined);
    assert.equal(saved.remainingMinutes, undefined);
  } finally {
    await close();
  }
  assert.equal(await forward(socket, { command: 'status' }), null);
});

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

test('math-preview first, every leg once before repeats, an idle compatible machine can always take work', (t) => {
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
  const slow = { ...host, hostId: 'other', active: [], history: { times: {} }, backlog: true };
  const [item] = queue;
  observe(slow, { ...item, slots: slow.slots }, 24 * 60 * 60_000);
  assert.equal(select([item], [slow, host], started).host, host);
  host.slots = 1;
  host.active = [{ startedAt: 0, expectedMs: 2000 }];
  host.completed = 1;
  assert.equal(select([item], [host, slow], started).host, slow);
  assert.equal(eta([], [host], 3000), null);
  assert.equal(select([item], [slow], started).host, slow);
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
  const worker = { ...host, node: 'v24.11.0', cacheHit: true };
  const other = { ...host, node: 'v26.15.1' };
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

test('cold and verified task estimates never supply a time limit', (t) => {
  const { host, plans } = fixture(t, ['engine']);
  const plan = [...plans().values()][0];
  const task = (leg) => plan.tasks.find((item) => item.leg === leg);
  const minute = 60_000;
  const census = task('census');
  const cold = estimate(host, plan, census);
  assert.deepEqual(cold, { expectedMs: 100 * minute, samples: 0 });
  assert.equal(estimate(host, plan, task('oracle')).expectedMs, 32 * minute);
  const baseline = { ...plan, profile: 'baseline' };
  assert.deepEqual(estimate(host, baseline, census), cold);
  assert.equal(estimate(host, baseline, task('latex')).expectedMs, 4 * estimate(host, plan, task('latex')).expectedMs);
  host.backlog = true;
  observe(host, { plan, task: census, slots: host.slots }, 42 * minute);
  assert.deepEqual(estimate(host, plan, census), { expectedMs: 42 * minute, samples: 1 });
});

test('admission respects the CPU and memory budgets and rejects an unsafe starting snapshot', () => {
  const GiB = 2 ** 30;
  assert.equal(capacity(resources), 10);
  assert.equal(capacity({ ...resources, cores: 4 }), 3);
  assert.equal(capacity({ ...resources, memory: 7 * GiB }), 4);
  assert.equal(capacity({ ...resources, available: 4 * GiB }), 2);
  assert.equal(capacity({ ...resources, cores: 1 }), 1);
  assert.equal(capacity({ ...resources, disk: 10 }), 0);
  assert.equal(capacity({ ...resources, pressure: 'critical' }), 0);
  assert.equal(capacity({ ...resources, available: 128 * 2 ** 20 }), 0);
});

test('a limit caps the original snapshot until the host is admitted again', (t) => {
  const { host, dir } = fixture(t);
  assert.equal(host.slots, 10);
  limitHost(host, 3);
  assert.equal(host.slots, 3);
  host.resources = { ...resources, available: 4 * 2 ** 30 };
  limitHost(host, 50);
  assert.equal(host.slots, 10);
  limitHost(host, null);
  assert.equal(host.slots, 10);
  configure(host, dir, null);
  assert.equal(host.slots, 2);
  configure(host, dir, 1);
  assert.equal(host.slots, 1);
  limitHost(host, null);
  assert.equal(host.slots, 2);
});

test('a dir timing affects only dir estimates and never the dispatch limit', (t) => {
  const { host, dir, plans } = fixture(t);
  const plan = [...plans().values()][0];
  const task = plan.tasks.find((t) => t.leg === 'dir');
  const census = plan.tasks.find((t) => t.leg === 'census');
  const initial = estimate(host, plan, census);
  host.backlog = true;
  observe(host, { plan, task, slots: host.slots }, 8000);
  assert.equal(existsSync(host.cacheFile), false);
  flushHistory(host);
  assert.equal(estimate(host, plan, task).expectedMs, 8000);
  assert.deepEqual(estimate(host, plan, census), initial);
  const cached = { ...host, resources: { ...resources, available: 7 * 2 ** 30 } };
  configure(cached, dir, null);
  assert.equal(cached.cacheHit, true);
  assert.deepEqual(estimate(cached, plan, census), initial);
  assert.equal(cached.slots, 4);
  const changedNode = { ...host, node: 'v26.15.1' };
  configure(changedNode, dir, null);
  assert.equal(changedNode.cacheHit, false);
  writeFileSync(host.cacheFile, 'broken');
  configure(host, dir, null);
  assert.equal(host.cacheHit, false);
  assert.equal(host.slots, 10);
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

test('only the complete set of current plans can finish a batch successfully', () => {
  const batch = newBatch({}, null, ['react', 'vue']);
  const react = { suite: 'react', status: 'passed', attempts: [] };
  const vue = { ...react, suite: 'vue' };
  assert.equal(finalPhase(batch), 'incomplete');
  assert.equal(finalPhase({ ...batch, paused: true }), 'paused');
  for (const runs of [[react], [react, react], [react, { ...vue, superseded: true }]])
    assert.equal(finalPhase({ ...batch, runs }), 'incomplete');
  // The last running task may finish while a pause is draining.
  assert.equal(finalPhase({ ...batch, paused: true, runs: [react, vue] }), 'passed');
  assert.equal(finalPhase({ ...batch, runs: [react, { ...vue, status: 'pending', cancelled: true }] }), 'cancelled');
});

test('a retired plan still owes outstanding receipts after an approved partial resume', (t) => {
  const { plans, batch } = fixture(t, ['react', 'vue']);
  const p = plans();
  const b = batch();
  const [react, vue] = b.runs;
  react.status = 'failed';
  react.attempts.push({ status: 'failed', groupGone: false });
  b.stopped = true;
  assert.equal(finalPhase(b), 'failed');
  control(b, { command: 'resume' }, ['vue']);
  assert.equal(react.superseded, true);
  assert.equal(finalPhase(b), 'unresolved');
  react.attempts[0].groupGone = true;
  assert.equal(finalPhase(b), 'incomplete');
  assert.throws(() => control(b, { command: 'resume', runId: react.runId }), /cannot be resumed/);
  assert.deepEqual([...new Set(remaining(b, p).map(({ plan }) => plan.runId))], [vue.runId]);
});

test('cancelling a selected plan leaves other work resumable until the last plan is cancelled', async (t) => {
  const { dir, ledger, plans, batch } = fixture(t, ['react', 'vue']);
  const p = plans();
  const [react, vue] = batch().runs;
  const open = (runId) => new Pool({ ledger, batch: batch(), root, paths: { stateDir: dir }, runId });
  const selected = open(react.runId);
  selected.request({ command: 'pause', runId: react.runId });
  selected.request({ command: 'cancel', runId: react.runId });
  await selected.run([]);
  assert.equal(batch().phase, 'incomplete');
  assert.deepEqual([...new Set(remaining(batch(), p).map(({ plan }) => plan.runId))], [vue.runId]);
  assert.throws(() => control(batch(), { command: 'resume', runId: react.runId }), /cannot be resumed/);
  const rest = open(vue.runId);
  rest.request({ command: 'pause' });
  rest.request({ command: 'cancel', runId: vue.runId });
  await rest.run([]);
  assert.equal(batch().phase, 'cancelled');
  assert.deepEqual(remaining(batch(), p), []);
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
      const slots = host.slots;
      for (const status of [first, second]) {
        const c = new Controller(ledger, batch(), p, { executeTask: async (opts) => interrupt(opts, status) });
        await c.start(host, plan, task);
        assert.equal(host.slots, slots);
        assert.ifError(c.fatal);
      }
      const b = batch(),
        run = b.runs[0];
      assert.equal(run.status, 'blocked');
      assert.equal(run.attempts.length, 2);
      assert.notEqual(run.attempts[0].identity.attemptId, run.attempts[1].identity.attemptId);
      assert.deepEqual(remaining(b, p), []);
    });

for (const status of ['oom', 'timeout']) {
  test(status + ' retry prefers a different ready host even after a restart and alias change', async (t) => {
    const { ledger, plans, batch, host } = fixture(t, ['engine']);
    const p = plans(),
      plan = [...p.values()][0],
      task = plan.tasks[0];
    const controller = new Controller(ledger, batch(), p, { executeTask: async (opts) => interrupt(opts, status) });
    await controller.start(host, plan, task);
    assert.ifError(controller.fatal);
    const queue = remaining(batch(), p).filter((w) => w.task.taskId === task.taskId);
    const original = { ...host, alias: 'another-name', hostEpoch: 2 };
    const alternative = { ...host, hostId: 'other', alias: 'infra', active: [], history: { times: {} }, backlog: true };
    observe(alternative, { plan, task, slots: alternative.slots }, 24 * 60 * 60_000);
    const choose = () => select(queue, [original, alternative], new Set([task.leg])).host;
    assert.equal(choose(), alternative);
    alternative.ready = false;
    assert.equal(choose(), original);
    alternative.ready = true;
    alternative.node = 'v20.0.0';
    assert.equal(choose(), original);
    alternative.node = host.node;
    alternative.active = Array.from({ length: alternative.slots }, () => ({}));
    assert.equal(choose(), original);
  });
}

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

test('a lost channel holds one slot across aliases and a late failure stops the healthy sibling', async (t) => {
  const { ledger, plans, batch, host } = fixture(t, ['core']);
  const p = plans();
  const [plan] = p.values();
  const [lost] = plan.tasks;
  const other = { ...host, hostId: 'other', active: [] };
  limitHost(host, 2);
  limitHost(other, 1);
  const running = Promise.withResolvers();
  const c = new Controller(ledger, batch(), p, {
    executeTask: ({ task }) => (task === lost ? { status: 'unresolved' } : running.promise),
    reconcileTask({ identity, onEvent }) {
      onEvent({ identity, kind: 'failed', message: 'late failure' });
      return { status: 'failed' };
    },
  });
  await c.start(host, plan, lost);
  c.dispatch([host, other]);
  assert.deepEqual(
    [...c.inflight.values()].map((entry) => entry.host.hostId),
    [other.hostId, host.hostId]
  );
  const [{ task: fresh }] = remaining(c.batch, p);
  assert.equal(c.occupied(host), 2);
  assert.equal(host.active.length, 1);
  assert.throws(() => c.start(host, plan, fresh), /not dispatchable/);
  assert.throws(() => c.start({ ...host, alias: 'alias', active: [] }, plan, fresh), /not dispatchable/);
  const check = c.reconcile(host);
  assert.equal(c.occupied(host), 2);
  await check;
  assert.equal(c.batch.stopped, true);
  assert.equal(c.occupied(host), 2);
  assert.equal(host.active[0].stop.signal.aborted, true);
  assert.equal(other.active[0].stop.signal.aborted, true);
  running.resolve({ status: 'unresolved' });
  await Promise.all([...c.inflight.values()].map((entry) => entry.done));
  assert.ifError(c.fatal);
});

test('a neverStarted fence frees the slot without mistaking reconciliation for a second execution', async (t) => {
  const { ledger, dir, plans, batch, host } = fixture(t, ['core']);
  const p = plans();
  const [plan] = p.values();
  const [task] = plan.tasks;
  const owner = claimHost(dir, plan.batchId);
  Object.assign(host, {
    stateDir: dir,
    hostId: owner.hostId,
    hostEpoch: owner.hostEpoch,
    ready: owner.refresh(Date.now() + 60000, true),
  });
  limitHost(host, 1);
  const c = new Controller(ledger, batch(), p, {
    executeTask: () => ({ status: 'unresolved' }),
    reconcileTask,
  });
  try {
    for (const first of [true, false]) {
      await c.start(host, plan, task);
      assert.equal(c.occupied(host), 1);
      await c.reconcile(host);
      assert.ifError(c.fatal);
      assert.equal(c.batch.runs[0].attempts.at(-1).status, 'neverStarted');
      assert.equal(c.occupied(host), 0);
      assert.equal(host.admitted, first);
    }
  } finally {
    owner.close();
  }
});

test('a new epoch fences unfinished older work before allowing use of its own slots', async (t) => {
  const { ledger, dir, plans, batch, host } = fixture(t, ['core']);
  const p = plans();
  const [plan] = p.values();
  const owner = claimHost(dir, plan.batchId);
  Object.assign(host, {
    hostId: owner.hostId,
    hostEpoch: owner.hostEpoch,
    ready: owner.refresh(Date.now() + 60000, true),
  });
  let ticket;
  const c = new Controller(ledger, batch(), p, {
    executeTask: (x) => {
      ticket = dispatch({ ...x, stateDir: dir, action: 'start' });
      return { status: 'unresolved' };
    },
  });
  try {
    await c.start(host, plan, plan.tasks[0]);
  } finally {
    owner.close();
  }
  const next = claimHost(dir, plan.batchId);
  try {
    const ready = () => next.refresh(Date.now() + 60000, true);
    const current = { ...host, hostEpoch: next.hostEpoch, ready: ready() };
    assert.equal(current.ready, false);
    assert.throws(() => c.start(current, plan, plan.tasks[1]), /not dispatchable/);
    ticket.finish();
    current.ready = ready();
    assert.equal(current.ready, true);
    assert.equal(c.occupied(current), 0);
    assert.throws(() => c.start(current, plan, plan.tasks[0]), /not dispatchable/);
  } finally {
    ticket?.close();
    next.close();
  }
});

test('a pool with every compatible slot held exits unresolved with queued work intact', async (t) => {
  const { dir, ledger, plans, batch, host } = fixture(t, ['react']);
  plans();
  const pool = new Pool({ ledger, batch: batch(), root, paths: { stateDir: dir }, development: true });
  limitHost(host, 2);
  Object.assign(host, { suites: ['react'], close() {} });
  pool.hosts.set(host.alias, host);
  pool.hosts.set('other', { ...host, hostId: 'other', alias: 'other', active: [], node: 'v24.11.0', suites: ['core'] });
  const c = pool.controller;
  c.transport = { executeTask: () => ({ status: 'unresolved' }) };
  const run = c.dispatch.bind(c);
  let turns = 0;
  c.dispatch = (hosts) => {
    assert.ok(++turns < 4, 'no remaining channel can free the held slots');
    run(hosts);
  };
  const result = await pool.run([]);
  assert.equal(result.phase, 'unresolved');
  assert.equal(result.runs[0].attempts.length, 2);
  assert.equal(remaining(result, pool.plans).length, 12);
});

const lost = { status: 'unresolved', lookup: 'lost' };
const open = { status: 'unresolved', lookup: 'open' };
function online(t) {
  const { dir, ledger, plans, batch, host } = fixture(t, ['core']);
  const [plan] = plans().values();
  const pool = new Pool({ ledger, batch: batch(), root, paths: { stateDir: dir }, development: true });
  Object.assign(host, { alias: 'remote', suites: ['core'], close() {} });
  limitHost(host, 1);
  pool.hosts.set(host.alias, host);
  return { pool, host, batch, plan, c: pool.controller };
}

test('only a lost remote execution can start online checks; transfer exhaustion ends them', async (t) => {
  const { pool, host, plan, c } = online(t);
  limitHost(host, 4);
  const checks = [];
  c.transport = {
    executeTask: ({ task }) => (task === plan.tasks[0] ? { status: 'unresolved' } : lost),
    reconcileTask({ identity, automatic }) {
      checks.push([identity.taskId, automatic]);
      return automatic ? { status: 'unresolved' } : lost;
    },
  };
  await c.start(host, plan, plan.tasks[0]);
  await c.start(host, plan, plan.tasks[1]);
  const local = { ...host, alias: 'local', hostId: 'local', active: [] };
  pool.hosts.set(local.alias, local);
  await c.start(local, plan, plan.tasks[2]);
  assert.deepEqual(checks, [[plan.tasks[1].taskId, true]]);
  await c.reconcile(host);
  assert.ifError(c.fatal);
  assert.deepEqual(checks.slice(1), [
    [plan.tasks[0].taskId, false],
    [plan.tasks[1].taskId, false],
  ]);
});

for (const firstMs of [0, PROBE_MS + 1, LEASE_MS + PROBE_MS + 1]) {
  test('online receipt checks share the original slot, first lookup duration ' + firstMs, async (t) => {
    const { pool, host, batch, c } = online(t);
    let now = 0;
    t.mock.method(performance, 'now', () => now);
    t.mock.method(timers, 'setTimeout', async (ms) => {
      now += ms;
    });
    const starts = [];
    const checks = [];
    c.transport = {
      executeTask({ identity }) {
        starts.push(identity);
        return lost;
      },
      reconcileTask({ identity, automatic }) {
        const prior = batch().runs[0].attempts[0];
        checks.push({ now, identity, automatic, stored: prior.status, slots: c.occupied(host) });
        if (checks.length === 1) now += firstMs;
        return checks.length === 2 ? lost : open;
      },
    };
    const result = await pool.run([]);
    assert.ifError(c.fatal);
    assert.equal(result.phase, 'unresolved');
    assert.equal(starts.length, 1);
    const last = LEASE_MS + PROBE_MS;
    const times = firstMs ? [0, Math.max(firstMs, last)] : [0, PROBE_MS, last];
    assert.deepEqual(
      checks,
      times.map((now) => ({ now, identity: starts[0], automatic: true, stored: 'unresolved', slots: 1 }))
    );
    assert.equal(result.runs[0].attempts.length, 1);
    assert.equal(c.inflight.size, 0);
    assert.equal(c.occupied(host), 1);
    assert.equal(host.admitted, false); // Pool closed the host after the last query.
  });
}

test('a lookup drains in place while peers progress, then a proved interruption permits a fresh attempt', async (t) => {
  const { pool, host, plan, c } = online(t);
  limitHost(host, 2);
  host.cacheHit = true;
  const [lostTask, peer] = plan.tasks;
  const waiting = Promise.withResolvers();
  const starts = [];
  let lookup;
  c.transport = {
    executeTask({ task, identity }) {
      starts.push(identity);
      return task === peer ? { status: 'unresolved' } : lost;
    },
    async reconcileTask(request) {
      lookup = request;
      await waiting.promise;
      return interrupt(request, 'interrupted');
    },
  };
  const done = c.start(host, plan, lostTask);
  await setImmediate();
  assert.equal(lookup.automatic, true);
  assert.equal(pool.live().remainingMinutes, null);
  await c.reconcile(host);
  await c.start(host, plan, peer);
  assert.equal(c.occupied(host), 2);
  assert.throws(() => c.start(host, plan, lostTask), /not dispatchable/);
  pool.request({ command: 'pause' });
  assert.equal(lookup.signal.aborted, false);
  waiting.resolve();
  await done;
  assert.ifError(c.fatal);
  assert.equal(c.batch.runs[0].attempts[0].status, 'interrupted');
  assert.equal(host.admitted, true);
  assert.equal(c.occupied(host), 1);
  assert.throws(() => c.start(host, plan, lostTask), /not dispatchable/);
  pool.request({ command: 'resume' });
  await c.start(host, plan, lostTask);
  assert.notEqual(starts[0].attemptId, starts[2].attemptId);
  assert.equal(host.admitted, false); // A genuine second interruption.
});

test('an online failure stops execution before collecting its own originals', async (t) => {
  const { pool, host, plan, c } = online(t);
  limitHost(host, 2);
  const [lostTask, peer] = plan.tasks;
  const waiting = Promise.withResolvers();
  let lookup, sibling;
  c.transport = {
    executeTask({ task, signal }) {
      if (task === lostTask) return lost;
      sibling = signal;
      return new Promise((resolve) => signal.addEventListener('abort', () => resolve(lost), { once: true }));
    },
    async reconcileTask(request) {
      lookup = request;
      request.onEvent({ identity: request.identity, kind: 'failed', message: 'late failure' });
      await waiting.promise;
      return { status: 'failed' };
    },
  };
  const done = c.start(host, plan, lostTask);
  await c.start(host, plan, peer);
  assert.equal(c.batch.stopped, true);
  assert.equal(sibling.aborted, true);
  assert.equal(lookup.signal.aborted, false);
  assert.equal(c.inflight.size, 1);
  pool.request({ command: 'host', action: 'remove', alias: host.alias, now: true });
  assert.equal(lookup.signal.aborted, true);
  waiting.resolve();
  await done;
  assert.ifError(c.fatal);
  assert.equal(c.batch.runs[0].status, 'failed');
  assert.equal(c.batch.runs[0].attempts[0].groupGone, false);
  assert.equal(c.occupied(host), 2);
});

for (const change of ['pause now', 'cancel', 'remove now', 'replace', 'new epoch', 'offline']) {
  test('a pending online lookup cannot outlive ' + change, async (t) => {
    const { pool, host, plan, c } = online(t);
    let checks = 0;
    c.transport = {
      executeTask: () => lost,
      reconcileTask() {
        ++checks;
        return open;
      },
    };
    const delay = t.mock.method(timers, 'setTimeout', async (_, __, { signal }) => {
      if (change === 'pause now') pool.request({ command: 'pause', now: true });
      if (change === 'cancel') pool.request({ command: 'cancel', runId: plan.runId });
      if (change === 'remove now') pool.request({ command: 'host', action: 'remove', alias: host.alias, now: true });
      if (change === 'replace') pool.hosts.set(host.alias, { ...host });
      if (change === 'new epoch') ++host.hostEpoch;
      if (change === 'offline') host.ready = false;
      signal.throwIfAborted();
    });
    await c.start(host, plan, plan.tasks[0]);
    assert.ifError(c.fatal);
    assert.equal(delay.mock.callCount(), 1);
    assert.equal(checks, 1);
    assert.equal(c.batch.runs[0].attempts[0].status, 'unresolved');
    assert.equal(c.inflight.size, 0);
  });
}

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

test('all cold slots can take long work without waiting for a prior completion', (t) => {
  const { host, plans, batch } = fixture(t, ['engine']);
  const p = plans();
  const work = remaining(batch(), p).filter(({ task }) => task.leg === 'census');
  const other = { ...host, hostId: 'other', active: [] };
  limitHost(host, 5);
  limitHost(other, 5);
  for (let i = 0; i < 10; i++) {
    const next = select(work, [host, other], new Set());
    assert.ok(next);
    work.splice(
      work.findIndex(({ task }) => task === next.task),
      1
    );
    next.host.active.push({ startedAt: Date.now(), expectedMs: 6000000 });
  }
  assert.equal(select(work, [host, other], new Set()), undefined);
  assert.equal(host.active.length, 5);
  assert.equal(other.active.length, 5);
});

test('observations change only matching estimates, never concurrency', (t) => {
  const { host, plans, dir } = fixture(t);
  const plan = [...plans().values()][0],
    task = plan.tasks.find((t) => t.leg === 'dir');
  host.backlog = true;
  const entry = { plan, task, slots: host.slots };
  for (const elapsed of [3000, 3000, 3000, 60000]) observe(host, entry, elapsed);
  assert.equal(host.slots, 10);
  assert.equal(estimate(host, plan, task).samples, 4);
  const other = { ...plan, seedBase: 2000, parameters: { ...plan.parameters, oracle: 25000 } };
  assert.equal(estimate(host, other, task).samples, 4);
  assert.equal(estimate(host, { ...plan, parameters: { ...plan.parameters, fuzz2: 30001 } }, task).samples, 0);
  limitHost(host, 2);
  observe(host, entry, 9000);
  assert.equal(estimate(host, plan, task).samples, 0);
  limitHost(host, null);
  observe(host, { ...entry, retry: true }, 9000);
  observe(host, { ...entry, reconcilingAt: Date.now() }, 9000);
  flushHistory(host);
  configure(host, dir, null);
  assert.equal(estimate(host, plan, task).samples, 4);
  const smaller = { ...host, resources: { ...resources, cores: 2, quota: 2 } };
  configure(smaller, dir, null);
  assert.equal(smaller.slots, 1);
  assert.equal(smaller.cacheHit, false);
  assert.deepEqual(smaller.history.times, {});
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
