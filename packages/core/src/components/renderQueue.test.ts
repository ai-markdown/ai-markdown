import { expect, test } from 'vitest';
import { createRenderQueue } from './renderQueue';

test('serializes owners, coalesces superseded frames, and cancels unmounted owners', async () => {
  const queue = createRenderQueue();
  const events: string[] = [];
  const a = {},
    b = {},
    gone = {};
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const first = queue.enqueue(a, async () => {
    events.push('a:start');
    await barrier;
    events.push('a:end');
  });
  const skipped = queue.enqueue(b, async () => {
    events.push('b:stale');
  });
  const final = queue.enqueue(b, async () => {
    events.push('b:final');
  });
  const removed = queue.enqueue(gone, async () => {
    events.push('gone');
  });
  queue.cancel(gone);
  await Promise.all([skipped, removed]);
  expect(events).toEqual(['a:start']);
  release();
  await Promise.all([first, final]);
  expect(events).toEqual(['a:start', 'a:end', 'b:final']);
});

test('a failed task does not poison later diagrams', async () => {
  const queue = createRenderQueue();
  const failed = queue.enqueue({}, async () => {
    throw new Error('bad diagram');
  });
  let ran = false;
  const next = queue.enqueue({}, async () => {
    ran = true;
  });
  await expect(failed).rejects.toThrow('bad diagram');
  await next;
  expect(ran).toBe(true);
});

test('host work is exclusive and cannot be overtaken by another runtime', async () => {
  const queue = createRenderQueue();
  const gate = Promise.withResolvers<void>();
  const host = Promise.withResolvers<void>();
  const events: string[] = [];
  const first = queue.enqueue({}, () => gate.promise, {});
  const exclusive = queue.enqueue({}, async () => {
    events.push('host');
    await host.promise;
  });
  const other = queue.enqueue(
    {},
    async () => {
      events.push('other');
    },
    {}
  );
  expect(events).toEqual([]);
  gate.resolve();
  await first;
  expect(events).toEqual(['host']);
  host.resolve();
  await Promise.all([exclusive, other]);
  expect(events).toEqual(['host', 'other']);
});

test('coalescing and cancellation preserve the order on both sides of a host job', async () => {
  const queue = createRenderQueue();
  const gate = Promise.withResolvers<void>();
  const scope = {};
  const owner = {};
  const gone = {};
  const events: string[] = [];
  const record = (name: string) => async () => {
    events.push(name);
  };
  const first = queue.enqueue({}, () => gate.promise, scope);
  const skipped = queue.enqueue(owner, record('stale'), scope);
  const cancelled = queue.enqueue(gone, record('gone'), scope);
  const host = queue.enqueue({}, record('host'));
  const last = queue.enqueue({}, record('after'), scope);
  const replacement = queue.enqueue(owner, record('before'), scope);
  queue.cancel(gone);
  await Promise.all([skipped, cancelled]);
  expect(events).toEqual([]);
  gate.resolve();
  await Promise.all([first, replacement, host, last]);
  expect(events).toEqual(['before', 'host', 'after']);
});

test('cancelling an exclusive waiter releases independent work immediately', async () => {
  const queue = createRenderQueue();
  const gate = Promise.withResolvers<void>();
  const host = {};
  const first = queue.enqueue({}, () => gate.promise, {});
  const blocked = queue.enqueue(host, async () => {
    throw new Error('cancelled host ran');
  });
  let ran = false;
  const second = queue.enqueue(
    {},
    async () => {
      ran = true;
    },
    {}
  );
  expect(ran).toBe(false);
  queue.cancel(host);
  expect(ran).toBe(true);
  gate.resolve();
  await Promise.all([first, blocked, second]);
});

test('changing runtime removes the old waiter and queues the replacement behind a host', async () => {
  const queue = createRenderQueue();
  const gate = Promise.withResolvers<void>();
  const scope = {};
  const owner = {};
  const events: string[] = [];
  const first = queue.enqueue({}, () => gate.promise, scope);
  const skipped = queue.enqueue(
    owner,
    async () => {
      events.push('stale');
    },
    scope
  );
  const host = queue.enqueue({}, async () => {
    events.push('host');
  });
  const replacement = queue.enqueue(
    owner,
    async () => {
      events.push('new runtime');
    },
    {}
  );
  await skipped;
  expect(events).toEqual([]);
  gate.resolve();
  await Promise.all([first, host, replacement]);
  expect(events).toEqual(['host', 'new runtime']);
});
