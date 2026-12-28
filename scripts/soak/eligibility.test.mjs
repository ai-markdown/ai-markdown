import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import { assessEligibility, assessProof, currentBatches, repairScope } from './eligibility.mjs';
import { newBatch } from './controller.mjs';
import { requirements } from './evidence.mjs';
import { makePlan } from './planning.mjs';
import { SUITES, TASK_FILES } from './soak-contract.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'soak-approval-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=fixture@example.org', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' }
    ).trim();
  git('init', '-q');
  const write = (name, body) => {
    mkdirSync(join(cwd, name, '..'), { recursive: true });
    writeFileSync(join(cwd, name), body);
  };
  for (const pkg of [...SUITES, 'code-language-detector']) write('packages/' + pkg + '/package.json', '{}');
  const change = (path, body) => {
    write(path, body);
    git('add', '.');
    git('commit', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  };
  const source = (suite) => 'packages/' + suite + '/src/component.ts';
  const base = change('README.md', 'fixture');
  const required = requirements(root, 'a'.repeat(64));
  const declarations = [];
  const release = (commit, suites, previous = base) => {
    const repository = { commit, tree: git('rev-parse', commit + '^{tree}'), dirty: false };
    const batch = newBatch(repository, previous, suites);
    const plans = suites.map((suite) => makePlan(batch, suite, 'release', required));
    batch.runs = plans.map(({ runId, suite }) => ({ runId, suite }));
    declarations.unshift(batch);
    return { batch, plans };
  };
  const plan = (suite, commit) => release(commit, [suite]).plans[0];
  const issue = { kind: 'failed', failureId: 'first', runId: 'original', suite: 'react', commit: base };
  const repair = (commit, suites) => ({
    failureId: issue.failureId,
    commit,
    rootCause: 'shared dependency',
    acceptance: 'regression test',
    reasons: Object.fromEntries(suites.map((s) => [s, 'affected by fix'])),
    suites,
  });
  const assess = (overrides) => {
    const input = { base, candidate: base, required: [], plans: [], issues: [issue], repairs: [], ...overrides };
    const batches = input.batches ?? declarations.filter((b) => input.plans.some((p) => p.batchId === b.batchId));
    return assessEligibility({ ...input, current: currentBatches(batches, input.base, input.candidate, cwd) });
  };
  return { cwd, git, base, issue, plan, release, change, source, repair, assess };
}

for (const [changed, suites] of [
  ['react', ['react']],
  ['core', ['core', 'react', 'vue']],
  ['engine', SUITES],
]) {
  test('a React failure requires all suites affected by a ' + changed + ' repair', (t) => {
    const f = fixture(t);
    const fix = f.change(f.source(changed), 'export const value=1;');
    const repair = f.repair(fix, suites);
    const check = (overrides = {}) => repairScope(f.issue, { ...repair, ...overrides }, f.cwd);
    assert.deepEqual(check().suites, suites);
    assert.throws(() => check({ suites: suites.slice(1) }), /omits/);
    assert.throws(() => check({ replay: { verified: false } }), /replay/);
    if (changed === 'react') assert.throws(() => check({ rootSuites: ['vue'] }), /omits vue/);
    const plans = suites.map((name) => f.plan(name, fix));
    const input = { candidate: fix, repairs: [repair], plans };
    const partial = f.assess({ ...input, plans: plans.slice(1) });
    assert.equal(partial.eligible, false);
    assert.deepEqual(partial.missing, [suites[0]]);
    assert.deepEqual(f.assess(input).resolved, ['first']);
    if (changed === 'react') {
      const comment = f.change(f.source(changed), '// Documentation\nexport const value=1;');
      assert.equal(f.assess({ ...input, candidate: comment }).eligible, true);
    }
    const reverted = f.change(f.source(changed), 'export const value=0;');
    assert.match(f.assess({ ...input, candidate: reverted }).blocked[0].reason, /changed again/);
  });
}

test('new seeds, docs, replay or tooling cannot clear a known failure', (t) => {
  const f = fixture(t);
  const plans = [f.plan('react', f.base)];
  const review = f.assess({ plans });
  assert.equal(review.eligible, false);
  assert.deepEqual(review.missing, []);
  assert.deepEqual(f.assess({ targets: ['code-language-detector'] }).ignored, ['first']);
  assert.equal(f.assess({ targets: ['unknown-package'] }).eligible, false);
  const doc = f.change('README.md', 'updated');
  const tool = f.change('scripts/soak/smoke.mjs', 'export const test=1');
  for (const commit of [doc, tool]) {
    const fix = f.repair(commit, ['react']);
    assert.throws(() => repairScope(f.issue, fix, f.cwd), /implementation/);
  }
  const proposal = f.assess({ candidate: tool, plans, required: ['react'], issues: [] });
  assert.equal(proposal.smokeRequired, true);
  assert.equal(proposal.selected.react, plans[0].runId);
  assert.equal(assessProof({ ...plans[0], profile: 'smoke' }, tool, f.cwd).eligible, false);
  f.change(TASK_FILES.react, 'export const runs=2;');
  const unrelated = f.change(f.source('vue'), 'export const component=1;');
  assert.throws(() => repairScope(f.issue, f.repair(unrelated, SUITES), f.cwd), /implementation/);
});

test('an explicit test correction requires its own paired replay and fresh affected evidence', (t) => {
  const f = fixture(t);
  const entry = TASK_FILES.react;
  const commit = f.change(entry, 'export const expected=1;');
  const issue = { ...f.issue, taskId: 'react-2-0', attemptId: 'original-attempt' };
  const replay = {
    verified: true,
    failureId: issue.failureId,
    baseline: 'replay-a',
    triggerDigest: 'case',
    attempts: [issue.attemptId],
    commit,
    scope: 'recorded input with leading context',
    status: 'passed',
    records: [{ taskId: issue.taskId, status: 'passed', assertion: { passed: true } }],
  };
  const fix = { ...f.repair(commit, ['react']), classification: 'test-false-positive', replay };
  const check = (overrides) => repairScope(issue, { ...fix, ...overrides }, f.cwd);
  assert.deepEqual(check().paths, [entry]);
  assert.throws(() => check({ classification: undefined }), /implementation/);
  assert.throws(() => check({ classification: 'ignore' }), /classification/);
  assert.throws(() => check({ replay: undefined }), /replay/);
  for (const patch of [
    { baseline: undefined },
    { verified: false },
    { attempts: ['other'] },
    { failureId: 'other' },
    { scope: 'whole task' },
    { commit: f.base },
    { records: [] },
    { records: [{ ...replay.records[0], assertion: undefined }] },
    { records: [{ ...replay.records[0], taskId: 'react-1-0' }] },
  ])
    assert.throws(() => check({ replay: { ...replay, ...patch } }), /replay/);
  assert.throws(() => repairScope({ ...issue, kind: 'oom' }, fix, f.cwd), /replay/);
  const assess = (candidate, plans, record = fix) => f.assess({ issues: [issue], candidate, repairs: [record], plans });
  assert.deepEqual(assess(commit, [f.plan('react', f.base)]).missing, ['react']);
  const fresh = f.plan('react', commit);
  assert.equal(assess(commit, [fresh]).eligible, true);
  const comment = f.change(entry, '// note\nexport const expected=1;');
  assert.throws(() => check({ commit: comment, replay: { ...replay, commit: comment } }), /entry/);
  const changed = f.change(entry, 'export const expected=0;');
  assert.match(assess(changed, [f.plan('react', changed)]).blocked[0].reason, /changed again/);
  const recheck = { ...replay, commit: changed };
  const checked = { ...fix, recheck };
  assert.equal(assess(changed, [f.plan('react', changed)], checked).eligible, true);
  assert.deepEqual(assess(changed, [fresh], checked).missing, ['react']);
  assert.throws(() => check({ classification: undefined, recheck }), /recheck/);
  for (const patch of [
    { verified: false },
    { attempts: ['other'] },
    { failureId: 'other' },
    { triggerDigest: 'other' },
    { commit },
    { commit: comment },
  ])
    assert.throws(() => check({ recheck: { ...recheck, ...patch } }), /recheck|replay/i);
  f.change(f.source('react'), 'export const value=2;');
  const mixed = f.change(entry, 'export const expected=2;');
  assert.throws(() => check({ commit: mixed, replay: { ...replay, commit: mixed } }), /unrelated/);
  assert.match(assess(mixed, [], checked).blocked[0].reason, /changed again/);
  assert.equal(
    assess(mixed, [f.plan('react', mixed)], { ...fix, recheck: { ...replay, commit: mixed } }).eligible,
    true
  );
  f.change(f.source('core'), 'export const value=3;');
  const wider = f.change(entry, 'export const expected=3;');
  assert.throws(() => check({ recheck: { ...replay, commit: wider } }), /omits/);
});

test('the named repair changes running code even when earlier commits also changed the failing suite', (t) => {
  const f = fixture(t);
  f.change(f.source('core'), 'export const value=1;');
  const irrelevant = f.change('README.md', 'only documents an earlier change');
  const suites = ['core', 'react', 'vue'];
  const check = (commit) => repairScope(f.issue, f.repair(commit, suites), f.cwd);
  assert.throws(() => check(irrelevant), /implementation/);
  const testOnly = f.change(TASK_FILES.react, "import '../component'; export const runs=2;");
  assert.throws(() => check(testOnly), /implementation/);
  const fixed = f.change(f.source('react'), 'export const adapter=1;');
  assert.deepEqual(check(fixed).suites, suites);
  assert.throws(() => repairScope(f.issue, f.repair(fixed, ['react']), f.cwd), /omits/);
  const release = f.change('README.md', 'later notes');
  assert.equal(
    f.assess({ candidate: release, repairs: [f.repair(fixed, suites)], plans: suites.map((s) => f.plan(s, fixed)) })
      .eligible,
    true
  );
});

test('changing a verification helper or the pinned corpus is not an implementation repair', (t) => {
  const f = fixture(t);
  for (const file of [
    'components/incrementalParse/pinnedCorpus.ts',
    'components/incrementalParse/conformanceOracles.ts',
    'components/incrementalParse/checkpointAbstraction.ts',
    'preprocessors/mathPreviewProbe.ts',
  ]) {
    const commit = f.change('packages/engine/src/' + file, 'export const changed=true;');
    assert.throws(
      () => repairScope({ ...f.issue, suite: 'engine' }, f.repair(commit, SUITES), f.cwd),
      /implementation/
    );
  }
});

test('a verification-only dependency upgrade cannot satisfy the repair requirement', (t) => {
  const f = fixture(t);
  const lock = (version) =>
    JSON.stringify({
      importers: { 'packages/engine': { devDependencies: { 'fast-check': { version } } } },
      packages: { ['fast-check@' + version]: {} },
      snapshots: { ['fast-check@' + version]: {} },
    });
  const issue = { ...f.issue, suite: 'engine', commit: f.change('pnpm-lock.yaml', lock('4.10.0')) };
  const manifest = f.change(
    'packages/engine/package.json',
    JSON.stringify({ devDependencies: { 'fast-check': '4.11.1' } })
  );
  for (const commit of [manifest, f.change('pnpm-lock.yaml', lock('4.11.1'))])
    assert.throws(() => repairScope(issue, f.repair(commit, SUITES), f.cwd), /implementation/);
});

test('independent release scope follows the actual dependency closure', (t) => {
  const f = fixture(t);
  const candidate = f.change(
    'packages/code-language-detector/package.json',
    JSON.stringify({ dependencies: { '@ai-markdown/react': '*' } })
  );
  const check = f.assess({ candidate, targets: ['code-language-detector'] });
  assert.equal(check.eligible, false);
  assert.deepEqual(check.ignored, []);
});

test('a retry limit or invalid evidence requires a new plan after disposition', (t) => {
  const f = fixture(t);
  const before = f.plan('react', f.base);
  const after = f.plan('react', f.base);
  const repair = { ...f.repair(f.base, ['react']), priorRunIds: [f.issue.runId, before.runId] };
  for (const kind of ['timeout', 'oom', 'invalid']) {
    const issues = [{ ...f.issue, kind }];
    const check = (plans, record = repair) => f.assess({ issues, repairs: [record], plans });
    assert.equal(check([after], { ...repair, priorRunIds: [] }).eligible, false);
    assert.equal(check([before]).eligible, false);
    assert.equal(check([before, after]).eligible, true);
  }
});

test('one complete proof per suite with a matching tree, independent of completion order', (t) => {
  const f = fixture(t);
  const candidate = f.change(f.source('react'), 'export const value=1;');
  const original = f.plan('core', f.base);
  const fresh = f.plan('react', candidate);
  const check = (plans) =>
    f.assess({ candidate, plans, required: ['core', 'react'], repairs: [f.repair(candidate, ['react'])] });
  const a = check([original, fresh]);
  assert.equal(a.eligible, true);
  assert.deepEqual(a, check([fresh, original]));
  assert.deepEqual(check([original, f.plan('react', f.base)]).missing, ['react']);
  assert.equal(assessProof(fresh, f.base, f.cwd).eligible, false);
  const mismatched = { ...fresh, repository: { ...fresh.repository, tree: '0'.repeat(40) } };
  assert.equal(check([original, mismatched]).eligible, false);
  const half = { ...fresh, tasks: fresh.tasks.slice(0, 7) };
  assert.deepEqual(check([original, half, { ...half, tasks: fresh.tasks.slice(7) }]).missing, ['react']);
});

test('a new declaration replaces only its suites, even before the first dispatch or after loss of proof', (t) => {
  const f = fixture(t);
  const candidate = f.change('README.md', 'candidate');
  const required = ['engine', 'react'];
  const old = f.release(candidate, required);
  const next = f.release(candidate, ['react']);
  const [react] = next.plans;
  const check = (...plans) =>
    f.assess({
      base: f.base,
      candidate,
      required,
      issues: [],
      batches: [next.batch, old.batch],
      plans: [...old.plans, ...plans],
    });
  for (const result of [
    check(),
    check({ ...react, tasks: react.tasks.slice(0, 7) }),
    check({ ...react, repository: { ...react.repository, tree: '0'.repeat(40) } }),
    check({ ...react, base: null }),
  ]) {
    assert.deepEqual(result.selected, { engine: old.plans[0].runId });
    assert.deepEqual(result.missing, ['react']);
  }
  assert.deepEqual(check(react).selected, { engine: old.plans[0].runId, react: react.runId });
});

test('an intervening candidate can retire a proof even when the final tree matches', (t) => {
  const f = fixture(t);
  const path = f.source('react');
  const original = f.change(path, 'export const value=1;');
  const old = f.release(original, ['react']);
  const changed = f.change(path, 'export const value=2;');
  const candidate = f.change(path, 'export const value=1;');
  f.git('checkout', '-q', '--detach', original);
  const fork = f.change('README.md', 'separate branch');
  const check = (...intervening) =>
    f.assess({
      base: f.base,
      candidate,
      required: ['react'],
      issues: [],
      batches: [...intervening, old.batch],
      plans: old.plans,
    });
  assert.equal(check().eligible, true);
  for (const commit of [changed, fork]) {
    const intervening = f.release(commit, ['vue']).batch;
    assert.deepEqual(check(intervening).missing, ['react']);
    // Neither a later revert nor checking out the exact earlier revision
    // should send run or resume back to a declaration that cannot be used.
    for (const head of [candidate, original]) {
      const active = currentBatches([intervening, old.batch], f.base, head, f.cwd);
      assert.equal(active.release.has('react'), false);
    }
  }
});

test('release and smoke selection never skips a newer cycle or falls back to older smoke', (t) => {
  const { base: first, cwd, change } = fixture(t);
  const candidate = change('README.md', 'candidate');
  const next = change('README.md', 'next');
  const release = newBatch({ commit: candidate }, first, ['core']);
  const smoke = newBatch({ commit: candidate }, first, SUITES, 'smoke');
  const later = newBatch({ commit: next }, first, SUITES, 'smoke');
  const previous = [smoke, release];
  const current = currentBatches(previous, first, candidate, cwd);
  assert.equal(current.release.get('core'), release);
  assert.equal(current.smoke, smoke);
  assert.equal(currentBatches([later, ...previous], first, candidate, cwd).smoke, undefined);
  const second = newBatch({ commit: next }, candidate, ['vue']);
  for (const base of [first, candidate]) {
    const selected = currentBatches([second, ...previous], base, candidate, cwd);
    assert.equal(selected.release.has('core'), false);
    assert.equal(selected.smoke, undefined);
  }
});

test('without a trusted base only a fresh campaign on the exact candidate supplies release proofs', (t) => {
  const f = fixture(t);
  const candidate = f.change('README.md', 'next candidate');
  const check = ({ batch, plans }) =>
    f.assess({
      base: null,
      candidate,
      required: SUITES,
      issues: [],
      batches: [batch],
      plans,
    });
  assert.deepEqual(check(f.release(f.base, SUITES, null)).missing, SUITES);
  assert.deepEqual(check(f.release(candidate, SUITES, f.base)).missing, SUITES);
  assert.equal(check(f.release(candidate, SUITES, null)).eligible, true);
});

test('lost execution requires review, exact replay and a new complete plan', (t) => {
  const f = fixture(t);
  const attempts = ['attempt-1', 'attempt-2'];
  const issues = [{ ...f.issue, kind: 'unresolved', attempts }];
  const old = f.plan('react', f.base);
  const next = f.plan('react', f.base);
  const check = (repair, plans = [next]) => f.assess({ issues, repairs: [repair], plans });
  const repair = {
    ...f.repair(f.base, ['react']),
    priorRunIds: [f.issue.runId, old.runId],
    disposition: { decommissioned: 'retired machine', missing: 'task final receipts', acceptedRisk: true, attempts },
    replay: { verified: true, attempts },
  };
  assert.equal(check({ ...repair, disposition: undefined }).eligible, false);
  assert.equal(check({ ...repair, replay: { verified: true, attempts: attempts.slice(1) } }).eligible, false);
  assert.equal(check(repair, [old]).eligible, false);
  assert.equal(check(repair).eligible, true);
  assert.equal(
    f.assess({ issues: [...issues, { ...f.issue, failureId: 'late' }], repairs: [repair], plans: [next] }).eligible,
    false
  );
});
