/* global process, AbortController, clearInterval, setInterval */
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { createReadStream, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { URL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Worker } from 'node:worker_threads';
import { claimHost } from './worker-state.mjs';
import { heartbeat, LEASE_MS } from './worker-heartbeat.mjs';
import { originals, perform, releaseOriginals } from './worker-attempt.mjs';

// One independent, bounded command per pipe. The host channel never carries
// task output or file contents, nor does a task channel renew the host lease.
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
const controller = new AbortController();
const { signal } = controller;
const abort = () => controller.abort();
const send = (message) => !process.stdout.destroyed && process.stdout.write(JSON.stringify(message) + '\n');
for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, abort);
for (const stream of [process.stdin, process.stdout]) stream.on('error', abort);
lines.on('error', abort);
lines.on('close', abort);
process.stdout.on('close', abort);

async function serveHost(request, control) {
  const { probeSlots } = request;
  if (probeSlots !== undefined && (!Number.isSafeInteger(probeSlots) || probeSlots < 1))
    throw Error('Invalid probe slots');
  const host = claimHost(request.stateDir, request.batchId);
  const cleanup = [];
  control.release = (ack) => {
    try {
      releaseOriginals(request.stateDir, host, ack);
    } catch (error) {
      cleanup.push({ attemptId: ack.identity?.attemptId, error: error.message });
    }
  };
  let lastRoundTripAt,
    expires = 0,
    healthy = false,
    previous;
  // Only the host channel owns fill workers. A test attempt never starts or
  // accounts for these threads, and the lease stays held until all exit.
  const threads = [];
  const draining = [];
  const probeIntervals = probeSlots === undefined ? undefined : [];
  const fail = (error) => {
    send({ error: 'Probe load failed: ' + error.message });
    abort();
  };
  if (probeSlots !== undefined) {
    control.probeLoad = (count) => {
      try {
        if (!Number.isSafeInteger(count) || count < 0 || count >= probeSlots || count > availableParallelism())
          throw Error('Invalid probe load');
        if (count && !previous) throw Error('Missing probe host lease');
        for (const { thread, startedAt } of threads.splice(count)) {
          if (startedAt !== undefined) probeIntervals.push({ startedAt, endedAt: Date.now() });
          draining.push(thread.terminate());
        }
        while (threads.length < count) {
          const thread = new Worker(new URL('./probe-load.mjs', import.meta.url), { workerData: threads.length });
          const parser = { thread };
          threads.push(parser);
          // An online worker may still be loading the engine and corpus.
          thread.once('message', (message) => {
            if (message === 'active') parser.startedAt = Date.now();
          });
          thread.once('error', fail);
          thread.once('exit', (code) => {
            if (!signal.aborted && threads.includes(parser)) fail(Error('Unexpected parser exit ' + code));
          });
        }
      } catch (error) {
        fail(error);
      }
    };
  }
  const update = () => {
    if (signal.aborted) return;
    try {
      const ready = host.refresh(expires, healthy);
      if (!ready && threads.length) return fail(Error('Lost probe host lease'));
      if (ready === previous) return;
      previous = ready;
      send({ host: { hostId: host.hostId, hostEpoch: host.hostEpoch, ready, lastRoundTripAt } });
    } catch (error) {
      send({ error: error.message });
      abort();
    }
  };
  control.renew = (active) => {
    healthy = active;
    if (healthy) {
      expires = Date.now() + LEASE_MS;
      lastRoundTripAt = new Date().toISOString();
    }
    previous = undefined;
    update();
  };
  control.beat.probe();
  const refresh = setInterval(() => {
    if (!previous && healthy) update();
  }, 1000);
  try {
    if (!signal.aborted) await once(signal, 'abort');
  } finally {
    clearInterval(refresh);
    try {
      if (control.probeLoad) {
        control.probeLoad(0);
        await Promise.all(draining);
      }
    } finally {
      host.close();
    }
  }
  return { status: 'closed', cleanup, probeIntervals };
}

async function transfer({ dir, identity }) {
  const receipt = JSON.parse(readFileSync(join(dir, 'attempt.json'), 'utf8'));
  if (!isDeepStrictEqual(receipt.identity, identity)) throw Error('Wrong retrieval identity');
  const indexed = new Set(receipt.files.map((file) => file.path));
  if (
    indexed.size !== receipt.files.length ||
    originals.some((path) => existsSync(join(dir, path)) !== indexed.has(path))
  )
    throw Error('Remote receipt does not bind all originals');
  for (const path of indexed) if (!originals.includes(path)) throw Error('Unknown file in receipt');
  for (const { path } of receipt.files) {
    for await (const bytes of createReadStream(join(dir, path))) {
      // An interrupted transfer ends without a receipt. Keep disk and
      // integrity errors distinct even if stdin closes at the same time.
      if (signal.aborted) return;
      if (!send({ file: path, data: bytes.toString('base64') })) {
        try {
          await once(process.stdout, 'drain', { signal });
        } catch (error) {
          if (signal.aborted && error.code === 'ABORT_ERR') return;
          throw error;
        }
      }
    }
  }
  return { receipt };
}

async function main(request) {
  const control = { send, signal, abort };
  let allow;
  const permission = new Promise((resolve) => {
    allow = resolve;
  });
  signal.addEventListener('abort', () => allow(false), { once: true });
  const beat = heartbeat({ send, renew: (ready) => control.renew?.(ready), expire: abort });
  control.beat = beat;
  control.permission = async () => {
    if (signal.aborted) return;
    send({ authorize: true });
    if (!(await permission)) abort();
  };
  lines.on('line', (line) => {
    try {
      const message = JSON.parse(line);
      if (beat.receive(message)) return;
      if (message.stop) abort();
      else if (message.grant) allow(true);
      else if (control.probeLoad && Object.hasOwn(message, 'probeLoad') && !signal.aborted)
        control.probeLoad(message.probeLoad);
      else if (message.release && control.release && !signal.aborted) control.release(message.release);
      else abort();
    } catch {
      abort();
    }
  });
  try {
    if (request.action === 'open') return await serveHost(request, control);
    beat.probe();
    if (request.action === 'fetch') return await transfer(request);
    if (!['start', 'reconcile'].includes(request.action)) throw Error('Unknown worker command');
    return await perform(request, control);
  } finally {
    beat.close();
  }
}

lines.once('line', async (line) => {
  try {
    const result = await main(JSON.parse(line));
    if (result !== undefined) send({ result });
  } catch (error) {
    send({ error: error.message });
  } finally {
    lines.close();
    process.stdin.destroy();
  }
});
