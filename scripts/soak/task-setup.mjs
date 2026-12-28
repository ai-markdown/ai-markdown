/* global process, console */
import { realpathSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { afterAll, expect } from 'vitest';

import { buildDigest } from './build.mjs';
import { aggregateWarnings, failureRecorder, readEnvironment, writeRecord } from './reporter.mjs';

const context = JSON.parse(process.env.SOAK_TASK);
const { identity, dir, task } = context;
const cwd = realpathSync(process.cwd());
const root = resolve(cwd, '../..');
const suite = basename(cwd);
const environment = readEnvironment(context.environment);
const build = buildDigest(root, context);
if (context.buildDigest !== build) throw new Error('soak build changed before the task');

const coverage = [];
globalThis.__aimdSoak = {
  coverage(record) {
    coverage.push(record);
  },
  failure: failureRecorder(dir, identity),
};

if (context.replay) {
  if (!identity.runId.startsWith('replay-')) throw Error('Diagnostic input outside a replay');
  const input = JSON.parse(readFileSync(resolve(dir, 'input.json'), 'utf8'));
  let recorded = false;
  globalThis.__aimdSoak.replay = {
    ...input,
    record(passed, witness) {
      if (recorded) throw Error('Duplicate replay assertion');
      recorded = true;
      const location = task.leg === 'census' ? { witness } : { index: input.index };
      writeRecord(dir, 'assertion.json', { identity, group: input.group, ...location, passed });
    },
  };
}

const flushWarnings = aggregateWarnings(console);
const started = process.resourceUsage();
afterAll(() => {
  const usage = process.resourceUsage();
  flushWarnings();
  readEnvironment(environment);
  if (buildDigest(root, context) !== build) throw new Error('soak build changed during the task');
  writeRecord(dir, 'runtime.json', {
    identity,
    task,
    suite,
    environment,
    coverage,
    root,
    file: realpathSync(expect.getState().testPath),
    buildDigest: build,
    node: process.version,
    pnpm: context.pnpm,
    platform: process.platform,
    arch: process.arch,
    userCpuMicros: usage.userCPUTime - started.userCPUTime,
    systemCpuMicros: usage.systemCPUTime - started.systemCPUTime,
    maxRssKiB: usage.maxRSS,
  });
});
