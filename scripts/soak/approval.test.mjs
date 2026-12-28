/* global process */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { parse } from 'yaml';
import { releaseTarget } from './eligibility.mjs';
import { Ledger, locations } from './ledger.mjs';
import { commitPlans } from './planning.mjs';

const jobs = (workflow) =>
  parse(readFileSync(new URL('../../.github/workflows/' + workflow + '.yml', import.meta.url), 'utf8')).jobs;
const { verify, release } = jobs('release');
const step = (id) => verify.steps.find((s) => s.id === id);

test('a candidate smoke cannot authorize a changed checkout, release tag or baseline', () => {
  const current = { commit: 'checkout', tree: 'input', dirty: false };
  const review = {
    tag: 'v1.0.0',
    candidate: { commit: 'original' },
    worktree: current,
    impact: { base: 'previous' },
    workflow: { head: current.commit },
  };
  const target = releaseTarget(current, review);
  assert.equal(releaseTarget(current, { ...review, needsSmoke: false }), target);
  assert.notEqual(releaseTarget(current, { ...review, candidate: { commit: 'retargeted' } }), target);
  assert.notEqual(releaseTarget(current, { ...review, impact: { base: 'other' } }), target);
  assert.throws(() => releaseTarget(current, { ...review, worktree: { ...current, dirty: true } }), /checkout changed/);
  assert.throws(
    () => releaseTarget(current, { ...review, worktree: { ...current, commit: 'moved' } }),
    /checkout changed/
  );
  assert.throws(() => releaseTarget(current, { ...review, workflow: { head: 'other' } }), /exact release/);
});

test('approval refuses to sign while the controller owns the ledger, including with ambiguous options', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'soak-busy-'));
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const ledger = new Ledger(join(home, locations(root).project), true);
  t.after(() => {
    ledger.close();
    rmSync(home, { recursive: true, force: true });
  });
  const check = (expected, ...args) => {
    const child = spawnSync(process.execPath, [join(root, 'scripts/soak/check-release.mjs'), ...args, '--json'], {
      cwd: root,
      env: { ...process.env, SOAK_STATE_HOME: home },
      encoding: 'utf8',
      timeout: 20000,
    });
    assert.equal(child.status, expected, child.stderr);
    const result = JSON.parse(child.stdout);
    assert.equal(result.eligible, 'no');
    return result;
  };
  const busy = check(4);
  assert.equal(busy.outcome, 'incomplete');
  assert.match(busy.error, /controller is busy/);
  check(3, '--check=');
  check(3, '--check', 'first', '--check', 'second');
  assert.deepEqual(ledger.history('checks'), []);
  assert.deepEqual(ledger.batches(), []);
});

function releaseFixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'soak-check-id-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, 'repo');
  const source = fileURLToPath(new URL('../..', import.meta.url));
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=fixture@example.org', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' }
    ).trim();
  mkdirSync(cwd);
  for (const name of [
    'scripts/soak',
    'scripts/release-packages.mjs',
    'package.json',
    '.nvmrc',
    'packages/engine/src/components/incrementalParse/soakTelemetry.ts',
  ])
    cpSync(join(source, name), join(cwd, name), { recursive: true });
  symlinkSync(join(source, 'node_modules'), join(cwd, 'node_modules'), 'dir');
  const setVersion = (version) => {
    const file = join(cwd, 'package.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), version }));
    writeFileSync(join(cwd, 'packages/engine/package.json'), JSON.stringify({ version }));
  };
  git('init', '-q');
  const commit = (name) => {
    writeFileSync(join(cwd, 'README.md'), name);
    git('add', '.');
    git('commit', '-qm', name);
    return git('rev-parse', 'HEAD');
  };
  setVersion('1.0.0');
  const base = commit('base');
  git('tag', 'v1.0.0');
  writeFileSync(join(cwd, 'scripts/soak/train-base.json'), JSON.stringify({ tag: 'v1.0.0', commit: base }));
  setVersion('1.0.1');
  const release = commit('notes');
  const state = join(home, 'state');
  const check = (code, ...args) => {
    const child = spawnSync(
      process.execPath,
      ['scripts/soak/check-release.mjs', '--tag', 'v1.0.1', '--json', ...args],
      { cwd, env: { ...process.env, SOAK_STATE_HOME: state }, encoding: 'utf8', timeout: 20000 }
    );
    assert.equal(child.status, code, child.stdout + child.stderr);
    return JSON.parse(child.stdout);
  };
  return { cwd, git, commit, check, base, release, state };
}

test('release checks wait for full proofs and preserve a resumable smoke', (t) => {
  const { cwd, commit, check, state } = releaseFixture(t);
  const prior = check(0);
  // A changed execution tool requires smoke. Stop at its launch boundary
  // so even a regression cannot start an actual worker.
  writeFileSync(join(cwd, 'scripts/soak/pool.mjs'), 'export class Pool { run() { throw Error("fixture launch") } }');
  commit('smoke required');
  assert.equal(check(4, '--check', prior.checkId).needsSmoke, true);
  assert.match(check(3).error, /fixture launch/);
  const project = join(state, locations(cwd).project);
  const ledger = new Ledger(project, true);
  let batchId, before;
  try {
    assert.equal(ledger.batches().length, 1);
    batchId = ledger.batches()[0].batchId;
    commitPlans(ledger, batchId, cwd, 'a'.repeat(64));
    ledger.save({ ...ledger.batch(batchId), paused: true, phase: 'paused' });
    before = ledger.snapshot();
  } finally {
    ledger.close();
  }
  assert.equal(check(4).next, 'pnpm soak resume --batch ' + batchId);
  // A batch resume leaves individually paused runs on hold.
  const writer = new Ledger(project, true);
  let runId;
  try {
    assert.equal(writer.snapshot(), before);
    const batch = writer.batch(batchId);
    batch.paused = false;
    for (const run of batch.runs) run.paused = true;
    runId = batch.runs[0].runId;
    writer.save(batch);
    before = writer.snapshot();
  } finally {
    writer.close();
  }
  assert.equal(check(4, '--check', prior.checkId).next, 'pnpm soak resume ' + runId);
  writeFileSync(join(cwd, 'packages/engine/src/candidate.ts'), 'export const value = 1;');
  commit('full campaign required');
  const missing = check(4);
  assert.equal(missing.needsSmoke, true);
  assert.ok(missing.missing.includes('engine'));
  assert.equal(missing.next, undefined);
  const reader = new Ledger(project);
  try {
    assert.equal(reader.snapshot(), before);
  } finally {
    reader.close();
  }
});

test('local approvals bind a docs-only release to the historical ledger and the exact tagged checkout', (t) => {
  const { cwd, git, commit, check, base, release, state } = releaseFixture(t);
  const first = check(0);
  assert.equal(first.impact.base, base);
  assert.equal(first.eligible, 'yes');
  assert.equal(first.total, 0);
  git('tag', 'v1.0.1');
  assert.equal(check(0, '--check', first.checkId).checkId, first.checkId);
  const workflow = commit('workflow');
  assert.equal(check(3, '--check', first.checkId).eligible, 'no');
  const manual = check(0, '--workflow-sha', workflow);
  assert.equal(manual.candidate.commit, release);
  assert.equal(manual.workflow.head, workflow);
  const journal = new Ledger(join(state, locations(cwd).project), true);
  try {
    // A copied digest is insufficient if both cached copies of the summary
    // were edited without changing the underlying release inputs.
    const current = journal.history('checks').find((c) => c.checkId === manual.checkId);
    const altered = { ...current, approvalRequired: !current.approvalRequired };
    journal.db.prepare('UPDATE checks SET record=? WHERE id=?').run(JSON.stringify(altered), manual.checkId);
    writeFileSync(manual.file, JSON.stringify(altered));
  } finally {
    journal.close();
  }
  assert.equal(check(3, '--workflow-sha', workflow, '--check', manual.checkId).eligible, 'no');
  const next = check(0, '--workflow-sha', workflow);
  const updated = new Ledger(join(state, locations(cwd).project), true);
  try {
    updated.append('repairs', 'new', { failureId: 'new-history' });
  } finally {
    updated.close();
  }
  assert.equal(check(3, '--workflow-sha', workflow, '--check', next.checkId).eligible, 'no');
  const project = join(state, locations(cwd).project);
  const file = join(project, 'ledger.db');
  writeFileSync(file, '');
  assert.equal(check(3, '--workflow-sha', workflow).eligible, 'no');
  assert.equal(readFileSync(file).length, 0);
  rmSync(file);
  rmSync(join(project, 'owner.db'), { force: true });
  assert.equal(check(3, '--workflow-sha', workflow).eligible, 'no');
  assert.equal(existsSync(file), false);
});

test('tag recovery checks both commits, rejects a moved tag, and permits only unchanged release inputs', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'soak-review-target-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=fixture@example.org', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8' }
    ).trim();
  git('init', '-q');
  const change = (name, text) => {
    writeFileSync(join(cwd, name), text);
    git('add', '--', name);
    git('commit', '-qm', 'fixture');
    return git('rev-parse', 'HEAD');
  };
  const tag = change('package.json', '{}');
  git('tag', '-a', 'v1.0.0', '-m', 'release');
  const env = {
    RELEASE_TAG: 'v1.0.0',
    GITHUB_SHA: tag,
    WORKFLOW_SHA: tag,
    GITHUB_EVENT_NAME: 'push',
    GITHUB_OUTPUT: join(cwd, 'output'),
  };
  const run = (source, additional = {}) =>
    spawnSync('bash', ['-eo', 'pipefail', '-c', source], { cwd, env: { ...env, ...additional } }).status;
  const verify = step('target').run;
  const scope = jobs('ci')['soak-impact'].steps.find((step) => step.id === 'scope').run;
  const decision = { CANDIDATE: tag, REQUIRED: 'true', SMOKE: 'false' };
  assert.equal(run(scope, decision), 0);
  assert.notEqual(run(scope, { ...decision, SMOKE: '' }), 0);
  assert.notEqual(run(scope, { ...decision, CANDIDATE: 'other' }), 0);
  assert.equal(run(verify), 0);
  assert.equal(readFileSync(env.GITHUB_OUTPUT, 'utf8'), 'tag=' + tag + '\ncheckout=' + tag + '\n');
  const checkout = change('README.md', 'Recovery documentation');
  assert.notEqual(run(verify, { GITHUB_SHA: checkout, WORKFLOW_SHA: checkout }), 0);
  env.GITHUB_EVENT_NAME = 'workflow_dispatch';
  assert.notEqual(run(verify), 0);
  env.GITHUB_SHA = checkout;
  assert.notEqual(run(verify), 0);
  env.WORKFLOW_SHA = checkout;
  assert.equal(run(verify), 0);
  const publish = release.steps[1].run;
  const reviewed = { REVIEWED_TAG: tag, REVIEWED_CHECKOUT: checkout };
  assert.equal(run(publish, reviewed), 0);
  assert.notEqual(run(publish, { ...reviewed, REVIEWED_CHECKOUT: tag }), 0);
  git('tag', '-f', 'v1.0.0', checkout);
  assert.notEqual(run(publish, reviewed), 0);
  env.GITHUB_SHA = change('package.json', '{"description":"changed"}');
  env.WORKFLOW_SHA = env.GITHUB_SHA;
  assert.notEqual(run(verify), 0);
});

test('release recovery preserves both approval decisions and rejects missing or malformed impact', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'soak-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let serial = 0;
  const review = (changes) => {
    const output = join(dir, 'out-' + serial++);
    const summary = output + '.md';
    const result = spawnSync('bash', ['-eo', 'pipefail', '-c', step('review').run], {
      env: {
        RELEASE_TAG: 'v1.0.0',
        CHECKOUT_SHA: 'actual',
        TAG_SHA: 'original',
        WORKFLOW_SHA: 'workflow',
        CHECKOUT_IMPACT_HEAD: 'actual',
        TAG_IMPACT_HEAD: 'original',
        CHECKOUT_REQUIRED: 'false',
        CHECKOUT_SMOKE: 'false',
        TAG_REQUIRED: 'false',
        TAG_SMOKE: 'false',
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
        ...changes,
      },
    });
    if (result.status !== 0) return 'error';
    assert.match(readFileSync(summary, 'utf8'), /Verified checkout actual/);
    return readFileSync(output, 'utf8').trim();
  };
  assert.equal(review({}), 'required=false');
  assert.equal(review({ TAG_REQUIRED: 'true' }), 'required=true');
  assert.equal(review({ CHECKOUT_REQUIRED: 'true' }), 'required=true');
  assert.equal(
    review({ TAG_SHA: 'actual', TAG_REQUIRED: '', TAG_SMOKE: '', CHECKOUT_REQUIRED: 'true' }),
    'required=true'
  );
  for (const k of [
    'CHECKOUT_REQUIRED',
    'CHECKOUT_SMOKE',
    'TAG_REQUIRED',
    'TAG_SMOKE',
    'TAG_SHA',
    'CHECKOUT_SHA',
    'WORKFLOW_SHA',
  ])
    assert.equal(review({ [k]: '' }), 'error', k);
  assert.equal(review({ TAG_REQUIRED: 'unknown' }), 'error');
  assert.equal(review({ CHECKOUT_IMPACT_HEAD: 'older' }), 'error');
  assert.equal(review({ TAG_IMPACT_HEAD: 'actual' }), 'error');
  assert.equal(verify.outputs.soak_required, '${{ steps.review.outputs.required }}');
  assert.match(step('tag_soak').run, /--head "\$TAG_SHA"/);
  assert.match(step('target').run, /git diff --exit-code .* packages pnpm-lock\.yaml/);
  assert.match(release.steps[1].run, /refs\/tags\/\$RELEASE_TAG/);
  assert.match(release.steps[1].run, /REVIEWED_CHECKOUT/);
});

test('CI and release upload the bounded smoke directory and preserve hidden reports', () => {
  for (const { steps } of [jobs('ci')['soak-impact'], verify]) {
    const upload = steps.find((s) => s.with?.name?.endsWith('-soak-smoke'));
    assert.equal(upload.with.path, '.soak-smoke/');
    assert.equal(upload.with['include-hidden-files'], true);
    assert.equal(upload.with['if-no-files-found'], 'error');
  }
});
