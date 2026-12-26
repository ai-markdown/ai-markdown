/* global process, Buffer, setTimeout, clearTimeout */
import { spawn } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';
import { createInterface } from 'node:readline';
import { isDeepStrictEqual as same } from 'node:util';
import { join } from 'node:path';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { heartbeat } from './worker-heartbeat.mjs';
import { ssh, workerCommand } from './worker-remote.mjs';
import { originals, indexFile } from './worker-attempt.mjs';
import { writeRecord } from './reporter.mjs';
import { digest, verifyAttempt, verifyReceipt } from './evidence.mjs';

export { prepareRemote, cleanupRemote } from './worker-remote.mjs';
export { runCommand } from './supervisor.mjs';

const worker = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const local = (host) => host.alias === 'local';

// Checkout paths, transport selection and cleanup belong to the controller.
// A host message can only report admission identity and current health.
function hostState(message, previous) {
  const { hostId, hostEpoch, ready, lastRoundTripAt, resources, ...extra } = message;
  if (
    Object.keys(extra).length ||
    typeof hostId !== 'string' ||
    !hostId ||
    !Number.isSafeInteger(hostEpoch) ||
    hostEpoch < 1 ||
    typeof ready !== 'boolean' ||
    !resources ||
    typeof resources !== 'object' ||
    (previous && (hostId !== previous.hostId || hostEpoch !== previous.hostEpoch))
  )
    throw Error('Invalid worker host metadata');
  return { hostId, hostEpoch, ready, lastRoundTripAt, resources };
}

function channel(host, request, { signal, onEvent, onHost, onFile } = {}) {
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
    reply,
    problem,
    diagnostic = '',
    watchdog;
  const send = (message) => {
    if (!done && !proc.stdin.destroyed) proc.stdin.write(JSON.stringify(message) + '\n');
  };
  const close = () => {
    if (closing || done) return;
    closing = true;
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
    try {
      const message = JSON.parse(line);
      if (beat.receive(message)) return;
      if (message.error) reject(Error(message.error));
      else if (message.authorize) {
        if (!closing && !signal?.aborted && host.ready) send({ grant: true });
        else close();
      } else if (message.event) {
        if (!same(message.event.identity, request.identity)) throw Error('Mismatched worker event');
        onEvent?.(message.event);
      } else if (message.host) {
        if (!onHost) throw Error('Unexpected worker host message');
        advertised = hostState(message.host, advertised);
        if (confirmed && !closing) onHost(advertised);
      } else if (message.file) onFile(message.file, message.data);
      else if (message.result) reply = message.result;
      else throw Error('Invalid worker message');
    } catch (error) {
      reject(error);
    }
  });
  const finished = new Promise((resolve) =>
    proc.once('close', (code, exitSignal) => {
      done = true;
      beat.close();
      clearTimeout(watchdog);
      signal?.removeEventListener('abort', close);
      if (problem || !reply || code !== 0)
        resolve({
          status: 'unresolved',
          error: problem?.message || diagnostic.trim() || 'Worker exited without receipt: ' + (exitSignal ?? code),
        });
      else resolve(reply);
    })
  );
  send(request);
  beat.probe();
  signal?.addEventListener('abort', close, { once: true });
  if (signal?.aborted) close();
  return { close, finished };
}

export function openHost({ alias = 'local', stateDir, batchId, root, signal, onEvent, ...prepared }) {
  signal?.throwIfAborted();
  if (!stateDir || !batchId || !root) throw Error('Missing stateDir, batchId or checkout');
  const host = { alias, stateDir, batchId, root, ...prepared, hostId: undefined, hostEpoch: undefined, ready: false };
  return new Promise((resolve, reject) => {
    const handle = channel(
      host,
      { action: 'open', stateDir, batchId, resources: prepared.resources },
      {
        signal,
        onHost: (state) => {
          Object.assign(host, state);
          onEvent?.({ kind: 'host', ...state });
          if (host.hostId) resolve(host);
        },
      }
    );
    host.close = async () => {
      host.ready = false;
      handle.close();
      await handle.finished;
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
async function fetchAttempt(host, request, destination) {
  mkdirSync(destination, { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(join(destination, '.incoming-'));
  try {
    const received = new Set();
    const reply = await channel(
      host,
      { action: 'fetch', identity: request.identity, dir: request.dir },
      {
        onFile(path, data) {
          if (!originals.includes(path)) throw Error('Invalid remote file');
          appendFileSync(join(staging, path), Buffer.from(data, 'base64'), { mode: 0o600, flush: true });
          received.add(path);
        },
      }
    ).finished;
    if (!reply.receipt) return reply;
    const { receipt } = reply;
    if (!same(receipt.identity, request.identity)) throw Error('Mismatched remote receipt');
    for (const file of receipt.files) {
      if (!received.delete(file.path) || !same(indexFile(staging, file.path), file))
        throw Error('Incomplete remote file');
      const dest = join(destination, file.path);
      if (existsSync(dest)) {
        if (!same(indexFile(destination, file.path), file)) throw Error('Conflicting local file');
      } else renameSync(join(staging, file.path), dest);
    }
    if (received.size) throw Error('Unindexed remote file');
    const existing = join(destination, 'attempt.json');
    if (existsSync(existing)) {
      if (!same(receipt, JSON.parse(readFileSync(existing, 'utf8')))) throw Error('Conflicting local receipt');
    } else writeRecord(destination, 'attempt.json', receipt);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

async function exchange({ root, plan, task, identity, dir, timeoutMs, signal, onEvent, onTransfer, host }, action) {
  if (!host?.hostId || !host.stateDir || host.hostId !== identity.hostId)
    return { status: 'unresolved', error: 'Original execution host is unavailable' };
  const request = {
    root: local(host) && !host.isolated ? (root ?? host.root) : host.root,
    plan,
    task,
    identity,
    action,
    timeoutMs,
    stateDir: host.stateDir,
    pnpm: host.pnpm,
    buildDigest: host.buildDigest,
    dir: local(host) ? dir : join(host.stateDir, 'worker-attempts', digest(identity.attemptId)),
  };
  let failed = false;
  const forward = (event) => {
    if (event.kind === 'failed') failed = true;
    onEvent?.(event);
  };
  try {
    const reply = await channel(host, request, { signal, onEvent: forward }).finished;
    if (!reply.groupGone) return { ...reply, status: failed ? 'failed' : 'unresolved' };
    if (!local(host)) {
      const started = Date.now();
      try {
        const incomplete = await fetchAttempt(host, request, dir);
        if (incomplete) return { ...incomplete, status: failed ? 'failed' : 'unresolved' };
      } finally {
        // A retry can have a different transport cost but the same receipt.
        onTransfer?.(Math.max(0, Date.now() - started));
      }
    }
    const receipt = JSON.parse(readFileSync(join(dir, 'attempt.json'), 'utf8'));
    if (receipt.status !== reply.status || !same(receipt.identity, identity) || !receipt.groupGone)
      throw Error('Incorrect attempt receipt');
    if (reply.status === 'passed') verifyAttempt(plan, task, identity, dir);
    else if (['interrupted', 'neverStarted', 'timeout', 'oom'].includes(reply.status))
      verifyReceipt(plan, task, identity, dir, reply.status);
    else if (!['invalid', 'failed', 'unresolved'].includes(reply.status)) throw Error('Unknown task status');
    return { ...receipt, status: failed ? 'failed' : reply.status };
  } catch (error) {
    return { status: failed ? 'failed' : 'invalid', error: error.message };
  }
}

export const executeTask = (options) => exchange(options, 'start');
export const reconcileTask = (options) => exchange(options, 'reconcile');
