/* global process, performance, setTimeout, clearTimeout, Buffer */
import { fork } from 'node:child_process';
import { openSync, closeSync, fsyncSync, lstatSync, readSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { URL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

// Independent of workload estimates. Allow long individual inputs, startup and teardown.
export const TASK_STALL_MS = 15 * 60_000;

// Each phase has its own counter. Repeated output, timestamps and SSH traffic
// cannot keep a stalled task alive. Consume complete lines, including partial
// writes and beats followed by a large burst of diagnostic output.
export function progressReader(path) {
  const counts = new Map();
  const chunk = Buffer.allocUnsafe(65536);
  let offset = 0,
    rest = '';
  return () => {
    const { size } = lstatSync(path);
    if (size <= offset) return;
    let latest;
    const fd = openSync(path, 'r');
    try {
      while (offset < size) {
        const n = readSync(fd, chunk, 0, Math.min(chunk.length, size - offset), offset);
        if (!n) break;
        offset += n;
        const lines = (rest + chunk.toString('utf8', 0, n)).split('\n');
        rest = lines.pop().slice(0, 1024);
        for (const line of lines) {
          const match = /^\[hb\] phase=([\w-]+) done=(\d+)(?:\/(\d+))?(?: |$)/.exec(line);
          if (!match) continue;
          const [, phase, value, total] = match;
          const done = Number(value);
          if (!Number.isSafeInteger(done) || done <= (counts.get(phase) ?? 0) || (total && done > Number(total)))
            continue;
          counts.set(phase, done);
          latest = line.slice(0, 1024);
        }
      }
    } finally {
      closeSync(fd);
    }
    return latest;
  };
}

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    // macOS may transiently return EPERM while the group is being reaped.
    if (error.code === 'EPERM' && signal === 0) return true;
    throw error;
  }
}

async function waitEmpty(pid, ms) {
  const end = performance.now() + ms;
  while (signalGroup(pid, 0)) {
    if (performance.now() >= end) return false;
    await sleep(20);
  }
  return true;
}

// No PID from a previous session is ever used to send signals.
export async function supervise({
  root,
  command,
  args = [],
  env,
  log,
  timeoutMs,
  stallMs,
  onProgress,
  signal,
  onStart,
  onStop,
  graceMs = 5000,
}) {
  if (!['linux', 'darwin'].includes(process.platform)) throw Error('Process groups require Linux or macOS');
  // Preparation commands have fixed limits. Tests have only an inactivity limit.
  const limit = stallMs ?? timeoutMs;
  if (!Number.isFinite(limit) || limit <= 0 || (stallMs !== undefined && timeoutMs !== undefined))
    throw Error('Specify one positive command timeout or task inactivity limit');
  const progress = stallMs === undefined ? null : progressReader(log);
  const stopped = { status: 'interrupted', exitCode: null, signal: null, groupGone: true };
  if (signal?.aborted) return stopped;
  const fd = openSync(log, 'a', 0o600);
  let child;
  try {
    child = fork(new URL('./worker-launch.mjs', import.meta.url), [], {
      cwd: root,
      env,
      detached: true,
      execArgv: [],
      stdio: ['ignore', fd, fd, 'ipc'],
    });
  } finally {
    closeSync(fd);
  }
  let failure, outcome, reason, alarm, escalation;
  let released = false;
  const pid = child.pid;
  const done = new Promise((resolve) => child.once(pid ? 'exit' : 'close', resolve));
  child.on('error', (e) => {
    failure ??= e;
  });
  child.on('message', (message) => {
    outcome = message;
  });
  function kill(sig) {
    if (!pid) return;
    try {
      signalGroup(pid, sig);
    } catch (e) {
      failure ??= e;
      if (child.connected) child.disconnect();
    }
  }
  function stop(status) {
    if (reason) return;
    reason = status;
    try {
      onStop?.(status);
    } catch (e) {
      failure ??= e;
    }
    // Before authorization there is no child to drain. A pending IPC send
    // or a disconnect racing with fork must not release the launcher.
    kill(released ? 'SIGTERM' : 'SIGKILL');
    escalation = setTimeout(() => kill('SIGKILL'), graceMs);
  }
  const abort = () => stop('interrupted');
  let lastAdvance = performance.now();
  function tick() {
    if (reason) return;
    try {
      const line = progress?.();
      if (line) {
        lastAdvance = performance.now();
        onProgress?.(line);
      }
    } catch (error) {
      failure ??= error;
      stop('invalid');
      return;
    }
    const remaining = limit - (performance.now() - lastAdvance);
    if (remaining <= 0) stop('timeout');
    else alarm = setTimeout(tick, Math.min(remaining, progress ? Math.min(2000, limit / 4) : 2147483647));
  }
  signal?.addEventListener('abort', abort, { once: true });
  try {
    if (pid) {
      onStart?.({ pid, owner: randomUUID() });
      if (signal?.aborted) abort();
      else if (!reason) {
        tick();
        if (!reason) {
          released = true;
          child.send({ command, args }, (error) => {
            if (error) {
              failure ??= error;
              stop('invalid');
            }
          });
        }
      }
    }
  } catch (error) {
    failure ??= error;
    stop('invalid');
  }
  await done;
  signal?.removeEventListener('abort', abort);
  clearTimeout(alarm);
  clearTimeout(escalation);
  // A CLI can exit before a still-running grandchild. Close the group before
  // reporting anything conclusive, including a normally successful exit.
  let groupGone = true;
  if (pid && !(await waitEmpty(pid, reason ? graceMs : 100))) {
    if (!reason) failure ??= Error('Launcher left descendants behind');
    kill('SIGKILL');
    groupGone = await waitEmpty(pid, 2000);
  }
  const file = openSync(log, 'r+');
  try {
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
  const { exitCode = null, signal: exitSignal = null, error } = outcome ?? {};
  const status = !groupGone
    ? 'unresolved'
    : failure || error
      ? 'invalid'
      : (reason ?? (!outcome || exitSignal ? 'unresolved' : exitCode === 0 ? 'passed' : 'invalid'));
  return { status, exitCode, signal: exitSignal, groupGone, error: failure?.message ?? error };
}

export const runCommand = supervise;
