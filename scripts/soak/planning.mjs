import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { digest, requirements, verifyPlan } from './evidence.mjs';
import { LEGS, legSuite, profileParameters, profileShards, expandTasks, validatePlan } from './soak-contract.mjs';
import { allocate } from './seeds.mjs';
import { id, atomic, runDirectory, readJSON, attemptDirectory } from './ledger.mjs';

export function makePlan(batch, suite, profile, requirements) {
  const plan = {
    schemaVersion: 3,
    batchId: batch.batchId,
    runId: id(suite),
    suite,
    repository: batch.repository,
    base: batch.base,
    profile,
    runKind: profile === 'release' ? 'fresh' : 'replay',
    shards: profileShards[profile],
    seedBase: 9210500,
    shortSeedBase: 9212500,
    legs: LEGS.filter((leg) => legSuite(leg) === suite),
    parameters: profileParameters(profile),
    requirements,
  };
  plan.tasks = expandTasks(plan);
  return plan;
}

export function exportPlan(ledger, plan) {
  const path = join(runDirectory(ledger.stateDir, plan.runId), 'plan.json');
  if (existsSync(path)) {
    if (!same(plan, readJSON(path))) throw Error('Plan archive differs from original');
  } else atomic(path, plan);
}

export function commitPlans(ledger, batchId, root, buildDigest) {
  const required = requirements(root, buildDigest);
  ledger.transaction(() => {
    const batch = ledger.batch(batchId);
    if (batch.runs.length) return;
    if (!batch.suites.length || batch.paused || batch.stopped) throw Error('No authorized work');
    for (const suite of batch.suites) {
      const plan = makePlan(batch, suite, batch.profile, required);
      const keys = plan.profile === 'release' ? allocate(ledger.db, plan) : [];
      validatePlan(plan);
      ledger.addPlan(plan, keys);
      batch.runs.push({
        runId: plan.runId,
        suite,
        planDigest: digest(plan),
        total: plan.tasks.length,
        verified: 0,
        attempts: [],
        paused: false,
        status: 'pending',
      });
    }
    batch.phase = 'running';
    batch.buildDigest = buildDigest;
    ledger.save(batch);
  });
  const plans = ledger.batch(batchId).runs.map((r) => ledger.plan(r.runId));
  for (const plan of plans) exportPlan(ledger, plan);
  return plans;
}

export function attempts(stateDir, run) {
  return run.attempts.map(({ identity, status }) => ({ identity, status, dir: attemptDirectory(stateDir, identity) }));
}

export function archive(stateDir, plan, run) {
  const records = verifyPlan(plan, attempts(stateDir, run));
  const index = run.attempts.map(({ identity, status }) => ({
    identity,
    status,
    seal: digest(readJSON(join(attemptDirectory(stateDir, identity), 'attempt.json'))),
  }));
  const evidence = {
    schemaVersion: 3,
    plan,
    planDigest: digest(plan),
    index,
    coverage: records.map(({ task, runtime }) => ({ task, coverage: runtime.coverage })),
  };
  atomic(join(runDirectory(stateDir, plan.runId), 'evidence.json'), evidence);
  return digest(evidence);
}

export function verifyArchive(stateDir, runId, run) {
  const dir = runDirectory(stateDir, runId);
  const plan = readJSON(join(dir, 'plan.json'));
  const evidence = readJSON(join(dir, 'evidence.json'));
  if (
    plan.runId !== runId ||
    !same(plan, evidence.plan) ||
    digest(plan) !== evidence.planDigest ||
    evidence.schemaVersion !== 3
  )
    throw Error('Mismatched archive');
  if (
    run &&
    (run.status !== 'passed' ||
      run.evidenceDigest !== digest(evidence) ||
      run.planDigest !== digest(plan) ||
      !same(
        run.attempts.map(({ identity, status }) => ({ identity, status })),
        evidence.index.map(({ identity, status }) => ({ identity, status }))
      ))
  )
    throw Error('Archive does not match ledger');
  const items = evidence.index.map(({ identity, status, seal }) => {
    const dir = attemptDirectory(stateDir, identity);
    if (seal !== digest(JSON.parse(readFileSync(join(dir, 'attempt.json'), 'utf8'))))
      throw Error('Attempt receipt changed');
    return { identity, status, dir };
  });
  const records = verifyPlan(plan, items);
  if (
    !same(
      evidence.coverage,
      records.map(({ task, runtime }) => ({ task, coverage: runtime.coverage }))
    )
  )
    throw Error('Incorrect coverage index');
  return plan;
}
