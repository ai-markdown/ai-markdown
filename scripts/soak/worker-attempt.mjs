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
  unlinkSync,
  rmdirSync,
  watch,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { taskEnvironment, TASK_FILES, legSuite } from './soak-contract.mjs';
import { writeRecord } from './reporter.mjs';
import {
  confirmedFailure,
  verifyAttempt,
  verifyIncident,
  verifyReceipt,
  verifyResults,
  digest,
  readSignals,
  sidecars,
} from './evidence.mjs';
import { supervise, TASK_STALL_MS } from './supervisor.mjs';
import { dispatch, DispatchConflict } from './worker-state.mjs';

const passedFiles = ['events.jsonl', 'task.log', 'runtime.json', 'vitest.json'];
export const originals = [...passedFiles, ...sidecars];
// The controller acknowledges only a verified, committed success. Keep the
// dispatch row as a fence against duplicate execution, even after collection.
export function releaseOriginals(stateDir, host, { identity, seal }) {
  const parent = join(stateDir, 'worker-attempts');
  const dir = join(parent, digest(identity.attemptId));
  if (!host.completed(identity, dir) || !lstatSync(parent).isDirectory() || !lstatSync(dir).isDirectory())
    throw Error('Unconfirmed remote attempt');
  const receipt = JSON.parse(readFileSync(join(dir, 'attempt.json'), 'utf8'));
  if (
    !isDeepStrictEqual(receipt.identity, identity) ||
    !receipt.groupGone ||
    receipt.status !== 'passed' ||
    digest(receipt) !== seal
  )
    throw Error('Unconfirmed remote receipt');
  const files = passedFiles;
  if (
    !isDeepStrictEqual(receipt.files.map((f) => f.path).sort(), files.toSorted()) ||
    !isDeepStrictEqual(readdirSync(dir).sort(), [...files, 'attempt.json'].sort())
  )
    throw Error('Unexpected remote evidence');
  for (const name of [...files, 'attempt.json']) unlinkSync(join(dir, name));
  rmdirSync(dir);
}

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

export async function perform(request, control) {
  const { plan, task, identity, dir, root, buildDigest, pnpm, stallMs = TASK_STALL_MS } = request;
  const send = (event) => control.send({ event });
  const invalid = (error) => {
    send({ identity, kind: 'invalid', message: error.message });
    return { status: 'invalid', error: error.message };
  };
  if (
    identity.runId !== plan.runId ||
    identity.planDigest !== digest(plan) ||
    identity.taskId !== task.taskId ||
    !plan.tasks.some((t) => isDeepStrictEqual(t, task))
  )
    return invalid(Error('Request does not match fixed plan'));
  let ticket;
  try {
    ticket = dispatch(request);
  } catch (error) {
    if (error instanceof DispatchConflict) return invalid(error);
    throw error;
  }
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
      // The immutable index is published last. Never return an index that
      // appeared AFTER scanning its failure signals, even if fetch later fails.
      const sealed = existsSync(index);
      const { failure, problem, events: history } = readSignals(dir, identity);
      for (const item of history) send(item);
      if (failure && !history.some((item) => item.kind === 'failed')) send({ identity, kind: 'failed', ...failure });
      if (problem) return invalid(problem);
      if (!sealed)
        return { status: failure ? 'failed' : 'unresolved', awaitingSeal: true, error: 'No final receipt yet' };
      try {
        const prior = JSON.parse(readFileSync(index, 'utf8'));
        if (!isDeepStrictEqual(prior.identity, identity)) throw Error('Mismatched receipt identity');
        if (prior.status === 'failed' && !failure) throw Error('Missing independent failure evidence');
        try {
          if (prior.status === 'passed') verifyAttempt(plan, task, identity, dir);
          else if (['invalid', 'failed', 'unresolved'].includes(prior.status))
            verifyIncident(identity, dir, prior.status);
          else verifyReceipt(plan, task, identity, dir, prior.status);
        } catch (error) {
          // Only a bound seal can raise a measured failure. Alert the
          // controller before transfer and let it verify the originals too.
          if (!confirmedFailure(error)) throw error;
          send({ identity, kind: 'failed', message: error.message });
        }
        ticket.finish();
        return { status: prior.status, groupGone: prior.groupGone };
      } catch (error) {
        return invalid(error);
      }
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
    const context = {
      identity,
      environment,
      dir,
      task,
      buildDigest,
      buildStamp: request.buildStamp,
      pnpm,
      output: join(dir, 'runtime.json'),
    };
    const pkg = 'packages/' + legSuite(task.leg);
    const report = resolve(root, 'scripts/soak/reporter.mjs');
    let failure, problem;
    const check = () => {
      if (failure) return;
      try {
        const signals = readSignals(dir, identity, false);
        failure = signals.failure;
        if (failure) record('failed', failure);
        if (signals.problem && !problem) throw signals.problem;
      } catch (error) {
        problem = error;
        if (failure) send({ identity, kind: 'failed', ...failure });
        invalid(error);
        control.abort();
      }
    };
    const files = watch(dir, (_, name) => {
      if (!name || sidecars.includes(name)) check();
    });
    files.on('error', () => {}); // Periodic scan also covers coalesced/dropped events.
    const monitor = setInterval(() => {
      check();
      try {
        if (!ticket.current()) control.abort();
      } catch (error) {
        problem = error;
        control.abort();
      }
    }, 1000);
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
        stallMs,
        onProgress: (line) => send({ identity, kind: 'progress', line }),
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
