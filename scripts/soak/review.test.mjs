import { digest } from './evidence.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { newBatch, issueFor, recoverDispatches } from './controller.mjs';
import { git, repository } from './prepare.mjs';
import { snapshot, recordReplay, replayOutcome } from './replay.mjs';
import { review, histories, failure, repair, approvedSuites, replayEvidence } from './review.mjs';
import { Ledger, atomic, locations, attemptDirectory } from './ledger.mjs';
import { SUITES, TASK_FILES } from './soak-contract.mjs';
import { indexFile } from './worker-attempt.mjs';
import { commitPlans } from './planning.mjs';
import { releaseDirectories } from '../release-packages.mjs';
import { display } from './display.mjs';

function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(), 'soak-review-'));
  const root = join(folder, 'repo');
  const ledger = new Ledger(join(folder, 'state'), true);
  t.after(() => {
    ledger.close();
    rmSync(folder, { recursive: true, force: true });
  });
  mkdirSync(root);
  git(root, 'init', '-q');
  const save = () => {
    git(root, 'add', '-A');
    git(
      root,
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.org',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '--quiet',
      '-m',
      'local'
    );
    return repository(root).commit;
  };
  writeFileSync(join(root, 'README.md'), 'first');
  atomic(join(root, 'package.json'), { version: '1.0.0' });
  const base = save();
  git(root, 'tag', 'v1.0.0');
  atomic(join(root, 'scripts/soak/train-base.json'), { tag: 'v1.0.0', commit: base });
  writeFileSync(join(root, 'README.md'), 'second');
  const head = save();
  return { head, base, folder, root, ledger, save };
}

function countReplayReads(t, ledger) {
  const history = t.mock.method(ledger, 'history');
  return () => history.mock.calls.filter((call) => call.arguments[0] === 'replays').length;
}

test('worktree replay sees staged, unstaged and untracked files, without changing source or index', (t) => {
  const { folder, root, head } = fixture(t);
  writeFileSync(join(root, 'README.md'), 'staged');
  git(root, 'add', 'README.md');
  writeFileSync(join(root, 'README.md'), 'unstaged');
  writeFileSync(join(root, '新增.txt'), 'sample');
  const copy = snapshot(root, folder);
  assert.equal(readFileSync(join(copy, 'README.md'), 'utf8'), 'unstaged');
  assert.equal(readFileSync(join(copy, '新增.txt'), 'utf8'), 'sample');
  assert.equal(git(root, 'show', ':README.md'), 'staged');
  assert.equal(git(root, 'rev-parse', 'HEAD'), head);
  assert.equal(repository(copy).dirty, false);
});

test('linked worktrees see the same project and controller', (t) => {
  const { folder, root } = fixture(t);
  const linked = join(folder, 'linked');
  git(root, 'worktree', 'add', '-q', '--detach', linked, 'HEAD');
  assert.deepEqual(locations(root), locations(linked));
});

test('a docs-only train still checks unresolved historical issues without inventing work', (t) => {
  const { root, head, base, ledger } = fixture(t);
  const opts = { tag: 'v1.0.1' };
  const first = review(root, ledger, opts);
  assert.equal(first.eligible, true);
  assert.equal(first.total, 0);
  assert.equal(first.impact.base, base);
  const batch = newBatch(repository(root), base, ['engine']);
  const run = { runId: 'run', suite: 'engine', status: 'pending', attempts: [] };
  batch.runs.push(run);
  const a = { identity: { attemptId: 'attempt', taskId: 'latex-0-0' }, status: 'unresolved' };
  run.attempts.push(a);
  const issue = issueFor(batch, run, a, 'unresolved', 'missing');
  ledger.create(batch);
  const second = review(root, ledger, opts);
  assert.equal(second.candidate.commit, head);
  assert.equal(second.eligible, false);
  assert.equal(second.blocked[0].failureId, issue.failureId);
  assert.equal(second.total, 0);
});

test('a verified prior repair does not exempt a later edit, missing check or late failure', (t) => {
  const { root, base, ledger, save } = fixture(t);
  const initial = newBatch(repository(root), base, ['react']);
  ledger.create(initial);
  const [plan] = commitPlans(ledger, initial.batchId, fileURLToPath(new URL('../..', import.meta.url)), 'a'.repeat(64));
  const batch = ledger.batch(initial.batchId);
  const [run] = batch.runs;
  const identity = {
    runId: plan.runId,
    planDigest: run.planDigest,
    taskId: plan.tasks[0].taskId,
    attemptId: 'attempt-a',
    hostId: 'local',
    hostEpoch: 1,
  };
  const dir = attemptDirectory(ledger.stateDir, identity);
  const events = ['accepted', 'started', 'failed', 'stopped'].map((kind, i) => ({
    identity,
    kind,
    seq: i + 1,
    ...(kind === 'failed' ? { message: 'assertion' } : {}),
    ...(kind === 'stopped' ? { status: 'failed' } : {}),
  }));
  events.forEach((event) => ledger.record(event));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'events.jsonl'), events.map((event) => JSON.stringify(event) + '\n').join(''));
  writeFileSync(join(dir, 'task.log'), JSON.stringify({ identity }) + '\n');
  const attempt = { identity, status: 'failed', lastSeq: events.length, groupGone: true, endedAt: Date.now() };
  atomic(join(dir, 'attempt.json'), {
    ...attempt,
    files: ['events.jsonl', 'task.log'].map((file) => indexFile(dir, file)),
  });
  run.attempts.push(attempt);
  const issue = issueFor(batch, run, attempt, 'failed', 'assertion');
  ledger.save(batch);

  const source = join(root, 'packages/react/src/component.ts');
  mkdirSync(join(root, 'packages/react/src'), { recursive: true });
  writeFileSync(source, 'export const value=1;');
  atomic(join(root, 'package.json'), { version: '1.0.1' });
  const commit = save();
  const tag = 'v1.0.1';
  git(root, 'tag', tag);
  repair(root, ledger, {
    failureId: issue.failureId,
    commit,
    suites: ['react'],
    reasons: { react: 'rendering' },
    rootCause: 'rendering mismatch',
    acceptance: 'regression',
  });
  const input = {
    tag,
    targets: releaseDirectories(tag),
    candidate: repository(root),
    eligible: true,
    resolved: [issue.failureId],
    blocked: [],
    missing: [],
    needsSmoke: false,
    snapshot: ledger.snapshot(),
  };
  const check = { ...input, checkId: 'check-a', createdAt: Date.now(), eligible: 'yes', inputDigest: digest(input) };
  ledger.append('checks', check.checkId, check);
  const file = join(ledger.stateDir, 'checks', check.checkId + '.json');
  atomic(join(root, 'scripts/soak/train-base.json'), { tag, commit });
  writeFileSync(source, 'export const value=2;');
  save();
  assert.match(review(root, ledger).blocked[0].reason, /changed again/);
  atomic(file, check);
  const next = review(root, ledger);
  assert.equal(next.impact.base, commit);
  assert.deepEqual(next.resolved, [issue.failureId]);
  assert.deepEqual(next.missing, ['react']);
  assert.equal(next.eligible, false);
  attempt.endedAt = check.createdAt + 1;
  ledger.save(batch);
  assert.match(review(root, ledger).blocked[0].reason, /changed again/);
});

test('a known assertion does not resolve the missing process group receipt', (t) => {
  const { root, base, ledger } = fixture(t);
  const batch = newBatch(repository(root), base, ['engine']);
  const a = { identity: { attemptId: 'attempt', taskId: 'latex-0-0' }, status: 'failed', groupGone: false };
  const run = { runId: 'run', suite: 'engine', attempts: [a] };
  batch.runs.push(run);
  issueFor(batch, run, a, 'failed', 'assertion');
  ledger.create(batch);
  assert.deepEqual(
    histories(ledger).issues.map((i) => i.kind),
    ['failed', 'unresolved']
  );
  a.groupGone = true;
  ledger.save(batch);
  assert.deepEqual(
    histories(ledger).issues.map((i) => i.kind),
    ['failed']
  );
});

test('manual recovery can use the exact workflow campaign required by a stale train pointer', (t) => {
  const { root, ledger, save, base } = fixture(t);
  mkdirSync(join(root, 'packages/react/src'), { recursive: true });
  writeFileSync(join(root, 'packages/react/src/component.ts'), 'export const value=1;');
  atomic(join(root, 'package.json'), { version: '1.0.1' });
  save();
  const tag = 'v1.0.1';
  git(root, 'tag', tag);
  writeFileSync(join(root, 'README.md'), 'next train');
  const workflowSha = save();
  const recovery = () => review(root, ledger, { tag, workflowSha });
  assert.deepEqual(recovery().missing, ['react']);
  const next = review(root, ledger);
  assert.equal(next.impact.base, null);
  assert.deepEqual(next.missing, ['engine', 'core', 'react', 'vue']);
  assert.equal(next.total, 196);
  assert.equal(next.needsSmoke, true);
  const smoke = newBatch(next.candidate, base, next.missing, 'smoke');
  ledger.create(smoke);
  assert.equal(review(root, ledger).resumeSmoke, smoke.batchId);
  ledger.create(newBatch(next.candidate, next.impact.base, next.missing));
  const check = recovery();
  assert.equal(check.workflow.base, base);
  assert.equal(check.evidenceBase, null);
  assert.equal(check.resumeSmoke, undefined);
  assert.deepEqual(check.missing, next.missing);
  assert.equal(check.needsSmoke, true);
  assert.equal(check.eligible, false);
});

for (const missing of ['tag', 'workflow']) {
  test('manual recovery requires exact workflow evidence when the ' + missing + ' has no base', (t) => {
    const { root, ledger, base, save } = fixture(t);
    const pointer = join(root, 'scripts/soak/train-base.json');
    if (missing === 'tag') rmSync(pointer);
    atomic(join(root, 'package.json'), { version: '1.0.1' });
    const tagged = save();
    if (missing === 'workflow') rmSync(pointer);
    else atomic(pointer, { tag: 'v1.0.0', commit: base });
    const workflowSha = save();

    const single = 'rehype-katex-v1.0.0';
    git(root, 'tag', single, tagged);
    const independent = review(root, ledger, { tag: single, workflowSha });
    assert.deepEqual(independent.required, []);
    assert.equal(independent.needsSmoke, true);
    assert.equal(independent.approvalRequired, false);

    const tag = 'v1.0.1';
    git(root, 'tag', tag, tagged);
    const result = review(root, ledger, { tag, workflowSha });
    assert.equal(result.impact.base, missing === 'tag' ? null : base);
    assert.equal(result.workflow.base, missing === 'workflow' ? null : base);
    assert.equal(result.evidenceBase, null);
    assert.deepEqual(result.missing, SUITES);
    assert.equal(result.needsSmoke, true);
    assert.equal(result.approvalRequired, true);

    if (missing === 'workflow') {
      atomic(pointer, { tag, commit: tagged });
      const other = save();
      assert.throws(() => review(root, ledger, { tag, workflowSha: other }), /baselines differ/);
    }
  });
}

test('manual workflow verification compares sources even when the tag and checkout share a base', (t) => {
  const { root, ledger, head, save } = fixture(t);
  git(root, 'tag', 'v1.0.1');
  writeFileSync(join(root, 'README.md'), 'workflow');
  const workflowSha = save();
  const result = review(root, ledger, { tag: 'v1.0.1', workflowSha });
  assert.equal(result.candidate.commit, head);
  assert.equal(result.workflow.head, workflowSha);
  writeFileSync(join(root, 'tsconfig.base.json'), '{}');
  const drift = save();
  assert.throws(() => review(root, ledger, { tag: 'v1.0.1', workflowSha: drift }), /diverge/);
});

test('replacing an accepted replay original invalidates the repair even if the summary is unchanged', (t) => {
  const { ledger } = fixture(t);
  const replayId = 'replay-a';
  const folder = join(ledger.stateDir, 'replays', replayId);
  const dir = join(folder, 'core-0-0');
  atomic(join(dir, 'assertion.json'), { passed: true });
  const replay = {
    failureId: 'failure',
    replayId,
    verified: true,
    records: [{ dir: 'core-0-0', files: [indexFile(dir, 'assertion.json')] }],
  };
  atomic(join(folder, 'replay.json'), replay);
  ledger.append('replays', replayId, replay);
  ledger.append('repairs', 'repair', { replay });
  // A second claim on the same replay must still match the registered record.
  ledger.append('repairs', 'conflict', { replay: { ...replay, commit: 'other' } });
  assert.deepEqual(
    histories(ledger).repairs.map((item) => item.replay.verified),
    [true, false]
  );
  atomic(join(dir, 'assertion.json'), { passed: false });
  assert.equal(histories(ledger).repairs[0].replay.verified, false);
});

const schedule = { cuts: [1], snapshots: ['a', 'ab'] };
for (const location of [
  { stage: 'P1', schedule, frame: 0 },
  { stage: 'P2', schedule, frame: 1 },
  { stage: 'P3', probe: 'prepare' },
  { stage: 'P3', probe: 'plain', tail: 'probe tail text\n' },
  { stage: 'P3', probe: 'engine:plain', tail: 'probe tail text\n' },
]) {
  test(
    'census replay identifies the exact check at ' + location.stage + ' ' + (location.probe ?? location.frame),
    () => {
      const taskId = 'census-0-0';
      const attempt = { identity: { taskId, runId: 'engine-a', attemptId: 'a' } };
      const witness = { group: 'fragment', ordinal: 53, sample: 'ab', config: 'baseline', ...location };
      const source = { identity: attempt.identity, kind: 'assertion', message: 'mismatch', ...witness };
      const named = { identity: attempt.identity, kind: 'test', names: ['fragment', 'all cuts'], message: 'mismatch' };
      const issue = { kind: 'failed', failureId: 'failure', commit: 'original' };
      const original = { issue, originals: { 'failure.json': source, 'reporter-failure.json': named } };
      const evidence = replayEvidence(original, attempt, []);
      const identity = { taskId, runId: 'replay-a', attemptId: 'b' };
      const reported = { ...named, identity };
      const assertion = { identity, group: source.group, witness, passed: false };
      const observed = { ...source, identity };
      const failed = { identity, taskId, assertion, observed, reported, status: 'failed' };
      const reproduce = (change) =>
        replayOutcome({ issue, evidence, isOriginal: true, records: [{ ...failed, ...change }] }).reproduced;
      assert.equal(reproduce({}), true);
      assert.equal(reproduce({ observed: reported }), false);
      assert.equal(reproduce({ observed: { ...observed, message: 'different' } }), false);
      assert.equal(reproduce({ reported: { ...reported, names: ['other test'] } }), false);
      assert.equal(reproduce({ assertion: undefined }), false);
      const row = {
        ...issue,
        attempts: ['a'],
        triggerDigest: evidence.triggerDigest,
        reproduced: true,
        records: [failed],
      };
      const withBaseline = replayEvidence(original, attempt, [row]);
      const fixed = { identity, taskId, status: 'passed', assertion: { ...assertion, passed: true } };
      const verify = (record, input = withBaseline) =>
        replayOutcome({ issue, evidence: input, isOriginal: false, records: [record] }).verified;
      assert.equal(verify(fixed), true);
      assert.equal(verify(fixed, evidence), false);
      assert.equal(verify({ ...fixed, assertion: undefined }), false);
      for (const difference of [
        { ordinal: 54 },
        { sample: 'ac' },
        { group: 'name' },
        { config: 'other' },
        ...(location.stage === 'P3'
          ? [{ probe: 'other' }, { tail: 'different' }]
          : [
              { stage: location.stage === 'P1' ? 'P2' : 'P1' },
              { frame: 1 - location.frame },
              { schedule: { ...schedule, cuts: [2] } },
            ]),
      ]) {
        const other = { ...assertion, witness: { ...witness, ...difference } };
        assert.equal(reproduce({ observed: { ...observed, ...difference }, assertion: other }), false);
        assert.equal(verify({ ...fixed, assertion: { ...other, passed: true } }), false);
      }
      delete source.stage;
      assert.throws(() => replayEvidence(original, attempt, []), /census replay coordinate/);
    }
  );
}

test('structured failures cannot use the same-named reporter fallback', () => {
  const task = { taskId: 'oracle-0-0' };
  const namedTest = { kind: 'test', names: ['oracle'], message: 'floor' };
  const source = { kind: 'coverage', message: 'floor' };
  const outcome = (original, observed) =>
    replayOutcome({
      task,
      evidence: { namedTest, source: original },
      isOriginal: true,
      records: [{ taskId: task.taskId, observed }],
    }).reproduced;
  assert.equal(outcome(undefined, namedTest), true);
  assert.equal(outcome(source, source), true);
  assert.equal(outcome(source, namedTest), false);
  assert.equal(outcome({ kind: 'assertion' }, namedTest), false);
});

test('an archived census repair requires the target and observed witness in both replays', (t) => {
  const { ledger, root, base } = fixture(t);
  const taskId = 'census-0-0';
  const batch = newBatch(repository(root), base, ['engine']);
  const attempt = { identity: { taskId, runId: 'engine-a', attemptId: 'a' }, status: 'failed', groupGone: true };
  const run = { runId: attempt.identity.runId, suite: 'engine', attempts: [attempt] };
  batch.runs.push(run);
  const issue = issueFor(batch, run, attempt, 'failed', 'mismatch');
  ledger.create(batch);
  const witness = { group: 'name', ordinal: 1, config: 'baseline', sample: 'a', stage: 'P3', probe: 'prepare' };
  const source = { identity: attempt.identity, kind: 'assertion', message: 'mismatch', ...witness };
  atomic(join(attemptDirectory(ledger.stateDir, attempt.identity), 'failure.json'), source);
  const { triggerDigest } = replayEvidence({ issue, originals: { 'failure.json': source } }, attempt, []);
  const register = (replayId, passed, actual = witness) => {
    const folder = join(ledger.stateDir, 'replays', replayId);
    const dir = join(folder, taskId);
    const identity = { runId: replayId, taskId, attemptId: 'b' };
    const assertion = { identity, group: witness.group, passed, witness };
    const observed = passed ? undefined : { ...source, identity };
    const status = passed ? 'passed' : 'failed';
    const files = [];
    for (const [name, data] of Object.entries({
      'input.json': source,
      'assertion.json': { ...assertion, witness: actual },
      'failure.json': observed,
    })) {
      if (!data) continue;
      atomic(join(dir, name), data);
      files.push(indexFile(dir, name));
    }
    const replay = {
      failureId: issue.failureId,
      replayId,
      attempts: ['a'],
      triggerDigest,
      verified: passed,
      reproduced: !passed,
      baseline: passed ? 'replay-a' : undefined,
      scope: 'whole task',
      commit: passed ? 'fixed' : issue.commit,
      records: [{ taskId, identity, dir: taskId, assertion, observed, status, files }],
    };
    atomic(join(folder, 'replay.json'), replay);
    ledger.append('replays', replayId, replay);
    if (passed) ledger.append('repairs', 'repair-' + replayId, { replay });
  };
  const reads = countReplayReads(t, ledger);
  const verified = () => histories(ledger).repairs.map((item) => item.replay.verified);
  register('replay-a', false);
  assert.deepEqual(verified(), []);
  assert.equal(reads(), 0);
  register('replay-b', true);
  register('replay-c', true, { ...witness, probe: 'other' });
  assert.deepEqual(verified(), [true, false]);
  assert.equal(reads(), 1);
  register('replay-d', true);
  assert.deepEqual(verified(), [true, false, true]);
  assert.equal(reads(), 2);
});

test('a false positive binds the original assertion, both replays and the unaffected resume scope', (t) => {
  const { root, ledger, save, base } = fixture(t);
  const entry = join(root, TASK_FILES.core);
  mkdirSync(join(root, 'packages/core/src'), { recursive: true });
  writeFileSync(entry, 'export const expected=0;');
  const before = save();
  const batch = newBatch(repository(root), base, ['core', 'engine', 'react', 'vue']);
  const identity = { runId: 'core-a', attemptId: 'a', taskId: 'core-4-0' };
  const attempt = { identity, status: 'failed', groupGone: true };
  const run = { runId: identity.runId, suite: 'core', attempts: [attempt] };
  batch.runs.push(run);
  const issue = issueFor(batch, run, attempt, 'failed', 'assertion');
  ledger.create(batch);
  const file = join(attemptDirectory(ledger.stateDir, identity), 'failure.json');
  const source = { identity, kind: 'assertion', group: 'sessions', index: 3, sample: ['x'] };
  atomic(file, source);
  const original = { issue, originals: { 'failure.json': source } };
  const { triggerDigest } = replayEvidence(original, attempt, []);
  writeFileSync(entry, 'export const expected=1;');
  writeFileSync(join(root, 'packages/core/src/regression.test.ts'), 'export const regression=1;');
  const commit = save();
  const register = (replayId, passed, trigger = triggerDigest, target = commit) => {
    const folder = join(ledger.stateDir, 'replays', replayId);
    const dir = join(folder, identity.taskId);
    const assertion = { group: source.group, index: source.index, passed };
    const status = passed ? 'passed' : 'failed';
    atomic(join(dir, 'assertion.json'), assertion);
    const row = {
      taskId: identity.taskId,
      dir: identity.taskId,
      assertion,
      status,
      files: [indexFile(dir, 'assertion.json')],
    };
    const replay = {
      failureId: issue.failureId,
      replayId,
      triggerDigest: trigger,
      attempts: [identity.attemptId],
      commit: passed ? target : before,
      scope: 'recorded input with leading context',
      status,
      verified: passed,
      reproduced: !passed,
      records: [row],
      ...(passed ? { baseline: 'replay-a' } : {}),
    };
    atomic(join(folder, 'replay.json'), replay);
    ledger.append('replays', replayId, replay);
    return join(dir, 'assertion.json');
  };
  const baseline = register('replay-a', false);
  register('replay-b', true);
  register('replay-c', true, 'other');
  const record = {
    failureId: issue.failureId,
    commit,
    classification: 'test-false-positive',
    replay: 'replay-b',
    // The fixture has no adapter import graph. Retain the conservative scope.
    rootCause: 'inconsistent reference',
    acceptance: 'direct assertion',
    suites: ['core', 'react', 'vue'],
    reasons: { core: 'test', react: 'unknown imports', vue: 'unknown imports' },
  };
  assert.throws(() => repair(root, ledger, { ...record, replay: 'replay-c' }), /conflicting/);
  assert.throws(() => repair(root, ledger, { ...record, replay: { verified: true } }), /matching/);
  assert.equal(ledger.history('repairs').length, 0);
  repair(root, ledger, record);
  assert.deepEqual(approvedSuites(root, ledger, batch), ['engine']);
  atomic(file, { ...source, sample: ['other'] });
  assert.throws(() => approvedSuites(root, ledger, batch), /replay/);
  atomic(file, source);
  assert.deepEqual(approvedSuites(root, ledger, batch), ['engine']);
  writeFileSync(entry, 'export const expected=2;');
  const rechecked = register('replay-d', true, triggerDigest, save());
  assert.throws(() => repair(root, ledger, { ...record, recheck: 'replay-missing' }), /matching/);
  assert.throws(() => repair(root, ledger, { ...record, recheck: 'replay-c' }), /conflicting/);
  const reads = countReplayReads(t, ledger);
  repair(root, ledger, { ...record, recheck: 'replay-d' });
  assert.equal(reads(), 1);
  assert.deepEqual(approvedSuites(root, ledger, batch), ['engine']);
  rmSync(rechecked);
  assert.equal(histories(ledger).repairs.at(-1).recheck.verified, false);
  assert.throws(() => approvedSuites(root, ledger, batch), /replay/);
  rmSync(baseline);
  assert.equal(histories(ledger).repairs[0].replay.verified, false);
});

test('CLI summaries preserve the distinction between scoped plans, unfinished work and evidence', () => {
  const view = display({
    command: 'plan',
    candidate: { commit: 'c' },
    impact: { base: 'b' },
    required: ['engine', 'react'],
    selected: { react: 'react-a' },
    reasons: { react: 'same tree' },
    total: 154,
    blocked: [],
    ignoredProofs: [],
    uncommitted: [' M docs/\nintro.md'],
    budgets: [{ suite: 'engine', tasks: 154, parameters: { oracle: 20000, fuzz4: 40000, fuzz4Short: 40000 } }],
  });
  assert.match(view, /154 new tasks/);
  assert.match(view, /reuse react-a/);
  assert.match(view, /docs\/\\u000aintro/);
  assert.doesNotMatch(view, /pnpm soak run/);
});

test('lost writer dispatches keep their IDs and a failing original replay creates a separate sticky failure', (t) => {
  const { root, base, ledger } = fixture(t);
  const batch = newBatch(repository(root), base, ['engine']);
  const a = { identity: { attemptId: 'attempt', taskId: 'latex-0-0' }, status: 'running' };
  const run = { runId: 'run', suite: 'engine', status: 'pending', attempts: [a] };
  batch.runs.push(run);
  recoverDispatches(batch);
  const [issue] = batch.issues;
  recoverDispatches(batch);
  assert.equal(issue.kind, 'unresolved');
  assert.equal(a.status, 'unresolved');
  assert.deepEqual(batch.issues, [issue]);
  ledger.create(batch);
  const plan = { batchId: batch.batchId, runId: run.runId };
  const records = [{ observed: { message: 'counterexample' } }];
  recordReplay(ledger, plan, issue, a, { replayId: 'replay-a', records }, false);
  assert.equal(ledger.batch(batch.batchId).stopped, false);
  recordReplay(ledger, plan, issue, a, { replayId: 'replay-b', records }, true);
  const saved = ledger.batch(batch.batchId);
  assert.equal(saved.stopped, true);
  assert.equal(saved.phase, 'failed');
  assert.equal(saved.runs[0].status, 'failed');
  assert.equal(saved.issues.length, 2);
  assert.equal(saved.issues[1].replayId, 'replay-b');
  assert.equal(saved.issues[1].attemptId, issue.attemptId);
  assert.equal(saved.issues[1].message, 'counterexample');
  assert.equal(histories(ledger).issues.length, 2);
});

test('retiring a complete successful directory removes its release credit and preserves unrelated failures', (t) => {
  const { root, base, ledger } = fixture(t);
  const batch = newBatch(repository(root), base, ['core', 'react']);
  const plan = { batchId: batch.batchId, runId: 'core-a', suite: 'core' };
  const run = { runId: 'core-a', suite: 'core', status: 'passed', attempts: [], planDigest: digest(plan) };
  const other = { runId: 'react-b', suite: 'react', status: 'pending', attempts: [] };
  batch.runs.push(run, other);
  issueFor(batch, other, { identity: { attemptId: 'b', taskId: 'react-0-0' } }, 'failed', 'failure');
  ledger.create(batch);
  ledger.addPlan(plan, ['session/100']);
  const result = histories(ledger);
  assert.equal(result.plans.length, 0);
  assert.deepEqual(
    result.issues.map((i) => i.kind),
    ['failed']
  );
  assert.equal(result.ignoredProofs[0].runId, 'core-a');
  assert.ok(ledger.db.prepare('SELECT key FROM seeds WHERE key=?').get('session/100'));
});

test('a replacement batch must still cover the full repair of a damaged archive', (t) => {
  const { root, base, ledger, save } = fixture(t);
  const suites = ['react', 'vue'];
  const source = (suite) => join(root, 'packages', suite, 'src/component.ts');
  for (const suite of suites) {
    mkdirSync(join(root, 'packages', suite, 'src'), { recursive: true });
    writeFileSync(source(suite), 'export const value=1;');
  }
  const tested = save();
  const old = newBatch(repository(root), base, suites);
  ledger.create(old);
  const [plan] = commitPlans(ledger, old.batchId, fileURLToPath(new URL('../..', import.meta.url)), 'a'.repeat(64));
  const batch = ledger.batch(old.batchId);
  // A completed React run lost evidence.json. Reverting Vue removes it
  // from the train diff, but it remains in the repair diff.
  Object.assign(batch.runs[0], { status: 'passed', verified: plan.tasks.length });
  ledger.save(batch);
  rmSync(source('vue'));
  const commit = save();
  const failureId = 'archive-' + plan.runId;
  const record = {
    failureId,
    commit,
    rootCause: 'lost evidence',
    acceptance: 'repeat verification',
    suites,
    reasons: { react: 'lost archive', vue: 'reverted input' },
  };
  assert.throws(() => repair(root, ledger, { ...record, suites: ['react'] }), /omits vue/);
  repair(root, ledger, record);
  const planReads = t.mock.method(ledger, 'plan');
  const check = () => {
    const decision = review(root, ledger);
    assert.deepEqual(decision.impact.suites, ['react']);
    assert.deepEqual(decision.missing, suites);
    assert.deepEqual(
      decision.blocked.map((item) => item.failureId),
      [failureId]
    );
  };
  check();
  ledger.create(newBatch(repository(root), base, suites));
  check();
  rmSync(join(ledger.stateDir, 'runs', plan.runId), { recursive: true });
  repair(root, ledger, record);
  check();
  const history = failure(ledger, failureId);
  assert.equal(history.issue.commit, tested);
  assert.equal(history.repairs.length, 2);
  assert.equal(planReads.mock.callCount(), 0);
  ledger.save({ ...batch, runs: batch.runs.slice(1) });
  assert.throws(() => histories(ledger), /Missing original run/);
});

test('a successful plan must still match its batch, tested tree, build and completed count', (t) => {
  const { root, base, ledger } = fixture(t);
  for (const change of [
    (batch) => (batch.repository.tree = 'changed'),
    (batch) => (batch.repository.dirty = true),
    (batch) => (batch.profile = 'release'),
    (batch) => (batch.buildDigest = 'other'),
    (batch) => (batch.runs[0].suite = 'vue'),
    (batch) => (batch.runs[0].verified = 0),
  ]) {
    const batch = newBatch(repository(root), base, ['react'], 'smoke');
    const runId = 'react-' + batch.batchId;
    const plan = {
      batchId: batch.batchId,
      runId,
      profile: batch.profile,
      repository: { ...batch.repository },
      base,
      suite: 'react',
      requirements: { buildDigest: 'original' },
      tasks: [{}, {}],
    };
    batch.buildDigest = 'original';
    batch.runs.push({
      runId,
      suite: 'react',
      verified: 2,
      total: 2,
      status: 'passed',
      planDigest: digest(plan),
      attempts: [],
    });
    change(batch);
    ledger.create(batch);
    ledger.addPlan(plan, []);
    mkdirSync(join(ledger.stateDir, 'runs', runId), { recursive: true });
    const issue = histories(ledger).issues.find((i) => i.runId === runId);
    assert.match(issue.message, /differs from its batch/);
  }
});
