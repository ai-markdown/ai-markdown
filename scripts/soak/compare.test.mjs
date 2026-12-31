/* global console */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SUITES, LEGS, expectedTests, taskEnvironment, validatePlan, seedKeys } from './soak-contract.mjs';
import { makePlan } from './planning.mjs';
import { newBatch } from './controller.mjs';
import { atomic, attemptDirectory, readJSON } from './ledger.mjs';
import { configure, estimate, limitHost, referenceTaskMs } from './scheduler.mjs';
import { sampleResources } from './resources.mjs';
import { importedSeeds } from './seeds.mjs';
import {
  archiveComparison,
  compare,
  comparison,
  comparisonOptions,
  checkParticipation,
  checkHosts,
  schedule,
  measurements,
  probeMeasurements,
} from './compare.mjs';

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

test('probes default to one local run and require distinct hosts for a paired comparison', () => {
  assert.deepEqual(schedule('probe'), ['local']);
  assert.throws(() => schedule('probe', 'local'));
  assert.deepEqual(schedule('probe', 'infra:2'), ['local', 'remote']);
  const row = (hostId, verified = 11) => ({ hosts: [{ hostId, verified }] });
  checkHosts([row('a'), row('b')]);
  assert.throws(() => checkHosts([row('a')]));
  assert.throws(() => checkHosts([row('a'), row('a')]));
  assert.throws(() => checkHosts([row('a'), row('b', 10)]));
});

test('only probes accept a local worker cap, independent of the SSH host limit', () => {
  const local = comparisonOptions(['probe', '--workers', '14']);
  assert.deepEqual(local, { profile: 'probe', workers: 14, host: undefined, modes: ['local'] });
  const paired = { ...local, host: 'infra:15', modes: ['local', 'remote'] };
  assert.deepEqual(comparisonOptions(['probe', '--workers', '14', '--host', 'infra:15']), paired);
  assert.deepEqual(comparisonOptions(['probe', '--host', 'infra:15', '--workers', '14']), paired);
  assert.deepEqual(comparisonOptions(['probe', '--host', 'infra:15']), { ...paired, workers: null });
  const host = { suggestion: 8 };
  limitHost(host, local.workers);
  assert.equal(host.slots, 8);
  for (const profile of ['smoke', 'baseline']) {
    assert.equal(comparisonOptions([profile]).workers, null);
    assert.throws(() => comparisonOptions([profile, '--workers', '2']));
  }
  for (const value of ['', '0', '-1', '1.5', '1e2', '9007199254740992'])
    assert.throws(() => comparisonOptions(['probe', '--workers', value]));
  for (const flag of ['--workers', '--host']) {
    assert.throws(() => comparisonOptions(['probe', flag]));
    assert.throws(() => comparisonOptions(['probe', flag, '1', flag, '2']));
  }
});

function probeFixture(t) {
  const stateDir = mkdtempSync(join(tmpdir(), 'soak-probe-'));
  t.after(() => rmSync(stateDir, { recursive: true, force: true }));
  const attempts = LEGS.map((leg) => ({
    status: 'passed',
    identity: { hostId: 'h', runId: 'test', taskId: leg + '-0-0', attemptId: 'a' },
  }));
  function timing({ identity }, workerMs, testMs, userCpuMicros = 900_000, systemCpuMicros = 300_500) {
    const dir = attemptDirectory(stateDir, identity);
    atomic(join(dir, 'attempt.json'), { durationMs: workerMs });
    atomic(join(dir, 'vitest.json'), { files: [{ durationMs: testMs }] });
    atomic(join(dir, 'runtime.json'), { userCpuMicros, systemCpuMicros });
  }
  for (const attempt of attempts) timing(attempt, 1000, 100.5);
  const batch = {
    profile: 'probe',
    phase: 'passed',
    issues: [],
    hosts: [{ hostId: 'h', slots: 14 }],
    runs: [{ attempts }],
  };
  return { stateDir, attempts, timing, batch, measure: (parsers) => probeMeasurements({ stateDir }, batch, parsers) };
}

test('only a clean archived probe publishes release hints and keeps the machine key out of the report', (t) => {
  const { stateDir, batch, measure } = probeFixture(t);
  const warn = t.mock.method(console, 'warn', () => {});
  const cache = join(stateDir, 'controller-cache');
  const { machineKey } = sampleResources();
  assert.match(machineKey, /^[a-f0-9]{64}$/);
  assert.equal(sampleResources().machineKey, machineKey);
  batch.repository = { commit: 'original', dirty: false };
  const [host] = batch.hosts;
  Object.assign(host, {
    alias: 'local',
    node: 'v24.22.3',
    resources: { machineKey, cores: 16, memory: 32 * 2 ** 30, available: 28 * 2 ** 30, disk: null },
  });
  const row = { ...measurements(batch, 'local', 100), ...measure() };
  const report = { measurements: [row] };
  const recheck = t.mock.fn(() => batch.repository);
  const probes = [{ batch, legs: row.legs, recheck }];
  assert(!JSON.stringify(report).includes(machineKey));

  const file = join(stateDir, 'comparison.json');
  writeFileSync(file, 'not a directory');
  assert.throws(() => archiveComparison(file, report, cache, probes));
  assert(!existsSync(cache));
  batch.repository.dirty = true;
  archiveComparison(stateDir, report, cache, probes);
  assert.deepEqual(readJSON(file), JSON.parse(JSON.stringify(report)));
  assert(!existsSync(cache));

  batch.repository.dirty = false;
  batch.profile = 'smoke';
  archiveComparison(stateDir, report, cache, probes);
  assert(!existsSync(cache));
  assert.equal(warn.mock.callCount(), 0);
  assert.equal(recheck.mock.callCount(), 0);

  batch.profile = 'probe';
  for (const current of [{ ...batch.repository, dirty: true }, { commit: 'other', dirty: false }, null]) {
    recheck.mock.mockImplementationOnce(() => {
      if (!current) throw Error('Checkout unavailable');
      return current;
    });
    archiveComparison(stateDir, report, cache, probes);
    assert(!existsSync(cache));
    assert.deepEqual(readJSON(file), JSON.parse(JSON.stringify(report)));
  }
  archiveComparison(stateDir, report, file, probes); // Unwritable cache does not invalidate the archive.
  assert.match(warn.mock.calls[0].arguments[0], /probe timing hints for local/);
  archiveComparison(stateDir, report, cache, probes);
  assert.equal(warn.mock.callCount(), 1);
  const worker = { ...host, hostId: 'release' };
  configure(worker, cache, host.slots);
  for (const suite of SUITES) {
    const plan = makePlan(batch, suite, 'release', {});
    for (const task of plan.tasks)
      assert.equal(estimate(worker, plan, task).expectedMs, row.legs[task.leg].releaseTaskMs);
  }
});

test('occupancy clips active parser time to the worker task window and rejects bad clocks', (t) => {
  const { attempts, measure, stateDir } = probeFixture(t);
  assert.equal(measure([]).occupancy, null);
  for (const { identity } of attempts) {
    const events = ['accepted', 'started', 'stopped'].map((kind, i) =>
      JSON.stringify({ identity, seq: i + 1, kind, at: new Date(i * 1000).toISOString() })
    );
    writeFileSync(join(attemptDirectory(stateDir, identity), 'events.jsonl'), events.join('\n') + '\n');
  }
  const parsers = [
    { startedAt: 500, endedAt: 1250 },
    { startedAt: 1750, endedAt: 2400 },
    { startedAt: 2100, endedAt: 3000 },
  ];
  assert.equal(measure([]).occupancy, 11 / 14);
  assert.equal(measure(parsers).occupancy, 11.5 / 14);
  assert.equal(measure([{ startedAt: 1500, endedAt: 1200 }]).occupancy, null);
});

test('eleven probes scale test duration under load and pay fixed overhead once per release task', (t) => {
  const { attempts, timing, batch, measure } = probeFixture(t);
  const result = measure();
  assert.equal(Object.keys(result.legs).length, 11);
  let total = 0;
  for (const leg of LEGS) {
    const { workerMs, testMs, cpuMs, releaseTaskMs } = result.legs[leg];
    assert.equal(workerMs, 1000);
    assert.equal(testMs, 100.5);
    assert.equal(cpuMs, 1200.5); // Combined CPU can exceed wall time.
    assert.ok(releaseTaskMs > workerMs);
    total += releaseTaskMs * (leg === 'latex' ? 56 : 14);
  }
  assert.equal(result.slotWorkMs, total);
  assert.equal(result.idealMs, Math.ceil(total / 14));
  assert.ok(result.projectedMs >= result.idealMs && result.projectedMs < total);
  batch.hosts[0].slots = 1;
  assert.equal(measure().projectedMs, total);
  const latex = attempts.find((a) => a.identity.taskId === 'latex-0-0');
  const { workerMs, testMs, releaseTaskMs } = result.legs.latex;
  timing(latex, workerMs, testMs, 2_401_000, 0);
  assert.equal(measure().legs.latex.releaseTaskMs, releaseTaskMs); // CPU time is diagnostic only.
  // The two loaded calibration probes predict one LaTeX segment each.
  timing(latex, 77_975, 76_447.829208);
  assert.equal(measure().legs.latex.releaseTaskMs, 2_170_708);
  timing(latex, 75_335, 73_910.64625);
  assert.equal(measure().legs.latex.releaseTaskMs, 2_098_614);
  // Preserve both 0/504 calibration estimates before adjusting the census speed.
  const census = attempts.find((a) => a.identity.taskId === 'census-0-0');
  timing(census, 121_291, 119_587.13625);
  assert.equal(measure().legs.census.rawReleaseTaskMs, 5_050_727);
  timing(census, 117_348, 115_759.612167);
  assert.equal(measure().legs.census.rawReleaseTaskMs, 4_889_011);
  for (const attempt of attempts) timing(attempt, 1100, 100.5);
  assert.equal(measure().slotWorkMs, total + 196 * 100);
});

test('census averages its test speed with the median of the seven other Engine legs before adding overhead', (t) => {
  const { attempts, timing, measure } = probeFixture(t);
  const attempt = (leg) => attempts.find((a) => a.identity.taskId === leg + '-0-0');
  // Set census to 50x and scanner to 150x, between oracle and math-preview in the fixture.
  const testMs = referenceTaskMs.census / (50 * 42.220451);
  timing(attempt('census'), 4000, testMs);
  timing(attempt('scanner'), 1000, referenceTaskMs.scanner / (150 * 73.552795));
  const row = measure();
  const { census } = row.legs;
  assert.equal(census.rawReleaseTaskMs, Math.round(4000 - testMs + referenceTaskMs.census / 50));
  assert.equal(census.releaseTaskMs, Math.round(4000 - testMs + referenceTaskMs.census / 100));
  assert.equal(census.speed, referenceTaskMs.census / census.releaseTaskMs);

  timing(attempt('census'), 5000, testMs);
  const slower = measure();
  assert.equal(slower.legs.census.releaseTaskMs, census.releaseTaskMs + 1000);
  assert.equal(slower.legs.census.rawReleaseTaskMs, census.rawReleaseTaskMs + 1000);
  assert.equal(slower.slotWorkMs, row.slotWorkMs + 14 * 1000);

  for (const leg of ['core', 'react', 'vue']) timing(attempt(leg), 1000, 1);
  assert.deepEqual(measure().legs.census, slower.legs.census);
  timing(attempt('latex'), 1000, 1); // A single fast Engine outlier leaves the median unchanged.
  assert.deepEqual(measure().legs.census, slower.legs.census);
});

test('probe throughput scales with slots while speed uses unrounded reference work per task', (t) => {
  const { attempts, timing, batch, measure } = probeFixture(t);
  const row = measure();
  // The v3.13.5 medians cover 14 tasks per leg except for 56 LaTeX segments.
  // Rounding each median to whole milliseconds first would add 28 ms.
  const referenceMs = 269_606_428;
  assert.equal(row.legs.react.referenceMinutes, 259_064.5 / 60_000);
  assert.equal(row.legs.latex.referenceMinutes, 2_134_661 / 60_000);
  for (const leg of LEGS) {
    const { referenceMinutes, speed, releaseTaskMs } = row.legs[leg];
    assert.equal(referenceMinutes, referenceTaskMs[leg] / 60_000, leg);
    assert.equal(speed, referenceTaskMs[leg] / releaseTaskMs, leg);
  }
  assert.equal(row.referenceMinutes, referenceMs / 60_000);
  assert.equal(row.speed, referenceMs / row.slotWorkMs);
  assert.equal(row.throughput, 14 * row.speed);

  batch.hosts[0].slots = 1;
  assert.deepEqual(measure(), {
    ...row,
    slots: 1,
    throughput: row.speed,
    idealMs: row.slotWorkMs,
    projectedMs: row.slotWorkMs,
  });

  const latex = attempts.find((a) => a.identity.taskId === 'latex-0-0');
  timing(latex, 1100, 100.5);
  const slower = measure();
  assert.equal(slower.referenceMinutes, row.referenceMinutes);
  assert.equal(slower.slotWorkMs, row.slotWorkMs + 56 * 100);
  assert.equal(slower.speed, referenceMs / slower.slotWorkMs);
});

test('probe estimates reject a discarded attempt even when its retry passed', (t) => {
  const { attempts, measure } = probeFixture(t);
  attempts.unshift({ status: 'timeout', identity: { ...attempts[0].identity, attemptId: 'first' } });
  assert.throws(measure, /without retries/);
});

test('probe estimates require one complete host and valid worker, module and CPU timings', (t) => {
  const { attempts, timing, measure } = probeFixture(t);
  const last = attempts.pop();
  assert.throws(measure, /probe/i);
  attempts.push(attempts[0]);
  assert.throws(measure, /probe/i);
  attempts[attempts.length - 1] = last;
  last.identity.hostId = 'other';
  assert.throws(measure, /probe/i);
  last.identity.hostId = 'h';
  for (const invalid of [
    [0, 100],
    [1000, 0],
    [1000, Number.MIN_VALUE], // A finite duration can still produce an infinite speed.
    [1000, 1001],
    [1000, undefined],
    [1000, 100, 0, 0],
    [1000, 100, -1, 100],
    [1000, 100, 100, 0.5],
    [1000, 100, Number.MAX_SAFE_INTEGER, 1],
  ]) {
    timing(last, ...invalid);
    assert.throws(measure, /probe/i);
  }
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
