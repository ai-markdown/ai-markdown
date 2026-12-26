import { digest } from './evidence.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { newBatch, issueFor, recoverDispatches } from './controller.mjs';
import { git, repository } from './prepare.mjs';
import { snapshot, recordReplay } from './replay.mjs';
import { review, histories } from './review.mjs';
import { Ledger, atomic, locations } from './ledger.mjs';
import { indexFile } from './worker-attempt.mjs';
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
  const base = save();
  git(root, 'tag', 'v1.0.0');
  writeFileSync(join(root, 'README.md'), 'second');
  const head = save();
  return { head, base, folder, root, ledger, save };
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
  assert.equal(histories(ledger).repairs[0].replay.verified, true);
  atomic(join(dir, 'assertion.json'), { passed: false });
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
