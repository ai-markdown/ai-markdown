import { join } from 'node:path';
import { rmSync } from 'node:fs';
import { capacity } from './resources.mjs';
import { atomic, readJSON } from './ledger.mjs';
import { digest } from './evidence.mjs';
import { taskEnvironment } from './soak-contract.mjs';
import { supportsNode } from './runtime.mjs';

// Seconds per full-budget task at reference speed. Keep the whole Census
// history and the two 20k oracle sweeps together. Only LaTeX is split.
const seconds = {
  'math-preview': 3600,
  latex: 32 * 60,
  census: 100 * 60,
  fuzz: 25 * 60,
  dir: 300,
  oracle: 32 * 60,
  scanner: 14 * 60,
  state: 13 * 60,
  core: 360,
  react: 240,
  vue: 240,
};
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
  const samples = host.history.times[key(plan, task.leg, host.slots)] ?? [];
  const cold =
    plan.profile === 'release' || plan.profile === 'baseline'
      ? seconds[task.leg] * 1000 * (plan.profile === 'baseline' && task.leg === 'latex' ? 4 : 1)
      : task.leg === 'census'
        ? 240000
        : 120000;
  const expectedMs = samples.length ? avg(samples) : cold;
  return { expectedMs, samples: samples.length };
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
  host.cacheFile = join(cache, digest(host.hostId) + '.json');
  const fingerprint = digest([5, host.node, r.platform, r.arch, r.model, r.cores, r.memory, r.quota ?? null]);
  let previous;
  try {
    if (mode === 'clear') rmSync(host.cacheFile, { force: true });
    if (!mode) previous = readJSON(host.cacheFile);
  } catch {
    /* A missing or corrupt timing cache never affects admission. */
  }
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
}

export function limitHost(host, limit) {
  host.limit = limit;
  host.slots = Math.min(host.suggestion, limit ?? Infinity);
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
  const now = Date.now();
  h.completions.push(now - elapsed);
  if (h.completions.length > 16) h.completions.shift();
  h.rate = (3600000 * h.completions.length) / (now - Math.min(...h.completions));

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
export function select(work, hosts, started, occupied = (h) => h.active.length) {
  const ready = hosts.filter((h) => h.ready && h.admitted && !h.removing && h.slots > 0);
  const slots = ready.reduce((n, item) => n + item.slots, 0);
  for (const h of ready) h.backlog = work.length > slots;
  const load = new Map(ready.map((h) => [h, occupied(h)]));
  const free = ready.filter((h) => load.get(h) < h.slots);
  if (!free.length || !work.length) return;

  // Rank only slots that can start now. A busy host has no promised finish time.
  const ordered = [];
  for (const item of work) {
    const eligible = free.filter((h) => supportsNode(h.node, item.plan.suite));
    if (!eligible.length) continue;
    const alternatives = item.avoidHostId ? eligible.filter((h) => h.hostId !== item.avoidHostId) : eligible;
    const choices = alternatives.length ? alternatives : eligible;
    const host = choices.reduce((a, b) =>
      (wall(a, item) - wall(b, item) || load.get(a) / a.slots - load.get(b) / b.slots) <= 0 ? a : b
    );
    const priority = !started.has(item.task.leg)
      ? item.task.leg === 'math-preview'
        ? 3
        : 2
      : item.avoidHostId
        ? 1
        : 0;
    ordered.push({ host, item, priority, weight: wall(host, item) });
  }
  ordered.sort(
    (a, b) => b.priority - a.priority || b.weight - a.weight || a.item.task.taskId.localeCompare(b.item.task.taskId)
  );
  if (!ordered.length) return;
  const {
    host,
    item: { plan, task },
  } = ordered[0];
  return { host, plan, task };
}
export function eta(work, hosts, now = Date.now()) {
  const available = hosts.filter((h) => h.admitted && !h.removing && h.ready && h.slots);
  if (!available.length || !available.some((h) => h.completed || h.cacheHit)) return null;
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
