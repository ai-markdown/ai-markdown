/* global process, setInterval, clearInterval, Buffer, performance */
import {
  appendFileSync,
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  watch,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { taskEnvironment, TASK_FILES, legSuite } from './soak-contract.mjs';
import { writeRecord } from './reporter.mjs';
import { verifyAttempt, verifyResults, digest } from './evidence.mjs';
import { supervise } from './supervisor.mjs';
import { dispatch } from './worker-state.mjs';

const sidecars = ['failure.json', 'reporter-failure.json', 'counterexample.json'];
export const originals = ['events.jsonl', 'task.log', 'runtime.json', 'vitest.json', ...sidecars];
export function indexFile(dir, path) {
  const file = join(dir, path);
  const stat = lstatSync(file);
  if (!stat.isFile()) throw Error('Invalid evidence file: ' + path);
  const sha256 = createHash('sha256');
  const fd = openSync(file, 'r');
  try {
    const chunk = Buffer.allocUnsafe(65536);
    for (;;) {
      const length = readSync(fd, chunk);
      if (!length) break;
      sha256.update(chunk.subarray(0, length));
    }
  } finally {
    closeSync(fd);
  }
  return { path, size: stat.size, sha256: sha256.digest('hex') };
}

export function taskEnv(environment, context) {
  const env = {};
  for (const name of ['PATH', 'HOME', 'TMPDIR', 'TEMP', 'TMP', 'USER', 'LOGNAME', 'SystemRoot'])
    if (process.env[name]) env[name] = process.env[name];
  return {
    ...env,
    LANG: 'C',
    LC_ALL: 'C',
    TZ: 'UTC',
    NODE_ENV: 'test',
    ...environment,
    SOAK_TASK: JSON.stringify(context),
  };
}

function progressReader(path) {
  let offset = 0,
    rest = '';
  return () => {
    const stat = lstatSync(path);
    if (stat.size === offset) return;
    // Only the tail is display data. The full, unmodified log remains on disk.
    const tail = Buffer.allocUnsafe(Math.min(65536, stat.size - offset));
    const fd = openSync(path, 'r');
    try {
      const n = readSync(fd, tail, 0, tail.length, stat.size - tail.length);
      const lines = (rest + tail.toString('utf8', 0, n)).split('\n');
      offset = stat.size - tail.length + n;
      rest = lines.pop().slice(-1024);
      return lines.findLast((line) => line.startsWith('[hb] '))?.slice(0, 1024);
    } finally {
      closeSync(fd);
    }
  };
}

function failureFile(dir, identity) {
  for (const path of sidecars) {
    const f = join(dir, path);
    if (!existsSync(f)) continue;
    const record = JSON.parse(readFileSync(f, 'utf8'));
    if (!isDeepStrictEqual(record.identity, identity)) throw Error('Mismatched failure receipt');
    return { path, message: String(record.message ?? record.kind).slice(0, 2048) };
  }
}

export async function perform(request, control) {
  const { plan, task, identity, dir, root, buildDigest, pnpm, timeoutMs } = request;
  if (
    identity.runId !== plan.runId ||
    identity.planDigest !== digest(plan) ||
    identity.taskId !== task.taskId ||
    !plan.tasks.some((t) => isDeepStrictEqual(t, task))
  )
    throw Error('Request does not match fixed plan');
  const ticket = dispatch(request);
  const send = (event) => control.send({ event });
  const log = join(dir, 'task.log');
  const events = join(dir, 'events.jsonl');
  const index = join(dir, 'attempt.json');
  let seq = 0;
  const record = (kind, attrs = {}) => {
    const event = { identity, seq: ++seq, at: new Date().toISOString(), kind, ...attrs };
    appendFileSync(events, JSON.stringify(event) + '\n', { flush: true, mode: 0o600 });
    send(event);
  };
  const started = performance.now();
  const seal = async (result) => {
    const files = originals.filter((path) => existsSync(join(dir, path))).map((path) => indexFile(dir, path));
    const receipt = { identity, ...result, durationMs: Math.round(performance.now() - started), lastSeq: seq, files };
    writeRecord(dir, 'attempt.json', receipt);
    if (result.groupGone) ticket.finish();
    return result;
  };
  try {
    if (ticket.mode === 'existing') {
      const failure = failureFile(dir, identity);
      let reported = false;
      try {
        if (existsSync(events)) {
          for (const line of readFileSync(events, 'utf8').split('\n').slice(0, -1)) {
            const item = JSON.parse(line);
            if (!isDeepStrictEqual(item.identity, identity)) throw Error('Wrong event identity');
            send(item);
            if (item.kind === 'failed') reported = true;
          }
        }
      } finally {
        // The failure sidecar is durable even if the event append failed
        // or a journal was cut short. Never infer success from such a seal.
        if (failure && !reported) send({ identity, kind: 'failed', ...failure });
      }
      if (!existsSync(index)) {
        return { status: failure ? 'failed' : 'unresolved', error: 'No final receipt yet' };
      }
      const prior = JSON.parse(readFileSync(index, 'utf8'));
      if (!isDeepStrictEqual(prior.identity, identity)) throw Error('Mismatched receipt identity');
      if (prior.status === 'passed') await verifyAttempt(plan, task, identity, dir);
      if (prior.groupGone) ticket.finish();
      return { status: prior.status, groupGone: prior.groupGone };
    }
    mkdirSync(dir, { mode: 0o700, recursive: true });
    if (readdirSync(dir).length) throw Error('Attempt directory is not empty');
    writeFileSync(log, JSON.stringify({ identity }) + '\n', { flag: 'wx', mode: 0o600, flush: true });
    if (ticket.mode === 'neverStarted') {
      record('neverStarted');
      return await seal({ status: 'neverStarted', groupGone: true, exitCode: null, signal: null });
    }
    record('accepted');
    const environment = taskEnvironment(plan, task.leg, task.shard, task.segment);
    const context = { identity, environment, dir, task, buildDigest, pnpm, output: join(dir, 'runtime.json') };
    const pkg = 'packages/' + legSuite(task.leg);
    const report = resolve(root, 'scripts/soak/reporter.mjs');
    const nextProgress = progressReader(log);
    let failure, problem;
    const check = () => {
      if (failure || problem) return;
      try {
        failure = failureFile(dir, identity);
        if (failure) record('failed', failure);
      } catch (error) {
        problem = error;
        if (failure) send({ identity, kind: 'failed', ...failure });
        control.abort();
      }
    };
    const files = watch(dir, check);
    files.on('error', () => {}); // Periodic scan also covers coalesced/dropped events.
    const monitor = setInterval(() => {
      check();
      try {
        if (!ticket.current()) control.abort();
        const line = nextProgress();
        if (line) send({ identity, kind: 'progress', line });
      } catch (error) {
        problem = error;
        control.abort();
      }
    }, 250);
    let result;
    try {
      await control.permission();
      if (!ticket.current(true)) control.abort();
      result = await supervise({
        root: resolve(root, pkg),
        command: process.execPath,
        args: [
          resolve(root, 'node_modules/vitest/vitest.mjs'),
          'run',
          TASK_FILES[task.leg].slice(pkg.length + 1),
          '--maxWorkers=1',
          '--reporter=default',
          '--reporter=' + report,
        ],
        env: taskEnv(environment, context),
        log,
        timeoutMs,
        signal: control.signal,
        onStart: (details) => {
          // The launcher cannot run its command until these writes succeed.
          ticket.launching(details.pid);
          record('started', details);
          // Lease or ownership can change while the two durable writes
          // block. Re-check before the supervisor releases the IPC gate.
          if (!ticket.current(true)) control.abort();
        },
        onStop: (status) => record('stopping', { status }),
      });
    } finally {
      clearInterval(monitor);
      files.close();
    }
    check();
    if (!failure && !problem && result.status === 'passed') {
      try {
        await verifyResults(plan, task, identity, dir);
      } catch (error) {
        if (error.name === 'CoverageFailure') {
          writeRecord(dir, 'failure.json', { identity, kind: 'coverage', message: error.message });
          check();
        } else problem = error;
      }
    }
    if (failure) result.status = 'failed';
    else if (problem) {
      result.status = 'invalid';
      result.error = problem.message;
    } else if (
      result.signal === 'SIGABRT' &&
      result.status === 'unresolved' &&
      /FATAL ERROR: .*Allocation failed - JavaScript heap out of memory/.test(readFileSync(log, 'utf8'))
    ) {
      result.status = 'oom';
      record('stopping', { status: 'oom' });
    }
    if (!result.groupGone) return result;
    record('stopped', { status: result.status });
    return await seal(result);
  } finally {
    ticket.close();
  }
}
