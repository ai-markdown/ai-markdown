import { join } from 'node:path';
import { rmSync } from 'node:fs';
import { capacity } from './resources.mjs';
import { atomic, readJSON } from './ledger.mjs';
import { digest } from './evidence.mjs';
import { LEGS, taskEnvironment } from './soak-contract.mjs';
import { supportsNode } from './runtime.mjs';

// Median worker milliseconds per physical task in the 14-slot v3.13.5
// release. One LaTeX task covers one of four segments in a release shard.
export const referenceTaskMs = Object.freeze({
  dir: 147471,
  react: 259064.5,
  vue: 266230,
  'math-preview': 331727,
  core: 361106,
  state: 605040.5,
  scanner: 905143,
  fuzz: 1411258.5,
  oracle: 1462048.5,
  latex: 2134661,
  census: 4969869,
});
// Keep whole-minute cold estimates and the existing ties within each round.
const taskMinutes = Object.fromEntries(
  Object.entries(referenceTaskMs).map(([leg, ms]) => [leg, Math.round(ms / 60_000)])
);
// Plans are immutable after reservation. Cache per-leg costs so unrelated
// budget changes (and different seeds) do not invalidate all measurements.
const workloadKeys = new WeakMap();
function workload(plan, leg) {
  if (!workloadKeys.has(plan)) workloadKeys.set(plan, new Map());
  const keys = workloadKeys.get(plan);
  if (!keys.has(leg)) {
    const env = taskEnvironment(plan, leg, 0);
    for (const k of Object.keys(env)) if (k.endsWith('_SEED')) delete env[k];
    keys.set(leg, [plan.profile, leg, digest(env).slice(0, 16)].join('/'));
  }
  return keys.get(leg);
}
function key(plan, leg, slots) {
  return workload(plan, leg) + '/' + slots;
}
const avg = (values) => values.reduce((a, b) => a + b, 0) / values.length;
export function estimate(host, plan, task) {
  const k = key(plan, task.leg, host.slots);
  const samples = host.history.times[k] ?? [];
  if (samples.length) return { expectedMs: avg(samples), samples: samples.length };
  if (plan.profile === 'release' && host.probeHints?.[k])
    return { expectedMs: host.probeHints[k], samples: 0, hint: true };
  const coldMinutes =
    plan.profile === 'release' || plan.profile === 'baseline'
      ? taskMinutes[task.leg] * (plan.profile === 'baseline' && task.leg === 'latex' ? 4 : 1)
      : task.leg === 'census'
        ? 4
        : 2;
  return { expectedMs: coldMinutes * 60_000, samples: 0 };
}

function hostFingerprint({ node, resources: r }) {
  return digest([5, node, r.platform, r.arch, r.model, r.cores, r.memory, r.quota ?? null]);
}
const probeFile = (cache, host) => join(cache, 'probe-' + digest(host.alias) + '.json');

// Diagnostic and release leases have different host IDs. Bind the complete
// projection to both the controller's alias and the worker's machine key.
function probeFingerprint(host, times) {
  const { machineKey } = host.resources;
  if (!host.alias || typeof machineKey !== 'string' || !machineKey || !times) return;
  const entries = Object.entries(times);
  if (
    entries.length !== LEGS.length ||
    !LEGS.every((leg) =>
      entries.some(([k, ms]) => k.startsWith('release/' + leg + '/') && Number.isSafeInteger(ms) && ms > 0)
    )
  )
    return;
  return digest([1, host.alias, machineKey, hostFingerprint(host), times]);
}

export function saveProbeHints(cache, host, plans, legs) {
  try {
    if (!Number.isSafeInteger(host.slots) || host.slots < 1) return false;
    const times = {};
    for (const plan of plans) {
      for (const leg of plan.legs) times[key(plan, leg, host.slots)] = legs[leg]?.releaseTaskMs;
    }
    const fingerprint = probeFingerprint(host, times);
    if (!fingerprint) return false;
    atomic(probeFile(cache, host), { fingerprint, times });
    return true;
  } catch {
    return false;
  }
}

function readCache(file, mode) {
  try {
    if (mode === 'clear') rmSync(file, { force: true });
    if (!mode) return readJSON(file);
  } catch {
    /* A missing or corrupt timing cache never affects admission. */
  }
}

export function configure(host, cache, limit, mode) {
  // One snapshot per admission. Only an operator can change the limit after this.
  const r = host.resources;
  host.suggestion = capacity(r);
  limitHost(host, limit);
  host.active = [];
  host.completions = [];
  host.completed = 0;
  host.unsavedSamples = 0;
  host.rate = null;
  host.speed = null;
  host.speedSamples = [];
  host.cacheFile = join(cache, digest(host.hostId) + '.json');
  const fingerprint = hostFingerprint(host);
  const previous = readCache(host.cacheFile, mode);
  host.cacheHit =
    previous?.fingerprint === fingerprint &&
    previous.times !== null &&
    typeof previous.times === 'object' &&
    !Array.isArray(previous.times) &&
    Object.keys(previous.times).length > 0 &&
    Object.values(previous.times).every(
      (values) => Array.isArray(values) && values.length <= 32 && values.every((x) => Number.isSafeInteger(x) && x > 0)
    );
  host.history = { fingerprint, times: host.cacheHit ? previous.times : {} };
  const probe = host.alias && readCache(probeFile(cache, host), mode);
  host.probeHints =
    probe?.fingerprint && probe.fingerprint === probeFingerprint(host, probe.times) ? probe.times : undefined;
}

export function limitHost(host, limit) {
  host.limit = limit;
  const slots = Math.min(host.suggestion, limit ?? Infinity);
  if (slots !== host.slots) {
    host.speed = null;
    host.speedSamples = [];
  }
  host.slots = slots;
  host.reason = host.slots < host.suggestion ? 'manual limit' : 'host capacity';
}

export function flushHistory(h) {
  if (!h.unsavedSamples) return;
  try {
    atomic(h.cacheFile, { ...h.history, at: Date.now() });
    h.unsavedSamples = 0;
  } catch {
    h.cacheWriteFailed = true;
  }
}

export function observe(h, entry, elapsed) {
  ++h.completed;
  if (entry.retry || entry.reconcilingAt != null || elapsed <= 0) return;
  if (entry.plan.profile !== 'release') {
    const now = Date.now();
    h.completions.push(now - elapsed);
    if (h.completions.length > 16) h.completions.shift();
    h.rate = (3600000 * h.completions.length) / (now - Math.min(...h.completions));
  } else if (entry.slots === h.slots && h.active?.length === h.slots) {
    // The global backlog can include work this host cannot run.
    // Match the reference worker clock and count overlapping slots separately.
    const workerMs = entry.verified?.receipt?.durationMs ?? elapsed;
    if (Number.isFinite(workerMs) && workerMs > 0) {
      const samples = (h.speedSamples ??= []);
      samples.push({ work: referenceTaskMs[entry.task.leg], workerMs });
      if (samples.length > 16) samples.shift();
      h.speed = samples.reduce((sum, a) => sum + a.work, 0) / samples.reduce((sum, a) => sum + a.workerMs, 0);
    }
  }

  // A drained queue or a manual limit change is not a comparable workload.
  if (!h.backlog || entry.slots !== h.slots) return;
  const k = key(entry.plan, entry.task.leg, entry.slots);
  const values = (h.history.times[k] ??= []);
  values.push(elapsed);
  if (values.length > 32) values.shift();
  if (++h.unsavedSamples >= 8) flushHistory(h);
}

function wall(h, work) {
  return estimate(h, work.plan, work.task).expectedMs;
}

// Rank only dispatchable work. A round ends when its last task is assigned,
// even if earlier tasks are still running. Resumes use the original shard IDs.
const ENGINE_ROUND = 2;
const ENGINE_TAIL = 3;
function releaseOrder({ plan, task }) {
  if (plan.suite === 'react') return [0, 2 * task.shard];
  if (plan.suite === 'vue') return [0, 2 * task.shard + 1];
  if (plan.suite === 'core') return [1, task.shard];
  // All four LaTeX segments belong to the same logical shard.
  if (task.shard < Math.floor(plan.shards / 2)) return [ENGINE_ROUND, task.shard];
  return [ENGINE_TAIL, 0];
}

// Use a common order within each round, even as hosts learn their own timings.
function taskWeight(band, leg, expectedMs) {
  return band === ENGINE_ROUND ? taskMinutes[leg] * 60_000 : expectedMs;
}

function compareTasks(a, b) {
  const order = a.band - b.band || a.round - b.round || b.priority - a.priority || b.weight - a.weight;
  if (order) return order;
  const left = a.item.task;
  const right = b.item.task;
  if (a.item.plan.profile !== 'release') return left.taskId.localeCompare(right.taskId);
  return left.leg.localeCompare(right.leg) || left.shard - right.shard || left.segment - right.segment;
}

// Project an uninterrupted release on one host with fixed per-task durations.
export function projectReleaseMs(work, slots, byLegMs) {
  if (!Number.isSafeInteger(slots) || slots < 1) throw Error('Expected a positive slot count');
  const lanes = Array(Math.min(work.length, slots)).fill(0);
  const ordered = work.map((item) => {
    const [band, round] = releaseOrder(item);
    const { leg } = item.task;
    const duration = byLegMs[leg];
    if (!Number.isFinite(duration) || duration <= 0) throw Error('Invalid duration for ' + leg);
    return { item, band, round, priority: 0, weight: taskWeight(band, leg, duration), duration };
  });
  for (const { duration } of ordered.sort(compareTasks)) lanes[lanes.indexOf(Math.min(...lanes))] += duration;
  return Math.max(0, ...lanes);
}

// Only a running task with a measured duration at dispatch can predict a free slot.
function upcomingSlots(ready, load, now) {
  const slots = [];
  for (const host of ready) {
    if (load.get(host) !== host.slots || host.active.length !== host.slots) continue;
    for (const entry of host.active) {
      const { attempt, startedAt, expectedMs } = entry;
      if (
        entry.slots !== host.slots ||
        entry.retry ||
        entry.reconcilingAt != null ||
        entry.collectingReceipt ||
        entry.stop?.signal?.aborted ||
        attempt?.status !== 'running' ||
        attempt.processStopped ||
        attempt.groupGone ||
        !attempt.timing?.samples ||
        attempt.timing.expectedMs !== expectedMs ||
        !Number.isFinite(startedAt) ||
        startedAt > now ||
        !Number.isFinite(expectedMs)
      )
        continue;
      const time = startedAt + expectedMs - now;
      if (Number.isFinite(time) && time > 0) slots.push({ host, time });
    }
  }
  return slots;
}

// Charge each deferred task to its projected slot for this decision only.
// Only a strictly shorter hinted task can replace the original choice.
function nextCandidate(ordered, upcoming) {
  for (const candidate of ordered) {
    const { item, band, weight, samples } = candidate;
    if (band !== ENGINE_TAIL || item.avoidHostId) return candidate;
    if (!samples) return candidate.hint && weight < ordered[0].weight ? candidate : ordered[0];
    let best = weight;
    let next;
    for (const slot of upcoming) {
      if (!supportsNode(slot.host.node, item.plan.suite)) continue;
      const other = estimate(slot.host, item.plan, item.task);
      if (other.samples && slot.time + other.expectedMs < best) {
        best = slot.time + other.expectedMs;
        next = slot;
      }
    }
    if (!next) return candidate;
    next.time = best;
  }
}

export function select(work, hosts, started, occupied = (h) => h.active.length, now = Date.now()) {
  const ready = hosts.filter((h) => h.ready && h.admitted && !h.removing && h.slots > 0);
  const slots = ready.reduce((n, item) => n + item.slots, 0);
  for (const h of ready) h.backlog = work.length > slots;
  const load = new Map(ready.map((h) => [h, occupied(h)]));
  const free = ready.filter((h) => load.get(h) < h.slots);
  if (!free.length || !work.length) return;

  // Compare completed work at each host's current concurrency. This is
  // a hint for sampling unknown legs, never an estimate of their duration.
  const slower = new Set();
  for (const h of free) {
    if (ready.length === 1) break;
    for (const [key, times] of Object.entries(h.history.times)) {
      if (!key.startsWith('release/') || !key.endsWith('/' + h.slots)) continue;
      const prefix = key.slice(0, key.lastIndexOf('/') + 1);
      if (
        ready.some((peer) => {
          const other = peer.history.times[prefix + peer.slots];
          return peer !== h && other?.length && avg(other) < avg(times);
        })
      ) {
        slower.add(h);
        break;
      }
    }
  }
  const upcoming = free.length < ready.length ? upcomingSlots(ready, load, now) : [];
  // Prefer other work if a faster peer could process its whole waiting
  // queue in the time this slot would take for one task. Compute the
  // comparison once per peer. Both machines need a measurement or a hint.
  const queueMs = new Map();
  const slowFinish = (host, item, expectedMs, measuredTail) =>
    ready.some((peer) => {
      if (peer === host || !supportsNode(peer.node, item.plan.suite)) return false;
      const other = estimate(peer, item.plan, item.task);
      if ((!other.samples && !other.hint) || other.expectedMs >= expectedMs) return false;
      // Leave measured tail pairs to nextCandidate's live slot forecast.
      if (measuredTail && other.samples && upcoming.length) return false;
      if (!queueMs.has(peer)) {
        let total = 0;
        for (const w of work) if (supportsNode(peer.node, w.plan.suite)) total += wall(peer, w);
        queueMs.set(peer, total / peer.slots);
      }
      return expectedMs > queueMs.get(peer);
    });
  const ordered = [];
  for (const item of work) {
    const eligible = free.filter((h) => supportsNode(h.node, item.plan.suite));
    if (!eligible.length) continue;
    const alternatives = item.avoidHostId ? eligible.filter((h) => h.hostId !== item.avoidHostId) : eligible;
    const choices = alternatives.length ? alternatives : eligible;
    const release = item.plan.profile === 'release';
    const engine = release && item.plan.suite === 'engine';
    // A shared cold estimate can tie even when other legs show a speed difference.
    const host = choices.reduce((a, b) =>
      (wall(a, item) - wall(b, item) ||
        (engine ? Number(slower.has(a)) - Number(slower.has(b)) : 0) ||
        load.get(a) / a.slots - load.get(b) / b.slots) <= 0
        ? a
        : b
    );
    const { leg } = item.task;
    const [band, round] = release ? releaseOrder(item) : [0, 0];
    let priority = item.avoidHostId ? 2 : 0;
    if (!release && !started.has(leg)) priority = leg === 'math-preview' ? 4 : 3;
    const { expectedMs, samples, hint } = estimate(host, item.plan, item.task);
    const weight = taskWeight(band, leg, expectedMs);
    if (!priority && engine) {
      // A hint can lower priority within a round, never hold a slot open.
      if ((samples || hint) && slowFinish(host, item, expectedMs, band === ENGINE_TAIL && samples)) {
        priority = -host.slots;
      } else if (
        band === ENGINE_TAIL &&
        !samples &&
        ready.some((h) => h !== host && supportsNode(h.node, item.plan.suite))
      ) {
        // Prefer one initial sample on a slower host, otherwise a pair.
        const repeats = host.active.filter((a) => a.task?.leg === leg).length;
        priority = Math.min(0, (slower.has(host) ? 0 : 1) - repeats);
      }
    }
    ordered.push({ host, item, band, round, priority, weight, samples, hint });
  }
  ordered.sort(compareTasks);
  const next = nextCandidate(ordered, upcoming);
  if (next) return { host: next.host, plan: next.item.plan, task: next.item.task };
}
export function eta(work, hosts, now = Date.now()) {
  const available = hosts.filter((h) => h.admitted && !h.removing && h.ready && h.slots);
  const calibrated = (h) =>
    h.completed ||
    h.cacheHit ||
    (h.probeHints &&
      (h.active.some((a) => a.attempt?.timing?.hint) || work.some(({ plan, task }) => estimate(h, plan, task).hint)));
  if (!available.some(calibrated)) return null;
  // An ongoing task beyond its estimate has unknown remaining time.
  if (available.some((h) => h.active.some((a) => a.startedAt + a.expectedMs <= now))) return null;
  const lanes = available.flatMap((h) => {
    // A reduced ceiling lets the oldest work drain. Count the longest
    // outstanding durations before treating any of these lanes as free.
    const durations = h.active.map((a) => a.startedAt + a.expectedMs - now).sort((a, b) => b - a);
    const costs = new Map();
    function cost(item) {
      const id = workload(item.plan, item.task.leg);
      if (!costs.has(id)) costs.set(id, wall(h, item));
      return costs.get(id);
    }
    return Array.from({ length: h.slots }, (_, i) => ({ node: h.node, cost, time: durations[i] ?? 0 }));
  });
  for (const item of work) {
    const eligible = lanes.filter((lane) => supportsNode(lane.node, item.plan.suite));
    if (!eligible.length) return null;
    const lane = eligible.reduce((a, b) => (a.time + a.cost(item) < b.time + b.cost(item) ? a : b));
    lane.time += lane.cost(item);
  }
  const minutes = Math.max(...lanes.map((l) => l.time)) / 60000;
  return [Math.floor(minutes * 0.7), Math.ceil(minutes * 1.5)];
}
