/* global process */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { prepareLocal, prepare, git, repository } from './prepare.mjs';
import { runCommand } from './supervisor.mjs';
import { taskEnv, indexFile, originals } from './worker-attempt.mjs';
import { TASK_FILES, taskEnvironment, checkLatexStreams } from './soak-contract.mjs';
import { failure } from './review.mjs';
import { issueFor } from './controller.mjs';
import { id, atomic, readJSON } from './ledger.mjs';
import { digest, verifyResults, requirements } from './evidence.mjs';
import { supportsNode } from './runtime.mjs';

// Use a separate index, object store and checkout. No stash, commit or checkout
// in the user's repository, including when they have partially staged changes.
export function snapshot(root, work) {
  const path = mkdtempSync(join(work, 'snapshot-'));
  try {
    git(root, 'clone', '--local', '--no-checkout', '--', root, path);
    const options = ['--git-dir=' + join(path, '.git'), '--work-tree=' + root];
    git(root, ...options, 'read-tree', 'HEAD');
    git(root, ...options, 'add', '-A', '--', '.');
    const tree = git(path, 'write-tree');
    const commit = execFileSync(
      'git',
      [
        '-c',
        'user.name=Soak',
        '-c',
        'user.email=soak@localhost',
        '-c',
        'commit.gpgsign=false',
        'commit-tree',
        tree,
        '-p',
        'HEAD',
        '-m',
        'Isolated diagnostic',
      ],
      { cwd: path, encoding: 'utf8' }
    ).trim();
    // Materialize the private index into the empty clone only.
    git(path, 'checkout', '--detach', '--force', commit);
    return path;
  } catch (error) {
    rmSync(path, { recursive: true, force: true });
    throw error;
  }
}
function originalTask(ledger, runId, taskId, attemptId) {
  const plan = ledger.plan(runId);
  const task = plan.tasks.find((t) => t.taskId === taskId);
  const run = ledger.batch(plan.batchId).runs.find((r) => r.runId === runId);
  const attempts = run.attempts.filter((a) => a.identity.taskId === taskId);
  const selected = attemptId ? attempts.find((a) => a.identity.attemptId === attemptId) : attempts.at(-1);
  if (!task || !selected) throw Object.assign(Error('Unknown task or attempt'), { exitCode: 2 });
  if (selected.identity.runId !== runId || selected.identity.planDigest !== digest(plan))
    throw Error('Replay attempt differs from its recorded plan');
  return { plan, task, selected };
}

async function diagnose({ plan, task, build, dir, sample, timeoutMs }) {
  const root = build.root;
  const identity = {
    runId: plan.runId,
    planDigest: digest(plan),
    taskId: task.taskId,
    attemptId: id('diagnostic'),
    hostId: 'diagnostic',
    hostEpoch: 1,
  };
  const environment = taskEnvironment(plan, task.leg, task.shard, task.segment);
  mkdirSync(dir, { recursive: true });
  if (sample) atomic(join(dir, 'input.json'), sample);
  const context = {
    identity,
    environment,
    dir,
    task,
    buildDigest: build.buildDigest,
    pnpm: build.pnpm,
    replay: !!sample,
  };
  const pkg = 'packages/' + plan.suite;
  const attempt = await runCommand({
    root: join(root, pkg),
    command: process.execPath,
    args: [
      join(root, 'node_modules/vitest/vitest.mjs'),
      'run',
      TASK_FILES[task.leg].slice(pkg.length + 1),
      '--maxWorkers=1',
      '--reporter=default',
      '--reporter=' + join(root, 'scripts/soak/reporter.mjs'),
    ],
    log: join(dir, 'task.log'),
    env: taskEnv(environment, context),
    timeoutMs,
  });
  const read = (name) => (existsSync(join(dir, name)) ? readJSON(join(dir, name)) : undefined);
  let observed = read('failure.json') ?? read('reporter-failure.json');
  const hit = read('assertion.json');
  if (
    (observed && !same(observed.identity, identity)) ||
    (hit && (!same(hit.identity, identity) || !sample || hit.group !== sample.group || hit.index !== sample.index))
  )
    throw Error('Wrong replay identity');
  if (!observed && attempt.status === 'passed') {
    try {
      verifyResults(plan, task, identity, dir);
    } catch (error) {
      if (error.name !== 'CoverageFailure') throw error;
      observed = { identity, kind: 'coverage', message: error.message };
    }
  }
  const files = [...originals, 'input.json', 'assertion.json']
    .filter((f) => existsSync(join(dir, f)))
    .map((f) => indexFile(dir, f));
  return {
    taskId: task.taskId,
    identity,
    status: observed ? 'failed' : attempt.status,
    assertion: hit,
    observed,
    dir,
    files,
  };
}

// Match a repaired run to the exact input and optional shrunk witness
// reproduced on the original commit. A failure ID alone is insufficient.
export function replayEvidence(original, selected, history) {
  const issue = original?.issue;
  const source = original?.originals['failure.json'];
  const counterexample = original?.originals['counterexample.json'];
  const namedTest = original?.originals['reporter-failure.json'];
  const diagnostic = !!(
    issue?.kind === 'failed' &&
    source &&
    Number.isSafeInteger(source.index) &&
    source.sample !== undefined
  );
  if (diagnostic && counterexample && (counterexample.group !== source.group || counterexample.seed !== source.seed))
    throw Error('Shrunk witness differs from the original property');
  const triggerDigest = digest({ identity: selected.identity, source, counterexample, namedTest });
  const baseline =
    issue &&
    history.findLast(
      (row) =>
        row.failureId === issue.failureId &&
        row.reproduced &&
        row.commit === issue.commit &&
        row.triggerDigest === triggerDigest &&
        same(row.attempts, [selected.identity.attemptId])
    );
  return { source, counterexample, namedTest, diagnostic, triggerDigest, baseline };
}

export function recordReplay(ledger, plan, issue, selected, result, originalCommit) {
  ledger.transaction(() => {
    ledger.append('replays', result.replayId, result);
    if (!originalCommit || issue?.kind !== 'unresolved') return;
    const failure = result.records.find((record) => record.observed)?.observed;
    if (!failure && !result.groupFailure) return;
    const batch = ledger.batch(plan.batchId);
    const run = batch.runs.find((r) => r.runId === plan.runId);
    const incident = issueFor(batch, run, selected, 'failed', failure?.message ?? result.groupFailure);
    incident.replayId = result.replayId;
    batch.phase = 'failed';
    ledger.save(batch);
  });
}

export async function replay({ root, paths, ledger, args, failure: failureId, target, attempt }) {
  const original = failureId ? failure(ledger, failureId) : null;
  const issue = original?.issue;
  const { plan, task, selected } = originalTask(
    ledger,
    issue?.runId ?? args[0],
    issue?.taskId ?? args[1],
    issue?.attemptId ?? attempt
  );
  if (!supportsNode(process.version, plan.suite))
    throw Error('Unsupported Node for ' + plan.suite + ': ' + process.version);
  const replayId = id('replay');
  const dest = join(paths.stateDir, 'replays', replayId);
  const { source, counterexample, namedTest, diagnostic, triggerDigest, baseline } = replayEvidence(
    original,
    selected,
    ledger.history('replays')
  );
  const requested = target ?? plan.repository.commit;
  let build, snap;
  try {
    if (requested === 'worktree') {
      snap = snapshot(root, join(paths.stateDir, 'work'));
      build = { root: snap, ...(await prepare(snap, undefined, join(paths.stateDir, replayId + '.log'))) };
    } else {
      const { commit } = repository(root, requested);
      build = await prepareLocal({ root, commit, batchId: replayId, stateDir: paths.stateDir });
    }
    const input = {
      ...plan,
      runId: replayId,
      batchId: replayId,
      repository: repository(build.root),
      requirements: requirements(build.root, build.buildDigest),
    };
    if (input.requirements.contractDigest !== plan.requirements.contractDigest && !diagnostic)
      throw Error('Generator contract changed and the original sample is unavailable');
    const grouped = issue?.kind === 'failed' && !diagnostic && !namedTest && task.leg === 'latex';
    const tasks = grouped ? input.tasks.filter((t) => t.leg === task.leg && t.shard === task.shard) : [task];
    const records = [];
    const timeoutMs = selected.timing.timeoutMs;
    for (const item of tasks) {
      records.push(
        await diagnose({
          plan: input,
          task: item,
          build,
          dir: join(dest, item.taskId),
          sample: diagnostic ? source : null,
          timeoutMs,
        })
      );
    }
    if (diagnostic && counterexample?.sample !== undefined) {
      records.push(
        await diagnose({
          plan: input,
          task,
          build,
          dir: join(dest, 'shrunk'),
          sample: { ...source, sample: counterexample.sample },
          timeoutMs,
        })
      );
    }
    let groupFailure;
    if (grouped && records.every((r) => r.status === 'passed')) {
      try {
        checkLatexStreams(
          input,
          records.map((row, i) => ({ task: tasks[i], runtime: readJSON(join(row.dir, 'runtime.json')) }))
        );
      } catch (error) {
        if (error.name !== 'CoverageFailure') throw error;
        groupFailure = error.message;
      }
    }
    const isOriginal = requested !== 'worktree' && build.commit === plan.repository.commit;
    // Coverage floors can fail after Vitest has passed. Their witness is
    // the complete statistical group, without an individual sample.
    const coverage = source?.kind === 'coverage' && !diagnostic && !!source.message;
    const sameCoverage =
      coverage &&
      records.some(
        (r) => r.taskId === task.taskId && r.observed?.kind === 'coverage' && r.observed.message === source.message
      );
    const sameCase = !!(
      namedTest &&
      !diagnostic &&
      !grouped &&
      records[0].observed?.kind === 'test' &&
      same(records[0].observed.names, namedTest.names) &&
      records[0].observed.message === namedTest.message
    );
    const reproduced =
      !!(isOriginal && (sameCase || sameCoverage || (groupFailure && groupFailure === issue?.message))) ||
      !!(
        diagnostic &&
        isOriginal &&
        records.every(
          (r) =>
            r.assertion?.passed === false && r.observed?.group === source.group && r.observed.index === source.index
        ) &&
        records[0].observed.message === source.message
      );
    // A clean original run that did not reproduce an asserted failure is
    // inconclusive, even if the whole test module happened to pass.
    const passed =
      !(isOriginal && issue?.kind === 'failed') &&
      !groupFailure &&
      records.every((r) => r.status === 'passed' && (!diagnostic || r.assertion?.passed === true));
    const verified = !!(
      issue &&
      passed &&
      requested !== 'worktree' &&
      (issue.kind === 'unresolved'
        ? !source && !counterexample && !namedTest && isOriginal && build.buildDigest === plan.requirements.buildDigest
        : (diagnostic ||
            coverage ||
            grouped ||
            (namedTest &&
              readJSON(join(records[0].dir, 'vitest.json')).files[0].tests.some(
                (test) => same(test.names, namedTest.names) && test.state === 'passed'
              ))) &&
          baseline &&
          !isOriginal)
    );
    const result = {
      replayId,
      failureId,
      triggerDigest,
      commit: build.commit,
      attempts: [selected.identity.attemptId],
      scope: diagnostic ? 'recorded input with leading context' : 'whole task',
      verified,
      reproduced,
      baseline: baseline?.replayId,
      status: passed ? 'passed' : 'failed',
      groupFailure,
      records: records.map((r, i) => ({ ...r, dir: i < tasks.length ? r.taskId : 'shrunk' })),
    };
    atomic(join(dest, 'replay.json'), result);
    recordReplay(ledger, plan, issue, selected, result, isOriginal);
    return result;
  } finally {
    const temporary = build?.root ?? snap;
    if (temporary && realpathSync(temporary) !== realpathSync(root))
      rmSync(temporary, { recursive: true, force: true });
  }
}
