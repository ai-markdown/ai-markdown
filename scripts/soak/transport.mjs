/* global process, Buffer, setTimeout, clearTimeout */
import { spawn } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual as same } from 'node:util';
import { join } from 'node:path';
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { heartbeat } from './worker-heartbeat.mjs';
import { ssh, workerCommand } from './worker-remote.mjs';
import { originals, indexFile } from './worker-attempt.mjs';
import { writeRecord } from './reporter.mjs';
import { confirmedFailure, digest, verifyAttempt, verifyIncident, verifyReceipt } from './evidence.mjs';

export { prepareRemote, cleanupRemote } from './worker-remote.mjs';
export { runCommand } from './supervisor.mjs';

const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const local = (host) => host.alias === 'local';
// A worker's own unresolved result cannot certify a channel loss.
const channelLost = Symbol('channelLost');

// Checkout paths, transport selection and cleanup belong to the controller.
// A host message can only report admission identity and current health.
function hostState(message, previous) {
  const { hostId, hostEpoch, ready, lastRoundTripAt, ...extra } = message;
  if (
    Object.keys(extra).length ||
    typeof hostId !== 'string' ||
    !hostId ||
    !Number.isSafeInteger(hostEpoch) ||
    hostEpoch < 1 ||
    typeof ready !== 'boolean' ||
    (previous && (hostId !== previous.hostId || hostEpoch !== previous.hostEpoch))
  )
    throw Error('Invalid worker host metadata');
  return { hostId, hostEpoch, ready, lastRoundTripAt };
}

function channel(
  host,
  request,
  { signal, onEvent, onHost, onFile, onInvalid, onResult, transferIdleMs = 120_000 } = {}
) {
  const proc = local(host)
    ? spawn(process.execPath, [host.isolated ? join(host.root, 'scripts/soak/worker.mjs') : worker], {
        cwd: host.isolated ? host.root : undefined,
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: true,
        env: { ...process.env, NODE_OPTIONS: '', NODE_PATH: '' },
      })
    : ssh(host.alias, workerCommand(host.root, host.nodePath));
  const lines = createInterface({ input: proc.stdout, crlfDelay: Infinity });
  let closing = false,
    done = false,
    workerError = false,
    reply,
    problem,
    diagnostic = '',
    watchdog,
    transferTimer;
  const send = (message) => {
    if (!done && !proc.stdin.destroyed) proc.stdin.write(JSON.stringify(message) + '\n');
  };
  const close = () => {
    if (closing || done) return;
    closing = true;
    clearTimeout(transferTimer);
    if (onHost) host.ready = false;
    send({ stop: true });
    // Killing a stuck supervision channel never counts as a task receipt.
    watchdog = setTimeout(() => proc.kill('SIGKILL'), 15000);
    watchdog.unref();
  };
  const reject = (error) => {
    problem ??= error;
    close();
  };
  // A lookup can only replay a finite journal and return a receipt. Pings
  // cannot extend its wait. Never impose this timer on task execution.
  if (onFile || request.action === 'reconcile') {
    const message = onFile ? 'No progress receiving worker evidence' : 'No response to worker receipt lookup';
    transferTimer = setTimeout(() => reject(Error(message)), transferIdleMs);
    transferTimer.unref();
  }
  // A worker's observation of a healthy pipe never overrides a missed
  // controller round trip. Both peers must see their own echo.
  let confirmed = false,
    advertised;
  const beat = heartbeat({
    send,
    expire: () => reject(Error('Worker communication lease expired')),
    renew: (healthy) => {
      if (healthy === confirmed) return;
      confirmed = healthy;
      if (advertised && !closing) onHost?.(healthy ? advertised : { ready: false });
    },
  });
  proc.on('error', reject);
  proc.stdout.on('error', reject);
  proc.stderr.on('error', reject);
  lines.on('error', reject);
  // A half-closed SSH pipe can still have a live process and writable
  // stdin. Fence it immediately, without waiting for a missing heartbeat.
  lines.once('close', () => {
    if (!reply) close();
  });
  proc.stdin.on('error', (error) => {
    // A best-effort stop after EOF may race with process exit. Preserve
    // the original diagnostic instead of replacing it with that EPIPE.
    if (!reply && !closing) reject(error);
  });
  proc.stderr.setEncoding('utf8');
  proc.stderr.on('data', (text) => {
    diagnostic = (diagnostic + text).slice(-4096);
  });
  lines.on('line', (line) => {
    let message;
    try {
      message = JSON.parse(line);
      if ((Object.hasOwn(message, 'event') || Object.hasOwn(message, 'result')) && Object.keys(message).length !== 1)
        throw Error('Ambiguous worker evidence');
      if (beat.receive(message)) {
        // An expired lease still drains the pipe during stop. Keep bound
        // negative signals, never progress, grants or a successful result.
        if (message.result?.status === 'failed') onResult?.(message.result);
        const event = message.event;
        if (
          event?.kind !== 'failed' &&
          event?.kind !== 'invalid' &&
          !(event?.kind === 'stopped' && ['failed', 'invalid', 'oom', 'timeout'].includes(event.status))
        )
          return;
      }
      if (message.error) {
        workerError = true;
        // An interrupted fetch sends no result. An explicit retrieval error
        // still invalidates the evidence if the pipe is already closing.
        if (onFile) throw Error(message.error);
        reject(Error(message.error));
      } else if (message.authorize) {
        if (request.action !== 'start') throw Error('Unexpected worker authorization request');
        if (!closing && !signal?.aborted && host.ready) send({ grant: true });
        else close();
      } else if (message.event) {
        if (!onEvent || !same(message.event.identity, request.identity)) throw Error('Mismatched worker event');
        onEvent(message.event);
      } else if (message.host) {
        if (!onHost) throw Error('Unexpected worker host message');
        advertised = hostState(message.host, advertised);
        if (confirmed && !closing) onHost(advertised);
      } else if (message.file) {
        if (onFile(message.file, message.data) > 0 && !closing) transferTimer.refresh();
      } else if (message.result) {
        if (reply) throw Error('Multiple worker results');
        onResult?.(message.result);
        reply = message.result;
      } else throw Error('Invalid worker message');
    } catch (error) {
      // EOF can cut the final line in half. A complete contradictory
      // response, however, must fence dispatch even if the pipe then dies.
      reject(error);
      if (message) {
        try {
          onInvalid?.(error);
        } catch {
          // A failing controller (e.g. a full ledger disk) may itself have
          // thrown above. Preserve that first error and finish closing.
        }
      }
    }
  });
  const finished = new Promise((resolve) =>
    proc.once('close', (code, exitSignal) => {
      done = true;
      beat.close();
      clearTimeout(transferTimer);
      clearTimeout(watchdog);
      signal?.removeEventListener('abort', close);
      if (problem || !reply || code !== 0)
        resolve({
          status: 'unresolved',
          [channelLost]: !workerError && !signal?.aborted,
          error: problem?.message || diagnostic.trim() || 'Worker exited without receipt: ' + (exitSignal ?? code),
        });
      else resolve(reply);
    })
  );
  send(request);
  beat.probe();
  signal?.addEventListener('abort', close, { once: true });
  if (signal?.aborted) close();
  return { close, finished, send };
}

export function openHost({ alias = 'local', stateDir, batchId, root, signal, onEvent, probeSlots, ...prepared }) {
  signal?.throwIfAborted();
  if (!stateDir || !batchId || !root) throw Error('Missing stateDir, batchId or checkout');
  const host = { alias, stateDir, batchId, root, ...prepared, hostId: undefined, hostEpoch: undefined, ready: false };
  return new Promise((resolve, reject) => {
    const handle = channel(
      host,
      { action: 'open', stateDir, batchId, probeSlots },
      {
        signal,
        onHost: (state) => {
          Object.assign(host, state);
          onEvent?.({ kind: 'host', ...state });
          if (host.hostId) resolve(host);
        },
      }
    );
    if (probeSlots !== undefined) {
      let requested = 0;
      host.setProbeLoad = (count) => {
        if (!Number.isSafeInteger(count) || count < 0 || count >= probeSlots) throw Error('Invalid probe load');
        if (requested === count) return;
        requested = count;
        handle.send({ probeLoad: count });
      };
    }
    if (!local(host))
      host.release = (receipt) => {
        if (receipt.status === 'passed' && receipt.groupGone && receipt.identity.hostId === host.hostId)
          handle.send({ release: { identity: receipt.identity, seal: digest(receipt) } });
      };
    host.close = async () => {
      host.ready = false;
      handle.close();
      const result = await handle.finished;
      if (result.cleanup?.length) host.cleanup = result.cleanup;
      if (probeSlots !== undefined) {
        if (result.status !== 'closed') throw Error(result.error || 'Probe host failed');
        return result.probeIntervals;
      }
    };
    handle.finished.then((result) => {
      host.ready = false;
      if (!host.hostId) reject(Error(result.error || 'Host did not open'));
      else onEvent?.({ kind: 'host', ready: false, closed: true, error: result.error });
    });
  });
}

// Receive into a fresh staging directory. A partial transfer cannot be
// mistaken for a sealed attempt. Never replace conflicting local evidence.
async function fetchAttempt(host, request, destination, transferIdleMs, onInvalid, signal) {
  mkdirSync(destination, { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(join(destination, '.incoming-'));
  const handles = new Map();
  function closeFiles(flush) {
    for (const [name, fd] of handles) {
      handles.delete(name);
      try {
        if (flush) fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
    }
  }
  try {
    const received = new Set();
    const reply = await channel(
      host,
      { action: 'fetch', identity: request.identity, dir: request.dir },
      {
        signal,
        transferIdleMs,
        onInvalid,
        onResult(result) {
          if (!result.receipt) throw Error('Missing transfer receipt');
        },
        onFile(path, data) {
          if (!originals.includes(path)) throw Error('Invalid remote file');
          const bytes = Buffer.from(data, 'base64');
          if (!handles.has(path)) handles.set(path, openSync(join(staging, path), 'wx', 0o600));
          writeFileSync(handles.get(path), bytes);
          received.add(path);
          return bytes.length;
        },
      }
    ).finished;
    if (signal?.aborted) return { status: 'unresolved', error: signal.reason?.message };
    if (!reply.receipt) return reply;
    const { receipt } = reply;
    if (!same(receipt.identity, request.identity)) throw Error('Mismatched remote receipt');
    closeFiles(true);
    for (const file of receipt.files) {
      if (!received.delete(file.path) || !same(indexFile(staging, file.path), file))
        throw Error('Incomplete remote file');
    }
    if (received.size) throw Error('Unindexed remote file');
    for (const file of receipt.files) {
      const dest = join(destination, file.path);
      if (existsSync(dest)) {
        if (!same(indexFile(destination, file.path), file)) throw Error('Conflicting local file');
      } else renameSync(join(staging, file.path), dest);
    }
    const existing = join(destination, 'attempt.json');
    if (existsSync(existing)) {
      if (!same(receipt, JSON.parse(readFileSync(existing, 'utf8')))) throw Error('Conflicting local receipt');
    } else writeRecord(destination, 'attempt.json', receipt);
  } finally {
    closeFiles(false);
    rmSync(staging, { recursive: true, force: true });
  }
}

async function exchange(
  {
    root,
    plan,
    task,
    identity,
    dir,
    stallMs,
    signal,
    onEvent,
    onTransfer,
    onVerified,
    transferIdleMs,
    host,
    automatic,
  },
  action
) {
  if (!host?.hostId || !host.stateDir || host.hostId !== identity.hostId)
    return { status: 'unresolved', error: 'Original execution host is unavailable' };
  const lookupSignal = action === 'reconcile' && automatic ? signal : undefined;
  if (lookupSignal?.aborted) return { status: 'unresolved', error: lookupSignal.reason?.message };
  const request = {
    root: local(host) && !host.isolated ? (root ?? host.root) : host.root,
    plan,
    task,
    identity,
    action,
    stallMs,
    stateDir: host.stateDir,
    pnpm: host.pnpm,
    buildDigest: host.buildDigest,
    buildStamp: host.buildStamp,
    dir: local(host) ? dir : join(host.stateDir, 'worker-attempts', digest(identity.attemptId)),
  };
  let failed = false,
    invalid;
  const forward = (event) => {
    if (event.kind === 'failed') failed = true;
    if (event.kind === 'invalid') invalid ??= event.message;
    onEvent?.(event);
  };
  const onInvalid = (error) => {
    if (!invalid) forward({ identity, kind: 'invalid', message: error.message });
  };
  const incomplete = (reply) => ({
    status: failed ? 'failed' : invalid ? 'invalid' : 'unresolved',
    error: invalid ?? reply.error,
  });
  try {
    const reply = await channel(host, request, {
      signal,
      transferIdleMs,
      onEvent: forward,
      onInvalid,
      onResult(result) {
        if (result.status === 'failed' && !failed) throw Error('Missing independent failure evidence');
      },
    }).finished;
    if (lookupSignal?.aborted) return incomplete({ error: lookupSignal.reason?.message });
    if (invalid || reply.groupGone !== true) {
      const result = incomplete(reply);
      // Only a lost main SSH channel or a still-open original dispatch can
      // benefit from another lookup. Never multiply the fetch retry below.
      if (result.status === 'unresolved' && !local(host) && !signal?.aborted) {
        if (reply[channelLost]) result.lookup = 'lost';
        else if (action === 'reconcile' && reply.awaitingSeal === true) result.lookup = 'open';
      }
      return result;
    }
    if (!local(host)) {
      const started = Date.now();
      try {
        // Retry a lost transfer once against the same sealed attempt. A bad
        // receipt or a digest mismatch throws and must never be retried here.
        const fetch = () => fetchAttempt(host, request, dir, transferIdleMs, onInvalid, lookupSignal);
        let lost = await fetch();
        if (!invalid && !lookupSignal?.aborted && lost?.status === 'unresolved') lost = await fetch();
        if (lost || invalid) return incomplete(lost);
      } finally {
        // A retry can have a different transport cost but the same receipt.
        onTransfer?.(Math.max(0, Date.now() - started));
      }
    }
    let record, receipt;
    if (reply.status === 'passed') {
      record = verifyAttempt(plan, task, identity, dir);
      receipt = record.receipt;
    } else if (['interrupted', 'neverStarted', 'timeout', 'oom'].includes(reply.status))
      receipt = verifyReceipt(plan, task, identity, dir, reply.status);
    else if (['invalid', 'failed', 'unresolved'].includes(reply.status))
      receipt = verifyIncident(identity, dir, reply.status);
    else throw Error('Unknown task status');
    if (receipt.status !== reply.status || !same(receipt.identity, identity) || !receipt.groupGone)
      throw Error('Incorrect attempt receipt');
    if (record && !failed) onVerified?.(record);
    return { ...receipt, status: failed ? 'failed' : reply.status };
  } catch (error) {
    // Only the local verifier can raise this after binding the sealed files
    // and process-group receipt. An interruption cannot hide a measured failure.
    if (confirmedFailure(error)) {
      forward({ identity, kind: 'failed', message: error.message });
      onVerified?.({ failure: error });
      return { status: 'failed', groupGone: true, error: error.message };
    }
    onInvalid(error);
    return incomplete(error);
  }
}

export const executeTask = (options) => exchange(options, 'start');
export const reconcileTask = (options) => exchange(options, 'reconcile');
