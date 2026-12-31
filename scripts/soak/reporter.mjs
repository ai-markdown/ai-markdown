/* global process */
// The test process and the reporter each write their own copy of the identity.
// Never stamp a received file with the identity of its destination.
import { closeSync, fsyncSync, openSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Keep the first example of each known KaTeX warning immediately. Limit
// memory even for generated text and pass through all unrecognized output.
export function aggregateWarnings(output) {
  const warn = output.warn;
  const counts = new Map();
  const known =
    /^LaTeX-incompatible input and strict mode is set to 'warn': .+ \[(unicodeTextInMathMode|mathVsTextAccents|unknownSymbol)\]$/;
  output.warn = function (...args) {
    const [message] = args;
    if (args.length === 1 && typeof message === 'string' && message.length <= 1024 && known.test(message)) {
      const count = counts.get(message);
      if (count) {
        counts.set(message, count + 1);
        return;
      }
      if (counts.size < 128) counts.set(message, 1);
    }
    return warn.apply(this, args);
  };
  return () => {
    output.warn = warn;
    for (const [message, count] of counts)
      if (count > 1) warn.call(output, '[soak] ' + count + ' occurrences: ' + message);
  };
}

export function writeRecord(dir, name, value) {
  const file = join(dir, name);
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify(value) + '\n', { flag: 'wx', flush: true, mode: 0o600 });
  renameSync(temp, file);
  const fd = openSync(dir, 'r');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

// Keep the first failing input before shrinking. Later failing properties
// must not replace its diagnostic with a different group's counterexample.
export function failureRecorder(dir, identity) {
  let first;
  let shrunk = false;
  return (record) => {
    if (
      record.kind === 'counterexample' &&
      !shrunk &&
      (!first || (first.group === record.group && first.seed === record.seed))
    ) {
      writeRecord(dir, 'counterexample.json', { ...record, identity });
      shrunk = true;
    }
    if (first) return;
    writeRecord(dir, 'failure.json', { ...record, identity });
    first = { group: record.group, seed: record.seed };
  };
}

export function readEnvironment(expected) {
  const env = {};
  for (const key of Object.keys(expected)) {
    env[key] = process.env[key];
    if (env[key] !== expected[key]) throw new Error(`soak effective environment mismatch: ${key}`);
  }
  for (const key of Object.keys(process.env)) {
    if (
      key !== 'SOAK_TASK' &&
      /^(EXHAUSTIVE_|FUZZ_|ORACLE_|INCREMENTAL_|MATH_PREVIEW_|SOAK_|FALLBACK_ORACLE_SAMPLE$)/.test(key) &&
      !Object.hasOwn(expected, key)
    )
      throw new Error(`undeclared soak environment: ${key}`);
  }
  return env;
}

function errors(list = []) {
  return list.map((e) => ({
    name: e?.name ?? e?.nameStr ?? 'Error',
    message: e?.message ?? String(e),
    stack: e?.stack,
  }));
}

function result(test) {
  const names = [test.name];
  for (let p = test.parent; p.type === 'suite'; p = p.parent) names.unshift(p.name);
  const value = test.result();
  return { names, state: value.state, errors: errors(value.errors), attempts: test.attempts().map((a) => a.state) };
}

// Vite resolves the workspace imports before Node sees them. Record actual
// resolved files, including the development entry points and shared sources.
function workspaceFiles(module) {
  const loaded = new Set();
  for (const { file } of module.viteEnvironment.moduleGraph.idToModuleMap.values()) {
    if (file && !file.includes('/node_modules/') && /\/(?:packages\/[^/]+\/(?:src|dist)|tests\/sessions)\//.test(file))
      loaded.add(realpathSync(file));
  }
  return [...loaded].sort();
}

// Used both for the immediate failure sidecar and for a sealed test report
// recovered after an interruption that lost the sidecar.
export function testProblem(test) {
  if (test.state !== 'failed') return;
  return test.errors.find((e) => typeof e.message === 'string' && !/^(?:Test|Hook) timed out in \d+ms/.test(e.message));
}

export default class SoakReporter {
  constructor() {
    const { dir, identity, environment } = JSON.parse(process.env.SOAK_TASK);
    this.dir = dir;
    this.identity = identity;
    this.environment = readEnvironment(environment);
  }

  onTestCaseResult(test) {
    if (this.failure) return;
    const record = result(test);
    // An internal Vitest timeout does not establish an outer timeout or a
    // product failure. Property failures were already recorded in the worker.
    const problem = testProblem(record);
    if (!problem) return;
    writeRecord(this.dir, 'reporter-failure.json', {
      identity: this.identity,
      kind: 'test',
      names: record.names,
      ...problem,
    });
    this.failure = true;
  }

  onTestRunEnd(modules, unhandled, reason) {
    const files = modules.map((m) => ({
      path: realpathSync(m.moduleId),
      loaded: workspaceFiles(m),
      state: m.state(),
      durationMs: m.diagnostic().duration,
      errors: errors(m.errors()),
      suites: Array.from(m.children.allSuites(), (s) => ({ state: s.state(), errors: errors(s.errors()) })),
      tests: Array.from(m.children.allTests(), result),
    }));
    writeRecord(this.dir, 'vitest.json', {
      identity: this.identity,
      environment: this.environment,
      reason,
      files,
      errors: errors(unhandled),
    });
  }
}
