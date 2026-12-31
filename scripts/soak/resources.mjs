/* global process */
import { availableParallelism, cpus, totalmem, freemem, hostname, homedir } from 'node:os';
import { createHash } from 'node:crypto';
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
function system(name, ...args) {
  try {
    return execFileSync(name, args, { encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}
// A cache discriminator across disposable checkouts, never a host credential.
function machineKey() {
  try {
    const name = hostname();
    const home = homedir();
    if (!name || !home) return null;
    return createHash('sha256')
      .update(JSON.stringify([name, home]))
      .digest('hex');
  } catch {
    // Timing hints are optional.
    return null;
  }
}
function memory() {
  if (process.platform === 'darwin') {
    const vm = system('vm_stat');
    const pages = measured(vm, /page size of (\d+)/);
    const inactive = measured(vm, /Pages inactive:\s+(\d+)/);
    const level = Number(system('sysctl', '-n', 'kern.memorystatus_vm_pressure_level')) || null;
    return {
      available: freemem() + (inactive ?? 0) * (pages ?? 0),
      memory: totalmem(),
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
  return {
    memory: Math.min(totalmem(), limit || Infinity),
    available: Math.min(free ? free * 1024 : freemem(), limit ? Math.max(limit - used, 0) : Infinity),
    quota: quota && period ? quota / period : null,
    pressure: psi === null ? null : psi > 5 ? 'critical' : psi > 1 ? 'warning' : 'normal',
  };
}
export function sampleResources() {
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
    machineKey: machineKey(),
    platform: process.platform,
    arch: process.arch,
    model: cpus()[0]?.model ?? null,
    cores: Math.max(1, Math.floor(Math.min(availableParallelism(), mem.quota ?? Infinity))),
    ...mem,
    disk,
  };
}

export function capacity(r) {
  if (!r) return 1;
  if ((r.disk !== null && r.disk < GiB) || r.pressure === 'critical' || r.available < 384 * 2 ** 20) return 0;
  // Leave one CPU and 1 GiB for the host. Small machines can still run one task.
  const memorySlots = Math.floor((Math.min(r.memory, r.available) / GiB - 1) / 1.5);
  return Math.max(1, Math.min(r.cores - 1, memorySlots));
}
