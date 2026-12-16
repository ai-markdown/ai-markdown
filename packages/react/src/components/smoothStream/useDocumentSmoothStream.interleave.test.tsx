// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, Activity, memo, useContext, useLayoutEffect, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AIMarkdownDocuments } from '../AIMarkdownDocuments';
import { SmoothCoordinatorContext, type SmoothCoordinator } from './coordinator';
import { useDocumentSmoothStream } from './useDocumentSmoothStream';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const created: SmoothCoordinator[] = [];
const events: string[] = [];
const subscriptions = new Set<() => void>();
vi.mock('./coordinator', async (original) => {
  const mod = await original<typeof import('./coordinator')>();
  return {
    ...mod,
    createSmoothCoordinator: (onEmpty?: () => void) => {
      const index = created.length + 1;
      const scope = mod.createSmoothCoordinator(() => {
        events.push(`empty ${index}`);
        onEmpty?.();
      });
      const register = scope.register.bind(scope);
      scope.register = (id) => {
        events.push(`register ${index}`);
        register(id);
      };
      const release = scope.release.bind(scope);
      scope.release = (id) => {
        events.push(`release ${index}`);
        release(id);
      };
      const subscribe = scope.subscribe.bind(scope);
      scope.subscribe = (cb) => {
        const stop = subscribe(cb);
        subscriptions.add(stop);
        return () => {
          subscriptions.delete(stop);
          stop();
        };
      };
      created.push(scope);
      return scope;
    },
  };
});

let root: Root;
let container: HTMLElement;
let bCommits = 0;
const body = 'C must wait';

beforeEach(() => {
  created.length = 0;
  events.length = 0;
  bCommits = 0;
  subscriptions.clear();
  container = document.createElement('div');
  root = createRoot(container);
  vi.useFakeTimers({
    toFake: [
      'queueMicrotask',
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'Date',
      'performance',
    ],
  });
});

function flushQueue() {
  act(() => {
    vi.runAllTicks();
  });
}

afterEach(() => {
  act(() => root.unmount());
  flushQueue();
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(subscriptions.size).toBe(0);
});

// B must not get another render from the parent when C arrives. In particular
// a static B has no frame or input change to repair a lost done report.
const Chunk = memo(function Chunk({ name, content, streaming }: { name: string; content: string; streaming: boolean }) {
  const ctx = useContext(SmoothCoordinatorContext)!;
  events.push(`resolve ${name} ${created.indexOf(ctx.getCoordinator('doc')) + 1}`);
  const output = useDocumentSmoothStream({ documentId: 'doc', content, streaming });
  useLayoutEffect(() => {
    if (name === 'B') bCommits++;
  });
  useLayoutEffect(() => {
    // Run A's deferred release after the entire batch renders, before passive registration.
    if (name === 'B') vi.runAllTicks();
  }, [name]);
  return (
    <span data-chunk={name} data-streaming={output.streaming}>
      {output.content}
    </span>
  );
});

function render(children: ReactNode) {
  act(() => root.render(<AIMarkdownDocuments>{children}</AIMarkdownDocuments>));
}

function showPair(streaming: boolean, successor?: string, content = 'B') {
  render(
    <>
      <Chunk name="B" content={content} streaming={streaming} />
      {successor !== undefined && <Chunk name="C" content={successor} streaming={successor === ''} />}
    </>
  );
  flushQueue();
}

function replaceA(streaming: boolean, together = false) {
  render(<Chunk name="A" content="A" streaming />);
  flushQueue();
  render(null);
  showPair(streaming, together ? '' : undefined);
  const trace = events.join(' | ');
  const release = events.indexOf('release 1');
  const read = events.indexOf('resolve B 1', release);
  const empty = events.indexOf('empty 1');
  expect(release, trace).toBeGreaterThanOrEqual(0);
  expect(read, trace).toBeGreaterThan(release);
  if (together) expect(events.slice(read, empty), trace).toContain('resolve C 1');
  expect(empty, trace).toBeGreaterThan(read);
  expect(events.indexOf('register 2'), trace).toBeGreaterThan(empty);
  expect(created, trace).toHaveLength(2);
  expect(created[0].order, trace).toHaveLength(0);
  expect(created[1].order, trace).toHaveLength(together ? 2 : 1);
  expect(container.textContent).toBe('B');
  return created[1];
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

const successor = () => container.querySelector<HTMLElement>('[data-chunk="C"]')!;

test.each([true, false])('B reports its own completion after eviction (streaming at mount: %s)', (streaming) => {
  const live = replaceA(streaming);
  const [b] = live.order;
  const before = bCommits;
  expect(live.done.has(b), events.join(' | ')).toBe(!streaming);
  showPair(streaming, '');
  expect(live.order).toHaveLength(2);
  const c = live.order[1];
  expect(live.earliestBlockerOf(c)).toBe(streaming ? b : null);
  expect(successor().dataset.streaming).toBe(String(!streaming));
  showPair(streaming, body);
  advance(500);
  expect(bCommits).toBe(before);
  if (streaming) {
    expect(successor().textContent).toBe('');
    expect(successor().dataset.streaming).toBe('false');
    showPair(false, body);
    advance(500);
  }
  flushQueue();
  expect(bCommits).toBe(before + Number(streaming));
  expect(live.done.has(b)).toBe(true);
  expect(live.earliestBlockerOf(c)).toBeNull();
  expect(successor().textContent).toBe(body);
  if (streaming) {
    showPair(true, body);
    expect(live.done.has(b)).toBe(true);
    expect(successor().textContent).toBe(body);
  }
});

test.each(['stalled', 'progress', 'released'])('C watches the current blocker after eviction: %s', (scenario) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const live = replaceA(true, true);
  const [b, c] = live.order;
  // Leave C's props alone: a re-render could repair a stale warning timer.
  advance(9000);
  expect(live.earliestBlockerOf(c)).toBe(b);
  expect(successor().textContent).toBe('');
  expect(warn).not.toHaveBeenCalled();

  if (scenario === 'released') {
    showPair(false, body);
    advance(20_000);
    expect(successor().textContent).toBe(body);
    expect(warn).not.toHaveBeenCalled();
    return;
  }
  if (scenario === 'progress') {
    showPair(true, '', 'B progressing');
    advance(500);
    expect(container.querySelector('[data-chunk="B"]')!.textContent.length).toBeGreaterThan(1);
    expect(live.lastProgressAt.get(b) ?? 0).toBeGreaterThan(Date.now() - 1000);
    advance(500);
    expect(warn).not.toHaveBeenCalled();
  }
  advance(scenario === 'progress' ? 10_000 : 1000);
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('stuck `streaming` flag'));
  advance(10_000);
  expect(warn).toHaveBeenCalledTimes(1);
});

test('a queued release check cannot grant a hidden C the first turn in a replacement queue', () => {
  function page(hidden: boolean, predecessor: boolean, content: string) {
    render(
      <>
        {predecessor && <Chunk name="B" content="B" streaming />}
        <Activity mode={hidden ? 'hidden' : 'visible'}>
          <Chunk name="C" content={content} streaming={content === ''} />
        </Activity>
      </>
    );
  }
  page(false, false, '');
  page(true, false, '');
  flushQueue();
  expect(created[0].order).toHaveLength(0);
  expect(subscriptions.size).toBe(0);
  page(false, true, '');
  flushQueue();
  page(false, true, body);
  advance(500);
  expect(successor().textContent).toBe('');
  page(false, false, body);
  flushQueue();
  advance(500);
  expect(successor().textContent).toBe(body);
});
