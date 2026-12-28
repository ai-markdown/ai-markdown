import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { isAbsolute, join, normalize, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import * as contract from './soak-contract.mjs';
import { expectedGroupCount } from './coverage.mjs';
import { DOM_NODE_RANGE, NODE_RANGE, supportsNode } from './runtime.mjs';
import { testProblem } from './reporter.mjs';

class ReportedFailure extends Error {}
export function confirmedFailure(error) {
  return error instanceof contract.CoverageFailure || error instanceof ReportedFailure;
}

const root = fileURLToPath(new URL('../..', import.meta.url));
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const hash = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const text = (value) => typeof value === 'string' && !!value.trim();

export function digest(value) {
  return sha256(
    JSON.stringify(value, (_key, item) => {
      if (typeof item === 'number' && !Number.isFinite(item)) throw new Error('Non-finite value in soak record');
      return item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(
            Object.keys(item)
              .sort()
              .map((key) => [key, item[key]])
          )
        : item;
    })
  );
}

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function loadRequirements(directory, buildDigest) {
  const read = (file) => readFileSync(join(directory, file), 'utf8');
  const pnpm = /^pnpm@(\d+\.\d+\.\d+)/.exec(JSON.parse(read('package.json')).packageManager)?.[1];
  const nodeReference = read('.nvmrc').trim();
  check(pnpm && supportsNode(nodeReference) && hash(buildDigest), 'Invalid soak toolchain or build digest');
  const tool = (file) => read('scripts/soak/' + file);
  return {
    nodeReference,
    nodeRange: NODE_RANGE,
    domNodeRange: DOM_NODE_RANGE,
    pnpm,
    inventoryDigest: sha256(tool('test-inventory.json')),
    contractDigest: digest(
      [
        'soak-contract.mjs',
        'coverage.mjs',
        'profiles/release.json',
        'profiles/census.json',
        'profiles/latex.json',
        '../../packages/engine/src/components/incrementalParse/soakTelemetry.ts',
      ].map(tool)
    ),
    buildDigest,
  };
}

// Keep the verifier and the contracts it imported in the same revision while
// the controller runs. A later invocation reopens the actual candidate rules.
const pinned = loadRequirements(root, '0'.repeat(64));
export function requirements(directory, buildDigest) {
  check(hash(buildDigest), 'Invalid build digest');
  return resolve(directory) === resolve(root) ? { ...pinned, buildDigest } : loadRequirements(directory, buildDigest);
}

export class StaleRequirements extends Error {
  name = 'StaleRequirements';
}

export function verifyRequirements(plan) {
  // Historical plans can predate a budget or inventory change. They cannot
  // certify this release, but this difference alone is not artifact damage.
  const req = plan.requirements;
  check(
    plan.schemaVersion === 3 &&
      req &&
      hash(req.buildDigest) &&
      hash(req.inventoryDigest) &&
      hash(req.contractDigest) &&
      supportsNode(req.nodeReference) &&
      text(req.nodeRange) &&
      text(req.domNodeRange) &&
      typeof req.pnpm === 'string' &&
      /^\d+\.\d+\.\d+$/.test(req.pnpm),
    'Invalid plan requirements'
  );
  if (!same(req, requirements(root, req.buildDigest)))
    throw new StaleRequirements('Soak requirements differ from the current contract');
  // Diagnostic budgets are independent of the release contract. A change to
  // either fixed profile ages out its old reports without creating an incident.
  if (
    ['smoke', 'probe'].includes(plan.profile) &&
    plan.runKind === 'replay' &&
    !same(plan.parameters, contract.profileParameters(plan.profile))
  )
    throw new StaleRequirements('Diagnostic budget differs from the current profile');
  contract.validatePlan(plan);
  check(text(plan.batchId) && text(plan.runId), 'Missing soak plan identity');
}

function checkIdentity(plan, task, identity) {
  check(
    identity &&
      identity.planDigest === digest(plan) &&
      identity.runId === plan.runId &&
      identity.taskId === task.taskId &&
      text(identity.attemptId) &&
      text(identity.hostId) &&
      Number.isSafeInteger(identity.hostEpoch) &&
      identity.hostEpoch > 0 &&
      same(
        task,
        plan.tasks.find((t) => t.taskId === task.taskId)
      ),
    'Wrong soak dispatch identity or task'
  );
}

const parse = (data) => JSON.parse(data.toString('utf8'));
function read(dir, name) {
  check(lstatSync(dir).isDirectory(), 'Expected a regular attempt directory');
  const path = join(dir, name);
  check(lstatSync(path).isFile(), 'Expected a regular evidence file: ' + name);
  return readFileSync(path);
}

const checkedFiles = new Set(['events.jsonl', 'task.log', 'vitest.json', 'runtime.json']);
export const sidecars = ['failure.json', 'reporter-failure.json', 'counterexample.json'];

// Each independently written signal can survive a broken pipe, a truncated
// journal or a damaged sibling. Keep the first bound failure AND any anomaly.
export function readSignals(dir, identity, journal = true) {
  let failure, problem;
  const events = [];
  for (const path of sidecars) {
    if (!existsSync(join(dir, path))) continue;
    try {
      const item = parse(read(dir, path));
      check(same(item?.identity, identity), 'Mismatched failure receipt');
      check(text(item.message) || text(item.kind), 'Malformed failure receipt');
      failure ??= { path, message: String(item.message ?? item.kind).slice(0, 2048) };
    } catch (error) {
      problem ??= error;
    }
  }
  if (journal && existsSync(join(dir, 'events.jsonl'))) {
    try {
      const lines = read(dir, 'events.jsonl').toString('utf8').split('\n');
      // A missing newline can only supply a failure signal, never a
      // journal row or authority to complete an attempt.
      const tail = lines.pop();
      if (tail) {
        try {
          const item = JSON.parse(tail);
          if (item?.kind === 'failed' && same(item.identity, identity)) failure ??= { message: item.message };
        } catch {
          /* A writer may still be appending the last line. */
        }
      }
      for (const [i, line] of lines.entries()) {
        try {
          const event = JSON.parse(line);
          check(same(event?.identity, identity), 'Wrong event identity');
          if (event.kind === 'failed') failure ??= { message: event.message };
          check(event.seq === i + 1, 'Wrong event sequence');
          events.push(event);
        } catch (error) {
          problem ??= error;
        }
      }
    } catch (error) {
      problem ??= error;
    }
  }
  return { failure, problem, events };
}

function checkSidecars(dir) {
  check(!sidecars.some((name) => existsSync(join(dir, name))), 'Known failure in attempt');
}
function readSeal(identity, dir, status) {
  const receipt = parse(read(dir, 'attempt.json'));
  check(
    same(receipt.identity, identity) && receipt.status === status && receipt.groupGone === true,
    'Attempt identity, outcome or cleanup differs'
  );
  const allowed = status === 'failed' ? new Set([...checkedFiles, ...sidecars]) : checkedFiles;
  if (status !== 'failed') checkSidecars(dir);
  const files = new Map();
  for (const item of receipt.files) {
    check(allowed.has(item.path) && !files.has(item.path), 'Unexpected or duplicate attempt file');
    const bytes = read(dir, item.path);
    check(bytes.length === item.size && sha256(bytes) === item.sha256, 'Evidence hash mismatch: ' + item.path);
    files.set(item.path, bytes);
  }
  for (const name of allowed) check(files.has(name) === existsSync(join(dir, name)), 'Unbound evidence: ' + name);
  const log = files.get('task.log')?.toString('utf8');
  check(log && same(JSON.parse(log.split('\n', 1)[0]).identity, identity), 'Wrong task log identity');
  const journal = files.get('events.jsonl')?.toString('utf8');
  check(journal?.endsWith('\n'), 'Incomplete attempt events');
  const events = journal
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
  check(events?.length > 0 && events.length === receipt.lastSeq, 'Incomplete attempt events');
  for (const [i, event] of events.entries())
    check(same(event.identity, identity) && event.seq === i + 1, 'Wrong event identity or sequence');
  return { receipt, files, events, log };
}

// These results can close a process group but can never certify a plan.
export function verifyIncident(identity, dir, status) {
  check(['failed', 'invalid', 'unresolved'].includes(status), 'Unknown incident');
  const { receipt, events, files } = readSeal(identity, dir, status);
  check(
    events[0].kind === 'accepted' && events.at(-1).kind === 'stopped' && events.at(-1).status === status,
    'Missing incident termination'
  );
  let failed = events.some((event) => event.kind === 'failed');
  for (const name of sidecars) {
    if (!files.has(name)) continue;
    const item = parse(files.get(name));
    check(same(item?.identity, identity) && (text(item.message) || text(item.kind)), 'Invalid failure evidence');
    failed = true;
  }
  check(failed === (status === 'failed'), 'Inconsistent failure evidence');
  return receipt;
}

function sealed(plan, task, identity, dir, status) {
  const { receipt, files, events, log } = readSeal(identity, dir, status);
  const kinds = events.map((e) => e.kind);
  if (status === 'neverStarted') {
    check(
      same(kinds, ['neverStarted']) && files.size === 2 && receipt.exitCode === null && receipt.signal === null,
      'Invalid non-start receipt'
    );
  } else {
    check(
      kinds[0] === 'accepted' &&
        kinds.at(-1) === 'stopped' &&
        events.at(-1).status === status &&
        !kinds.includes('failed'),
      'Attempt was not finalized cleanly'
    );
    if (status === 'passed') {
      check(
        same(kinds, ['accepted', 'started', 'stopped']) &&
          receipt.exitCode === 0 &&
          receipt.signal === null &&
          !receipt.error,
        'Attempt did not exit cleanly'
      );
    } else {
      check(['interrupted', 'timeout', 'oom'].includes(status), 'Ineligible attempt: ' + status);
      const aborted = status === 'interrupted' && same(kinds, ['accepted', 'stopped']) && files.size === 2;
      const { exitCode, signal } = receipt;
      // No launcher result is possible if the worker was stopped before
      // admission. After launch, a signal and an exit code are exclusive.
      check(
        (exitCode === null || (Number.isSafeInteger(exitCode) && exitCode >= 0)) &&
          (signal === null || (typeof signal === 'string' && /^SIG[A-Z0-9]+$/.test(signal))) &&
          (exitCode === null || signal === null) &&
          (!aborted || (exitCode === null && signal === null)),
        'Invalid interrupted exit receipt'
      );
      check(
        !receipt.error &&
          (aborted || (same(kinds, ['accepted', 'started', 'stopping', 'stopped']) && events[2].status === status)),
        'Invalid interruption events'
      );
      if (status === 'oom')
        check(
          receipt.signal === 'SIGABRT' && /FATAL ERROR: .*Allocation failed - JavaScript heap out of memory/.test(log),
          'No evidence for oom'
        );
      // A stopped worker can lose the final report. Any originals it did
      // manage to write still belong to this attempt and may contain failures.
      for (const name of ['runtime.json', 'vitest.json'])
        if (files.has(name)) {
          const record = original(plan, task, identity, files, name);
          if (name === 'runtime.json') {
            verifyRuntime(plan, task, record);
            if (
              record.coverage.some(
                (group) => group.failed || group.numSkips || group.metrics?.defects || group.metrics?.snapshotFirings
              )
            )
              throw new contract.CoverageFailure('Failure in interrupted coverage');
            // An interruption may predate the last test. If afterAll did
            // persist every group, it cannot hide an already missed floor.
            const expected = expectedGroupCount(task.leg, record.environment);
            check(record.coverage.length <= expected, 'Unexpected interrupted group count');
            if (record.coverage.length === expected && record.coverage.every((group) => !group.interrupted)) {
              contract.validateTaskCoverage(plan, task, record);
              if (task.leg === 'latex' && contract.segmentCount(plan, 'latex') === 1)
                contract.checkLatexStreams(plan, [{ task, runtime: record }]);
            }
          } else {
            const expected = contract.expectedTests(plan, task.leg, task.shard, task.segment);
            for (const file of record.files) {
              if (!file.path?.endsWith('/' + contract.TASK_FILES[task.leg])) continue;
              for (const test of file.tests) {
                const problem = testProblem(test);
                if (problem && expected.some((names) => same(names, test.names)))
                  throw new ReportedFailure('Failure in interrupted report: ' + problem.message);
              }
            }
            check(
              record.reason !== 'failed' &&
                same(record.errors, []) &&
                record.files.every(
                  (file) =>
                    [file, ...file.suites, ...file.tests].every((t) => t.state !== 'failed' && same(t.errors, [])) &&
                    file.tests.every((t) => !t.attempts.includes('failed'))
                ),
              'Failure in interrupted report'
            );
          }
        }
    }
  }
  return { receipt, files, events };
}

function verifyRuntime(plan, task, runtime) {
  const req = plan.requirements;
  check(
    supportsNode(runtime.node, plan.suite) &&
      runtime.pnpm === req.pnpm &&
      runtime.buildDigest === req.buildDigest &&
      ['darwin', 'linux'].includes(runtime.platform) &&
      text(runtime.arch),
    'Unexpected Node, pnpm, platform or build'
  );
  check(
    runtime.suite === plan.suite &&
      same(runtime.task, task) &&
      isAbsolute(runtime.root) &&
      normalize(runtime.root) === runtime.root &&
      runtime.file === join(runtime.root, contract.TASK_FILES[task.leg]),
    'Incorrect test file or runtime task'
  );
  check(
    [runtime.userCpuMicros, runtime.systemCpuMicros, runtime.maxRssKiB].every((v) => Number.isSafeInteger(v) && v >= 0),
    'Missing worker resource measurements'
  );
}

function original(plan, task, identity, files, name) {
  check(files.has(name), 'Missing ' + name);
  const record = parse(files.get(name));
  const env = contract.taskEnvironment(plan, task.leg, task.shard, task.segment);
  check(same(record.identity, identity), 'Wrong original execution identity');
  check(same(record.environment, env), 'Wrong effective environment');
  return record;
}

function verifyLoaded(runtime, loaded) {
  // The test entry and shared generators are source imports. Public package
  // imports use their development exports, with extra hashed chunks allowed.
  const { suite, root } = runtime;
  const required = [
    'packages/engine/src/components/incrementalParse/soakTelemetry.ts',
    'packages/rehype-katex/dist/index.js',
    'packages/remark-mark-highlight/dist/index.js',
  ];
  if (suite !== 'engine')
    required.push(
      'tests/sessions/sessions.ts',
      'packages/engine/dist/index.dev.js',
      'packages/engine/dist/plugins/index.dev.js'
    );
  if (suite === 'react' || suite === 'vue')
    required.push(
      'tests/sessions/renderSessions.ts',
      'packages/core/dist/index.dev.js',
      'packages/core/dist/components/index.js',
      'packages/code-language-detector/dist/index.js'
    );
  const folders = [join(root, 'packages', suite, 'src') + '/'];
  for (const entry of required) {
    const base = entry.startsWith('tests/') ? 'tests/sessions' : entry.split('/').slice(0, 3).join('/');
    const prefix = join(root, base) + '/';
    if (!folders.includes(prefix)) folders.push(prefix);
  }
  check(
    Array.isArray(loaded) &&
      loaded.includes(runtime.file) &&
      new Set(loaded).size === loaded.length &&
      loaded.every((path) => normalize(path) === path && folders.some((folder) => path.startsWith(folder))),
    'Unexpected loaded workspace path'
  );
  for (const entry of required) check(loaded.includes(join(root, entry)), 'Missing loaded entry: ' + entry);
}

function results(plan, task, identity, files) {
  const runtime = original(plan, task, identity, files, 'runtime.json');
  const report = original(plan, task, identity, files, 'vitest.json');
  verifyRuntime(plan, task, runtime);
  check(report.reason === 'passed' && same(report.errors, []) && report.files?.length === 1, 'Unsuccessful Vitest run');
  const file = report.files[0];
  verifyLoaded(runtime, file.loaded);
  check(
    file.path === runtime.file &&
      [file, ...file.suites, ...file.tests].every((t) => t.state === 'passed' && same(t.errors, [])) &&
      file.tests.every((t) => same(t.attempts, ['passed'])),
    'Unexpected test module, status, error or retry'
  );
  const sorted = (names) => names.map((n) => JSON.stringify(n)).sort();
  const expected = contract.expectedTests(plan, task.leg, task.shard, task.segment);
  check(same(sorted(file.tests.map((t) => t.names)), sorted(expected)), 'Test inventory differs');
  contract.validateTaskCoverage(plan, task, runtime);
  return { task, runtime, report };
}

// Worker preflight, before the supervisor commits its immutable file index.
export function verifyResults(plan, task, identity, dir) {
  verifyRequirements(plan);
  checkIdentity(plan, task, identity);
  checkSidecars(dir);
  return results(plan, task, identity, new Map(['runtime.json', 'vitest.json'].map((name) => [name, read(dir, name)])));
}

export function verifyAttempt(plan, task, identity, dir) {
  verifyRequirements(plan);
  checkIdentity(plan, task, identity);
  const { receipt, files, events } = sealed(plan, task, identity, dir, 'passed');
  return { ...results(plan, task, identity, files), receipt, events };
}

export function verifyReceipt(plan, task, identity, dir, status) {
  verifyRequirements(plan);
  checkIdentity(plan, task, identity);
  check(['interrupted', 'neverStarted', 'timeout', 'oom'].includes(status), 'Receipt is not a confirmed interruption');
  return sealed(plan, task, identity, dir, status).receipt;
}

// The controller supplies every dispatch from its journal, never just a
// directory of successes. Offline verification cannot infer missing history.
export function verifyPlan(plan, attempts, onReceipt) {
  verifyRequirements(plan);
  const seen = new Set(),
    passed = new Map(),
    exhausted = new Set();
  for (const { identity, dir, status } of attempts) {
    check(identity && !seen.has(identity.attemptId), 'Duplicate or missing attempt');
    seen.add(identity.attemptId);
    const task = plan.tasks.find((t) => t.taskId === identity.taskId);
    check(task, 'Unknown task in dispatch index');
    checkIdentity(plan, task, identity);
    check(!passed.has(task.taskId), 'Reissued successful task');
    const { files, receipt } = sealed(plan, task, identity, dir, status);
    onReceipt?.(receipt);
    if (status === 'timeout' || status === 'oom') {
      check(!exhausted.has(task.taskId), 'Timeout/OOM retry exhausted');
      exhausted.add(task.taskId);
    }
    if (status !== 'passed') continue;
    passed.set(task.taskId, results(plan, task, identity, files));
  }
  check(passed.size === plan.tasks.length, 'Missing successful tasks');
  const records = plan.tasks.map((t) => passed.get(t.taskId));
  contract.validateCoverage(plan, records);
  return records;
}
