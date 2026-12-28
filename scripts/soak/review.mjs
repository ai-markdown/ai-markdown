import { isDeepStrictEqual as same } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, repository } from './prepare.mjs';
import { inspect, forRelease } from './impact.mjs';
import { RELEASE_TAG_PATTERN, releaseDirectories } from '../release-packages.mjs';
import { assessEligibility, currentBatches, repairScope } from './eligibility.mjs';
import { verifyArchive, makePlan } from './planning.mjs';
import { pending, pendingPlan } from './controller.mjs';
import { id, attemptDirectory, runDirectory, readJSON } from './ledger.mjs';
import { digest, verifyIncident } from './evidence.mjs';
import { indexFile } from './worker-attempt.mjs';
import { SUITES, seedKeys } from './soak-contract.mjs';

// An archive demonstrates one run. Approval additionally needs the original
// dispatch journal and seed reservations retained by the project writer.
function journal(ledger, run, plan) {
  const reserved = ledger.db.prepare('SELECT 1 FROM seeds WHERE key=?');
  if (plan.runKind === 'fresh' && seedKeys(plan).some((key) => !reserved.get(key)))
    throw Error('Missing seed reservation');
  for (const attempt of run.attempts) {
    const original = readFileSync(join(attemptDirectory(ledger.stateDir, attempt.identity), 'events.jsonl'), 'utf8')
      .trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line));
    ledger.verifyJournal(attempt, original);
  }
}

// Census walks the original shard in order. The document ordinal alone
// cannot identify the config, frame, scanner check or raw probe that failed.
function censusTarget(source, selected, namedTest) {
  const { identity, kind, message, ...witness } = source;
  const { group, stage, ordinal, config, sample, schedule, frame, probe, tail } = witness;
  const nonempty = (value) => typeof value === 'string' && value.length > 0;
  const location =
    stage === 'P3'
      ? nonempty(probe) &&
        (probe === 'prepare' || probe === 'boundary' ? tail === undefined : nonempty(tail)) &&
        schedule === undefined &&
        frame === undefined
      : (stage === 'P1' || stage === 'P2') &&
        Array.isArray(schedule?.cuts) &&
        schedule.cuts.length > 0 &&
        Array.isArray(schedule.snapshots) &&
        schedule.snapshots.at(-1) === sample &&
        Number.isSafeInteger(frame) &&
        frame >= 0 &&
        frame < schedule.snapshots.length &&
        probe === undefined &&
        tail === undefined;
  if (
    !same(identity, selected.identity) ||
    kind !== 'assertion' ||
    !nonempty(message) ||
    !['fragment', 'name'].includes(group) ||
    !Number.isSafeInteger(ordinal) ||
    ordinal < 1 ||
    !nonempty(config) ||
    typeof sample !== 'string' ||
    !location ||
    source.index !== undefined
  )
    throw Error('Missing or conflicting census replay coordinate');
  return { source, witness, namedTest };
}

export function matchesCensus({ source, witness, namedTest }, records, passed) {
  if (records?.length !== 1) return false;
  const { taskId, identity, assertion, observed, reported, status } = records[0];
  if (
    taskId !== source.identity.taskId ||
    identity?.taskId !== taskId ||
    !same(assertion, { identity, group: source.group, witness, passed })
  )
    return false;
  if (passed) return status === 'passed' && !observed && !reported;
  return (
    status === 'failed' &&
    same(observed, { ...source, identity }) &&
    (!namedTest ||
      (reported?.kind === 'test' &&
        same(reported.identity, identity) &&
        same(reported.names, namedTest.names) &&
        reported.message === namedTest.message))
  );
}

// Match a repaired run to the exact input and optional shrunk witness
// reproduced on the original commit. A failure ID alone is insufficient.
export function replayEvidence(original, selected, history) {
  const issue = original?.issue;
  const source = original?.originals['failure.json'];
  const counterexample = original?.originals['counterexample.json'];
  const namedTest = original?.originals['reporter-failure.json'];
  const census =
    issue?.kind === 'failed' && selected.identity.taskId?.startsWith('census-') && source?.kind === 'assertion'
      ? censusTarget(source, selected, namedTest)
      : undefined;
  if (census && counterexample) throw Error('Unexpected shrunk census input');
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
        same(row.attempts, [selected.identity.attemptId]) &&
        (!census || matchesCensus(census, row.records, false))
    );
  return { source, counterexample, namedTest, diagnostic, census, triggerDigest, baseline };
}

function verifyReplayFiles(ledger, replay, correction, batches, registered) {
  const issue = batches.flatMap((batch) => batch.issues).find((i) => i.failureId === replay.failureId);
  let census;
  if (correction || (issue?.kind === 'failed' && issue.taskId?.startsWith('census-'))) {
    const original = readFailure(ledger, batches, issue);
    const evidence = replayEvidence(
      original,
      original.attempt,
      registered.filter((r) => r.replayId === replay.baseline)
    );
    const { source, diagnostic, baseline, triggerDigest, counterexample } = evidence;
    census = evidence.census;
    if (!baseline || triggerDigest !== replay.triggerDigest || (census && !matchesCensus(census, replay.records, true)))
      throw Error('Missing or conflicting original assertion and replay pair');
    const matches = (row, passed) =>
      row.records.length === (counterexample?.sample === undefined ? 1 : 2) &&
      row.records.every(
        (r) =>
          r.taskId === issue.taskId &&
          r.assertion?.group === source.group &&
          r.assertion.index === source.index &&
          r.assertion.passed === passed
      );
    if (
      correction &&
      (!diagnostic || source.kind !== 'assertion' || !matches(baseline, false) || !matches(replay, true))
    )
      throw Error('Missing or conflicting original assertion and replay pair');
  }
  for (const key of [replay.replayId, replay.baseline].filter(Boolean)) {
    const item = registered.find((r) => r.replayId === key && r.failureId === replay.failureId);
    if (
      !item ||
      !/^replay-[a-f0-9-]+$/.test(key) ||
      !item.records.length ||
      (key === replay.replayId ? digest(item) !== digest(replay) : !item.reproduced)
    )
      throw Error('Missing replay evidence');
    const dir = join(ledger.stateDir, 'replays', key);
    if (digest(readJSON(join(dir, 'replay.json'))) !== digest(item)) throw Error('Replay manifest changed');
    for (const row of item.records) {
      if (!/^[a-z0-9-]+$/.test(row.dir) || !row.files.length) throw Error('Incomplete replay index');
      const folder = join(dir, row.dir);
      for (const file of row.files) {
        if (!/^[a-z0-9-]+[.](jsonl?|log)$/.test(file.path) || digest(indexFile(folder, file.path)) !== digest(file))
          throw Error('Replay original differs from the ledger');
      }
      if (census) {
        if (row.identity.runId !== key || row.dir !== issue.taskId || item.scope !== 'whole task')
          throw Error('Wrong census replay identity');
        for (const [name, value] of Object.entries({
          'input.json': census.source,
          'assertion.json': row.assertion,
          'failure.json': row.observed,
          'reporter-failure.json': row.reported,
        })) {
          const actual = row.files.some((file) => file.path === name) ? readJSON(join(folder, name)) : undefined;
          if (!same(actual, value)) throw Error('Conflicting census replay evidence: ' + name);
        }
      }
    }
  }
}

export function histories(ledger) {
  return readHistories(ledger).history;
}

function archiveIssue(batch, run, message) {
  return {
    failureId: 'archive-' + run.runId,
    suite: run.suite,
    commit: batch.repository.commit,
    runId: run.runId,
    kind: 'invalid',
    message,
  };
}

function readHistories(ledger, { current, issueIds, batches = ledger.batches() } = {}) {
  const records = ledger.history('repairs').filter((r) => !issueIds || issueIds.has(r.failureId));
  const repairs = current ? [...new Map(records.map((r) => [r.failureId, r])).values()] : records;
  const repairedArchives = new Set(repairs.map((r) => r.failureId).filter((key) => key?.startsWith('archive-')));
  const plans = [],
    issues = [],
    ignoredProofs = [],
    active = [];
  for (const batch of batches) {
    if (batch.profile !== 'release' && batch.profile !== 'smoke') continue;
    issues.push(...batch.issues);
    for (const run of batch.runs) {
      if ((run.status === 'failed' || run.status === 'blocked') && !batch.issues.some((i) => i.runId === run.runId))
        throw Error('Missing issue for blocked plan ' + run.runId);
    }
    for (const run of batch.runs) {
      for (const a of run.attempts.filter(pending)) {
        const { attemptId, taskId } = a.identity;
        if (!issues.some((i) => i.attemptId === attemptId && i.kind === 'unresolved'))
          issues.push({
            failureId: 'pending-' + attemptId,
            suite: run.suite,
            commit: batch.repository.commit,
            runId: run.runId,
            kind: 'unresolved',
            attemptId,
            taskId,
            attempts: [attemptId],
          });
        active.push(attemptId);
      }
      // Once repaired, the incident belongs to the original run even if
      // its archive is replaced, restored or removed. Never reuse that proof.
      const archiveId = 'archive-' + run.runId;
      if (repairedArchives.delete(archiveId)) {
        issues.push(archiveIssue(batch, run, 'Archive invalidated by a recorded repair'));
        continue;
      }
      if (run.status !== 'passed' || run.cancelled || run.superseded) continue;
      if (issueIds && !issueIds.has(archiveId)) continue;
      if (current && (batch.profile === 'smoke' ? current.smoke : current.release.get(run.suite)) !== batch) continue;
      try {
        const plan = ledger.plan(run.runId);
        if (digest(plan) !== run.planDigest) throw Error('Journal plan identity mismatch');
        // A retired successful archive cannot supply evidence. Keep issues
        // and reservations in the ledger even after the directory is gone.
        if (!existsSync(runDirectory(ledger.stateDir, run.runId))) {
          ignoredProofs.push({ runId: run.runId, reason: 'Successful archive no longer available' });
          continue;
        }
        if (
          plan.batchId !== batch.batchId ||
          plan.profile !== batch.profile ||
          plan.suite !== run.suite ||
          plan.base !== batch.base ||
          digest(plan.repository) !== digest(batch.repository) ||
          plan.requirements.buildDigest !== batch.buildDigest ||
          run.verified !== plan.tasks.length ||
          run.total !== plan.tasks.length
        )
          throw Error('Successful plan differs from its batch or completed run');
        verifyArchive(ledger.stateDir, run.runId, run);
        journal(ledger, run, plan);
        plans.push(plan);
      } catch (error) {
        ignoredProofs.push({ runId: run.runId, reason: error.message });
        if (error.name === 'StaleRequirements') continue;
        issues.push(archiveIssue(batch, run, error.message));
      }
    }
  }
  if (repairedArchives.size) throw Error('Missing original run for ' + repairedArchives.values().next().value);
  // Share only the ledger rows within this synchronous review. Each reference
  // still verifies its own baseline, manifest and files.
  let registered;
  const replays = () => (registered ??= ledger.history('replays'));
  for (const repair of repairs)
    for (const key of ['replay', 'recheck']) {
      if (repair[key] == null) continue;
      try {
        verifyReplayFiles(ledger, repair[key], repair.classification === 'test-false-positive', batches, replays());
      } catch (error) {
        repair[key] = { verified: false, error: error.message };
      }
    }
  return { history: { batches, plans, issues, active, ignoredProofs, repairs }, replays };
}

// A previous train can retire an adjudicated assertion, never a missing
// receipt or an incident discovered later. It supplies no passing plans.
function settledAtBase(root, ledger, base, { batches, issues, repairs }) {
  const settled = new Set();
  if (!base || !issues.length) return settled;
  const check = ledger.history('checks').findLast((c) => c.candidate?.commit === base && c.tag?.startsWith('v'));
  if (!check) return settled;
  const { checkId, createdAt, inputDigest, ...input } = check;
  if (
    !/^check-[a-f0-9-]+$/.test(checkId) ||
    !RELEASE_TAG_PATTERN.test(input.tag) ||
    !same(input.targets, releaseDirectories(input.tag)) ||
    input.eligible !== 'yes' ||
    !Array.isArray(input.resolved) ||
    !same(input.blocked, []) ||
    !same(input.missing, []) ||
    input.needsSmoke !== false ||
    input.candidate.dirty !== false ||
    (input.workflow?.head ?? base) !== base ||
    input.candidate.tree !== repository(root, base).tree ||
    git(root, 'tag', '--points-at', base, '--list', input.tag) !== input.tag ||
    digest({ ...input, eligible: true }) !== inputDigest
  )
    return settled;
  const file = join(ledger.stateDir, 'checks', checkId + '.json');
  if (!existsSync(file) || digest(readJSON(file)) !== digest(check)) return settled;
  for (const issue of issues) {
    if (issue.kind !== 'failed' || !input.targets.includes(issue.suite) || !input.resolved.includes(issue.failureId))
      continue;
    const repair = repairs.findLast((r) => r.failureId === issue.failureId);
    if (!repair || !(issue.at <= repair.at && repair.at <= createdAt)) continue;
    if (repair.classification === 'test-false-positive' && !repair.replay) continue;
    if ([repair.replay, repair.recheck].some((r) => r && !r.verified)) continue;
    try {
      const { attempt, originals } = readFailure(ledger, batches, issue);
      if (attempt?.status !== 'failed' || !attempt.groupGone || !(attempt.endedAt <= createdAt)) continue;
      const plan = ledger.plan(issue.runId);
      if (
        attempt.identity.planDigest !== digest(plan) ||
        plan.base === base ||
        plan.repository.commit !== issue.commit ||
        plan.suite !== issue.suite ||
        attempt.identity.taskId !== issue.taskId
      )
        continue;
      const dir = attemptDirectory(ledger.stateDir, attempt.identity);
      verifyIncident(attempt.identity, dir, 'failed');
      journal(ledger, { attempts: [attempt] }, plan);
      if (
        repair.replay &&
        repair.replay.triggerDigest !== replayEvidence({ issue, originals }, attempt, []).triggerDigest
      )
        continue;
      settled.add(issue);
    } catch {
      // Interrupted attempts can also expose assertions. Without an intact
      // failure receipt they must pass the ordinary repair review below.
    }
  }
  return settled;
}

function ref(root, tag) {
  if (!RELEASE_TAG_PATTERN.test(tag)) throw Error('Invalid release tag');
  const name = 'refs/tags/' + tag;
  const exists = git(root, 'tag', '--list', tag) === tag;
  return repository(root, exists ? name : 'HEAD');
}
export function review(root, ledger, options = {}) {
  const { tag, workflowSha } = options;
  const candidate = tag ? ref(root, tag) : repository(root);
  const worktree = repository(root);
  const targets = tag ? releaseDirectories(tag) : undefined;
  const changes = inspect(undefined, candidate.commit, root);
  const impact = tag ? forRelease(changes, tag) : changes;
  const required = new Set(impact.required ? impact.suites : []);
  let workflow;
  if (workflowSha && workflowSha !== candidate.commit) {
    if (!tag || !/^([0-9a-f]{40}|[0-9a-f]{64})$/.test(workflowSha))
      throw Error('Expected a release tag and full workflow SHA');
    const changed = git(
      root,
      'diff',
      '--name-only',
      '--no-renames',
      '-z',
      candidate.commit,
      workflowSha,
      '--',
      'packages',
      'tsconfig.base.json',
      'pnpm-lock.yaml',
      'package.json',
      'pnpm-workspace.yaml',
      'patches'
    );
    if (changed) throw Error('Release inputs diverge from the tag');
    workflow = forRelease(inspect(undefined, workflowSha, root, undefined, { tag, commit: candidate.commit }), tag);
    if (workflow.required) for (const suite of workflow.suites) required.add(suite);
  }
  const effective = workflow?.head ?? candidate.commit;
  if (workflow?.base && impact.base && workflow.base !== impact.base)
    throw Error('Release and workflow baselines differ');
  const batches = options.dispatch ?? ledger.batches();
  const latest = batches.find((b) => b.profile === 'release' || b.profile === 'smoke');
  // A merge can put the published base on only one first-parent chain.
  // Keep the stricter scope of the tag or a normal run on this checkout.
  const fallback =
    workflow?.base &&
    !workflow.independentPackage &&
    (!impact.base ||
      (latest?.base === null &&
        latest.repository.commit === effective &&
        latest.repository.dirty === false &&
        latest.repository.tree === worktree.tree &&
        worktree.commit === effective));
  const evidenceBase = fallback ? null : (workflow ?? impact).base;
  const current = currentBatches(batches, evidenceBase, effective, root);
  const { history } = readHistories(ledger, { batches, current });
  const scope = assessEligibility({
    candidate: effective,
    base: evidenceBase,
    current,
    settled: settledAtBase(root, ledger, evidenceBase, history),
    targets,
    required: fallback ? SUITES : [...required],
    plans: history.plans.filter((p) => p.profile === 'release'),
    issues: history.issues,
    repairs: history.repairs,
  });
  const smokeRequired = !!(fallback || impact.smokeRequired || workflow?.smokeRequired || scope.smokeRequired);
  const effectiveTree = workflow ? repository(root, effective).tree : candidate.tree;
  const { smoke } = current;
  const smokeRuns =
    smoke?.phase === 'passed' &&
    smoke.repository.tree === effectiveTree &&
    smoke.repository.dirty === false &&
    SUITES.every((s) =>
      history.plans.some((p) => p.batchId === smoke.batchId && p.suite === s && p.profile === 'smoke')
    )
      ? smoke
      : undefined;
  const needsSmoke = smokeRequired && !smokeRuns;
  const resumeSmoke =
    needsSmoke &&
    smoke &&
    !smoke.stopped &&
    smoke.phase !== 'passed' &&
    (!smoke.runs.length || smoke.runs.some(pendingPlan)) &&
    smoke.runs.every((r) => pendingPlan(r) || (r.status === 'passed' && !r.cancelled && !r.superseded))
      ? smoke.batchId
      : undefined;
  const budgets = scope.missing.map((suite) => {
    const plan = makePlan({ batchId: 'preview', repository: candidate, base: evidenceBase }, suite, 'release', {});
    return { suite, tasks: plan.tasks.length, parameters: plan.parameters };
  });
  const evidence = history.batches
    .flatMap((b) => b.runs)
    .filter(
      (r) =>
        Object.values(scope.selected).includes(r.runId) ||
        (smokeRequired && smokeRuns?.runs.some((item) => item.runId === r.runId))
    )
    .map((r) => ({
      runId: r.runId,
      planDigest: r.planDigest,
      evidenceDigest: r.evidenceDigest,
      verified: r.verified,
      total: r.total,
      repository: ledger.plan(r.runId).repository,
      parameters: ledger.plan(r.runId).parameters,
      location: join(ledger.stateDir, 'runs', r.runId, 'evidence.json'),
    }));
  return {
    ...scope,
    ...(options.dispatch && { current }),
    eligible: scope.eligible && !needsSmoke,
    tag,
    targets,
    impact,
    workflow,
    evidenceBase,
    candidate: { ...candidate, dirty: false },
    worktree,
    smokeRequired,
    needsSmoke,
    resumeSmoke,
    smokeBatch: smokeRuns?.batchId,
    ignoredProofs: history.ignoredProofs,
    evidence,
    approvalRequired: !!(impact.required || workflow?.required),
    budgets,
    total: budgets.reduce((n, item) => n + item.tasks, 0),
  };
}

export function failure(ledger, failureId) {
  const { history } = readHistories(ledger, { issueIds: new Set([failureId]) });
  const issue = history.issues.find((i) => i.failureId === failureId);
  if (!issue) throw Object.assign(Error('Unknown failure ' + failureId), { exitCode: 2 });
  return {
    ...readFailure(ledger, history.batches, issue),
    repairs: history.repairs.filter((r) => r.failureId === failureId),
  };
}

function readFailure(ledger, batches, issue) {
  const run = batches.flatMap((b) => b.runs).find((r) => r.runId === issue.runId);
  const a = run.attempts.find((a) => a.identity.attemptId === issue.attemptId);
  const originals = {};
  if (a)
    for (const name of ['failure.json', 'reporter-failure.json', 'counterexample.json']) {
      const path = join(attemptDirectory(ledger.stateDir, a.identity), name);
      if (existsSync(path)) {
        const record = readJSON(path);
        if (digest(record.identity) !== digest(a.identity)) throw Error('Conflicting failure identity');
        originals[name] = record;
      }
    }
  return { issue, attempt: a, originals };
}

export function repair(root, ledger, records) {
  const batches = ledger.batches();
  const { base, head } = inspect(undefined, 'HEAD', root);
  const { history, replays } = readHistories(ledger, { batches, current: currentBatches(batches, base, head, root) });
  return ledger.transaction(() =>
    [records].flat().map((record) => {
      const issue = history.issues.find((i) => i.failureId === record.failureId);
      if (!issue || issue.failureId.startsWith('pending-'))
        throw Error('Reconcile the failure before recording a repair');
      const item = { ...record, repairId: id('repair'), at: Date.now() };
      delete item.priorRunIds;
      if (issue.kind !== 'failed') item.priorRunIds = history.batches.flatMap((b) => b.runs.map((r) => r.runId));
      for (const key of ['replay', 'recheck']) {
        if (item[key] == null) continue;
        const registered = replays();
        const replay = registered.find(
          (row) =>
            row.replayId === item[key] &&
            row.failureId === issue.failureId &&
            row.verified &&
            (key === 'recheck' || row.commit === (issue.kind === 'unresolved' ? issue.commit : item.commit))
        );
        if (!replay) throw Error('No matching verified replay');
        verifyReplayFiles(ledger, replay, item.classification === 'test-false-positive', history.batches, registered);
        item[key] = replay;
      }
      const { suites, impact } = repairScope(issue, item, root);
      if (issue.kind === 'unresolved') {
        const batch = history.batches.find((b) => b.runs.some((r) => r.runId === issue.runId));
        if (batch.issues.some((other) => other.attemptId === issue.attemptId && other.kind === 'failed'))
          throw Error('Risk acceptance cannot cover a known failure');
        const run = batch.runs.find((r) => r.runId === issue.runId);
        // Permanent loss authorizes a new plan only. The original attempt
        // remains unknown and may still deliver a late failure.
        run.superseded = true;
        ledger.save(batch);
      }
      ledger.append('repairs', item.repairId, item);
      const decisions = Object.fromEntries(
        SUITES.map((name) => [
          name,
          suites.includes(name)
            ? 'new evidence required'
            : history.plans.some((p) => p.suite === name && p.runId !== issue.runId && p.profile === 'release')
              ? 'check for reuse'
              : 'may resume unaffected plan',
        ])
      );
      return { failureId: item.failureId, repairId: item.repairId, decisions, impact };
    })
  );
}

export function approvedSuites(root, ledger, batch) {
  if (!batch.stopped) return undefined;
  const allowed = new Set(batch.suites);
  const { repairs } = readHistories(ledger, { issueIds: new Set(batch.issues.map((i) => i.failureId)) }).history;
  for (const issue of batch.issues) {
    const record = repairs.findLast((r) => r.failureId === issue.failureId);
    if (!record) return [];
    for (const suite of repairScope(issue, record, root).suites) allowed.delete(suite);
  }
  return [...allowed];
}
