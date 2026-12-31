import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { expectedGroupCount, hazardMarkers } from './coverage.mjs';
import { importedSeeds, initializeSeeds } from './seeds.mjs';
import {
  LEGS,
  SUITES,
  CoverageFailure,
  checkLatexStreams,
  expandTasks,
  expectedTests,
  familySeedKeys,
  legSuite,
  profileParameters,
  seedKeys,
  taskEnvironment,
  validateCoverage,
  validatePlan,
  validateTaskCoverage,
} from './soak-contract.mjs';

function fixture(profile = 'release', suite = 'engine') {
  const p = {
    schemaVersion: 3,
    batchId: 'batch',
    runId: 'run',
    suite,
    profile,
    runKind: profile === 'release' ? 'fresh' : 'replay',
    repository: { commit: 'head', tree: 'tree', dirty: profile === 'smoke' || profile === 'probe' },
    requirements: { fixture: true },
    seedBase: 9210500,
    shortSeedBase: 9212500,
    shards: { release: 14, baseline: 14, smoke: 2, probe: 1 }[profile],
    legs: LEGS.filter((leg) => legSuite(leg) === suite),
    parameters: profileParameters(profile),
  };
  p.tasks = expandTasks(p);
  validatePlan(p);
  return p;
}

test('release, standard smoke and host probes expand into complete suite plans', () => {
  const plans = SUITES.map((suite) => fixture('release', suite));
  const [engine] = plans;
  assert.deepEqual(
    plans.map((p) => p.tasks.length),
    [154, 14, 14, 14]
  );
  const tests = plans.flatMap((plan) => plan.tasks.flatMap((t) => expectedTests(plan, t.leg, t.shard, t.segment)));
  assert.equal(tests.length, 952);
  const counts = {
    fuzz: 3,
    dir: 1,
    scanner: 2,
    census: 4,
    oracle: 2,
    latex: 3,
    'math-preview': 2,
    state: 2,
    core: 1,
    react: 1,
    vue: 1,
  };
  let samples = 0;
  for (const plan of plans)
    for (const { leg, shard, segment } of plan.tasks) {
      const env = taskEnvironment(plan, leg, shard, segment);
      assert.equal(expectedGroupCount(leg, env), counts[leg]);
      const n = Number(env.FUZZ_RUNS);
      if (leg === 'census') continue;
      if (leg === 'oracle') samples += 2 * Number(env.ORACLE_RUNS);
      else if (leg === 'latex') samples += (2 * n + Number(env.SOAK_SHORT_RUNS)) / Number(env.SOAK_SEGMENTS);
      else if (leg === 'fuzz') samples += 2 * n + Math.floor(n / 4);
      else if (leg === 'scanner') samples += n + Math.floor(n / 2);
      else samples += n * counts[leg];
    }
  assert.equal(samples, 3529750);
  assert.equal(expectedTests(engine, 'oracle', 0).length, 39);
  assert.equal(engine.tasks.filter((t) => t.leg === 'latex').length, 56);
  assert.equal(engine.tasks.filter((t) => t.leg === 'census').length, 14);
  const oracle = taskEnvironment(engine, 'oracle', 13);
  assert.equal(oracle.ORACLE_RUNS, '20000');
  assert.equal(oracle.ORACLE_RAW, '1');
  const latex = taskEnvironment(engine, 'latex', 8, 3);
  assert.equal(latex.FUZZ_RUNS, '40000');
  assert.equal(latex.SOAK_SHORT_RUNS, '40000');
  assert.equal(latex.SOAK_SUPERVISED, '1');
  assert.equal(latex.SOAK_SEGMENT, '3');
  assert.equal(latex.SOAK_SEGMENTS, '4');
  assert.equal(latex.FUZZ_SEED, String(engine.seedBase + 408));
  assert.equal(latex.SOAK_SHORT_SEED, String(engine.shortSeedBase + 8));
  for (const profile of ['probe', 'smoke']) {
    const list = SUITES.map((s) => fixture(profile, s));
    assert.equal(list.flatMap((p) => p.tasks).length, profile === 'probe' ? 11 : 22);
    const env = taskEnvironment(list[0], 'census', 0);
    assert.equal(env.EXHAUSTIVE_RAW_FROZEN, '1');
    assert.equal(env.SOAK_SUPERVISED, '1');
    assert.throws(() => taskEnvironment(list[0], 'latex', 0, 1));
  }
});

test('only the timing probe samples a single partition of the release-depth census', () => {
  for (const [profile, shards, k, nameK] of [
    ['release', 14, '4', '3'],
    ['baseline', 14, '4', '3'],
    ['smoke', 2, '2', '2'],
    ['probe', 1, '4', '3'],
  ]) {
    const plan = fixture(profile);
    const tasks = plan.tasks.filter((t) => t.leg === 'census');
    assert.equal(tasks.length, shards);
    for (const { shard } of tasks) {
      const env = taskEnvironment(plan, 'census', shard);
      assert.equal(env.EXHAUSTIVE_K, k);
      assert.equal(env.EXHAUSTIVE_NAME_K, nameK);
      assert.equal(env.EXHAUSTIVE_SHARD, profile === 'probe' ? '0/504' : `${shard}/${shards}`);
    }
    assert.throws(() => validatePlan({ ...plan, shards: 504 }), /invalid plan identity/);
    if (profile === 'probe') {
      assert.throws(() => taskEnvironment(plan, 'census', 1), /invalid task coordinate/);
      plan.parameters.censusShards = 1;
      assert.throws(() => validatePlan(plan), /invalid probe parameter censusShards/);
    } else {
      plan.parameters.censusShards = 504;
      assert.throws(() => validatePlan(plan), /unexpected soak parameters/);
      assert.equal(taskEnvironment(plan, 'census', 0).EXHAUSTIVE_SHARD, `0/${shards}`);
    }
  }
});

test('calibration streams are reserved at both ends and existing registries upgrade without reopening old reports', (t) => {
  const known = importedSeeds([]);
  for (const family of ['soup', 'seam'])
    for (const n of [1, 60, 3000000, 3000059]) assert.ok(known.has(family + '/' + n));
  for (const key of [
    'seam/3100005',
    'seam/3100006',
    'hazard/2000000',
    'hazard/2000299',
    'benign/20401211',
    'hazard/20401212',
  ])
    assert.ok(known.has(key), key);
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(
    "CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE seeds(key TEXT PRIMARY KEY); INSERT INTO meta VALUES('seedImport','1'); INSERT INTO seeds VALUES('soup/42-old');"
  );
  const ledger = { db, transaction: (work) => work() };
  const noHistory = {
    [Symbol.iterator]() {
      throw Error('legacy reports reread');
    },
  };
  initializeSeeds(ledger, noHistory);
  initializeSeeds(ledger, noHistory);
  const migrated = new Set(
    db
      .prepare('SELECT key FROM seeds')
      .all()
      .map((r) => r.key)
  );
  assert.deepEqual(migrated, new Set([...known, 'soup/42-old']));
});

test('weakened budget, malformed identity, shuffled or partial task inventories cannot qualify', () => {
  for (const mutate of [
    (p) => (p.repository.dirty = true),
    (p) => (p.shards = 56),
    (p) => (p.runKind = 'replay'),
    (p) => p.tasks.splice(1, 1),
    (p) => p.tasks.reverse(),
    (p) => (p.tasks[1] = p.tasks[0]),
    (p) => p.legs.pop(),
    (p) => (p.parameters.oracle = 5000),
    (p) => (p.parameters.fuzz4Short = 39999),
    (p) => delete p.parameters.fuzz4Short,
    (p) => (p.parameters.fuzz4 = '40000'),
    (p) => (p.parameters.censusStride = 2),
    (p) => (p.parameters.references = 'conservative'),
    (p) => (p.parameters.fallbackOracleSample = 21),
    (p) => (p.parameters.censusK = 3),
    (p) => (p.parameters.extra = true),
  ]) {
    const p = fixture();
    mutate(p);
    assert.throws(() => validatePlan(p));
  }
});

test('seed reservations use actual generator families without charging cross-chunk or segments twice', () => {
  const p = fixture();
  const { seedBase: b, shortSeedBase: t } = p;
  const keys = seedKeys(p);
  assert.equal(keys.length, 14 * (2 + 1 + 2 + 2 + 3 + 2 + 2));
  assert.equal(keys.filter((k) => k === 'benign/' + b).length, 1);
  assert.deepEqual(familySeedKeys('census', b, 14), []);
  assert.deepEqual(familySeedKeys('oracle', 0, 2), ['benign/300', 'hazard/301', 'benign/301', 'hazard/302']);
  assert.deepEqual(familySeedKeys('math-preview', b, 1), ['positive/' + (b + 500), 'negative/' + ((b + 500) ^ 0x3344)]);
  assert.deepEqual(familySeedKeys('latex', b, 1), ['soup/' + (b + 400), 'seam/' + (b + 400)]);
  assert.deepEqual(familySeedKeys('latex', b, 1, t), ['soup/' + (b + 400), 'seam/' + (b + 400), 'seam/' + t]);
  for (const [leg, base] of [
    ['core', 300],
    ['react', 200],
    ['vue', 100],
  ])
    assert.deepEqual(familySeedKeys(leg, base, 1), ['session/1000']);
  assert.equal(familySeedKeys('vue', 2147482648, 100).at(-1), 'session/2147483647');
  for (const seedBase of [-1, 1.5, 2147482649, 4294967296, 20260824, 20260824 - 300, 20260824 - 200])
    assert.throws(() => seedKeys({ ...p, seedBase }));
  for (const shortSeedBase of [-1, 2147483635, b + 387, b + 413])
    assert.throws(() => seedKeys({ ...p, shortSeedBase }));
  seedKeys({ ...p, shortSeedBase: 2147483634 });
});

function sample(group, seed, start, n, metrics) {
  return {
    group,
    seed,
    start,
    numRuns: n,
    driven: n,
    numSkips: 0,
    failed: false,
    interrupted: false,
    fastCheck: '4.11.1',
    randomType: 'xorshift128plus',
    unbiased: false,
    digest: 'a'.repeat(64),
    metrics,
  };
}

test('missing evidence and measured failures are distinct, including skips on a green property', () => {
  const plan = fixture('probe', 'react');
  const [task] = plan.tasks;
  const row = sample('sessions', 9211300, 0, 15, {
    states: 130,
    blocks: 393,
    kept: 325,
    wasted: 10,
    footers: 25,
    borrowed: 2,
    previews: 17,
  });
  const record = { task, runtime: { coverage: [row] } };
  validateCoverage(plan, [record]);
  assert.throws(() => validateCoverage(plan, []), /missing/);
  assert.throws(() => validateCoverage(plan, [record, record]), /duplicate/);
  for (const corrupt of [
    { seed: 9211301 },
    { digest: 'x' },
    { numRuns: 14 },
    { driven: 14 },
    { start: 1 },
    { fastCheck: '4.10.0' },
    { randomType: 'mersenne' },
    { unbiased: true },
    { group: 'other' },
    { interrupted: true },
    { metrics: {} },
  ]) {
    assert.throws(
      () => validateTaskCoverage(plan, task, { coverage: [{ ...row, ...corrupt }] }),
      /invalid soak coverage/
    );
  }
  for (const corrupt of [{ failed: true }, { numSkips: 1 }, { metrics: { ...row.metrics, kept: 0 } }])
    assert.throws(() => validateTaskCoverage(plan, task, { coverage: [{ ...row, ...corrupt }] }), CoverageFailure);
});

function latexRecords(p, shard) {
  return p.tasks
    .filter((t) => t.leg === 'latex' && t.shard === shard)
    .map((task) => {
      const parts = p.profile === 'release' ? 4 : 1;
      const coverage = ['soup', 'seam', 'short'].map((group) => {
        const short = group === 'short';
        const budget = short ? p.parameters.fuzz4Short : p.parameters.fuzz4;
        const seed = (short ? p.shortSeedBase : p.seedBase + 400) + shard;
        const start = Math.floor((task.segment * budget) / parts);
        const n = Math.floor(((task.segment + 1) * budget) / parts) - start;
        // Segment zero deliberately reaches no branch. Every floor is a
        // property of one logical stream, not a fragment of it.
        const hits = parts === 4 && task.segment === 0 ? 0 : Math.floor(n / 5);
        const row = sample(group, seed, start, n, {
          samples: n,
          frames: 2 * n,
          rewinds: hits,
          frozeSamples: { defaults: hits, 'threshold-0/backoff-off': hits, 'threshold-0/backoff-on': hits },
          frozeWithoutDefinitionList: hits,
          seamSamples: { mathFlow: hits, disqualified: hits },
        });
        row.digest = String(task.segment).repeat(64);
        return row;
      });
      return { task, runtime: { coverage } };
    });
}

test('uneven LaTeX intervals never truncate the remainder and cannot cover for a missing group or stream', () => {
  const plan = fixture();
  plan.parameters.fuzz4 = 40003;
  plan.parameters.fuzz4Short = 40001;
  validatePlan(plan);
  const rows = latexRecords(plan, 3).reverse();
  for (const { task, runtime } of rows) validateTaskCoverage(plan, task, runtime);
  checkLatexStreams(plan, rows);
  assert.throws(() => checkLatexStreams(plan, []), /missing latex/);
  assert.throws(() => checkLatexStreams(plan, rows.slice(1)), /incomplete/);
  assert.throws(() => checkLatexStreams(plan, [...rows, rows[1]]), /duplicate/);
  const { task, runtime } = rows[0];
  const short = runtime.coverage[2];
  const digest = short.digest;
  short.digest = rows[1].runtime.coverage[2].digest;
  assert.throws(() => checkLatexStreams(plan, rows), /repeated interval/);
  short.digest = digest;
  const empty = rows.at(-1);
  delete empty.runtime.coverage[0].metrics.frozeSamples.defaults;
  assert.throws(() => validateTaskCoverage(plan, empty.task, empty.runtime), /missing or invalid defaults/);
  short.start--;
  assert.throws(() => validateTaskCoverage(plan, task, runtime), /input/);
  assert.throws(() => checkLatexStreams(plan, rows), /interval/);
  short.start++;
  runtime.coverage.pop();
  assert.throws(() => validateTaskCoverage(plan, task, runtime), /group count/);
});

test('an unreachable branch fails its own logical stream at all three calibrated budgets', () => {
  for (const profile of ['release', 'smoke', 'probe']) {
    const p = fixture(profile);
    for (const disable of [
      (m) => (m.frozeSamples.defaults = 0),
      (m) => (m.frozeSamples['threshold-0/backoff-on'] = 0),
      (m) => (m.frozeSamples['threshold-0/backoff-off'] = 0),
      (m) => (m.frozeWithoutDefinitionList = 0),
      (m) => (m.seamSamples.mathFlow = 0),
      (m) => (m.seamSamples.disqualified = 0),
      (m) => (m.rewinds = 0),
    ]) {
      const rows = latexRecords(p, 0);
      if (p.shards > 1) rows.push(...latexRecords(p, 1));
      checkLatexStreams(p, rows);
      for (const { task, runtime } of rows) if (task.shard === 0) disable(runtime.coverage[2].metrics);
      assert.throws(() => checkLatexStreams(p, rows), CoverageFailure);
    }
  }
});

test('cross-chunk checks both runs against the same independent schedule, including a stable input', () => {
  const plan = fixture('probe');
  const task = plan.tasks.find((t) => t.leg === 'fuzz');
  const seed = plan.seedBase;
  const totals = {
    frames: 1600,
    incrementalFrames: 500,
    repairedFrames: 5,
    taskReleased: 10,
    mathOff: { frames: 90, incrementalFrames: 5 },
  };
  const markerHits = Object.fromEntries(hazardMarkers.split(' ').map((key) => [key, 5]));
  const cross = {
    frames: 500,
    changes: 18,
    incremental: 80,
    baseline: { frames: 500, changes: 18, incremental: 50 },
    defaults: { frames: 500, changes: 18, incremental: 30 },
  };
  const attempt = (metrics, benign = totals, hits = markerHits) =>
    validateTaskCoverage(plan, task, {
      coverage: [
        sample('benign', seed, 0, 300, benign),
        sample('hazard', seed, 0, 300, { ...totals, markerHits: hits }),
        sample('cross-chunk', seed, 0, 75, metrics),
      ],
    });
  attempt(cross);
  attempt({
    ...cross,
    changes: 0,
    baseline: { ...cross.baseline, changes: 0 },
    defaults: { ...cross.defaults, changes: 0 },
  });
  const noSplice = { frames: cross.frames, changes: cross.changes, incremental: 0 };
  assert.throws(() => attempt({ ...noSplice, baseline: noSplice, defaults: noSplice }), CoverageFailure);
  assert.throws(() => attempt(cross, totals, { ...markerHits, taskBox: 0 }), CoverageFailure);
  for (const mode of ['baseline', 'defaults']) {
    const cell = cross[mode];
    for (const change of [{ frames: 499 }, { changes: 17 }])
      assert.throws(() => attempt({ ...cross, [mode]: { ...cell, ...change } }), CoverageFailure);
    assert.throws(() => attempt({ ...cross, [mode]: { ...cell, incremental: 501 } }), /invalid soak coverage/);
    assert.throws(() => attempt({ ...cross, [mode]: undefined }), /invalid soak coverage/);
  }
  for (const change of [{ incremental: 81 }, { frames: 74 }, { changes: 76 }])
    assert.throws(() => attempt({ ...cross, ...change }), /invalid soak coverage/);
  for (const change of [{ repairedFrames: 501 }, { taskReleased: 301 }])
    assert.throws(() => attempt(cross, { ...totals, ...change }), /invalid soak coverage/);
});

test('direction compares each targeted prefix once without requiring a target in every stream', () => {
  const plan = fixture('probe');
  const task = plan.tasks.find((t) => t.leg === 'dir');
  const attempt = (targetedPrefixes, targetedComparisons) =>
    validateTaskCoverage(plan, task, {
      coverage: [
        sample('futures', plan.seedBase + 100, 0, 300, {
          futures: 30,
          boundaries: 90,
          compared: 50,
          targetedPrefixes,
          targetedComparisons,
        }),
      ],
    });
  attempt(0, 0);
  attempt(10, 10);
  assert.throws(() => attempt(10, 9), CoverageFailure);
  assert.throws(() => attempt(10, 11), CoverageFailure);
  assert.throws(() => attempt(91, 91), /invalid soak coverage/);
  assert.throws(() => attempt(2, undefined), /invalid soak coverage/);
});

test('scanner enforces the skip and resume floors per grammar', () => {
  const plan = fixture('probe');
  const task = plan.tasks.find((t) => t.leg === 'scanner');
  const metrics = { scans: 800, skipped: [70, 90, 80, 100], resumed: [10, 11, 12, 13] };
  const attempt = (change) =>
    validateTaskCoverage(plan, task, {
      coverage: [
        sample('hazard', plan.seedBase + 200, 0, 100, { ...metrics, ...change }),
        sample('benign', plan.seedBase + 200, 0, 50, { ...metrics, resumed: [0, 0, 0, 0] }),
      ],
    });
  attempt({});
  assert.throws(() => attempt({ skipped: [60, 90, 80, 100] }), CoverageFailure);
  assert.throws(() => attempt({ resumed: [9, 11, 12, 13] }), CoverageFailure);
  assert.throws(() => attempt({ resumed: [10, 11, 12, [13]] }), /invalid soak coverage/);
});

test('state coverage bounds post-change counts by actual splices and preserves all floors', () => {
  const plan = fixture('probe');
  const task = plan.tasks.find((t) => t.leg === 'state');
  const seed = plan.seedBase + 600;
  const after = { rewrite: 6, config: 6, math: 6, labels: 6 };
  const session = { frames: 120, incremental: 13, after, undeclared: 3, rewinds: 3, withdrawn: 3, closed: 3 };
  const attempt = (change, frozeAgain = 6) =>
    validateTaskCoverage(plan, task, {
      coverage: [
        sample('sessions', seed, 0, 60, { ...session, ...change }),
        sample('replacements', seed, 0, 60, { frames: 300, replacedAfterFreeze: 10, frozeAgain }),
      ],
    });
  attempt({});
  for (const change of [{ incremental: 12 }, { after: { ...after, rewrite: 0 } }, { withdrawn: 2 }])
    assert.throws(() => attempt(change), CoverageFailure);
  assert.throws(() => attempt({}, 5), CoverageFailure);
  for (const change of [{ after: { ...after, math: 14 } }, { rewinds: 14 }, { closed: 121 }])
    assert.throws(() => attempt(change), /invalid soak coverage/);
});

test('oracle validates both actual seeds, independent totals, and strict blind, snapshot and splice floors', () => {
  const plan = fixture();
  const task = plan.tasks.find((t) => t.leg === 'oracle');
  const metrics = {
    probesRun: 114000,
    spliceableProbes: 100000,
    incrementalProbes: 75000,
    definitionChangingProbes: 10000,
    definitionChangingSplices: 5000,
    eligibleIncrementalProbes: 70000,
    spliceFloorBase: 90000,
    snapshotNodesCompared: 150000,
    snapshotPositions: 100000,
    documentsProbed: 5000,
    fullyBlindDocs: 599,
    defects: 0,
    snapshotFirings: 0,
    infoFindings: 12,
  };
  const benign = sample('benign', plan.seedBase + 300, 0, 20000, metrics);
  const hazard = sample('hazard', plan.seedBase + 301, 0, 20000, metrics);
  const attempt = (other) => validateTaskCoverage(plan, task, { coverage: [benign, other] });
  attempt(hazard);
  attempt({ ...hazard, metrics: { ...metrics, incrementalProbes: 50001, eligibleIncrementalProbes: 45001 } });
  assert.throws(() => attempt({ ...hazard, seed: benign.seed }), /input/);
  assert.throws(() => attempt({ ...hazard, driven: 5000 }), /incomplete/);
  for (const change of [
    { probesRun: 113999 },
    { probesRun: 102000 },
    { documentsProbed: 0 },
    { incrementalProbes: 100001 },
    { definitionChangingSplices: 10001, eligibleIncrementalProbes: 64999 },
    { definitionChangingSplices: undefined },
    { eligibleIncrementalProbes: 70001 },
    { incrementalProbes: 95001, eligibleIncrementalProbes: 90001 },
    { snapshotPositions: 100001 },
  ])
    assert.throws(() => attempt({ ...hazard, metrics: { ...metrics, ...change } }), /invalid soak coverage/);
  for (const change of [
    { defects: 1 },
    { snapshotFirings: 1 },
    { fullyBlindDocs: 600 },
    { snapshotNodesCompared: 100000 },
    // The unadjusted 50,000 / 90,000 would incorrectly clear the strict floor.
    { incrementalProbes: 50000, eligibleIncrementalProbes: 45000 },
    { snapshotPositions: 50000 },
  ])
    assert.throws(() => attempt({ ...hazard, metrics: { ...metrics, ...change } }), CoverageFailure);
});

test('census reconstructs owned ordinals, schedules and P2/P3 work for each band before accepting BFS', () => {
  const plan = fixture('probe');
  const task = plan.tasks.find((t) => t.leg === 'census');
  // Measured at release depths on partition 0/504. docs counts the full domain.
  const coverage = [
    {
      group: 'fragment',
      digest: '36487261d5d87bf20bdea54bd29fe6a5d484efd2c57e05553299417156830fc8',
      metrics: {
        docs: 1222980,
        ownedDocs: 2442,
        schedules: 237552,
        frames: 489756,
        incrementalFrames: 13359,
        catalog: ['baseline', 'defaults-all-on', 'def-list-only', 'display-only', 'no-orphan', 'defaults-no-orphan'],
        profiles: [
          '{"defListEnabled":false,"gfmTaskListItems":true,"mathFlow":true}',
          '{"defListEnabled":true,"gfmTaskListItems":true,"mathFlow":true}',
        ],
        p2Lineages: 79184,
        p2Frames: 163252,
        p3DocConfigs: 14652,
        boundaries: 1728,
        probes: 22563,
        positions: 5121,
        documentsProbed: 1728,
        fullyBlindDocs: 1341,
        nodesCompared: 10461,
        fired: 0,
        firedEngaged: 0,
        defects: 0,
      },
    },
    {
      group: 'name',
      digest: '5cc01643c1bb290bc9d038a4518040271d70f2eaebd9a5b12617691142091857',
      metrics: {
        docs: 305319,
        ownedDocs: 605,
        schedules: 100224,
        frames: 204078,
        incrementalFrames: 222,
        catalog: ['baseline', 'defaults-all-on', 'def-list-only', 'display-only', 'no-orphan', 'defaults-no-orphan'],
        profiles: [
          '{"defListEnabled":false,"gfmTaskListItems":true,"mathFlow":true}',
          '{"defListEnabled":true,"gfmTaskListItems":true,"mathFlow":true}',
        ],
        p2Lineages: 33408,
        p2Frames: 68026,
        p3DocConfigs: 3630,
        boundaries: 63,
        probes: 846,
        positions: 378,
        documentsProbed: 63,
        fullyBlindDocs: 36,
        nodesCompared: 630,
        fired: 0,
        firedEngaged: 0,
        defects: 0,
      },
    },
    {
      group: 'bfs-baseline',
      metrics: {
        widths: [1, 76, 3260],
        alphabet: 100,
        keep: 3,
        maxFrontier: 120000,
        visited: 7700,
        expanded: 3336,
        states: 2005,
        clamped: 0,
        undeclared: 0,
        seenValueCount: 108,
        pairs: 4204,
        reached: 2,
      },
    },
    {
      group: 'bfs-defList',
      metrics: {
        widths: [1, 76, 3242],
        alphabet: 100,
        keep: 3,
        maxFrontier: 120000,
        visited: 7700,
        expanded: 3318,
        states: 1996,
        clamped: 0,
        undeclared: 0,
        seenValueCount: 108,
        pairs: 4198,
        reached: 2,
      },
    },
  ];
  validateTaskCoverage(plan, task, { coverage });
  const release = fixture();
  release.parameters.censusShards = 504;
  assert.throws(() => validateTaskCoverage(release, task, { coverage }), /invalid soak coverage.*domain/);
  for (const field of ['ownedDocs', 'docs', 'frames', 'p2Frames', 'p2Lineages', 'p3DocConfigs', 'schedules']) {
    const changed = coverage.map((row) => ({ ...row, metrics: { ...row.metrics } }));
    changed[1].metrics[field]--;
    assert.throws(() => validateTaskCoverage(plan, task, { coverage: changed }), /invalid soak coverage/);
  }
  const [fragment, name, bfs, defList] = coverage;
  const profiles = fragment.metrics.profiles;
  const withProfiles = (profiles) =>
    validateTaskCoverage(plan, task, {
      coverage: [{ ...fragment, metrics: { ...fragment.metrics, profiles } }, name, bfs, defList],
    });
  withProfiles(profiles.map((s) => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(s)).reverse()))));
  for (const changed of [
    profiles.toReversed(),
    [profiles[1], profiles[1]],
    [profiles[0].replace('false', 'true'), profiles[1]],
    [profiles[0].replace('}', ',"referenceTaint":false}'), profiles[1]],
    [JSON.parse(profiles[0]), profiles[1]],
    ['{', profiles[1]],
    profiles.slice(1),
  ])
    assert.throws(() => withProfiles(changed), /invalid soak coverage.*domain/);
  for (const [band, change] of [
    [0, { boundaries: 0 }],
    [0, { probes: fragment.metrics.documentsProbed }],
    [1, { positions: 0 }],
    [1, { fired: name.metrics.probes + 1 }],
    [2, { visited: 7600 }],
    [2, { widths: [1, 76] }],
    [3, { keep: 2 }],
    [3, { maxFrontier: 100 }],
    [3, { expanded: 4000 }],
  ]) {
    const changed = coverage.map((r, i) => (i === band ? { ...r, metrics: { ...r.metrics, ...change } } : r));
    assert.throws(() => validateTaskCoverage(plan, task, { coverage: changed }), /invalid soak coverage/);
  }
  assert.throws(() => validateTaskCoverage(plan, task, { coverage: [name, fragment, bfs, defList] }), /groups/);
  assert.throws(() => validateTaskCoverage(plan, task, { coverage: [fragment, name, defList] }), /groups/);
  assert.throws(
    () => validateTaskCoverage(plan, task, { coverage: [{ ...fragment, digest: name.digest }, name, bfs, defList] }),
    /domain/
  );
  for (const [band, change] of [
    [0, { incrementalFrames: 0 }],
    [1, { defects: 1 }],
    // With six configurations, the name band's 1% floor is just over 36 (305319 / 504 * 6 * 0.01).
    [1, { boundaries: 36, documentsProbed: 36, probes: 468, fullyBlindDocs: 0 }],
    [1, { fullyBlindDocs: name.metrics.documentsProbed }],
    [2, { reached: 1 }],
    [3, { clamped: 1 }],
  ]) {
    const changed = coverage.map((r, i) => (i === band ? { ...r, metrics: { ...r.metrics, ...change } } : r));
    assert.throws(() => validateTaskCoverage(plan, task, { coverage: changed }), CoverageFailure);
  }
});
