#!/usr/bin/env node
/* global console, process */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { hostname } from 'node:os';
import { relative, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { execFileSync } from 'node:child_process';

import { legSuite, seedOverlap } from './soak-contract.mjs';

const [command, ...args] = process.argv.slice(2);
const get = (name) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0 || i + 1 >= args.length) throw new Error(`missing --${name}`);
  return args[i + 1];
};
const json = (path, value) => {
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(tmp, path);
};
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

/** Legs run their own package from source and the packages below it from
 *  `dist`: a build older than anything it is made from would soak code nobody
 *  has. The lockfile counts, since a build bundles dependencies. So does a link
 *  into another checkout, whose build would run instead. */
function assertBuilt(legs) {
  const packages = fileURLToPath(new URL('../../packages', import.meta.url));
  const manifest = (name) => JSON.parse(readFileSync(resolve(packages, name, 'package.json'), 'utf8'));
  const below = (name) =>
    Object.keys(manifest(name).dependencies ?? {})
      .filter((dependency) => dependency.startsWith('@ai-markdown/'))
      .map((dependency) => {
        const link = resolve(packages, name, 'node_modules', dependency);
        const own = dependency.slice('@ai-markdown/'.length);
        if (realpathSync(link) !== realpathSync(resolve(packages, own)))
          throw new Error(`${relative(resolve(packages, '..'), link)} leads to another checkout: run pnpm install`);
        return own;
      });
  const seen = new Set();
  const queue = legs.map(legSuite).flatMap(below);
  while (queue.length > 0) {
    const name = queue.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    queue.push(...below(name));
    const dist = resolve(packages, name, 'dist');
    const outputs = existsSync(dist)
      ? readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.js'))
      : [];
    // The oldest: legs load the development build, users the other one.
    const built = outputs.length > 0 ? Math.min(...outputs.map((file) => statSync(resolve(dist, file)).mtimeMs)) : 0;
    const inputs = [
      ...readdirSync(resolve(packages, name, 'src'), { recursive: true, withFileTypes: true })
        .filter((item) => item.isFile() && !/\.(test|spec|bench|evidence|md)\b/.test(item.name))
        .map((item) => resolve(item.parentPath, item.name)),
      ...['package.json', 'tsdown.config.ts', 'tsconfig.json'].map((file) => resolve(packages, name, file)),
      ...['pnpm-lock.yaml', 'tsconfig.base.json'].map((file) => resolve(packages, '..', file)),
    ];
    const newer = inputs.find((file) => (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0) > built);
    if (newer)
      throw new Error(
        `packages/${name}/dist is older than ${relative(resolve(packages, '..'), newer)}: run pnpm build first`
      );
  }
}

if (command === 'create') {
  const runDir = resolve(get('run-dir'));
  const commit = git('rev-parse', 'HEAD');
  const dirty = git('status', '--porcelain').length > 0;
  const seedBase = Number(get('seed'));
  const legs = get('legs').split(',');
  assertBuilt(legs);
  const runKind = get('run-kind');
  const stateDir = resolve(get('state-dir'));
  mkdirSync(stateDir, { recursive: true });
  const registry = resolve(stateDir, 'seed-registry.jsonl');
  const shards = Number(get('shards'));
  const lock = resolve(stateDir, 'reservation.lock');
  mkdirSync(lock);
  try {
    if (runKind === 'fresh' && existsSync(registry)) {
      for (const line of readFileSync(registry, 'utf8').split('\n').filter(Boolean)) {
        const prior = JSON.parse(line);
        if (['fresh', 'replay'].includes(prior.runKind) && seedOverlap({ seedBase, legs, shards }, prior)) {
          throw new Error(
            `fresh seed ${seedBase} already reserved for overlapping random stream(s) by ${prior.runId}; use RUN_KIND=replay to reproduce`
          );
        }
      }
    }
    if (existsSync(runDir)) throw new Error(`run directory already exists: ${runDir}`);
    const reservationsRoot = resolve(stateDir, 'seed-reservations');
    const madeReservations = [];
    if (runKind === 'fresh') {
      mkdirSync(reservationsRoot, { recursive: true });
      try {
        for (const leg of legs) {
          const reservation = resolve(reservationsRoot, `${seedBase}-${leg}`);
          mkdirSync(reservation);
          madeReservations.push(reservation);
        }
      } catch (error) {
        for (const reservation of madeReservations) rmdirSync(reservation);
        throw new Error(`fresh seed ${seedBase} was concurrently reserved for an overlapping leg: ${error.message}`, {
          cause: error,
        });
      }
    }
    try {
      mkdirSync(runDir, { recursive: false });
    } catch (error) {
      for (const reservation of madeReservations) rmdirSync(reservation);
      throw error;
    }
    const manifest = {
      schemaVersion: 2,
      runId: get('run-id'),
      label: get('label'),
      mode: get('mode'),
      runKind,
      status: 'running',
      startedAt: new Date().toISOString(),
      repository: { commit, dirty },
      host: { hostname: hostname(), platform: process.platform, detectedCores: Number(get('cores')) },
      seedBase,
      legs,
      shards,
      workers: Number(get('workers')),
      failFast: get('fail-fast') === '1',
      profile: get('profile'),
      parameters: JSON.parse(get('parameters')),
    };
    json(resolve(runDir, 'manifest.json'), manifest);
    appendFileSync(
      registry,
      `${JSON.stringify({
        runId: manifest.runId,
        seedBase: manifest.seedBase,
        shards,
        legs: manifest.legs,
        runKind: manifest.runKind,
        commit,
        startedAt: manifest.startedAt,
      })}\n`
    );
    process.stdout.write(`${runDir}\n`);
  } finally {
    rmdirSync(lock);
  }
} else if (command === 'finish') {
  const runDir = resolve(get('run-dir'));
  const startedAt = get('started-at');
  const manifest = JSON.parse(readFileSync(resolve(runDir, 'manifest.json'), 'utf8'));
  const repository = { commit: git('rev-parse', 'HEAD'), dirty: git('status', '--porcelain').length > 0 };
  const repositoryChanged =
    repository.commit !== manifest.repository.commit || repository.dirty !== manifest.repository.dirty;
  const result = {
    schemaVersion: manifest.schemaVersion,
    runId: get('run-id'),
    mode: get('mode'),
    runKind: get('run-kind'),
    status: repositoryChanged ? 'invalid' : get('status'),
    startedAt,
    finishedAt: new Date().toISOString(),
    repository,
    repositoryChanged,
    legs: JSON.parse(get('legs-json')),
  };
  result.durationSeconds = Math.max(0, Math.round((Date.parse(result.finishedAt) - Date.parse(startedAt)) / 1000));
  json(resolve(runDir, 'result.json'), result);
  if (repositoryChanged) {
    console.error('soak: repository changed while the run was active; result is invalid');
    process.exitCode = 1;
  }
} else {
  throw new Error('usage: soak-metadata.mjs create|finish ...');
}
