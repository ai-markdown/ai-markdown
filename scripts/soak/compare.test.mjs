import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SUITES, LEGS, expectedTests, taskEnvironment, validatePlan, seedKeys } from './soak-contract.mjs';
import { makePlan } from './planning.mjs';
import { newBatch } from './controller.mjs';
import { importedSeeds } from './seeds.mjs';
import { compare, comparison, checkParticipation, checkHosts, schedule, measurements } from './compare.mjs';

test('fixed serial and concurrent controls retain every release budget, with whole streams only', () => {
  const repo = { commit: 'test', tree: 'tree', dirty: false };
  const batch = newBatch(repo, null, SUITES, 'baseline');
  const keys = importedSeeds([]);
  const plans = SUITES.map((suite) => {
    const plan = makePlan(batch, suite, 'baseline', { fixture: true });
    validatePlan(plan);
    assert.equal(plan.runKind, 'replay');
    const release = makePlan(batch, suite, 'release', { fixture: true });
    assert.deepEqual(plan.parameters, release.parameters);
    for (const key of seedKeys(plan)) assert.ok(keys.has(key), key);
    assert.throws(() => validatePlan({ ...plan, profile: 'release' }));
    assert.throws(() => validatePlan({ ...plan, seedBase: 22 }));
    return plan;
  });
  const tasks = plans.flatMap((p) => p.tasks);
  assert.equal(tasks.length, 154);
  assert.equal(plans.flatMap((p) => p.tasks.flatMap((t) => expectedTests(p, t.leg, t.shard, t.segment))).length, 826);
  for (const leg of LEGS) assert.equal(tasks.filter((t) => t.leg === leg && t.segment === 0).length, 14);
  assert.equal(taskEnvironment(plans[0], 'latex', 13).SOAK_SEGMENTS, '1');
  assert.equal(taskEnvironment(plans[0], 'latex', 13).SOAK_SHORT_RUNS, '40000');
  assert.equal(taskEnvironment(plans[0], 'census', 13).EXHAUSTIVE_SHARD, '13/14');
  assert.equal(taskEnvironment(plans[0], 'math-preview', 0).SOAK_SUPERVISED, '1');
});

test('different dispatch order is allowed, different output or checkout is rejected', () => {
  const a = { tasks: { a: 'first', b: 'second' }, tests: 2, repository: 'origin' };
  const b = { ...a, tasks: { b: 'second', a: 'first' } };
  assert.equal(compare(a, b).tasks, 2);
  assert.throws(() => compare(a, { ...b, repository: 'new' }), /inputs/);
  assert.throws(() => compare(a, { ...b, tasks: { a: 'changed', b: 'second' } }), /differ: a/);
  assert.throws(() => comparison({}, { profile: 'release', phase: 'passed' }), /Incomplete/);
  assert.throws(() => comparison({}, { profile: 'baseline', phase: 'failed' }), /Incomplete/);
});

test('the optional version comparison repeats every leg and rejects a loopback alias', () => {
  assert.throws(() => schedule('probe'));
  assert.throws(() => schedule('probe', 'local'));
  assert.deepEqual(schedule('probe', 'infra:2'), ['local', 'remote']);
  const row = (hostId, verified = 11) => ({ hosts: [{ hostId, verified }] });
  checkHosts([row('a'), row('b')]);
  assert.throws(() => checkHosts([row('a'), row('a')]));
  assert.throws(() => checkHosts([row('a'), row('b', 10)]));
});

test('SSH comparisons require explicit opt-in, three alternating pairs and both workers', () => {
  assert.deepEqual(schedule('smoke'), ['serial', 'parallel']);
  assert.deepEqual(schedule('baseline'), ['serial', 'parallel']);
  assert.throws(() => schedule('release'));
  assert.throws(() => schedule('baseline', 'test-host'));
  assert.throws(() => schedule('smoke', 'local:3'));
  assert.deepEqual(schedule('smoke', 'test-host'), [
    'local',
    'distributed',
    'distributed',
    'local',
    'local',
    'distributed',
  ]);
  const batch = {
    batchId: 'batch',
    startedAt: 0,
    phase: 'passed',
    issues: [],
    hosts: [
      { alias: 'local', hostId: 'a', prepareMs: 20 },
      { alias: 'second', hostId: 'b', prepareMs: 28 },
    ],
    runs: [
      {
        attempts: [
          { alias: 'local', identity: { hostId: 'a' }, startedAt: 10, endedAt: 21, status: 'interrupted' },
          { alias: 'local', identity: { hostId: 'a' }, startedAt: 22, endedAt: 72, status: 'passed' },
          {
            alias: 'second',
            identity: { hostId: 'b' },
            startedAt: 29,
            endedAt: 80,
            status: 'passed',
            transferMs: 14,
            reconcileMs: 5,
          },
        ],
      },
    ],
  };
  const row = measurements(batch, 'distributed', 999, 100);
  checkParticipation(row);
  assert.equal(row.elapsedMs, 100);
  assert.equal(row.tailMs, 28);
  assert.equal(row.discardedMs, 11);
  assert.equal(row.hosts[1].transferMs, 14);
  assert.equal(row.hosts[1].reconcileMs, 5);
  assert.throws(() => checkParticipation({ ...row, mode: 'serial' }));
  assert.throws(() => checkParticipation({ ...row, overlap: false }));
  assert.throws(() => checkParticipation({ ...row, hosts: [row.hosts[0], row.hosts[0]] }));
  batch.runs[0].attempts[2].startedAt = 72;
  assert.throws(() => checkParticipation(measurements(batch, 'distributed', 999, 100)));
});
