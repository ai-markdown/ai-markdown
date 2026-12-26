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
  const p95 = samples.length ? [...samples].sort((a, b) => a - b)[Math.ceil(0.95 * samples.length) - 1] : 0;
  const cold =
    plan.profile === 'release' || plan.profile === 'baseline'
      ? seconds[task.leg] * 1000 * (plan.profile === 'baseline' && task.leg === 'latex' ? 4 : 1)
      : task.leg === 'census'
        ? 240000
        : 120000;
  const expectedMs = samples.length ? avg(samples) : cold / host.speed;
  const timeoutMs = Math.ceil(Math.max(60000, p95 * 3, expectedMs * 5));
  return { expectedMs, p95, timeoutMs, samples: samples.length };
}
function fingerprint(r, node) {
  return digest([4, node, r.platform, r.arch, r.model, r.cores, r.memory, r.quota ?? null]);
}
export function configure(host, cache, limit, mode) {
  const r = host.resources;
  host.cacheFile = join(cache, digest(host.hostId) + '.json');
  const fingerprintNow = fingerprint(r, host.node);
  let previous;
  try {
    if (mode === 'clear') rmSync(host.cacheFile, { force: true });
    if (!mode) previous = readJSON(host.cacheFile);
  } catch {
    /* A missing or corrupt cache never affects admission. */
  }
  host.cacheHit =
    previous?.fingerprint === fingerprintNow &&
    Number.isSafeInteger(previous.stable) &&
    previous.stable > 0 &&
    Number.isFinite(previous.speed) &&
    previous.speed >= 0.25 &&
    previous.speed <= 2 &&
    previous.times !== null &&
    typeof previous.times === 'object' &&
    !Array.isArray(previous.times) &&
    Object.values(previous.times).every(
      (values) => Array.isArray(values) && values.length <= 32 && values.every((x) => Number.isSafeInteger(x) && x > 0)
    );
  const initial = Math.max(1, Math.floor(capacity(r) / 2));
  host.history = host.cacheHit ? previous : { fingerprint: fingerprintNow, stable: initial, speed: 1, times: {} };
  host.speed = host.history.speed;
  host.suggestion = host.cacheHit ? Math.min(host.history.stable, initial + 2) : initial;
  Object.assign(host, {
    limit,
    active: [],
    pressure: 0,
    stableWindows: 0,
    completed: 0,
    reason: 'startup',
    generation: 0,
    trial: null,
    rate: null,
    measurement: null,
    slow: false,
    completions: [],
  });
  resize(host);
}
function resize(h) {
  const cap = capacity(h.resources, h.active.length);
  const next = Math.min(cap, h.limit ?? Infinity, Math.max(0, h.suggestion));
  if (next !== h.slots) {
    h.generation++;
    h.measurement = null;
    h.stableWindows = 0;
    h.slow = false;
  }
  h.slots = next;
}
export function limitHost(h, n) {
  h.trial = null;
  h.generation++;
  h.limit = n;
  resize(h);
}

export function adjust(h, r) {
  h.resources = r;
  const fp = fingerprint(r, h.node);
  if (h.history.fingerprint !== fp) {
    h.cacheHit = false;
    h.suggestion = Math.max(1, Math.floor(capacity(r) / 2));
    h.history = { fingerprint: fp, stable: h.suggestion, speed: 1, times: {} };
    h.speed = 1;
    h.reason = 'capacity changed';
    h.generation++;
    h.trial = h.measurement = h.rate = null;
    h.completions = [];
    h.stableWindows = 0;
    h.slow = false;
  }
  const swapping = r.swapInDelta > 0 || r.swapOutDelta > 0;
  h.pressure = swapping ? h.pressure + 1 : 0;
  const tight = r.pressure === 'warning' || h.pressure >= 2 || r.throttleDelta > 1000000 || r.cpuBusy > 0.96;
  // Paging itself may prevent new comparable completions. A previously
  // measured task exceeding its usual duration also signals lost progress.
  const lagging = h.active.some(
    (entry) => entry.attempt?.timing.samples >= 3 && Date.now() - entry.startedAt > entry.expectedMs * 1.5
  );
  const degraded = h.slow || (h.pressure >= 2 && lagging);
  h.slow = false;
  if (tight || swapping || degraded) {
    h.trial = h.measurement = null;
    h.generation++;
  }
  if (!capacity(r, h.active.length) || (h.pressure >= 2 && (degraded || h.suggestion === 0))) {
    h.suggestion = 0;
    h.reason = 'pressure';
    h.stableWindows = 0;
  } else if (tight || degraded) {
    h.suggestion = Math.max(1, h.suggestion - 1);
    h.reason = tight ? 'load' : 'throughput';
    h.stableWindows = 0;
  } else if (h.suggestion === 0) {
    h.suggestion = 1;
    h.reason = 'recovering';
  } else if (!swapping && ++h.stableWindows >= 3 && h.backlog) {
    // Heartbeats alone are not throughput samples. Wait until a comparable
    // workload has completed at the new slot count before changing it again.
    if (h.trial && h.trial.samples >= 2) {
      if (h.trial.total / h.trial.samples <= h.trial.rate * 1.05) {
        h.suggestion = h.trial.slots;
        h.reason = 'no measurable gain';
      } else h.reason = 'stable gain';
      h.trial = null;
      h.measurement = null;
      h.stableWindows = 0;
    } else if (!h.trial && h.measurement && h.slots < Math.min(h.limit ?? Infinity, capacity(r, h.active.length))) {
      h.trial = { ...h.measurement, slots: h.slots, samples: 0, total: 0 };
      h.suggestion = h.slots + 1;
      h.reason = 'headroom';
    } else if (h.reason === 'load' || h.reason === 'throughput') {
      h.reason = 'recovering';
    }
  }
  resize(h);
}
function persist(h) {
  try {
    atomic(h.cacheFile, { ...h.history, at: Date.now(), memory: h.resources.available });
  } catch {
    h.cacheWriteFailed = true;
  }
}
export function calibrated(h, low, high) {
  if (![low, high].every((s) => s?.ms > 0 && s.slots > 0)) return;
  if (h.pressure || h.reason === 'load' || h.reason === 'pressure' || h.limit) return;
  const best = high.slots / high.ms > (low.slots / low.ms) * 1.05 ? high : low;
  h.history.stable = h.suggestion = best.slots;
  h.history.probe = { low, high };
  h.history.speed = h.speed = Math.max(0.25, Math.min(2, 4000 / low.ms));
  h.reason = 'calibrated';
  resize(h);
  persist(h);
}
export function observe(h, entry, elapsed) {
  ++h.completed;
  const { plan, task } = entry;
  // Display verified throughput in wall-clock time, including parallel work.
  // Slot trials separately compare the same task family and budget.
  const now = Date.now();
  if (!entry.retry && elapsed > 0) {
    h.completions.push({ start: now - elapsed, end: now });
    if (h.completions.length > 16) h.completions.shift();
    h.rate = (3600000 * h.completions.length) / (now - Math.min(...h.completions.map((x) => x.start)));
  }
  if (
    !h.backlog ||
    h.limit ||
    entry.retry ||
    h.pressure ||
    h.reason === 'load' ||
    entry.generation !== h.generation ||
    entry.slots !== h.slots ||
    elapsed <= 0
  )
    return;
  const id = workload(plan, task.leg);
  const k = key(plan, task.leg, h.slots);
  const values = (h.history.times[k] ??= []);
  if (values.length >= 3 && elapsed > avg(values) * 1.5) h.slow = true;
  values.push(elapsed);
  if (values.length > 32) values.shift();
  if (h.trial && h.trial.id === id) {
    h.trial.samples++;
    h.trial.total += (h.slots * 3600000) / elapsed;
  } else if (!h.trial && values.length >= 2) {
    h.measurement = { id, rate: (h.slots * 3600000) / avg(values) };
  }
  if (!h.trial && !h.slow && values.length >= 3 && h.stableWindows >= 1) {
    h.history.stable = h.slots;
    persist(h);
  }
}

function wall(h, work) {
  return estimate(h, work.plan, work.task).expectedMs;
}
export function select(work, hosts, started, now = Date.now()) {
  const ready = hosts.filter((h) => h.ready && h.admitted && !h.removing && h.slots > 0);
  const slots = ready.reduce((n, item) => n + item.slots, 0);
  for (const h of ready) h.backlog = work.length > slots;
  const free = ready.filter((h) => h.active.length < h.slots);
  if (!free.length || !work.length) return;
  const ordered = [];
  for (const item of work) {
    const eligible = ready.filter((h) => supportsNode(h.node, item.plan.suite));
    if (eligible.length) ordered.push({ ...item, eligible, weight: Math.min(...eligible.map((h) => wall(h, item))) });
  }
  const priority = (w) => (started.has(w.task.leg) ? 0 : w.task.leg === 'math-preview' ? 2 : 1);
  ordered.sort(
    (a, b) => priority(b) - priority(a) || b.weight - a.weight || a.task.taskId.localeCompare(b.task.taskId)
  );
  const wait = (h) =>
    h.active.length < h.slots ? 0 : Math.min(...h.active.map((a) => Math.max(0, a.startedAt + a.expectedMs - now)));
  const queued = ordered.reduce((n, w) => n + w.weight, 0) / slots;
  for (const item of ordered) {
    const choices = free.filter((h) => item.eligible.includes(h)).sort((a, b) => wall(a, item) - wall(b, item));
    const best = Math.min(...item.eligible.map((h) => wait(h) + wall(h, item)));
    for (const h of choices) {
      if (item.eligible.length > 1 && !h.cacheHit && !h.completed && h.active.length && item.weight >= 600000) continue;
      if (item.eligible.length > 1 && wall(h, item) > Math.max(queued, best) * 1.15) continue;
      return { host: h, plan: item.plan, task: item.task };
    }
  }
}
export function eta(work, hosts, now = Date.now()) {
  const available = hosts.filter((h) => h.admitted && !h.removing && h.ready && h.slots);
  if (!available.length || !available.some((h) => h.completed || h.cacheHit)) return null;
  const lanes = available.flatMap((h) => {
    // A reduced ceiling lets the oldest work drain. Count the longest
    // outstanding durations before treating any of these lanes as free.
    const durations = h.active.map((a) => Math.max(0, a.startedAt + a.expectedMs - now)).sort((a, b) => b - a);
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
