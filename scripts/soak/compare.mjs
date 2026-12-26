/* global process,console */
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { Ledger, locations, attemptDirectory, atomic, readJSON } from './ledger.mjs';
import { digest } from './evidence.mjs';
import { newBatch } from './controller.mjs';
import { Pool, parseHost } from './pool.mjs';
import { repository } from './prepare.mjs';
import { verifyArchive } from './planning.mjs';
import { SUITES, profileShards } from './soak-contract.mjs';

// Only the dispatch order, attempt IDs, machine data and timings may vary.
// Always verify each archive before comparing the deterministic outputs.
export function comparison(ledger, batch) {
  const { stateDir } = ledger;
  const { profile } = batch;
  if (
    !['baseline', 'smoke', 'probe'].includes(profile) ||
    batch.phase !== 'passed' ||
    batch.issues.length ||
    batch.runs.length !== SUITES.length ||
    SUITES.some((s) => !batch.runs.some((r) => r.suite === s))
  )
    throw Error('Incomplete development comparison');
  const tasks = {};
  let tests = 0;
  for (const run of batch.runs) {
    const plan = verifyArchive(stateDir, run.runId, run);
    if (
      plan.profile !== profile ||
      plan.batchId !== batch.batchId ||
      plan.suite !== run.suite ||
      plan.runKind !== 'replay' ||
      digest(plan.repository) !== digest(batch.repository) ||
      plan.requirements.buildDigest !== batch.buildDigest
    )
      throw Error('Comparison plan differs');
    for (const task of plan.tasks) {
      const attempt = run.attempts.find((a) => a.status === 'passed' && a.identity.taskId === task.taskId);
      const dir = attemptDirectory(stateDir, attempt.identity);
      const { environment, coverage } = readJSON(join(dir, 'runtime.json'));
      const file = readJSON(join(dir, 'vitest.json')).files[0];
      tests += file.tests.length;
      tasks[task.taskId] = digest({ suite: run.suite, task, environment, coverage, tests: file.tests });
    }
  }
  const n = profileShards[profile];
  if (Object.keys(tasks).length !== 11 * n || tests !== 59 * n) throw Error('Unexpected comparison inventory');
  return {
    profile,
    repository: batch.repository,
    buildDigest: batch.buildDigest,
    signature: batch.signature,
    tasks,
    tests,
  };
}

export function compare(serial, parallel) {
  const changed = Object.keys(serial.tasks).filter((id) => serial.tasks[id] !== parallel.tasks[id]);
  if (changed.length) throw Error('Task outputs differ: ' + changed.join(', '));
  if (digest(serial) !== digest(parallel)) throw Error('Comparison inputs or inventory differ');
  return { tasks: Object.keys(serial.tasks).length, tests: serial.tests, digest: digest(serial) };
}

export function schedule(profile, host) {
  if (profile === 'probe') {
    if (!host || parseHost(host).alias === 'local') throw Error('Specify a distinct SSH alias for the host probe');
    return ['local', 'remote'];
  }
  if (!['baseline', 'smoke'].includes(profile)) throw Error('Specify smoke or baseline');
  if (host === undefined) return ['serial', 'parallel'];
  if (profile !== 'smoke' || parseHost(host).alias === 'local')
    throw Error('Specify a distinct SSH alias for the smoke comparison');
  return ['local', 'distributed', 'distributed', 'local', 'local', 'distributed'];
}

export function measurements(batch, mode, peakRssKiB, now = Date.now()) {
  const attempts = batch.runs.flatMap((r) => r.attempts);
  const passed = attempts.filter((a) => a.status === 'passed').sort((a, b) => a.endedAt - b.endedAt);
  const overlap = passed.some((a) =>
    passed.some(
      (b) =>
        b !== a &&
        (mode !== 'distributed' || a.identity.hostId !== b.identity.hostId) &&
        a.startedAt < b.endedAt &&
        b.startedAt < a.endedAt
    )
  );
  const elapsedMs = now - batch.startedAt;
  const firstFailure = batch.issues.find((i) => i.kind === 'failed');
  const tailStart = passed[Math.floor(passed.length * 0.9) - 1]?.endedAt;
  const hosts = batch.hosts.map((h) => {
    const local = attempts.filter((a) => a.alias === h.alias);
    const sum = (key) => local.reduce((n, a) => n + (a[key] ?? 0), 0);
    return {
      alias: h.alias,
      hostId: h.hostId,
      node: h.node,
      pnpm: h.pnpm,
      platform: h.resources?.platform,
      arch: h.resources?.arch,
      reason: h.reason,
      cacheHit: h.cacheHit,
      prepareMs: h.prepareMs,
      verified: local.filter((a) => a.status === 'passed').length,
      transferMs: sum('transferMs'),
      reconcileMs: sum('reconcileMs'),
    };
  });
  const discarded = attempts.filter((a) => a.endedAt && a.status !== 'passed');
  return {
    mode,
    batchId: batch.batchId,
    phase: batch.phase,
    hosts,
    overlap,
    elapsedMs,
    tasksPerHour: elapsedMs > 0 ? (3600000 * passed.length) / elapsedMs : null,
    peakRssKiB,
    firstFailureMs: firstFailure ? firstFailure.at - batch.startedAt : null,
    discardedMs: discarded.reduce((n, a) => n + Math.max(0, a.endedAt - a.startedAt), 0),
    tailMs: tailStart && batch.phase === 'passed' ? now - tailStart : null,
  };
}
export function checkParticipation(row) {
  if (row.mode === 'serial' && row.overlap) throw Error('Serial tasks overlapped');
  if (row.mode === 'parallel' && !row.overlap) throw Error('No interleaving observed');
  if (
    row.mode === 'distributed' &&
    (!row.overlap ||
      row.hosts.length !== 2 ||
      row.hosts.some((h) => !h.verified) ||
      new Set(row.hosts.map((h) => h.hostId)).size !== 2)
  )
    throw Error('Expected concurrent work on both hosts');
}

export function checkHosts(rows) {
  const ids = rows.map((row) => row.hosts[0]?.hostId);
  if (
    rows.length !== 2 ||
    rows.some((row) => row.hosts.length !== 1 || row.hosts[0].verified !== 11) ||
    !ids.every(Boolean) ||
    ids[0] === ids[1]
  )
    throw Error('Expected all 11 probes on two distinct hosts');
}

async function pair(root, profile, host) {
  const modes = schedule(profile, host);
  const source = repository(root);
  if (source.dirty) throw Error('Comparison needs a clean checkout');
  const parent = join(root, '.soak-smoke');
  mkdirSync(parent, { recursive: true });
  const stateDir = mkdtempSync(join(parent, 'comparison-'));
  console.log('Comparison archive: ' + stateDir);
  const ledger = new Ledger(stateDir, true);
  const paths = { stateDir, cache: join(stateDir, 'cache'), project: locations(root).project + '-comparison' };
  // A loopback alias must contend for the same worker lease as the local
  // machine. Keep this diagnostic lease separate from the release project.
  if (host) paths.workerStateDir = join(homedir(), '.local/state/ai-markdown-soak', paths.project);
  const measurementsByRun = [];
  async function measure(mode) {
    const batch = newBatch(source, null, SUITES, profile);
    let previous;
    const onChange = ({ phase, runs, hosts }) => {
      const verified = runs.reduce((n, r) => n + r.verified, 0);
      const total = runs.reduce((n, r) => n + r.total, 0);
      const status = hosts.map((h) => h.alias + '=' + h.status + (h.status === 'rejected' ? ' ' + h.reason : ''));
      const line = [mode, phase, verified + '/' + total, ...status].join(' ');
      if (line !== previous) console.error(new Date().toISOString(), line);
      previous = line;
    };
    const pool = new Pool({ root, batch, ledger, paths, calibrate: !!host && profile === 'smoke', onChange });
    const stop = () => pool.request({ command: 'pause', now: true });
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    const hosts =
      mode === 'remote'
        ? [parseHost(host)]
        : [{ alias: 'local', limit: mode === 'serial' ? 1 : mode === 'parallel' ? 4 : null }];
    if (mode === 'distributed') hosts.push(parseHost(host));
    try {
      ledger.create(batch);
      await pool.run(hosts);
      const end = Date.now();
      const result = comparison(ledger, batch);
      const peakRssKiB = Math.max(
        ...batch.runs
          .flatMap((r) => r.attempts)
          .filter((a) => a.status === 'passed')
          .map((a) => readJSON(join(attemptDirectory(stateDir, a.identity), 'runtime.json')).maxRssKiB)
      );
      const row = measurements(batch, mode, peakRssKiB, end);
      measurementsByRun.push(row);
      console.log(JSON.stringify(row));
      checkParticipation(row);
      return result;
    } finally {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      atomic(join(stateDir, batch.batchId + '.json'), batch);
      atomic(
        join(stateDir, batch.batchId + '.timings.json'),
        measurementsByRun.find((r) => r.batchId === batch.batchId) ?? measurements(batch, mode, null)
      );
    }
  }
  try {
    const reference = await measure(modes[0]);
    let result;
    for (const mode of modes.slice(1)) result = compare(reference, await measure(mode));
    if (profile === 'probe') checkHosts(measurementsByRun);
    atomic(join(stateDir, 'comparison.json'), { ...result, measurements: measurementsByRun });
    console.log(JSON.stringify(result));
  } finally {
    ledger.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3 && !(process.argv.length === 5 && process.argv[3] === '--host'))
    throw Error('Expected smoke [--host ALIAS], probe --host ALIAS or baseline');
  await pair(fileURLToPath(new URL('../..', import.meta.url)), process.argv[2], process.argv[4]);
}
