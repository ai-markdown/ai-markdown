import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { tmpdir } from 'node:os';
import { existsSync, mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import timers, { setImmediate } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
import { Ledger, atomic, locations } from './ledger.mjs';
import {
  Controller,
  newBatch,
  control,
  finalPhase,
  issueFor,
  recoverDispatches,
  remaining,
  runExitCode,
  stopIssue,
} from './controller.mjs';
import { commitPlans, makePlan } from './planning.mjs';
import { display } from './display.mjs';
import { LEGS, SUITES, seedKeys } from './soak-contract.mjs';
import { initializeSeeds, importedSeeds } from './seeds.mjs';
import { configure, select, estimate, limitHost, observe, eta, flushHistory, saveProbeHints } from './scheduler.mjs';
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
function fixture(t, suites = SUITES, profile = 'release') {
  const dir = mkdtempSync(join(tmpdir(), 'soak-ctl-'));
  const ledger = new Ledger(dir, true);
  t.after(() => {
    ledger.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const input = newBatch({ commit: '1'.repeat(40), tree: '2'.repeat(40), dirty: false }, null, suites, profile);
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

test('smoke starts math-preview first and covers each leg before repeats', (t) => {
  const { plans, batch, host } = fixture(t, SUITES, 'smoke');
  const p = plans(),
    queue = remaining(batch(), p),
    started = new Set();
  for (let i = 0; i < LEGS.length; i++) {
    const { task } = select(queue, [host], started);
    if (!i) assert.equal(task.leg, 'math-preview');
    assert.ok(!started.has(task.leg));
    started.add(task.leg);
  }
});

test('a resumed release selects the earliest remaining shard across active plans', (t) => {
  const { ledger, plans, batch, host } = fixture(t, ['core', 'vue', 'react']);
  const p = plans(),
    b = batch();
  const [, vue, react] = b.runs;
  react.attempts.push(
    { identity: { taskId: 'react-0-0' }, status: 'passed' },
    { identity: { taskId: 'react-1-0' }, status: 'unresolved' }
  );
  vue.attempts.push({ identity: { taskId: 'vue-0-0' }, status: 'passed' });
  const c = new Controller(ledger, b, p);
  const next = () => select(remaining(b, p), [host], c.started).task.taskId;
  assert.equal(next(), 'vue-1-0');
  control(b, { command: 'pause', runId: vue.runId });
  assert.equal(next(), 'react-2-0');
  control(b, { command: 'pause', runId: react.runId });
  assert.equal(next(), 'core-0-0');
  control(b, { command: 'resume', runId: vue.runId });
  assert.equal(next(), 'vue-1-0');
});

test('an idle compatible machine can always take work', (t) => {
  const { plans, batch, host } = fixture(t, ['engine']);
  const p = plans(),
    started = new Set();
  const [item] = remaining(batch(), p);
  const slow = { ...host, hostId: 'other', active: [], history: { times: {} }, backlog: true };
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
  const other = { ...host, hostId: 'other', node: 'v26.15.1', active: [] };
  for (const suite of SUITES) {
    const work = queue.filter((item) => item.plan.suite === suite);
    if (suite === 'react' || suite === 'vue') {
      assert.equal(select(work, [worker], new Set()), undefined);
      assert.equal(eta(work, [worker]), null);
      assert.equal(select(work, [worker, other], new Set()).host, other);
      assert.throws(() => c.start(worker, work[0].plan, work[0].task), /dispatchable/);
    } else assert.equal(select(work, [worker], new Set()).host, worker);
  }
  limitHost(other, 1);
  const first = select(queue, [worker, other], c.started);
  assert.equal(first.task.taskId, 'react-0-0');
  assert.equal(first.host, other);
  other.active.push({ task: first.task });
  const rest = queue.filter(({ task }) => task !== first.task);
  const next = select(rest, [worker, other], c.started);
  assert.equal(next.task.taskId, 'core-0-0');
  assert.equal(next.host, worker);
});

test('cold and verified task estimates never supply a time limit', (t) => {
  const { host, plans } = fixture(t);
  const release = [...plans().values()];
  const minute = 60_000;
  const minutes = {};
  for (const plan of release) {
    for (const leg of plan.legs) minutes[leg] = estimate(host, plan, { leg }).expectedMs / minute;
  }
  assert.deepEqual(minutes, {
    dir: 2,
    react: 4,
    vue: 4,
    'math-preview': 6,
    core: 6,
    state: 10,
    scanner: 15,
    fuzz: 24,
    oracle: 24,
    latex: 36,
    census: 83,
  });

  const plan = release.find((p) => p.suite === 'engine');
  const task = (leg) => plan.tasks.find((item) => item.leg === leg);
  const census = task('census');
  const baseline = { ...plan, profile: 'baseline' };
  assert.deepEqual(estimate(host, baseline, census), { expectedMs: 83 * minute, samples: 0 });
  assert.equal(estimate(host, baseline, task('latex')).expectedMs, 144 * minute);
  for (const profile of ['smoke', 'probe']) {
    const small = { ...plan, profile };
    assert.equal(estimate(host, small, census).expectedMs, 4 * minute);
    assert.equal(estimate(host, small, task('latex')).expectedMs, 2 * minute);
  }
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

function probeFixture(t) {
  const { host, dir, input } = fixture(t);
  host.resources = { ...resources, machineKey: 'machine-a' };
  const plans = SUITES.map((suite) => makePlan(input, suite, 'release', {}));
  const legs = Object.fromEntries(LEGS.map((leg, i) => [leg, { releaseTaskMs: (i + 1) * 300_000 }]));
  const plan = plans.find((p) => p.suite === 'engine');
  const task = plan.tasks.find((a) => a.leg === 'dir');
  const cache = join(dir, 'cache');
  assert.ok(saveProbeHints(cache, { ...host, hostId: 'diagnostic' }, plans, legs));
  configure(host, cache, null);
  return { host, cache, plan, task, plans, legs };
}

test('probe hints follow release workloads and slots without adding samples or overriding observations', (t) => {
  const { host, cache, plan, task, plans, legs } = probeFixture(t);
  assert.equal(host.cacheHit, false);
  assert.deepEqual(host.history.times, {});
  for (const p of plans) {
    for (const leg of p.legs)
      assert.deepEqual(estimate(host, p, { leg }), { expectedMs: legs[leg].releaseTaskMs, samples: 0, hint: true });
  }
  const work = [{ plan, task }];
  assert.deepEqual(eta(work, [host]), [7, 15]);
  limitHost(host, 2);
  assert.equal(eta(work, [host]), null);
  assert.equal(estimate(host, plan, task).hint, undefined);
  limitHost(host, null);
  const changed = { ...plan, parameters: { ...plan.parameters, fuzz2: 30001 } };
  assert.equal(estimate(host, changed, task).hint, undefined);
  assert.ok(estimate(host, changed, { leg: 'latex' }).hint);
  assert.ok(estimate(host, { ...plan, seedBase: 1500 }, task).hint);
  for (const profile of ['smoke', 'probe', 'baseline'])
    assert.equal(estimate(host, { ...plan, profile }, task).hint, undefined);

  host.backlog = true;
  observe(host, { plan, task, slots: host.slots }, 8100);
  flushHistory(host);
  configure(host, cache, null);
  assert.deepEqual(estimate(host, plan, task), { expectedMs: 8100, samples: 1 });
  assert.ok(estimate(host, plan, { leg: 'census' }).hint);
  assert.deepEqual(Object.values(host.history.times), [[8100]]);
  for (const mode of ['refresh', 'clear']) {
    configure(host, cache, null, mode);
    assert.equal(host.cacheHit, false);
    assert.equal(estimate(host, plan, { leg: 'census' }).hint, undefined);
    configure(host, cache, null);
    assert.equal(host.cacheHit, mode === 'refresh');
    assert.equal(!!estimate(host, plan, { leg: 'census' }).hint, mode === 'refresh');
  }
});

test('only the latest complete probe for the same alias, machine and hardware is eligible', (t) => {
  const { host, cache, plan, task, plans, legs } = probeFixture(t);
  for (const change of [
    { alias: 'another' },
    { node: 'v26.15.1' },
    { resources },
    { resources: { ...host.resources, machineKey: 'machine-b' } },
    { resources: { ...host.resources, model: 'another' } },
  ]) {
    const other = { ...host, ...change };
    configure(other, cache, null);
    assert.equal(estimate(other, plan, task).hint, undefined);
  }
  assert.equal(saveProbeHints(cache, { ...host, resources }, plans, legs), false);
  assert.equal(saveProbeHints(cache, host, plans.slice(1), legs), false);
  assert.equal(saveProbeHints(cache, host, plans, { ...legs, dir: { releaseTaskMs: -1 } }), false);
  configure(host, cache, null);
  assert.ok(estimate(host, plan, task).hint);
  assert.ok(saveProbeHints(cache, { ...host, slots: 2 }, plans, legs));
  configure(host, cache, null);
  assert.equal(estimate(host, plan, task).hint, undefined);
  limitHost(host, 2);
  assert.ok(estimate(host, plan, task).hint);
});

test('a corrupt or incomplete probe cache is ignored without blocking admission', (t) => {
  const { host, cache, plan, task, plans, legs } = probeFixture(t);
  const file = join(cache, readdirSync(cache)[0]);
  assert.equal(saveProbeHints(file, host, plans, legs), false);
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  const key = Object.keys(saved.times)[0];
  for (const value of [undefined, 0, 1.5, '1', null, Number.MAX_SAFE_INTEGER + 1]) {
    atomic(file, { ...saved, times: { ...saved.times, [key]: value } });
    configure(host, cache, null);
    assert.equal(estimate(host, plan, task).hint, undefined);
  }
  writeFileSync(file, 'broken');
  configure(host, cache, null);
  assert.deepEqual(estimate(host, plan, task), { expectedMs: 2 * 60_000, samples: 0 });
  assert.equal(host.slots, 10);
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
  const first = batch().issues[0];
  assert.ok(running.every((r) => r.signal.aborted));
  assert.equal(batch().stopped, true);
  fail(running[0]);
  fail(running[1]);
  assert.equal(batch().issues.length, 2);
  assert.deepEqual(stopIssue(batch()), first);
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

test('a selected success cannot mask a batch stop in the CLI exit code', () => {
  const batch = newBatch({}, null, ['core', 'react']);
  batch.hosts.push({ status: 'rejected' });
  assert.equal(runExitCode(batch), 3);
  batch.runs.push({ runId: 'core', status: 'passed' });
  assert.equal(runExitCode(batch, 'core'), 0);
  assert.equal(runExitCode(batch), 4);
  for (const [phase, expected] of [
    ['blocked', 3],
    ['failed', 1],
  ]) {
    batch.phase = phase;
    assert.equal(runExitCode(batch, 'core'), expected);
    assert.equal(runExitCode(batch, 'core', true), 130);
  }
});

test('a retired plan still owes outstanding receipts after an approved partial resume', (t) => {
  const { plans, batch } = fixture(t, ['react', 'vue']);
  const p = plans();
  const b = batch();
  const [react, vue] = b.runs;
  const prior = { identity: { attemptId: 'first', taskId: 'react-0-0' }, status: 'failed', groupGone: false };
  react.attempts.push(prior);
  issueFor(b, react, prior, 'failed', 'prior assertion');
  assert.equal(finalPhase(b), 'failed');
  control(b, { command: 'resume' }, ['vue']);
  assert.equal(react.superseded, true);
  assert.equal(finalPhase(b), 'unresolved');
  react.attempts[0].groupGone = true;
  assert.equal(finalPhase(b), 'incomplete');
  assert.throws(() => control(b, { command: 'resume', runId: react.runId }), /cannot be resumed/);
  assert.deepEqual([...new Set(remaining(b, p).map(({ plan }) => plan.runId))], [vue.runId]);
  const late = { identity: { attemptId: 'second', taskId: 'vue-0-0' } };
  issueFor(b, vue, late, 'invalid', 'invalid receipt');
  assert.equal(finalPhase(b), 'blocked');
  assert.equal(stopIssue(b).message, 'invalid receipt');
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
      const { ledger, plans, batch, host } = fixture(t, ['engine', 'core']);
      const p = plans(),
        plan = [...p.values()][0],
        task = plan.tasks[0];
      const slots = host.slots;
      for (const [index, status] of [first, second].entries()) {
        let reported;
        const c = new Controller(ledger, batch(), p, {
          executeTask(opts) {
            const receipt = interrupt(opts, status);
            reported = { stopped: batch().stopped, aborted: opts.signal.aborted };
            return receipt;
          },
        });
        assert.equal(c.batch.stopped, false);
        await c.start(host, plan, task);
        assert.equal(host.slots, slots);
        assert.ifError(c.fatal);
        assert.deepEqual(reported, { stopped: index === 1, aborted: false });
        assert.equal(batch().runs[0].attempts[index].groupGone, true);
      }
      const b = batch(),
        run = b.runs[0];
      assert.equal(b.stopped, true);
      assert.equal(stopIssue(b).kind, second);
      assert.equal(finalPhase(b), 'blocked');
      assert.equal(run.status, 'blocked');
      assert.equal(run.attempts.length, 2);
      assert.notEqual(run.attempts[0].identity.attemptId, run.attempts[1].identity.attemptId);
      assert.deepEqual(remaining(b, p), []);
    });

test('a stopped event recovered after a crash cannot confirm its own receipt or spend two retries', async (t) => {
  const { ledger, dir, plans, batch, host } = fixture(t, ['core']);
  const p = plans();
  const [plan] = p.values();
  const task = plan.tasks[0];
  let saved;
  const c = new Controller(ledger, batch(), p, {
    executeTask(req) {
      saved = batch();
      return interrupt(req, 'timeout');
    },
  });
  await c.start(host, plan, task);
  recoverDispatches(saved, dir);
  assert.equal(saved.stopped, false);
  assert.equal(saved.runs[0].attempts[0].status, 'unresolved');
  c.transport.executeTask = (req) => {
    saved = batch();
    return interrupt(req, 'oom');
  };
  await c.start(host, plan, task);
  assert.ifError(c.fatal);
  recoverDispatches(saved, dir);
  assert.equal(stopIssue(saved).kind, 'oom');
  assert.equal(saved.runs[0].attempts[1].status, 'unresolved');
  assert.notEqual(saved.runs[0].attempts[1].groupGone, true);
  assert.deepEqual(remaining(saved, p), []);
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
function online(t, suites = ['core']) {
  const { dir, ledger, plans, batch, host } = fixture(t, suites);
  const [plan] = plans().values();
  const pool = new Pool({ ledger, batch: batch(), root, paths: { stateDir: dir }, development: true });
  Object.assign(host, { alias: 'remote', suites, close() {} });
  limitHost(host, 1);
  pool.hosts.set(host.alias, host);
  return { pool, host, batch, plan, c: pool.controller };
}

for (const lateFailure of [false, true]) {
  test(
    'a sealed invalid result stops dispatch before a peer reports ' + (lateFailure ? 'failure' : 'interruption'),
    async (t) => {
      const { pool, host, batch, plan, c } = online(t, ['core', 'react']);
      limitHost(host, 2);
      const react = [...pool.plans.values()][1];
      const drain = Promise.withResolvers();
      const transfer = Promise.withResolvers();
      let culprit;
      let peer;
      c.transport = {
        async executeTask(req) {
          if (req.plan === plan) {
            culprit = req;
            const receipt = interrupt(req, 'invalid');
            await transfer.promise;
            return receipt;
          }
          peer = req;
          await drain.promise;
          if (!lateFailure) return interrupt(req, 'interrupted');
          atomic(join(req.dir, 'failure.json'), { identity: req.identity, message: 'late mismatch' });
          return { status: 'unresolved' };
        },
      };
      const running = c.start(host, react, react.tasks[0]);
      const stopped = c.start(host, plan, plan.tasks[0]);
      await setImmediate();
      const early = batch();
      assert.equal(early.stopped, true);
      assert.equal(early.runs[0].attempts[0].status, 'running');
      assert.equal(culprit.signal.aborted, false);
      assert.equal(peer.signal.aborted, true);
      limitHost(host, 3);
      c.dispatch([host]);
      assert.equal(c.inflight.size, 2);
      transfer.resolve();
      await stopped;
      assert.ifError(c.fatal);
      const saved = batch();
      assert.deepEqual(stopIssue(saved), stopIssue(early));
      assert.equal(saved.stopped, true);
      assert.equal(saved.runs[0].attempts[0].groupGone, true);
      assert.equal(saved.runs[0].status, 'blocked');
      assert.equal(stopIssue(saved).kind, 'invalid');
      assert.equal(peer.signal.aborted, true);
      assert.throws(() => c.start(host, react, react.tasks[1]), /not dispatchable/);
      assert.throws(() => control(saved, { command: 'resume' }), /repair/);
      if (lateFailure) pool.request({ command: 'cancel', runId: react.runId });
      drain.resolve();
      await running;
      await pool.run([]);
      const ended = batch();
      assert.equal(ended.phase, lateFailure ? 'failed' : 'blocked');
      assert.deepEqual(ended.issues[0], saved.issues[0]);
      assert.deepEqual(
        ended.runs.map((r) => r.attempts.length),
        [1, 1]
      );
      if (lateFailure) {
        assert.equal(stopIssue(ended).kind, 'failed');
        assert.equal(stopIssue(ended).message, 'late mismatch');
      } else {
        control(ended, { command: 'resume' }, ['react']);
        assert.equal(stopIssue(ended), undefined);
        assert.equal(finalPhase(ended), 'incomplete');
        assert.deepEqual(
          remaining(ended, pool.plans).map((item) => item.task),
          react.tasks
        );
      }
    }
  );
}

test('a missing earlier LaTeX segment stops the batch at combined verification', async (t) => {
  const { pool, host, batch, plan, c } = online(t, ['engine', 'core']);
  const [first, ...rest] = plan.tasks.filter((task) => task.leg === 'latex' && task.shard === 0);
  const run = c.batch.runs[0];
  // The last segment was verified by transport, but a prior original disappeared.
  for (const task of rest)
    run.attempts.push({
      identity: {
        runId: run.runId,
        planDigest: run.planDigest,
        taskId: task.taskId,
        attemptId: 'missing-' + task.taskId,
        hostId: host.hostId,
        hostEpoch: host.hostEpoch,
      },
      status: 'passed',
      groupGone: true,
    });
  c.transport = {
    executeTask({ identity, onVerified }) {
      const receipt = { identity, status: 'passed', groupGone: true };
      const events = ['accepted', 'started', 'stopped'].map((kind, i) => ({ identity, kind, seq: i + 1 }));
      onVerified({ receipt, events });
      return receipt;
    },
  };
  await c.start(host, plan, first);
  assert.ifError(c.fatal);
  const saved = batch();
  assert.equal(saved.runs[0].verified, 4);
  assert.equal(saved.stopped, true);
  assert.equal(stopIssue(saved).kind, 'invalid');
  assert.match(stopIssue(saved).message, /ENOENT.*missing-latex/);
  assert.deepEqual(remaining(saved, pool.plans), []);
});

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

test('a terminal failure without an assertion stops as invalid and still looks up the original', async (t) => {
  const { host, batch, plan, c } = online(t);
  let early, lookup;
  c.transport = {
    executeTask({ identity, onEvent }) {
      onEvent({ identity, seq: 1, kind: 'stopped', status: 'failed' });
      early = batch();
      return lost;
    },
    reconcileTask(req) {
      lookup = req;
      req.onEvent({ identity: req.identity, kind: 'failed', message: 'late assertion' });
      return { status: 'failed' };
    },
  };
  await c.start(host, plan, plan.tasks[0]);
  assert.ifError(c.fatal);
  assert.equal(stopIssue(early).kind, 'invalid');
  assert.equal(lookup.automatic, true);
  assert.deepEqual(lookup.identity, early.runs[0].attempts[0].identity);
  assert.equal(lookup.signal.aborted, false);
  assert.equal(stopIssue(batch()).message, 'late assertion');
  assert.equal(batch().runs[0].attempts[0].groupGone, false);
});

test('replaying an already journaled terminal stop still fences a missing download', async (t) => {
  const { host, batch, plan, c } = online(t);
  let event, reported;
  c.transport = {
    executeTask({ identity }) {
      event = { identity, seq: 1, kind: 'stopped', status: 'invalid' };
      c.ledger.record(event);
      return { status: 'unresolved' };
    },
    reconcileTask(req) {
      req.onEvent(event);
      reported = batch();
      return { status: 'unresolved' };
    },
  };
  await c.start(host, plan, plan.tasks[0]);
  await c.reconcile(host);
  assert.ifError(c.fatal);
  assert.equal(stopIssue(reported).kind, 'invalid');
  assert.equal(batch().runs[0].attempts[0].groupGone, false);
  assert.deepEqual(batch().issues, reported.issues);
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
    next.host.active.push({ task: next.task });
  }
  assert.equal(select(work, [host, other], new Set()), undefined);
  assert.equal(host.active.length, 5);
  assert.equal(other.active.length, 5);
});

test('release speed weights the last 16 comparable completions by occupied slot time', (t) => {
  const { host, input } = fixture(t, ['engine']);
  const plan = makePlan(input, 'engine', 'release', {});
  const dir = plan.tasks.find((task) => task.leg === 'dir');
  const segments = plan.tasks.filter((task) => task.leg === 'latex');
  const segmentMs = 2_134_661;
  const sample = (task, elapsed, extra) => {
    host.unsavedSamples = 0; // Keep the synthetic window out of the timing cache.
    observe(host, { plan, task, slots: host.slots, ...extra }, elapsed);
  };
  host.backlog = true;
  sample(segments[0], 2 * segmentMs);
  assert.equal(host.speed, null);
  assert.equal(estimate(host, plan, segments[0]).samples, 1);
  host.active = Array.from({ length: host.slots }, () => ({}));
  // Live speed uses the worker clock. Dispatch estimates keep controller elapsed time.
  sample(dir, 61_000, { verified: { receipt: { durationMs: 60_000 } } });
  assert.equal(estimate(host, plan, dir).expectedMs, 61_000);
  for (const task of segments.slice(0, 15)) sample(task, 2 * segmentMs);
  const mixed = (147_471 + 15 * segmentMs) / (60_000 + 15 * 2 * segmentMs);
  assert.equal(host.speed, mixed);

  sample(dir, 1, { retry: true });
  sample(dir, 1, { reconcilingAt: 0 });
  sample(dir, 1, { slots: host.slots - 1 });
  sample(dir, 1, { verified: { receipt: { durationMs: 0 } } });
  sample(dir, 0);
  host.backlog = false;
  host.active.pop();
  sample(dir, 1);
  assert.equal(host.speed, mixed);

  // The last slot is occupied even though nothing is waiting in the queue.
  host.active.push({});
  sample(segments[15], 2 * segmentMs);
  assert.equal(host.speed, 0.5);
  limitHost(host, host.slots);
  assert.equal(host.speed, 0.5);
  limitHost(host, 1);
  assert.equal(host.speed, null);
  host.active.length = 1;
  sample(dir, 147_471);
  assert.equal(host.speed, 1);
});

test('live host status shows speed per release slot and keeps tasks per hour for probes', (t) => {
  for (const profile of ['release', 'probe']) {
    const { ledger, input, host } = fixture(t, ['engine'], profile);
    const pool = new Pool({ ledger, batch: input, root });
    pool.hosts.set(host.alias, host);
    const plan = makePlan(input, 'engine', profile, {});
    const task = plan.tasks.find((task) => task.leg === 'dir');
    const elapsedMs = profile === 'release' ? 2 * 147_471 : 60_000;
    host.active = Array.from({ length: host.slots }, () => ({}));
    observe(host, { plan, task, slots: host.slots }, elapsedMs);
    const view = pool.live();
    const text = display({ ...view, elapsedMs, verified: 1, total: plan.tasks.length });
    if (profile === 'release') {
      assert.equal(view.hosts[0].speed, 0.5);
      assert.equal(view.hosts[0].rate, null);
      assert.match(text, /speed 0\.50×\/slot/);
      assert.doesNotMatch(text, /tasks\/h/);
    } else {
      assert.match(text, /60\.0 tasks\/h/);
      assert.doesNotMatch(text, /speed/);
    }
    ledger.save(input);
    const saved = ledger.batch(input.batchId).hosts[0];
    assert.equal(saved.speed, undefined);
    assert.equal(saved.rate, undefined);
  }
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
