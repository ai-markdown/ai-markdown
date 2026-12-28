/* global process, setTimeout, clearTimeout */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { control, newBatch, issueFor } from './controller.mjs';
import { atomic, attemptDirectory, Ledger, locations } from './ledger.mjs';
import { commitPlans } from './planning.mjs';
import { repository } from './prepare.mjs';
import { listen } from './daemon.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(root, 'scripts/soak/cli.mjs');

// Every child shares a private, initially empty project state. These tests
// never authorize a worker or contact a host.
function fixture(t, dryResume = false) {
  const home = mkdtempSync(join(tmpdir(), 'soak-cli-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const project = locations(root).project;
  // Exercise the real resume policy, stopping before any host can be prepared.
  const preload = dryResume
    ? [
        '--import',
        'data:text/javascript,' +
          encodeURIComponent(`
    import {Pool} from '${new URL('./pool.mjs', import.meta.url)}';
    Pool.prototype.run = async function () { this.batch.phase = 'incomplete'; };
  `),
      ]
    : [];
  const envFor = (state) => ({
    ...process.env,
    SOAK_STATE_HOME: join(home, state),
    SOAK_CACHE_HOME: join(home, 'cache'),
  });
  function at(state) {
    const env = envFor(state);
    const dir = join(env.SOAK_STATE_HOME, project);
    function invoke(code, ...args) {
      const child = spawnSync(process.execPath, [...preload, cli, ...args, '--json'], {
        cwd: root,
        env,
        encoding: 'utf8',
        timeout: 30000,
        maxBuffer: 16 * 1024 * 1024,
      });
      if (child.error) throw child.error;
      assert.equal(child.status, code, JSON.stringify(args) + ' ' + child.stderr + ' ' + child.stdout.slice(0, 500));
      const lines = child.stdout.trim().split('\n');
      assert.equal(lines.length, 1, 'one result per invocation');
      const row = JSON.parse(lines[0]);
      assert.equal(row.schemaVersion, 3);
      assert.equal(row.command, args[0]);
      assert.equal(row.exitCode, code);
      assert.ok(['unchecked', 'yes', 'no'].includes(row.eligible));
      if (dryResume && code === 4) assert.equal(row.outcome, 'incomplete');
      else if (code !== 0) {
        assert.equal(row.outcome, 'error');
        assert.ok(row.error);
      }
      return row;
    }
    function inspect(action, writable = false) {
      const ledger = new Ledger(dir, writable);
      try {
        return action(ledger);
      } finally {
        ledger.close();
      }
    }
    function create(suites = ['react', 'vue'], base = null) {
      return inspect((ledger) => {
        const batch = newBatch({ ...repository(root), dirty: false }, base, suites);
        ledger.create(batch);
        commitPlans(ledger, batch.batchId, root, 'a'.repeat(64));
        const saved = ledger.batch(batch.batchId);
        saved.phase = 'incomplete';
        ledger.save(saved);
        return saved;
      }, true);
    }
    return { env, dir, invoke, inspect, create };
  }
  return { home, at, ...at('original') };
}

test('status, plan and failed lookups are read-only on a new project', (t) => {
  const { invoke, home } = fixture(t);
  const status = invoke(0, 'status');
  assert.equal(status.outcome, 'ok');
  assert.deepEqual(status.batches, []);
  assert.equal(status.next, 'pnpm soak run');
  const plan = invoke(0, 'plan');
  assert.equal(plan.candidate.commit, repository(root).commit);
  assert.ok(Array.isArray(plan.uncommitted));
  assert.equal(
    plan.total,
    plan.budgets.reduce((n, row) => n + row.tasks, 0)
  );
  assert.match(invoke(2, 'status', 'missing').error, /Unknown batch or run/);
  assert.match(invoke(2, 'failure', 'missing').error, /Unknown failure/);
  assert.deepEqual(readdirSync(home), []);
});

test('bad CLI options and conflicting targets fail before creating project state', (t) => {
  const { invoke, home } = fixture(t);
  for (const args of [
    ['need-help'],
    ['plan', '--base', 'HEAD'],
    ['status', '--batch', ''],
    ['status', '--batch=  '],
    ['pause', '--batch', 'first', '--batch=other'],
    ['status', '--json'],
    ['pause', 'run', '--batch', 'batch'],
    ['cancel', '--batch', 'batch'],
    ['resume', 'missing', '--workers', '0'],
    ['resume', 'missing', '--cache', 'ignore'],
    ['resume', 'missing', '--host', 'local'],
    ['resume', 'missing', '--host', 'host:0'],
    ['host', 'limit', 'host', '0', '--batch', 'batch'],
    ['repair'],
    ['replay', '--failure', 'issue', '--attempt', 'attempt'],
    ['verify'],
    ['backup', 'one', 'two'],
    ['restore'],
  ])
    invoke(2, ...args);
  assert.deepEqual(readdirSync(home), []);
});

test('execution keeps a supported Node even with an installed pin, a symlink or no HOME', (t) => {
  const { home, env } = fixture(t);
  const version = readFileSync(join(root, '.nvmrc'), 'utf8').trim().replace(/^v/, '');
  const bin = join(home, '.local/share/mise/installs/node', version, 'bin');
  mkdirSync(bin, { recursive: true });
  const node = join(bin, 'node');
  const resume = () =>
    spawnSync(process.execPath, [cli, 'resume', '--batch', 'missing', '--json'], {
      env,
      cwd: root,
      encoding: 'utf8',
      timeout: 5000,
    });
  // Keep the runner's Git configuration when simulating a different home.
  // Release containers trust the mounted checkout through this file.
  if (env.HOME) env.GIT_CONFIG_GLOBAL ??= join(env.HOME, '.gitconfig');
  env.HOME = home;
  writeFileSync(node, '#!/bin/sh\necho pinned\n', { mode: 0o700 });
  const current = resume();
  assert.equal(current.status, 2, current.stderr + current.stdout);
  assert.match(JSON.parse(current.stdout).error, /Unknown batch or run/);
  rmSync(node);
  symlinkSync(process.execPath, node);
  assert.equal(resume().status, 2);
  delete env.HOME;
  const noHome = resume();
  assert.equal(noHome.status, 2, noHome.stderr + noHome.stdout);
  assert.match(JSON.parse(noHome.stdout).error, /Unknown batch or run/);
});

test('offline pause and cancellation preserve the other suite, plans and reservations across backup and restore', (t) => {
  const { home, at, invoke, create, inspect } = fixture(t);
  const batch = create();
  const [react, vue] = batch.runs;
  const seeds = (ledger) =>
    ledger.db
      .prepare('SELECT key FROM seeds ORDER BY key')
      .all()
      .map((r) => r.key);
  const reserved = inspect(seeds);
  assert.equal(reserved.length, 28);
  const row = invoke(0, 'status', react.runId);
  assert.equal(row.batchId, batch.batchId);
  assert.equal(row.currentHead, true);
  assert.equal(row.total, 28);
  assert.equal(row.verified, 0);
  assert.equal(invoke(0, 'pause', react.runId).outcome, 'accepted');
  const single = invoke(0, 'status', '--batch', batch.batchId);
  assert.equal(single.paused, false);
  assert.equal(single.phase, 'incomplete');
  assert.equal(single.next, 'pnpm soak resume --batch ' + batch.batchId);
  assert.deepEqual(
    single.runs.map((run) => run.paused),
    [true, false]
  );
  assert.equal(invoke(0, 'pause', '--now', '--batch', batch.batchId).phase, 'paused');
  assert.equal(invoke(0, 'cancel', react.runId).outcome, 'accepted');
  const paused = invoke(0, 'status');
  assert.equal(paused.paused, true);
  assert.equal(paused.next, 'pnpm soak resume --batch ' + batch.batchId);
  assert.equal(paused.runs[0].cancelled, true);
  assert.equal(paused.runs[1].runId, vue.runId);
  assert.ok(!paused.runs[1].cancelled);
  const snapshot = inspect((ledger) => ledger.snapshot());
  const backup = join(home, 'cold');
  const archived = invoke(0, 'backup', backup);
  assert.equal(archived.snapshot, snapshot);
  assert.equal(archived.seeds, reserved.length);
  assert.equal(archived.plans, 2);
  assert.match(invoke(3, 'restore', backup).error, /exists/);
  const restored = at('fresh');
  assert.equal(restored.invoke(0, 'restore', backup).snapshot, snapshot);
  assert.deepEqual(restored.invoke(0, 'status'), paused);
  assert.deepEqual(restored.inspect(seeds), reserved);
  assert.equal(
    restored.inspect((ledger) => ledger.snapshot()),
    snapshot
  );
  assert.match(restored.invoke(3, 'verify', vue.runId).error, /evidence\.json/);
  assert.equal(existsSync(join(home, 'cache')), false);
});

test('offline cancellation keeps only recoverable batches in the default status list', (t) => {
  const { create, invoke } = fixture(t);
  const mixed = create();
  const single = create(['core']);
  assert.equal(invoke(0, 'cancel', single.runs[0].runId).phase, 'cancelled');
  const closed = invoke(0, 'status', '--batch', single.batchId);
  assert.equal(closed.phase, 'cancelled');
  assert.equal(closed.next, 'pnpm soak run');
  assert.equal(invoke(0, 'cancel', mixed.runs[0].runId).phase, 'incomplete');
  const open = invoke(0, 'status');
  assert.equal(open.batchId, mixed.batchId);
  assert.equal(open.next, 'pnpm soak resume --batch ' + mixed.batchId);
  assert.equal(invoke(0, 'cancel', mixed.runs[1].runId).phase, 'cancelled');
});

test('status uses remaining work for old cancellation records without rewriting them', (t) => {
  const { create, invoke, inspect } = fixture(t);
  const batch = create();
  control(batch, { command: 'cancel', runId: batch.runs[0].runId });
  batch.phase = 'cancelled'; // Previous pool shutdown when only one plan was cancelled.
  inspect((ledger) => ledger.save(batch), true);
  // The old offline CLI left the opposite mismatch after cancelling the last plan.
  const retired = ['incomplete', 'paused'].map((phase) => {
    const saved = create(['core']);
    const { runId } = saved.runs[0];
    if (phase === 'paused') control(saved, { command: 'pause', runId });
    control(saved, { command: 'cancel', runId });
    saved.phase = phase;
    inspect((ledger) => ledger.save(saved), true);
    return saved;
  });
  const open = newBatch(batch.repository, null, ['core']);
  inspect((ledger) => ledger.create(open), true);
  assert.equal(invoke(0, 'pause', '--batch', open.batchId).phase, 'paused');
  const closed = create(['engine']);
  invoke(0, 'cancel', closed.runs[0].runId);
  const before = inspect((ledger) => ledger.snapshot());
  const row = invoke(0, 'status', '--batch', batch.batchId);
  assert.equal(row.phase, 'cancelled');
  assert.equal(row.next, 'pnpm soak resume --batch ' + batch.batchId);
  for (const saved of retired) {
    const result = invoke(0, 'status', '--batch', saved.batchId);
    assert.equal(result.phase, saved.phase);
    assert.equal(result.next, 'pnpm soak run');
  }
  const listed = invoke(0, 'status').batches;
  assert.deepEqual(new Set(listed.map((b) => b.batchId)), new Set([batch.batchId, open.batchId]));
  assert.equal(listed.find((b) => b.batchId === open.batchId).next, 'pnpm soak resume --batch ' + open.batchId);
  assert.equal(
    inspect((ledger) => ledger.snapshot()),
    before
  );
});

test('a retired plan can still owe a receipt, but cannot be resumed once settled', (t) => {
  const { create, inspect, invoke } = fixture(t);
  const batch = create();
  const [retired, other] = batch.runs;
  retired.superseded = true;
  const save = () => inspect((ledger) => ledger.save(batch), true);
  const resume = 'pnpm soak resume --batch ' + batch.batchId;
  save();
  assert.equal(invoke(0, 'status').next, resume);
  other.paused = true;
  save();
  assert.equal(invoke(0, 'status').next, 'pnpm soak resume ' + other.runId);
  Object.assign(other, { status: 'passed', verified: other.total, paused: false });
  const attempt = { alias: 'infra', status: 'unresolved', identity: { attemptId: 'a', taskId: 'react-0-0' } };
  retired.attempts.push(attempt);
  save();
  assert.equal(invoke(0, 'status').next, resume + ' --host infra');
  Object.assign(attempt, { status: 'interrupted', groupGone: true });
  save();
  const open = create(['core']);
  assert.equal(invoke(0, 'status').batchId, open.batchId);
  const closed = invoke(0, 'status', '--batch', batch.batchId);
  assert.equal(closed.phase, 'incomplete');
  assert.equal(closed.next, 'pnpm soak run');
});

test('offline status targets the remaining run-level pause without resuming other plans', (t) => {
  const { create, invoke, inspect } = fixture(t);
  const batch = create();
  const [react, vue] = batch.runs;
  invoke(0, 'pause', react.runId);
  assert.equal(invoke(0, 'pause', vue.runId).phase, 'paused');
  const paused = invoke(0, 'status');
  assert.equal(paused.paused, false);
  assert.equal(paused.next, 'pnpm soak resume ' + react.runId);
  const restored = inspect((ledger) => ledger.batch(batch.batchId));
  control(restored, { command: 'resume', runId: react.runId });
  assert.deepEqual(
    restored.runs.map((r) => r.paused),
    [false, true]
  );
  assert.equal(invoke(0, 'cancel', react.runId).phase, 'paused');
  assert.equal(invoke(0, 'status').next, 'pnpm soak resume ' + vue.runId);
});

test('a replacement plan prevents targeted resume of only the retired suite', (t) => {
  const { create, invoke, inspect } = fixture(t, true);
  const { base } = invoke(0, 'plan').impact;
  const batch = create(['react', 'vue'], base);
  invoke(0, 'pause', '--batch', batch.batchId);
  create(['react'], base);
  const before = inspect((ledger) => ledger.snapshot());
  assert.match(invoke(2, 'resume', batch.runs[0].runId).error, /no longer current/);
  assert.equal(
    inspect((ledger) => ledger.snapshot()),
    before
  );
  const resumed = invoke(4, 'resume', batch.runs[1].runId);
  assert.equal(resumed.paused, false);
  assert.deepEqual(
    resumed.runs.map((r) => r.paused),
    [true, false]
  );
  assert.match(invoke(2, 'resume', '--batch', batch.batchId).error, /no longer current/);
});

function recordIssue(batch, run, kind) {
  const identity = { runId: run.runId, taskId: run.suite + '-0-0', attemptId: 'attempt-' + run.suite };
  const attempt = { identity, status: kind, groupGone: true };
  run.attempts.push(attempt);
  return issueFor(batch, run, attempt, kind, 'original');
}

test('a later failed batch prevents reopening pending work before repair', (t) => {
  const { create, invoke, inspect } = fixture(t, true);
  const { base } = invoke(0, 'plan').impact;
  const older = create(['engine', 'react'], base);
  const newer = create(['react'], base);
  recordIssue(newer, newer.runs[0], 'failed');
  newer.phase = 'failed';
  inspect((ledger) => ledger.save(newer), true);
  const before = inspect((ledger) => ledger.snapshot());
  assert.match(invoke(2, 'resume', older.runs[0].runId).error, /cannot resume|release/i);
  assert.equal(
    inspect((ledger) => ledger.snapshot()),
    before
  );
  const engine = older.runs[0];
  const identity = { runId: engine.runId, taskId: 'state-0-0', attemptId: 'outstanding' };
  engine.attempts.push({ identity, status: 'running' });
  inspect((ledger) => ledger.save(older), true);
  const recovery = invoke(4, 'resume', engine.runId);
  assert.equal(recovery.paused, true);
  assert.equal(recovery.runs[0].active[0].status, 'unresolved');
  assert.equal(recovery.runs[0].active[0].attemptId, identity.attemptId);
});

test('offline pause and cancellation cannot hide a blocked plan or its failure lookup', (t) => {
  const { create, invoke, inspect } = fixture(t);
  const batch = create();
  const run = batch.runs[0];
  const issue = recordIssue(batch, run, 'invalid');
  batch.phase = 'blocked';
  inspect((ledger) => ledger.save(batch), true);
  assert.equal(invoke(0, 'pause', run.runId).phase, 'blocked');
  assert.equal(invoke(0, 'cancel', run.runId).phase, 'blocked');
  const status = invoke(0, 'status');
  assert.equal(status.phase, 'blocked');
  assert.equal(status.next, 'pnpm soak failure ' + issue.failureId);
});

test('an approved partial resume keeps the old issue visible without repeating its action', (t) => {
  const { create, invoke, inspect } = fixture(t);
  const batch = create();
  const [react, vue] = batch.runs;
  const prior = recordIssue(batch, react, 'failed');
  control(batch, { command: 'resume' }, ['vue']);
  batch.phase = 'incomplete';
  const status = () => {
    inspect((ledger) => ledger.save(batch), true);
    const row = invoke(0, 'status', '--batch', batch.batchId);
    assert.deepEqual(row.issues, [prior]);
    return row.next;
  };
  assert.equal(status(), 'pnpm soak resume --batch ' + batch.batchId);
  Object.assign(vue, { status: 'passed', verified: vue.total });
  assert.equal(status(), 'pnpm soak run');
  const active = create(['react']);
  assert.equal(invoke(0, 'status').batchId, active.batchId);
});

test('a new incident takes priority over a repaired assertion in the same batch', (t) => {
  const { create, invoke, inspect } = fixture(t);
  const batch = create();
  const [react, vue] = batch.runs;
  recordIssue(batch, react, 'failed');
  control(batch, { command: 'resume' }, ['vue']);
  const incident = recordIssue(batch, vue, 'invalid');
  inspect((ledger) => ledger.save(batch), true);
  invoke(0, 'pause', '--batch', batch.batchId);
  const row = invoke(0, 'status', '--batch', batch.batchId);
  assert.equal(row.phase, 'blocked');
  assert.equal(row.stopped, true);
  assert.equal(row.next, 'pnpm soak failure ' + incident.failureId);
  assert.deepEqual(row.issues, batch.issues);
});

test('a failure remains a successful read, takes priority over incomplete work and retains its originals', (t) => {
  const { invoke, create, inspect, dir } = fixture(t);
  const batch = create();
  const run = batch.runs[0];
  const identity = {
    runId: run.runId,
    planDigest: run.planDigest,
    taskId: 'react-0-0',
    attemptId: 'attempt',
    hostId: 'host',
    hostEpoch: 1,
  };
  const attempt = { identity, status: 'failed', groupGone: true, lastSeq: 3 };
  run.attempts.push(attempt);
  const issue = issueFor(batch, run, attempt, 'failed', 'assertion failed');
  batch.phase = 'failed';
  const original = {
    identity,
    kind: 'property',
    group: 'sessions',
    sample: { input: 'sample' },
    message: 'first mismatch',
  };
  const shrunk = { identity, kind: 'counterexample', group: 'sessions', sample: { input: 'smaller' } };
  const folder = attemptDirectory(dir, identity);
  atomic(join(folder, 'failure.json'), original);
  atomic(join(folder, 'counterexample.json'), shrunk);
  inspect((ledger) => ledger.save(batch), true);
  const other = create();
  const snapshot = inspect((ledger) => ledger.snapshot());
  const status = invoke(0, 'status');
  assert.deepEqual(
    status.batches.map((row) => row.batchId),
    [batch.batchId, other.batchId]
  );
  const row = status.batches[0];
  assert.equal(row.next, 'pnpm soak failure ' + issue.failureId);
  assert.equal(row.issues[0].failureId, issue.failureId);
  const failure = invoke(0, 'failure', issue.failureId);
  assert.equal(failure.outcome, 'ok');
  assert.deepEqual(failure.issue, issue);
  assert.deepEqual(failure.attempt, attempt);
  assert.deepEqual(failure.originals, { 'failure.json': original, 'counterexample.json': shrunk });
  assert.deepEqual(failure.repairs, []);
  const plan = invoke(0, 'plan');
  assert.equal(plan.eligible, 'no');
  assert.equal(plan.blocked[0].failureId, issue.failureId);
  atomic(join(folder, 'failure.json'), { ...original, identity: { ...identity, hostEpoch: 2 } });
  assert.match(invoke(3, 'failure', issue.failureId).error, /Conflicting failure identity/);
  assert.equal(
    inspect((ledger) => ledger.snapshot()),
    snapshot
  );
});

test('offline controls recover an unreported failure before an earlier unresolved attempt', (t) => {
  const { invoke, create, inspect, dir } = fixture(t);
  const batch = create(),
    run = batch.runs[0];
  for (const index of [0, 1]) {
    const identity = {
      runId: run.runId,
      planDigest: run.planDigest,
      taskId: 'react-' + index + '-0',
      attemptId: 'attempt-' + index,
      hostId: index ? 'local' : 'remote',
      hostEpoch: 1,
    };
    run.attempts.push({ identity, status: 'running', alias: index ? 'local' : 'infra' });
    if (index) atomic(join(attemptDirectory(dir, identity), 'failure.json'), { identity, message: 'durable failure' });
  }
  inspect((ledger) => ledger.save(batch), true);
  assert.equal(invoke(0, 'pause', '--batch', batch.batchId).phase, 'failed');
  assert.equal(invoke(0, 'cancel', run.runId).phase, 'failed');
  const row = invoke(0, 'status');
  assert.ok(row.stopped);
  assert.equal(row.issues.filter((i) => i.kind === 'unresolved').length, 2);
  const failures = row.issues.filter((i) => i.kind === 'failed');
  assert.equal(failures.length, 1);
  assert.deepEqual(row.needsHosts, ['infra']);
  assert.equal(row.next, 'pnpm soak failure ' + failures[0].failureId);
  // The same stop can predate the explicit link to its failure.
  const saved = inspect((ledger) => ledger.batch(batch.batchId));
  delete saved.stopIssueId;
  inspect((ledger) => ledger.save(saved), true);
  assert.equal(invoke(0, 'status').next, row.next);
});

test('status names offline hosts for explicit reconciliation and deduplicates aliases', (t) => {
  const { invoke, create, inspect } = fixture(t);
  const batch = create(),
    run = batch.runs[0];
  batch.phase = 'unresolved';
  for (const alias of ['remote-a', 'local', 'remote-a', 'remote-b']) {
    const index = run.attempts.length;
    run.attempts.push({
      alias,
      status: 'unresolved',
      identity: { runId: run.runId, taskId: 'react-' + index + '-0', attemptId: 'a-' + index },
    });
  }
  inspect((l) => l.save(batch), true);
  assert.equal(invoke(0, 'cancel', run.runId).phase, 'unresolved');
  const result = invoke(0, 'status');
  assert.deepEqual(result.needsHosts, ['remote-a', 'remote-b']);
  assert.equal(result.next, 'pnpm soak resume --batch ' + batch.batchId + ' --host remote-a --host remote-b');
});

test('offline pause cannot turn an already completed batch back into pending work', (t) => {
  const { invoke, create, inspect } = fixture(t);
  const open = create(['core']);
  // The final run finished before the batch verdict was saved. An old offline pause left it paused.
  const interrupted = create(['vue']);
  interrupted.phase = 'paused';
  interrupted.paused = true;
  const [last] = interrupted.runs;
  last.status = 'passed';
  last.verified = last.total;
  inspect((ledger) => ledger.save(interrupted), true);
  const batch = create();
  batch.phase = 'passed';
  for (const run of batch.runs) run.status = 'passed';
  inspect((ledger) => ledger.save(batch), true);
  const before = inspect((ledger) => ledger.snapshot());
  const listed = invoke(0, 'status').batches;
  assert.deepEqual(new Set(listed.map((b) => b.batchId)), new Set([open.batchId, interrupted.batchId]));
  const pending = listed.find((b) => b.batchId === interrupted.batchId);
  assert.equal(pending.phase, 'paused');
  assert.equal(pending.next, 'pnpm soak resume --batch ' + interrupted.batchId);
  assert.equal(invoke(0, 'status', '--batch', batch.batchId).next, 'pnpm check:release-soak');
  invoke(2, 'pause', '--batch', batch.batchId);
  invoke(2, 'pause', batch.runs[0].runId);
  assert.equal(
    inspect((ledger) => ledger.snapshot()),
    before
  );
});

test('live status prefers the controller and a lost socket immediately exposes offline recovery', async (t) => {
  const { env, create, inspect, invoke } = fixture(t);
  const batch = create();
  batch.phase = 'running';
  batch.runs[0].attempts.push({
    identity: { attemptId: 'active', taskId: 'react-0-0' },
    status: 'running',
    alias: 'infra',
    startedAt: Date.now(),
  });
  inspect((l) => l.save(batch), true);
  const previous = process.env.SOAK_STATE_HOME;
  process.env.SOAK_STATE_HOME = env.SOAK_STATE_HOME;
  const socket = locations(root).socket;
  if (previous === undefined) delete process.env.SOAK_STATE_HOME;
  else process.env.SOAK_STATE_HOME = previous;
  batch.runs[0].attempts[0].progress = 'live-only';
  const close = await listen(socket, (request) =>
    request.command === 'status' ? batch : { error: 'unexpected request' }
  );
  try {
    const observer = spawn(process.execPath, [cli, 'status', '--batch', batch.batchId, '--json'], {
      cwd: root,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const done = once(observer, 'exit');
    let data = '';
    for await (const chunk of observer.stdout) data += chunk;
    assert.deepEqual(await done, [0, null]);
    const row = JSON.parse(data);
    assert.equal(row.controllerActive, true);
    assert.equal(row.runs[0].active[0].progress, 'live-only');
  } finally {
    await close();
  }
  const offline = invoke(0, 'status', '--batch', batch.batchId);
  assert.equal(offline.controllerActive, false);
  assert.deepEqual(offline.needsHosts, ['infra']);
  assert.equal(offline.runs[0].active[0].progress, undefined);
});

test('status watch observes committed updates without the writer lock and exits on SIGINT', async (t) => {
  const { env, dir, create } = fixture(t);
  const batch = create();
  const ledger = new Ledger(dir, true);
  const observer = spawn(process.execPath, [cli, 'status', '--batch', batch.batchId, '--watch', '--json'], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exit = once(observer, 'exit');
  const timeout = setTimeout(() => observer.kill('SIGKILL'), 30000);
  const phases = [];
  try {
    for await (const line of createInterface({ input: observer.stdout })) {
      const row = JSON.parse(line);
      assert.equal(row.command, 'status');
      assert.equal(row.batchId, batch.batchId);
      phases.push(row.phase);
      if (phases.length === 1) {
        batch.paused = true;
        batch.phase = 'paused';
        ledger.save(batch);
      } else {
        observer.kill('SIGINT');
        break;
      }
    }
    assert.deepEqual(await exit, [130, null]);
    assert.deepEqual(phases, ['incomplete', 'paused']);
  } finally {
    clearTimeout(timeout);
    if (observer.exitCode === null && observer.signalCode === null) observer.kill('SIGKILL');
    await exit;
    ledger.close();
  }
});

test('an unreadable ledger is not reported as an empty project', (t) => {
  const { dir, invoke, create } = fixture(t);
  create();
  writeFileSync(join(dir, 'ledger.db'), 'corrupt');
  assert.equal(invoke(3, 'status').outcome, 'error');
});

test('a missing journal table cannot be silently recreated by another writer', (t) => {
  const { dir, create, inspect, invoke } = fixture(t);
  create();
  inspect((ledger) => ledger.db.exec('DROP TABLE events'), true);
  assert.throws(() => new Ledger(dir, true), /no such table: events/);
  assert.equal(invoke(3, 'status').outcome, 'error');
});
