/* global process */
import { realpathSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { afterAll, expect } from 'vitest';

import { buildDigest } from './build.mjs';
import { failureRecorder, readEnvironment, writeRecord } from './reporter.mjs';

const context = JSON.parse(process.env.SOAK_TASK);
const { identity, dir, task } = context;
const cwd = realpathSync(process.cwd());
const root = resolve(cwd, '../..');
const suite = basename(cwd);
const environment = readEnvironment(context.environment);
const build = buildDigest(root);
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
  globalThis.__aimdSoak.replay = {
    ...input,
    record(passed) {
      writeRecord(dir, 'assertion.json', { identity, group: input.group, index: input.index, passed });
    },
  };
}

const started = process.resourceUsage();
afterAll(() => {
  const usage = process.resourceUsage();
  readEnvironment(environment);
  if (buildDigest(root) !== build) throw new Error('soak build changed during the task');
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
