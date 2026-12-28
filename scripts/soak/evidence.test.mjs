/* global process, structuredClone */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import {
  confirmedFailure,
  digest,
  requirements,
  verifyAttempt,
  verifyReceipt,
  verifyResults,
  verifyPlan,
  verifyRequirements,
} from './evidence.mjs';
import { exportPlan, makePlan } from './planning.mjs';
import SoakReporter, { aggregateWarnings, failureRecorder, readEnvironment } from './reporter.mjs';
import { taskEnvironment, expectedTests, TASK_FILES } from './soak-contract.mjs';
import { indexFile, taskEnv } from './worker-attempt.mjs';
import { claimHost, dispatch } from './worker-state.mjs';
import { attemptDirectory, Ledger, runDirectory } from './ledger.mjs';
import { Controller, newBatch, recoverDispatches } from './controller.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const encode = (value) => JSON.stringify(value) + '\n';
test('only identical recognized KaTeX warnings collapse within an attempt', () => {
  const lines = [];
  const warn = (...args) => lines.push(args);
  const target = { warn };
  const finish = aggregateWarnings(target);
  const known =
    "LaTeX-incompatible input and strict mode is set to 'warn': Unicode text character [unicodeTextInMathMode]";
  const unknown = known.replace('unicodeTextInMathMode', 'newDiagnostic');
  target.warn(known);
  target.warn(known);
  for (let i = 0; i < 2; i++) {
    target.warn(unknown);
    target.warn(known, i);
  }
  target.warn(known.replace('text', 'other'));
  assert.deepEqual(lines, [[known], [unknown], [known, 0], [unknown], [known, 1], [known.replace('text', 'other')]]);
  finish();
  assert.equal(target.warn, warn);
  assert.deepEqual(lines.at(-1), ['[soak] 2 occurrences: ' + known]);
});
function fixture(t, suite = 'react') {
  const top = mkdtempSync(join(tmpdir(), 'soak-evidence-'));
  t.after(() => rmSync(top, { recursive: true, force: true }));
  const required = requirements(root, 'a'.repeat(64));
  const plan = makePlan(
    { batchId: 'batch', repository: { commit: 'test', tree: 'fixture', dirty: true }, base: null },
    suite,
    'probe',
    required
  );
  const [task] = plan.tasks;
  const environment = taskEnvironment(plan, task.leg, 0);
  const n = Number(environment.FUZZ_RUNS);
  const sample = {
    group: 'sessions',
    seed: Number(environment.FUZZ_SEED),
    start: 0,
    numRuns: n,
    driven: n,
    numSkips: 0,
    failed: false,
    interrupted: false,
    digest: 'a'.repeat(64),
    fastCheck: '4.11.1',
    randomType: 'xorshift128plus',
    unbiased: false,
    metrics: {
      states: n * 10,
      blocks: n * 3,
      kept: n * 2,
      wasted: 0,
      footers: n,
      previews: n,
      borrowed: n,
      after: Object.fromEntries(
        'append rewrite edit swap cite undo insert remove reorder'.split(' ').map((k) => [k, n])
      ),
    },
  };
  const passed = { state: 'passed', errors: [] };
  let serial = 0;
  function attempt(status = 'passed', alter = () => {}, owner) {
    const dir = mkdtempSync(join(top, 'attempt-'));
    const identity = {
      runId: plan.runId,
      planDigest: digest(plan),
      taskId: task.taskId,
      attemptId: owner?.attemptId ?? 'a-' + serial++,
      hostId: owner?.hostId ?? 'worker',
      hostEpoch: owner?.hostEpoch ?? 1,
    };
    const file = join(root, TASK_FILES[task.leg]);
    const runtime = {
      identity,
      task,
      suite,
      environment,
      coverage: [sample],
      root,
      file,
      buildDigest: required.buildDigest,
      node: 'v24.22.3',
      pnpm: required.pnpm,
      platform: 'darwin',
      arch: 'arm64',
      userCpuMicros: 100,
      systemCpuMicros: 5,
      maxRssKiB: 300,
    };
    const report = {
      identity,
      environment,
      reason: 'passed',
      errors: [],
      files: [
        {
          ...passed,
          path: file,
          loaded: [
            file,
            ...[
              'packages/engine/src/components/incrementalParse/soakTelemetry.ts',
              'packages/rehype-katex/dist/index.js',
              'packages/remark-mark-highlight/dist/index.js',
              'tests/sessions/sessions.ts',
              'tests/sessions/renderSessions.ts',
              'packages/engine/dist/index.dev.js',
              'packages/engine/dist/plugins/index.dev.js',
              'packages/core/dist/components/index.js',
              'packages/code-language-detector/dist/index.js',
              'packages/core/dist/index.dev.js',
            ].map((p) => join(root, p)),
          ],
          suites: [passed],
          tests: expectedTests(plan, task.leg, 0).map((names) => ({ ...passed, names, attempts: ['passed'] })),
        },
      ],
    };
    const kinds =
      status === 'neverStarted'
        ? ['neverStarted']
        : status === 'passed'
          ? ['accepted', 'started', 'stopped']
          : ['accepted', 'started', 'stopping', 'stopped'];
    const events = kinds.map((kind, i) => ({
      identity,
      seq: i + 1,
      kind,
      at: new Date().toISOString(),
      ...(/^stopp/.test(kind) ? { status } : {}),
    }));
    const receipt = {
      identity,
      exitCode: status === 'passed' ? 0 : null,
      signal: status === 'oom' ? 'SIGABRT' : null,
      groupGone: true,
      lastSeq: events.length,
      status,
    };
    const record = structuredClone({
      runtime,
      report,
      events,
      log:
        encode({ identity }) +
        (status === 'oom' ? 'FATAL ERROR: Allocation failed - JavaScript heap out of memory\n' : 'test\n'),
      receipt,
      saveRuntime: status === 'passed',
      saveReport: status === 'passed',
    });
    alter(record);
    const files = { 'events.jsonl': record.events.map(encode).join(''), 'task.log': record.log };
    if (record.saveRuntime) files['runtime.json'] = encode(record.runtime);
    if (record.saveReport) files['vitest.json'] = encode(record.report);
    record.receipt.files = Object.entries(files).map(([path, data]) => {
      writeFileSync(join(dir, path), data);
      return indexFile(dir, path);
    });
    writeFileSync(join(dir, 'attempt.json'), encode(record.receipt));
    return { dir, identity, status };
  }
  return { top, plan, task, attempt, environment };
}

function registerPlan(ledger, plan, attempts = []) {
  const batch = newBatch(plan.repository, null, [plan.suite], plan.profile);
  batch.batchId = plan.batchId;
  const run = {
    runId: plan.runId,
    planDigest: digest(plan),
    suite: plan.suite,
    status: 'pending',
    verified: 0,
    total: plan.tasks.length,
    attempts,
  };
  batch.runs.push(run);
  ledger.create(batch);
  ledger.addPlan(plan, []);
  exportPlan(ledger, plan);
  return { batch, run, plans: new Map([[plan.runId, plan]]) };
}

function stageDispatch(stateDir, plan, original) {
  const { identity } = original;
  const dir = attemptDirectory(stateDir, identity);
  mkdirSync(dirname(dir), { recursive: true });
  renameSync(original.dir, dir);
  dispatch({ stateDir, plan, identity, dir, action: 'start' }).close();
  return { identity, dir };
}

for (const scenario of ['passed', 'neverStarted', 'cancelled', 'replaced']) {
  test('online lookup retains the exact authorized receipt when ' + scenario, async (t) => {
    const { top, plan, task, attempt } = fixture(t);
    const ledger = new Ledger(top, true);
    try {
      const { batch, run, plans } = registerPlan(ledger, plan);
      const released = [];
      const host = {
        alias: 'remote',
        hostId: 'worker',
        hostEpoch: 1,
        node: 'v24.22.3',
        ready: true,
        admitted: true,
        slots: 1,
        completed: 0,
        completions: [],
        active: [],
        history: { times: {} },
        release: () => released.push(ledger.batch(batch.batchId).runs[0].status),
      };
      const status = scenario === 'neverStarted' ? 'neverStarted' : 'passed';
      const c = new Controller(ledger, batch, plans, {
        executeTask: () => ({ status: 'unresolved', lookup: 'lost' }),
        reconcileTask({ identity, dir }) {
          const source = attempt(status, undefined, identity);
          mkdirSync(dirname(dir), { recursive: true });
          renameSync(source.dir, dir);
          if (scenario === 'cancelled') c.change({ command: 'cancel', runId: run.runId });
          if (scenario === 'replaced') c.hosts.set(host.alias, { ...host });
          return JSON.parse(readFileSync(join(dir, 'attempt.json'), 'utf8'));
        },
      });
      c.hosts = new Map([[host.alias, host]]);
      await c.start(host, plan, task);
      assert.ifError(c.fatal);
      assert.equal(run.attempts.length, 1);
      assert.equal(run.attempts[0].status, status);
      await c.reconcile(host);
      assert.equal(run.status, scenario === 'cancelled' || status === 'neverStarted' ? 'pending' : 'passed');
      assert.equal(c.occupied(host), 0);
      assert.equal(host.admitted, true);
      assert.deepEqual(batch.issues, []);
      assert.deepEqual(host.completions, []);
      assert.deepEqual(released, scenario === 'passed' ? ['passed'] : []);
    } finally {
      ledger.close();
    }
  });
}

for (const status of ['passed', 'failed']) {
  test('a superseded plan still reconciles a late ' + status + ' receipt without archiving', async (t) => {
    const { top, plan, attempt } = fixture(t);
    const ledger = new Ledger(top, true);
    const owner = claimHost(top, plan.batchId);
    try {
      owner.refresh(Date.now() + 60000, true);
      const original = attempt(
        status,
        ({ events }) => {
          if (status === 'failed') Object.assign(events[2], { kind: 'failed', message: 'late mismatch' });
        },
        owner
      );
      const { identity } = stageDispatch(top, plan, original);
      const prior = { identity, status: 'unresolved', timing: { expectedMs: 10 }, startedAt: Date.now() };
      const { batch, run, plans } = registerPlan(ledger, plan, [prior]);
      recoverDispatches(batch);
      run.superseded = true;
      ledger.save(batch);
      const c = new Controller(ledger, ledger.batch(batch.batchId), plans);
      await c.reconcile({ ...owner, stateDir: top, root, alias: 'local', active: [] });
      assert.ifError(c.fatal);
      const saved = ledger.batch(batch.batchId);
      const [retired] = saved.runs;
      assert.equal(retired.attempts.length, 1);
      assert.deepEqual(retired.attempts[0].identity, identity);
      assert.equal(retired.attempts[0].status, status);
      assert.equal(retired.attempts[0].groupGone, true);
      assert.equal(retired.superseded, true);
      assert.equal(retired.status, status === 'passed' ? 'pending' : 'failed');
      assert.equal(retired.evidenceDigest, undefined);
      assert.equal(existsSync(join(runDirectory(top, plan.runId), 'evidence.json')), false);
      assert.equal(saved.stopped, status === 'failed');
      assert.deepEqual(
        saved.issues.map((i) => [i.kind, i.message]),
        status === 'failed' ? [['failed', 'late mismatch']] : []
      );
    } finally {
      owner.close();
      ledger.close();
    }
  });
}

for (const [scenario, status] of [
  ['durable commit', 'passed'],
  ['extra journal row', 'passed'],
  ['extra journal row', 'interrupted'],
  ['wrong dispatch epoch', 'interrupted'],
  ['unknown outcome', 'interrupted'],
  ['corrupt hash', 'interrupted'],
  ['bare failure', 'interrupted'],
  ['foreign failure', 'interrupted'],
  ['damaged sibling', 'interrupted'],
  ['no final newline', 'interrupted'],
]) {
  test('reconciliation of ' + status + ' with ' + scenario, async (t) => {
    const { top, plan, task, attempt } = fixture(t);
    const ledger = new Ledger(top, true);
    let owner = claimHost(top, plan.batchId);
    try {
      owner.refresh(Date.now() + 60000, true);
      const { identity, dir } = stageDispatch(top, plan, attempt(status, undefined, owner));
      owner.close();
      owner = claimHost(top, plan.batchId);
      const ready = () => owner.refresh(Date.now() + 60000, true);
      assert.equal(ready(), false);
      const seal = join(dir, 'attempt.json');
      const receipt = JSON.parse(readFileSync(seal, 'utf8'));
      if (scenario === 'unknown outcome') receipt.status = 'unknown';
      if (scenario === 'corrupt hash') receipt.files[0].sha256 = '0'.repeat(64);
      if (scenario === 'bare failure') receipt.status = 'failed';
      writeFileSync(seal, encode(receipt));
      if (scenario === 'foreign failure')
        writeFileSync(
          join(dir, 'failure.json'),
          encode({ identity: { ...identity, hostEpoch: owner.hostEpoch }, message: 'foreign' })
        );
      if (scenario === 'damaged sibling') {
        writeFileSync(join(dir, 'failure.json'), '{');
        writeFileSync(join(dir, 'reporter-failure.json'), encode({ identity, message: 'confirmed' }));
      }
      if (scenario === 'no final newline') {
        rmSync(seal);
        writeFileSync(
          join(dir, 'events.jsonl'),
          JSON.stringify({ identity, kind: 'failed', seq: 1, message: 'confirmed' })
        );
      }
      if (scenario === 'extra journal row') ledger.record({ identity, seq: receipt.lastSeq + 2, kind: 'started' });
      const prior = {
        identity: scenario === 'wrong dispatch epoch' ? { ...identity, hostEpoch: owner.hostEpoch } : identity,
        status: 'unresolved',
        timing: { expectedMs: 10 },
        startedAt: Date.now(),
      };
      const { batch, plans } = registerPlan(ledger, plan, [prior]);
      const current = () => ledger.batch(batch.batchId);
      let aborted = false;
      let released = 0;
      const host = {
        ...owner,
        root,
        stateDir: top,
        alias: 'local',
        active: [],
        release: () => {
          const reader = new Ledger(top);
          try {
            assert.equal(reader.batch(batch.batchId).runs[0].status, 'passed');
            assert.equal(verifyAttempt(plan, task, identity, dir).receipt.status, 'passed');
            released++;
          } finally {
            reader.close();
          }
        },
      };
      const c = new Controller(ledger, batch, plans);
      c.inflight.set('other', {
        stop: {
          abort: () => {
            aborted = true;
          },
        },
      });
      if (scenario === 'durable commit') {
        ledger.db.exec(
          "CREATE TRIGGER disk_full BEFORE UPDATE ON batches WHEN json_extract(NEW.state, '$.runs[0].status')='passed' BEGIN SELECT RAISE(ABORT,'disk full'); END;"
        );
        await c.reconcile(host);
        assert.match(c.fatal.message, /disk full/);
        assert.equal(released, 0);
        const saved = current();
        assert.equal(saved.runs[0].attempts[0].status, 'unresolved');
        ledger.db.exec('DROP TRIGGER disk_full');
        recoverDispatches(saved, top);
        const restart = new Controller(ledger, saved, plans);
        await restart.reconcile(host);
        await restart.reconcile(host);
        assert.ifError(restart.fatal);
        assert.equal(released, 1);
        assert.equal(ready(), true);
        return;
      }
      await c.reconcile(host);
      assert.ifError(c.fatal);
      const saved = current();
      const failed = ['damaged sibling', 'no final newline'].includes(scenario);
      assert.equal(saved.stopped, true);
      assert.equal(aborted, true);
      assert.equal(released, 0);
      assert.equal(saved.runs[0].verified, 0);
      assert.equal(saved.runs[0].attempts[0].groupGone, false);
      assert.ok(saved.issues.some((item) => item.kind === 'unresolved'));
      assert.equal(
        saved.issues.some((item) => item.kind === 'failed'),
        failed
      );
      if (failed) assert.equal(saved.issues.find((item) => item.kind === 'failed').message, 'confirmed');
      if (scenario !== 'no final newline') assert.ok(saved.issues.some((item) => item.kind === 'invalid'));
      assert.equal(ready(), scenario === 'extra journal row');
    } finally {
      owner.close();
      ledger.close();
    }
  });
}

for (const kind of ['coverage', 'report'])
  test('a confirmed ' + kind + ' failure in an interrupted receipt stops other suites on reconciliation', async (t) => {
    const { top, plan, attempt } = fixture(t, 'engine');
    const ledger = new Ledger(top, true);
    const owner = claimHost(top, plan.batchId);
    try {
      owner.refresh(Date.now() + 60000, true);
      const original = attempt(
        'interrupted',
        (record) => {
          if (kind === 'coverage') {
            record.saveRuntime = true;
            record.runtime.coverage[0].group = 'benign';
            record.runtime.coverage[0].failed = true;
          } else {
            record.saveReport = true;
            record.report.reason = 'failed';
            Object.assign(record.report.files[0].tests[0], {
              state: 'failed',
              attempts: ['failed'],
              errors: [{ message: 'wrong output' }],
            });
          }
        },
        owner
      );
      const { identity } = original;
      const dir = attemptDirectory(top, identity);
      mkdirSync(dirname(dir), { recursive: true });
      renameSync(original.dir, dir);
      const ticket = dispatch({ stateDir: top, plan, identity, dir, action: 'start' });
      ticket.finish();
      ticket.close();
      const batch = newBatch(plan.repository, null, ['engine', 'react'], plan.profile);
      batch.batchId = plan.batchId;
      batch.runs.push({
        runId: plan.runId,
        suite: plan.suite,
        status: 'pending',
        attempts: [{ identity, status: 'unresolved', timing: { expectedMs: 3000 }, startedAt: Date.now() }],
      });
      ledger.create(batch);
      const controller = new Controller(ledger, batch, new Map([[plan.runId, plan]]));
      let aborted = false;
      controller.inflight.set('react', {
        stop: {
          abort() {
            aborted = true;
          },
        },
      });
      await controller.reconcile({ ...owner, stateDir: top, root, alias: 'local', active: [] });
      assert.ifError(controller.fatal);
      const saved = ledger.batch(batch.batchId);
      assert.deepEqual(
        saved.issues.map((i) => i.kind),
        ['failed']
      );
      assert.equal(
        saved.issues[0].message,
        kind === 'coverage' ? 'Failure in interrupted coverage' : 'Failure in interrupted report: wrong output'
      );
      assert.equal(saved.stopped, true);
      assert.equal(aborted, true);
      assert.equal(saved.runs[0].attempts[0].groupGone, true);
    } finally {
      owner.close();
      ledger.close();
    }
  });

test('an internal deadline or a mismatched test name cannot establish an assertion failure', (t) => {
  const { plan, task, attempt } = fixture(t);
  for (const timeout of [true, false]) {
    const a = attempt('interrupted', (r) => {
      r.saveReport = true;
      const test = r.report.files[0].tests[0];
      test.state = 'failed';
      test.errors = [{ message: timeout ? 'Test timed out in 5000ms' : 'assertion failed' }];
      if (!timeout) test.names = ['unrelated'];
    });
    assert.throws(
      () => verifyReceipt(plan, task, a.identity, a.dir, a.status),
      (error) => !confirmedFailure(error) && /Failure in interrupted report/.test(error.message)
    );
  }
});

test('the plan digest is key-order independent and includes the complete nested task list', () => {
  assert.equal(digest({ a: 1, b: [{ x: 1, y: 2 }] }), digest({ b: [{ y: 2, x: 1 }], a: 1 }));
  assert.notEqual(digest({ tasks: [1, 2] }), digest({ tasks: [2, 1] }));
  assert.throws(() => digest({ counter: Infinity }), /Non-finite/);
});

test('the reporter, worker preflight, sealed attempt and plan agree on a complete result', (t) => {
  const { plan, task, attempt } = fixture(t);
  const a = attempt();
  const original = verifyResults(plan, task, a.identity, a.dir);
  assert.deepEqual(verifyAttempt(plan, task, a.identity, a.dir).runtime, original.runtime);
  assert.deepEqual(verifyPlan(plan, [a]), [original]);
  assert.throws(() => verifyPlan(plan, []), /Missing successful/);
  assert.throws(() => verifyPlan(plan, [a, a]), /Duplicate/);
  assert.throws(() => verifyPlan(plan, [a, attempt()]), /Reissued/);
  assert.throws(() => verifyPlan({ ...plan, schemaVersion: 2 }, [a]), /Invalid plan/);
  for (const change of ['nodeReference', 'nodeRange', 'domNodeRange', 'contractDigest', 'inventoryDigest', 'pnpm']) {
    const requirements = { ...plan.requirements, [change]: 'unexpected' };
    assert.throws(() => verifyPlan({ ...plan, requirements }, [a]), /requirements/);
  }
  const requirements = { ...plan.requirements, contractDigest: 'e'.repeat(64) };
  assert.throws(() => verifyPlan({ ...plan, parameters: {}, requirements }, [a]), { name: 'StaleRequirements' });
});

test('record the exact CI reference and the package manager pin separately from the permitted Node ranges', (t) => {
  const req = requirements(root, 'a'.repeat(64));
  assert.equal(req.nodeReference, readFileSync(join(root, '.nvmrc'), 'utf8').trim());
  assert.equal(req.nodeRange, '^22.18.0 || ^24.11.0 || >=26.0.0');
  assert.equal(req.domNodeRange, '^22.22.2 || ^24.15.0 || >=26.0.0');
  assert.equal('nodeMajor' in req || 'nodeMin' in req, false);
  const manager = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).packageManager;
  assert.equal('pnpm@' + req.pnpm, manager.split('+')[0]);
  const copy = mkdtempSync(join(tmpdir(), 'soak-reference-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  for (const entry of ['scripts', 'packages', 'package.json']) symlinkSync(join(root, entry), join(copy, entry));
  for (const version of ['22.18.0', 'v24.15.0', '26.0.0']) {
    writeFileSync(join(copy, '.nvmrc'), version + '\n');
    assert.deepEqual(requirements(copy, req.buildDigest), { ...req, nodeReference: version });
  }
  writeFileSync(join(copy, '.nvmrc'), '24.10.99\n');
  assert.throws(() => requirements(copy, req.buildDigest), /toolchain/);
});

const unsupported = [
  'v20.19.6',
  '22.17.99',
  'v23.11.0',
  '24.10.99',
  'v25.12.1',
  '26.0.0-rc.1',
  'v24.22.3-pre',
  '24.11',
  'bad',
  null,
  26,
];

for (const suite of ['react', 'vue'])
  test(suite + ' requires a DOM-compatible worker independently of the CI reference', (t) => {
    const { plan, task, attempt } = fixture(t, suite);
    const worker = (version, pnpm = plan.requirements.pnpm) =>
      attempt('passed', (r) => {
        r.runtime.node = version;
        r.runtime.pnpm = pnpm;
      });
    for (const version of ['v22.22.2', '22.23.0', 'v24.15.0', '24.22.3', 'v26.0.0', '27.1.0']) {
      const a = worker(version);
      assert.equal(verifyAttempt(plan, task, a.identity, a.dir).runtime.node, version);
    }
    for (const version of [...unsupported, 'v22.18.0', '22.22.1', 'v24.11.0', '24.14.99']) {
      assert.throws(() => verifyPlan(plan, [worker(version)]), /Unexpected Node/, String(version));
    }
    assert.throws(() => verifyPlan(plan, [worker('v26.0.0', '0.0.0')]), /pnpm/);
    const interrupted = attempt('timeout', (r) => {
      r.saveRuntime = true;
      r.runtime.node = 'v23.11.0';
    });
    assert.throws(() => verifyPlan(plan, [interrupted, worker('v22.22.2')]), /Unexpected Node/);
  });

for (const suite of ['engine', 'core'])
  test(suite + ' accepts the full project Node range on a sealed worker runtime', (t) => {
    const { plan, task, attempt } = fixture(t, suite);
    // No DOM package is loaded. A partial receipt checks toolchain identity
    // before the worker has finished the first property.
    const verify = (version) => {
      const a = attempt('interrupted', (r) => {
        r.saveRuntime = true;
        r.runtime.coverage = [];
        r.runtime.node = version;
      });
      return verifyReceipt(plan, task, a.identity, a.dir, a.status);
    };
    for (const version of ['v22.18.0', '22.22.1', 'v24.11.0', '24.14.99', '26.0.0', 'v27.0.0']) verify(version);
    for (const version of unsupported) assert.throws(() => verify(version), /Unexpected Node/, String(version));
  });

test('diagnostic-only budget changes age out old reports without invalidating a release plan', (t) => {
  const { plan } = fixture(t);
  const batch = { batchId: plan.batchId, repository: { ...plan.repository, dirty: false }, base: null };
  for (const profile of ['smoke', 'probe']) {
    const old = makePlan(batch, 'react', profile, plan.requirements);
    old.parameters.fuzz8++;
    assert.throws(() => verifyRequirements(old), { name: 'StaleRequirements' });
  }
  const release = makePlan(batch, 'react', 'release', plan.requirements);
  verifyRequirements(release);
  release.parameters.fuzz8 = 1;
  assert.throws(() => verifyRequirements(release), /invalid release parameter/);
});

test('rehashing another attempt’s originals cannot change their dispatch identity', (t) => {
  const { plan, attempt } = fixture(t);
  const other = attempt().identity;
  for (const change of [
    (r) => {
      r.report.identity = other;
    },
    (r) => {
      r.runtime.identity = { ...other, hostEpoch: 2 };
    },
    (r) => {
      r.log = encode({ identity: other });
    },
    (r) => {
      r.events[1].identity = other;
    },
    (r) => {
      r.receipt.identity = other;
    },
    (r) => {
      r.events[1].seq = 3;
    },
    (r) => {
      r.events[1].kind = 'failed';
    },
    (r) => {
      r.receipt.lastSeq++;
    },
    (r) => {
      r.receipt.groupGone = false;
    },
    (r) => {
      r.receipt.exitCode = 1;
    },
    (r) => {
      r.receipt.signal = 'SIGTERM';
    },
  ])
    assert.throws(() => verifyPlan(plan, [attempt('passed', change)]), String(change));
});

test('each report must demonstrate the expected build, actual configuration, tests and coverage', (t) => {
  const { plan, attempt } = fixture(t);
  for (const change of [
    (r) => {
      r.runtime.buildDigest = 'b'.repeat(64);
    },
    (r) => {
      r.runtime.node = 'v24.10.1';
    },
    (r) => {
      r.runtime.pnpm = '11.0.0';
    },
    (r) => {
      r.runtime.file += '.other';
    },
    (r) => {
      r.runtime.environment.FUZZ_SEED = '0';
    },
    (r) => {
      r.report.environment = { ...r.report.environment, SOAK_SEGMENTS: '4' };
    },
    (r) => {
      r.report.files[0].loaded.push('/other/packages/react/src/test.ts');
    },
    (r) => {
      r.report.files[0].loaded.push(join(root, 'packages/vue/src/test.ts'));
    },
    (r) => {
      r.report.files[0].loaded.push(join(root, 'packages/core/src/index.ts'));
    },
    (r) => {
      r.report.files[0].loaded[3] = join(root, 'packages/remark-mark-highlight/dist/index.cjs');
    },
    (r) => {
      r.report.files[0].loaded.pop();
    },
    (r) => {
      r.report.files[0].suites[0].state = 'failed';
    },
    (r) => {
      r.report.files[0].tests[0].attempts.unshift('failed');
    },
    (r) => {
      r.report.files[0].tests[0].state = 'skipped';
    },
    (r) => {
      r.report.files[0].tests[0].names.push('unknown');
    },
    (r) => {
      r.report.files[0].tests.pop();
    },
    (r) => {
      r.report.errors.push({ message: 'unhandled rejection' });
    },
    (r) => {
      r.runtime.coverage[0].numRuns--;
    },
    (r) => {
      r.runtime.coverage[0].seed++;
    },
    (r) => {
      r.saveRuntime = false;
    },
    (r) => {
      r.saveReport = false;
    },
  ])
    assert.throws(() => verifyPlan(plan, [attempt('passed', change)]), String(change));
  const missed = attempt('passed', (r) => {
    r.runtime.coverage[0].metrics.kept = 0;
  });
  assert.throws(() => verifyPlan(plan, [missed]), { name: 'CoverageFailure' });
});

test('only sealed ordinary files without any sticky failure are valid evidence', (t) => {
  const { plan, attempt } = fixture(t);
  const a = attempt();
  const alias = a.dir + '-alias';
  symlinkSync(a.dir, alias, 'dir');
  assert.throws(() => verifyPlan(plan, [{ ...a, dir: alias }]), /directory/);
  const check = (file, change, error) => {
    const a = attempt();
    const path = join(a.dir, file);
    change(path);
    assert.throws(() => verifyPlan(plan, [a]), error);
  };
  check('task.log', (p) => writeFileSync(p, readFileSync(p, 'utf8').replace('test\n', 'lost\n')), /hash mismatch/);
  check(
    'task.log',
    (p) => {
      rmSync(p);
      symlinkSync('runtime.json', p);
    },
    /regular/
  );
  for (const name of ['failure.json', 'reporter-failure.json', 'counterexample.json'])
    check(name, (p) => writeFileSync(p, '{}'), /Known failure/);
  for (const alter of [
    (files) => files.push(files[0]),
    (files) => {
      files[0].path = '../task.log';
    },
    (files) => files.pop(),
  ])
    check(
      'attempt.json',
      (p) => {
        const receipt = JSON.parse(readFileSync(p, 'utf8'));
        alter(receipt.files);
        writeFileSync(p, encode(receipt));
      },
      /duplicate attempt file|Unbound/
    );
});

test('a confirmed interruption may be retried, with a single shared OOM and timeout retry', (t) => {
  const { plan, task, attempt } = fixture(t);
  for (const status of ['interrupted', 'neverStarted', 'timeout', 'oom']) {
    const a = attempt(status);
    assert.equal(verifyReceipt(plan, task, a.identity, a.dir, status).status, status);
    verifyPlan(plan, [a, attempt()]);
  }
  for (const pair of [
    ['oom', 'timeout'],
    ['timeout', 'oom'],
    ['timeout', 'timeout'],
    ['oom', 'oom'],
  ])
    assert.throws(() => verifyPlan(plan, [...pair.map((x) => attempt(x)), attempt()]), /retry exhausted/);
  for (const status of ['failed', 'unresolved', 'invalid'])
    assert.throws(() => verifyPlan(plan, [attempt(status), attempt()]), /Ineligible/);
  const invalid = [
    attempt('interrupted', (r) => {
      delete r.receipt.signal;
    }),
    attempt('timeout', (r) => {
      r.receipt.signal = 'SIGKILL';
      r.receipt.exitCode = 0;
    }),
    attempt('interrupted', (r) => {
      r.saveRuntime = true;
      r.runtime.coverage[0].metrics.kept = 0;
    }),
    attempt('interrupted', (r) => {
      r.events[2].status = 'timeout';
    }),
    attempt('interrupted', (r) => {
      r.saveRuntime = true;
      r.runtime.coverage[0].failed = true;
    }),
    attempt('interrupted', (r) => {
      r.saveReport = true;
      r.report.files[0].tests[0].state = 'failed';
    }),
    attempt('interrupted', (r) => {
      r.saveReport = true;
      r.report.identity = { ...r.report.identity, hostEpoch: 2 };
    }),
    attempt('oom', (r) => {
      r.log = r.log.split('\n')[0] + '\n';
    }),
    attempt('neverStarted', (r) => {
      r.saveRuntime = true;
    }),
  ];
  for (const bad of invalid) assert.throws(() => verifyPlan(plan, [bad, attempt()]));
  // An interrupted attempt may have no finalized group. Once its complete
  // counters are available, a later success cannot erase a measured failure.
  const partial = attempt('interrupted', (r) => {
    r.saveRuntime = true;
    r.runtime.coverage = [];
  });
  verifyPlan(plan, [partial, attempt()]);
  const floor = attempt('timeout', (r) => {
    r.saveRuntime = true;
    r.runtime.coverage[0].metrics.kept = 0;
  });
  assert.throws(() => verifyPlan(plan, [floor, attempt()]), { name: 'CoverageFailure' });
});

test('shrinking and later groups cannot replace the first failure or its own counterexample', (t) => {
  const { identity, dir } = fixture(t).attempt();
  const fail = failureRecorder(dir, identity);
  const original = { group: 'soup', seed: 10, kind: 'assertion', sample: ['first input'] };
  const shrunk = { ...original, kind: 'counterexample', sample: ['first'] };
  fail(original);
  const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
  assert.deepEqual(read('failure.json'), { ...original, identity });
  fail({ ...shrunk, seed: 11 });
  fail({ ...shrunk, group: 'seam' });
  assert.ok(!existsSync(join(dir, 'counterexample.json')));
  fail(shrunk);
  fail({ ...original, group: 'seam' });
  fail({ ...shrunk, sample: ['another'] });
  assert.deepEqual(read('failure.json'), { ...original, identity });
  assert.deepEqual(read('counterexample.json'), { ...shrunk, identity });
});

test('reporter emits the first assertion immediately and rejects undeclared inherited configuration', (t) => {
  const { attempt, environment } = fixture(t);
  const { identity, dir } = attempt();
  const original = process.env;
  process.env = taskEnv(environment, { identity, environment, dir });
  try {
    const reporter = new SoakReporter();
    const fail = (message) =>
      reporter.onTestCaseResult({
        name: 'example',
        parent: { type: 'module' },
        result: () => ({ state: 'failed', errors: [{ message }] }),
        attempts: () => [],
      });
    const path = join(dir, 'reporter-failure.json');
    fail('Test timed out in 400ms');
    assert.equal(existsSync(path), false);
    fail('first assertion');
    fail('later assertion');
    const problem = JSON.parse(readFileSync(path, 'utf8'));
    assert.deepEqual(problem.identity, identity);
    assert.equal(problem.message, 'first assertion');
    process.env.FUZZ_EXTRA = 'true';
    assert.throws(() => readEnvironment(environment), /undeclared/);
    delete process.env.FUZZ_EXTRA;
    process.env.FUZZ_SEED = '1';
    assert.throws(() => readEnvironment(environment), /environment mismatch/);
  } finally {
    process.env = original;
  }
});
