/* global process */
import { availableParallelism, cpus, totalmem, freemem } from 'node:os';
import { execFileSync } from 'node:child_process';
import { readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
const GiB = 2 ** 30;
const read = (file) => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};
const measured = (text, pattern) => {
  const match = pattern.exec(text);
  return match ? Number(match[1]) : null;
};
const delta = (n, previous) => (Number.isFinite(n) && Number.isFinite(previous) && n >= previous ? n - previous : null);
function system(name, ...args) {
  try {
    return execFileSync(name, args, { encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}
function memory() {
  if (process.platform === 'darwin') {
    const vm = system('vm_stat');
    const pages = measured(vm, /page size of (\d+)/);
    const bytes = (regex) => {
      const n = measured(vm, regex);
      return pages && n !== null ? n * pages : null;
    };
    const level = Number(system('sysctl', '-n', 'kern.memorystatus_vm_pressure_level')) || null;
    return {
      available: freemem() + (bytes(/Pages inactive:\s+(\d+)/) ?? 0),
      memory: totalmem(),
      compression: bytes(/Pages occupied by compressor:\s+(\d+)/),
      swapIn: bytes(/Swapins:\s+(\d+)/),
      swapOut: bytes(/Swapouts:\s+(\d+)/),
      pressure: level === null ? null : level >= 4 ? 'critical' : level >= 2 ? 'warning' : 'normal',
    };
  }
  const path = read('/proc/self/cgroup').match(/^0::(.*)$/m)?.[1];
  const dir = path && !path.includes('..') ? join('/sys/fs/cgroup', path) : '/sys/fs/cgroup';
  const group = (name) => read(join(dir, name)).trim() || read(join('/sys/fs/cgroup', name)).trim();
  const [quota, period] = group('cpu.max').split(' ').map(Number);
  const limit = Number(group('memory.max')),
    used = Number(group('memory.current'));
  const free = measured(read('/proc/meminfo'), /^MemAvailable:\s*(\d+)/m);
  const psi = measured(group('memory.pressure') || read('/proc/pressure/memory'), /full avg10=([\d.]+)/);
  const swaps = read('/proc/vmstat');
  return {
    memory: Math.min(totalmem(), limit || Infinity),
    available: Math.min(free ? free * 1024 : freemem(), limit ? Math.max(limit - used, 0) : Infinity),
    quota: quota && period ? quota / period : null,
    throttled: measured(group('cpu.stat'), /throttled_usec (\d+)/),
    pressure: psi === null ? null : psi > 5 ? 'critical' : psi > 1 ? 'warning' : 'normal',
    compression: null,
    swapIn: measured(swaps, /pswpin (\d+)/),
    swapOut: measured(swaps, /pswpout (\d+)/),
  };
}
export function sampleResources(previous) {
  const cpu = cpus();
  const times = cpu.reduce(
    (r, { times }) => ({ idle: r.idle + times.idle, total: r.total + Object.values(times).reduce((a, b) => a + b, 0) }),
    { idle: 0, total: 0 }
  );
  const total = delta(times.total, previous?.times.total);
  const idle = delta(times.idle, previous?.times.idle);
  const mem = memory();
  let disk = null;
  try {
    const fs = statfsSync('.');
    disk = fs.bavail * fs.bsize;
  } catch {
    /* unknown */
  }
  return {
    at: Date.now(),
    platform: process.platform,
    arch: process.arch,
    model: cpu[0]?.model ?? null,
    cores: Math.max(1, Math.floor(Math.min(availableParallelism(), mem.quota ?? Infinity))),
    ...mem,
    disk,
    times,
    cpuBusy: total && idle !== null ? Math.max(0, 1 - idle / total) : null,
    throttleDelta: delta(mem.throttled, previous?.throttled),
    swapInDelta: delta(mem.swapIn, previous?.swapIn),
    swapOutDelta: delta(mem.swapOut, previous?.swapOut),
  };
}

export function capacity(r, busy = 0) {
  if (!r) return 1;
  if ((r.disk !== null && r.disk < GiB) || r.pressure === 'critical' || r.available < 384 * 2 ** 20) return 0;
  return Math.max(
    1,
    Math.min(
      Math.max(1, r.cores - 1),
      Math.floor((r.memory / GiB - 1) / 1.5),
      busy + Math.max(0, Math.floor((r.available / GiB - 1) / 1.5))
    )
  );
}
