/* global process,console */
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { Ledger, locations, attemptDirectory, atomic, readJSON } from './ledger.mjs';
import { digest, readSignals } from './evidence.mjs';
import { newBatch } from './controller.mjs';
import { Pool, parseHost } from './pool.mjs';
import { preferLocalNode, repository } from './prepare.mjs';
import { makePlan, verifyArchive } from './planning.mjs';
import { projectReleaseMs, referenceTaskMs, saveProbeHints } from './scheduler.mjs';
import { LEGS, SUITES, legSuite, profileShards } from './soak-contract.mjs';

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

function summary(result) {
  return { tasks: Object.keys(result.tasks).length, tests: result.tests, digest: digest(result) };
}

export function compare(serial, parallel) {
  const changed = Object.keys(serial.tasks).filter((id) => serial.tasks[id] !== parallel.tasks[id]);
  if (changed.length) throw Error('Task outputs differ: ' + changed.join(', '));
  if (digest(serial) !== digest(parallel)) throw Error('Comparison inputs or inventory differ');
  return summary(serial);
}

export function schedule(profile, host) {
  if (profile === 'probe') {
    if (host === undefined) return ['local'];
    if (parseHost(host).alias === 'local') throw Error('Specify a distinct SSH alias for the host probe');
    return ['local', 'remote'];
  }
  if (!['baseline', 'smoke'].includes(profile)) throw Error('Specify smoke, probe or baseline');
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

// Each leg uses two matching probe measurements at 14 occupied slots
// with worker_threads on the v3.13.5 reference host. Each factor is
// (referenceTaskMs - mean probe overhead) / mean testMs, rounded to six decimals.
const releaseFactors = {
  dir: 71.981942,
  react: 60.162276,
  vue: 57.49865,
  'math-preview': 17.473213,
  core: 68.141518,
  state: 56.40468,
  scanner: 73.552795,
  fuzz: 40.493609,
  oracle: 119.164139,
  latex: 28.374659,
  census: 42.220451,
};

// Use the worker's clock on both sides. Exclude parser startup, teardown
// and any activity outside the first start through the last stop.
function probeOccupancy(ledger, passed, slots, parsers) {
  if (!Array.isArray(parsers)) return null;
  const tasks = passed.map(({ identity }) => {
    const { events } = readSignals(attemptDirectory(ledger.stateDir, identity), identity);
    const at = (kind) => Date.parse(events.find((event) => event.kind === kind)?.at);
    return { startedAt: at('started'), endedAt: at('stopped') };
  });
  const start = Math.min(...tasks.map((task) => task.startedAt));
  const end = Math.max(...tasks.map((task) => task.endedAt));
  let busy = 0;
  for (const interval of [...tasks, ...parsers]) {
    const { startedAt, endedAt } = interval ?? {};
    if (!Number.isSafeInteger(startedAt) || !Number.isSafeInteger(endedAt) || endedAt < startedAt) return null;
    busy += Math.max(0, Math.min(end, endedAt) - Math.max(start, startedAt));
  }
  const total = (end - start) * slots;
  return total > 0 && busy <= total ? busy / total : null;
}

const releasePlans = (batch) => SUITES.map((suite) => makePlan(batch, suite, 'release', {}));

// Read only after comparison() has verified the archives. Projected
// timings stay outside its digest and separate from measured history.
export function probeMeasurements(ledger, batch, parsers) {
  const attempts = batch.runs.flatMap((r) => r.attempts);
  const { slots, hostId } = batch.hosts[0] ?? {};
  if (
    batch.profile !== 'probe' ||
    batch.phase !== 'passed' ||
    batch.issues.length ||
    batch.hosts.length !== 1 ||
    !hostId ||
    !Number.isSafeInteger(slots) ||
    slots < 1 ||
    attempts.length !== LEGS.length ||
    attempts.some((a) => a.status !== 'passed' || a.identity.hostId !== hostId)
  )
    throw Error('Expected a complete probe on one host without retries');
  const legs = {};
  const bodySpeeds = {};
  for (const leg of LEGS) {
    const attempt = attempts.find((a) => a.identity.taskId === leg + '-0-0');
    if (!attempt) throw Error('Missing probe for ' + leg);
    const dir = attemptDirectory(ledger.stateDir, attempt.identity);
    const workerMs = readJSON(join(dir, 'attempt.json')).durationMs;
    const testMs = readJSON(join(dir, 'vitest.json')).files[0].durationMs;
    const { userCpuMicros, systemCpuMicros } = readJSON(join(dir, 'runtime.json'));
    if (
      !Number.isSafeInteger(workerMs) ||
      !Number.isFinite(testMs) ||
      testMs <= 0 ||
      testMs > workerMs ||
      ![userCpuMicros, systemCpuMicros].every((v) => Number.isSafeInteger(v) && v >= 0) ||
      !Number.isSafeInteger(userCpuMicros + systemCpuMicros) ||
      userCpuMicros + systemCpuMicros <= 0
    )
      throw Error('Invalid probe timings for ' + leg);
    const cpuMs = (userCpuMicros + systemCpuMicros) / 1000;
    const bodyMs = testMs * releaseFactors[leg];
    const releaseTaskMs = Math.round(workerMs - testMs + bodyMs);
    bodySpeeds[leg] = referenceTaskMs[leg] / bodyMs;
    if (!Number.isFinite(bodySpeeds[leg]) || !Number.isSafeInteger(releaseTaskMs) || releaseTaskMs < 1)
      throw Error('Invalid probe projection for ' + leg);
    legs[leg] = { workerMs, testMs, cpuMs, releaseTaskMs, referenceMinutes: referenceTaskMs[leg] / 60_000 };
  }
  // Census runs longest alongside the load workers. For a mixed release,
  // give its test speed and the other Engine legs' median equal weight.
  const peers = LEGS.filter((leg) => leg !== 'census' && legSuite(leg) === 'engine')
    .map((leg) => bodySpeeds[leg])
    .sort((a, b) => a - b);
  const census = legs.census;
  const bodySpeed = bodySpeeds.census / 2 + peers[Math.floor(peers.length / 2)] / 2;
  census.rawReleaseTaskMs = census.releaseTaskMs;
  census.releaseTaskMs = Math.round(census.workerMs - census.testMs + referenceTaskMs.census / bodySpeed);
  if (!Number.isSafeInteger(census.releaseTaskMs) || census.releaseTaskMs < 1)
    throw Error('Invalid probe projection for census');
  const byLegMs = {};
  for (const leg of LEGS) {
    byLegMs[leg] = legs[leg].releaseTaskMs;
    legs[leg].speed = referenceTaskMs[leg] / byLegMs[leg];
  }
  const work = releasePlans(batch).flatMap((plan) => plan.tasks.map((task) => ({ plan, task })));
  const slotWorkMs = work.reduce((sum, { task }) => sum + byLegMs[task.leg], 0);
  if (!Number.isSafeInteger(slotWorkMs)) throw Error('Invalid probe projection');
  const idealMs = Math.max(Math.ceil(slotWorkMs / slots), ...Object.values(byLegMs));
  // Count each physical task once. Speed is reference work per occupied
  // slot-minute, and throughput assumes every slot stays busy.
  const referenceWorkMs = work.reduce((sum, { task }) => sum + referenceTaskMs[task.leg], 0);
  const speed = referenceWorkMs / slotWorkMs;
  return {
    slots,
    legs,
    occupancy: probeOccupancy(ledger, attempts, slots, parsers),
    referenceMinutes: referenceWorkMs / 60_000,
    speed,
    throughput: speed * slots,
    slotWorkMs,
    idealMs,
    projectedMs: projectReleaseMs(work, slots, byLegMs),
  };
}

// An unsuccessful comparison must leave the controller's cache untouched.
// A dirty development checkout may be using stale build artifacts.
export function archiveComparison(stateDir, report, cache, probes) {
  atomic(join(stateDir, 'comparison.json'), report);
  for (const { batch, legs, recheck } of probes) {
    if (batch.profile !== 'probe' || batch.repository?.dirty !== false) continue;
    // Local development probes run directly in the mutable checkout.
    if (recheck) {
      try {
        const current = recheck();
        if (current.dirty !== false || current.commit !== batch.repository.commit) continue;
      } catch {
        continue;
      }
    }
    const [host] = batch.hosts;
    if (!saveProbeHints(cache, host, releasePlans(batch), legs))
      console.warn('Could not save probe timing hints for ' + host.alias + '. Future runs may use default estimates.');
  }
}

export function comparisonOptions([profile, ...args]) {
  let host;
  let workers = null;
  for (let i = 0; i < args.length; i += 2) {
    const value = args[i + 1];
    if (args[i] === '--host' && host === undefined && value) host = value;
    else if (args[i] === '--workers' && profile === 'probe' && workers === null) {
      workers = Number(value);
      if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(workers)) throw Error('Expected --workers N with N > 0');
    } else throw Error('Expected smoke [--host ALIAS], probe [--workers N] [--host ALIAS] or baseline');
  }
  return { profile, host, workers, modes: schedule(profile, host) };
}

async function run(root, { profile, host, workers, modes }) {
  const development = profile === 'probe' && host === undefined;
  if (profile === 'probe') preferLocalNode(root, SUITES);
  const source = repository(root);
  if (source.dirty && !development) throw Error('Comparison needs a clean checkout');
  const parent = join(root, '.soak-smoke');
  mkdirSync(parent, { recursive: true });
  const stateDir = mkdtempSync(join(parent, 'comparison-'));
  console.log('Comparison archive: ' + stateDir);
  const ledger = new Ledger(stateDir, true);
  const { project, cache } = locations(root);
  const paths = { stateDir, cache: join(stateDir, 'cache'), project: project + '-comparison' };
  // A loopback alias must contend for the same worker lease as the local
  // machine. Keep this diagnostic lease separate from the release project.
  if (host) paths.workerStateDir = join(homedir(), '.local/state/ai-markdown-soak', paths.project);
  const measurementsByRun = [];
  const probes = [];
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
    const pool = new Pool({ root, batch, ledger, paths, onChange, development, probeLoad: profile === 'probe' });
    const stop = () => pool.request({ command: 'pause', now: true });
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    const hosts =
      mode === 'remote'
        ? [parseHost(host)]
        : [{ alias: 'local', limit: mode === 'serial' ? 1 : mode === 'parallel' ? 4 : workers }];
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
      if (profile === 'probe') {
        Object.assign(row, probeMeasurements(ledger, batch, pool.probeIntervals));
        probes.push({ batch, legs: row.legs, recheck: development ? () => repository(root) : undefined });
      }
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
    let result = summary(reference);
    for (const mode of modes.slice(1)) result = compare(reference, await measure(mode));
    if (profile === 'probe' && host) checkHosts(measurementsByRun);
    archiveComparison(stateDir, { ...result, measurements: measurementsByRun }, cache, probes);
    console.log(JSON.stringify(result));
  } finally {
    ledger.close();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run(fileURLToPath(new URL('../..', import.meta.url)), comparisonOptions(process.argv.slice(2)));
}
