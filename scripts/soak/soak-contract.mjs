import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { checkGroups, checkLatexStreams } from './coverage.mjs';

export const TASK_FILES = {
  fuzz: 'packages/engine/src/components/incrementalParse/spliceFuzz.test.ts',
  dir: 'packages/engine/src/components/incrementalParse/boundaryDirection.test.ts',
  scanner: 'packages/engine/src/components/collectDefLabels.fuzz.test.ts',
  census: 'packages/engine/src/components/incrementalParse/spliceExhaustive.test.ts',
  oracle: 'packages/engine/src/components/incrementalParse/oracleConformance.test.ts',
  latex: 'packages/engine/src/preprocessors/latexEntryEquivalence.fuzz.test.ts',
  'math-preview': 'packages/engine/src/preprocessors/mathPreview.fuzz.test.ts',
  state: 'packages/engine/src/components/incrementalParse/stateSequences.fuzz.test.ts',
  core: 'packages/core/src/sessions.fuzz.test.ts',
  react: 'packages/react/src/components/renderSessions.fuzz.test.tsx',
  vue: 'packages/vue/src/renderSessions.fuzz.test.ts',
};
export const LEGS = Object.keys(TASK_FILES);
/** The legs of one package. A change is soaked by the suites that load it. */
export const legSuite = (leg) => TASK_FILES[leg].split('/')[1];
export const SUITES = [...new Set(LEGS.map(legSuite))];

const OFFSETS = {
  fuzz: 0,
  dir: 100,
  scanner: 200,
  oracle: 300,
  latex: 400,
  'math-preview': 500,
  state: 600,
  core: 700,
  react: 800,
  vue: 900,
};
/** Which parameter holds the sample count of a leg that reads FUZZ_RUNS. */
const RUNS = {
  fuzz: 'fuzz1',
  dir: 'fuzz2',
  scanner: 'fuzz3',
  latex: 'fuzz4',
  'math-preview': 'fuzz5',
  state: 'fuzz6',
  core: 'fuzz7',
  react: 'fuzz8',
  vue: 'fuzz9',
};
export const integer = (value, min = 1, max = 100) => Number.isInteger(value) && value >= min && value <= max;

const inventory = JSON.parse(readFileSync(new URL('./test-inventory.json', import.meta.url), 'utf8'));
const MAX_SEED = 2147483647;
const profiles = new Map(
  ['release', 'smoke', 'probe'].map((name) => [
    name,
    JSON.parse(readFileSync(new URL('./profiles/' + name + '.json', import.meta.url), 'utf8')),
  ])
);

// The development comparison consumes the release budgets twice. Its fixed
// inputs and unsplit streams can never supply a fresh release run.
profiles.set('baseline', { ...profiles.get('release'), name: 'baseline', requireFresh: false });
export const profileShards = Object.freeze({ release: 14, baseline: 14, smoke: 2, probe: 1 });

function profileRules(profile) {
  const rules = profiles.get(profile);
  if (
    !rules ||
    rules.name !== profile ||
    !isDeepStrictEqual(LEGS, rules.requiredLegs) ||
    !isDeepStrictEqual([...LEGS].sort(), Object.keys(inventory).sort())
  )
    throw new Error('invalid soak profile or inventory');
  return rules;
}

export function profileParameters(profile) {
  const rules = profileRules(profile);
  return Object.fromEntries(
    Object.entries(rules.parameters).map(([name, rule]) => [name, rule.equals ?? rule.minimum ?? rule.maximum])
  );
}

export function segmentCount(plan, leg) {
  return leg === 'latex' && plan.profile === 'release' ? 4 : 1;
}

/** Each ordinal is local to a logical shard. Never derive seeds from the segment number. */
export function expandTasks(plan) {
  const tasks = [];
  for (const leg of plan.legs) {
    for (let shard = 0; shard < plan.shards; ++shard) {
      for (let segment = 0; segment < segmentCount(plan, leg); ++segment) {
        tasks.push({ taskId: [leg, shard, segment].join('-'), leg, shard, segment });
      }
    }
  }
  return tasks;
}

function checkedSeed(n, max = MAX_SEED) {
  if (!integer(n, 0, max)) throw new Error('invalid soak seed: ' + n);
  return n;
}

export const PINNED_SEED_KEYS = ['benign/20260824', 'hazard/20260825'];

/** For pre-short-group registrations only, omit shortSeedBase. Legacy ranges can cover 100 shards. */
export function familySeedKeys(leg, seedBase, shards, shortSeedBase) {
  if (!LEGS.includes(leg) || !integer(shards)) throw new Error('invalid seed reservation range');
  checkedSeed(seedBase, 2147482648);
  if (leg === 'census') return [];
  const keys = [];
  const reserve = (family, n) => keys.push(family + '/' + checkedSeed(n));
  for (let i = 0; i < shards; ++i) {
    const s = checkedSeed(seedBase + OFFSETS[leg] + i);
    switch (leg) {
      case 'fuzz':
      case 'scanner':
      case 'oracle':
        // Cross-chunk deliberately reuses benign base documents. Only the assertion differs.
        reserve('benign', s);
        reserve('hazard', leg === 'oracle' ? s + 1 : s);
        break;
      case 'core':
      case 'react':
      case 'vue':
        reserve('session', s);
        break;
      case 'latex':
        reserve('soup', s);
        reserve('seam', s);
        if (shortSeedBase !== undefined) reserve('seam', checkedSeed(shortSeedBase) + i);
        break;
      case 'math-preview':
        reserve('positive', s);
        reserve('negative', s ^ 0x3344);
        break;
      case 'state':
        reserve('state', s);
        reserve('replacement', s);
        break;
      case 'dir':
        reserve('dir', s);
        break;
    }
  }
  return keys;
}

export function seedKeys(plan) {
  checkedSeed(plan.seedBase, 2147482648);
  checkedSeed(plan.shortSeedBase, MAX_SEED - plan.shards + 1);
  const keys = plan.legs.flatMap((leg) => familySeedKeys(leg, plan.seedBase, plan.shards, plan.shortSeedBase));
  if (new Set(keys).size !== keys.length || keys.some((key) => PINNED_SEED_KEYS.includes(key)))
    throw new Error('duplicate or pinned soak seed');
  return keys;
}

export function validatePlan(plan) {
  const {
    schemaVersion,
    batchId,
    runId,
    suite,
    profile,
    runKind,
    repository,
    shards,
    parameters: p,
    requirements,
    tasks,
  } = plan;
  const rules = profileRules(profile);
  const legs = LEGS.filter((leg) => legSuite(leg) === suite);
  if (
    schemaVersion !== 3 ||
    ![batchId, runId, repository?.commit, repository?.tree].every((x) => typeof x === 'string' && x.length) ||
    !SUITES.includes(suite) ||
    !isDeepStrictEqual(plan.legs, legs) ||
    shards !== profileShards[profile] ||
    runKind !== (rules.requireFresh ? 'fresh' : 'replay') ||
    !requirements ||
    typeof requirements !== 'object' ||
    Array.isArray(requirements) ||
    !Object.keys(requirements).length ||
    typeof repository.dirty !== 'boolean' ||
    (rules.requireCleanTree && repository.dirty)
  )
    throw new Error('invalid plan identity, suite or profile');
  if (!p || typeof p !== 'object' || !isDeepStrictEqual(Object.keys(p).sort(), Object.keys(rules.parameters).sort()))
    throw new Error('incomplete or unexpected soak parameters');
  for (const [key, rule] of Object.entries(rules.parameters)) {
    if (
      ('equals' in rule && p[key] !== rule.equals) ||
      (('minimum' in rule || 'maximum' in rule) && !integer(p[key], rule.minimum ?? 1, rule.maximum ?? MAX_SEED))
    )
      throw new Error('invalid ' + profile + ' parameter ' + key);
  }
  if (profile !== 'release' && (plan.seedBase !== 9210500 || plan.shortSeedBase !== 9212500))
    throw new Error('diagnostic plans require fixed replay seeds');
  seedKeys(plan);
  if (!isDeepStrictEqual(expandTasks(plan), tasks)) throw new Error('incorrect task inventory or segmentation');
}

export function taskEnvironment(plan, leg, shard, segment = 0) {
  const p = plan.parameters;
  const parts = segmentCount(plan, leg);
  if (!LEGS.includes(leg) || !integer(shard, 0, plan.shards - 1) || !integer(segment, 0, parts - 1))
    throw new Error('invalid task coordinate');
  const environment = {
    NODE_ENV: 'test',
    SOAK_PROFILE: plan.profile,
    SOAK_HEARTBEAT: '30',
    SOAK_SUPERVISED: '1',
    FALLBACK_ORACLE_SAMPLE: String(p.fallbackOracleSample),
    INCREMENTAL_REFERENCES: p.references,
  };
  if (leg === 'census') {
    return {
      ...environment,
      EXHAUSTIVE_K: String(p.censusK),
      EXHAUSTIVE_STRIDE: String(p.censusStride),
      EXHAUSTIVE_NAME_K: String(p.censusNameK),
      EXHAUSTIVE_NAME_STRIDE: String(p.censusNameStride),
      EXHAUSTIVE_CONFIG_MODE: p.censusConfigMode,
      // The single probe task samples one partition of the full-depth grammar.
      EXHAUSTIVE_SHARD: shard + '/' + (plan.profile === 'probe' ? p.censusShards : plan.shards),
      EXHAUSTIVE_RAW_FROZEN: '1',
      EXHAUSTIVE_BFS_DEPTH: '2',
      EXHAUSTIVE_BFS_KEEP: '3',
      EXHAUSTIVE_BFS_MAX_FRONTIER: '120000',
      EXHAUSTIVE_ROTATE_SALT: '0',
    };
  }
  const seed = String(checkedSeed(plan.seedBase + OFFSETS[leg] + shard));
  if (leg === 'oracle') return { ...environment, ORACLE_RAW: '1', ORACLE_RUNS: String(p.oracle), ORACLE_SEED: seed };
  if (leg === 'latex') {
    Object.assign(environment, {
      SOAK_SEGMENTS: String(parts),
      SOAK_SEGMENT: String(segment),
      SOAK_SHORT_SEED: String(checkedSeed(plan.shortSeedBase + shard)),
      SOAK_SHORT_RUNS: String(p.fuzz4Short),
    });
  }
  return { ...environment, FUZZ_RUNS: String(p[RUNS[leg]]), FUZZ_SEED: seed };
}

// The independent inventory is expanded from the plan, never inferred from a test report.
export function expectedTests(plan, leg, shard, segment = 0) {
  const env = taskEnvironment(plan, leg, shard, segment);
  const values = {
    ...plan.parameters,
    runs: env.FUZZ_RUNS,
    seed: env.FUZZ_SEED,
    shortRuns: env.SOAK_SHORT_RUNS,
    shortSeed: env.SOAK_SHORT_SEED,
  };
  return inventory[leg].map((names) =>
    names.map((name) =>
      name.replace(/\{(\w+)\}/g, (_, key) => {
        if (values[key] === undefined) throw new Error('Unknown inventory parameter ' + key);
        return String(values[key]);
      })
    )
  );
}

export { CoverageFailure, checkLatexStreams } from './coverage.mjs';

export function validateTaskCoverage(plan, task, runtime) {
  const { leg, shard, segment } = task;
  checkGroups(plan, task, taskEnvironment(plan, leg, shard, segment), runtime?.coverage);
}

export function validateCoverage(plan, records) {
  validatePlan(plan);
  const pending = new Map(plan.tasks.map((task) => [task.taskId, task]));
  for (const { task, runtime } of records) {
    if (!task || !isDeepStrictEqual(pending.get(task.taskId), task))
      throw new Error('duplicate or unexpected task coverage');
    pending.delete(task.taskId);
    validateTaskCoverage(plan, task, runtime);
  }
  if (pending.size) throw new Error('missing task coverage');
  if (plan.legs.includes('latex')) checkLatexStreams(plan, records);
}
