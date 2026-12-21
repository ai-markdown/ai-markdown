// @vitest-environment jsdom
import { act, Activity, useEffect, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AIMarkdownDocuments, AIMarkdownSmoothStream } from '../../index';
import { useSmoothStream, type UseSmoothStreamOptions } from './useSmoothStream';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Chunk(props: UseSmoothStreamOptions) {
  const { content, streaming, flush } = useSmoothStream(props);
  useEffect(() => {
    flushChunk = flush;
  }, [flush]);
  return <span data-streaming={streaming}>{content}</span>;
}

let flushChunk: () => void;
let container: HTMLElement;
let root: Root;
const onDrained = vi.fn();
const message = 'A finished message with enough text for several frames.';

beforeEach(() => {
  vi.useFakeTimers();
  onDrained.mockClear();
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

async function render(content: string, streaming: boolean, mode: 'visible' | 'hidden' = 'visible') {
  await act(async () => {
    root.render(
      <Activity mode={mode}>
        <Chunk content={content} streaming={streaming} onDrained={onDrained} />
      </Activity>
    );
  });
}

async function hideDuringDrain() {
  await render('', true);
  await render(message, false);
  act(() => {
    vi.advanceTimersByTime(32);
  });
  const retained = container.textContent;
  expect(retained.length).toBeGreaterThan(0);
  expect(retained.length).toBeLessThan(message.length);
  await render(message, false, 'hidden');
  return retained;
}

test('flushing a hidden Activity leaves its drain to resume from the retained prefix', async () => {
  const retained = await hideDuringDrain();
  act(() => {
    flushChunk();
    vi.advanceTimersByTime(5000);
  });
  await render(message, false);
  expect(container.textContent).toBe(retained);
  act(() => {
    vi.advanceTimersByTime(32);
  });
  expect(container.textContent.length).toBeGreaterThan(retained.length);
  expect(container.textContent.length).toBeLessThan(message.length);
  expect(onDrained).not.toHaveBeenCalled();
  act(() => {
    vi.runAllTimers();
  });
  expect(container.textContent).toBe(message);
  expect(onDrained).toHaveBeenCalledTimes(1);
});

test('replacing a hidden draining stream snaps without reporting a completed drain', async () => {
  const retained = await hideDuringDrain();
  const replacement = retained + ' changed ending';
  await render(replacement, false, 'hidden');
  await render(replacement, false);
  expect(container.textContent).toBe(replacement);
  act(() => {
    vi.runAllTimers();
  });
  expect(onDrained).not.toHaveBeenCalled();
});

test('longer static edits never commit a streaming frame', async () => {
  const commits: boolean[] = [];
  function Probe({ text }: { text: string }) {
    const frame = useSmoothStream({ content: text, streaming: false, onDrained });
    useLayoutEffect(() => {
      commits.push(frame.streaming);
    });
    return <span>{frame.content}</span>;
  }
  for (const text of ['old', 'old longer', 'completely different', 'short']) {
    await act(async () => root.render(<Probe text={text} />));
    expect(container.textContent).toBe(text);
  }
  expect(commits).not.toContain(true);
  expect(onDrained).not.toHaveBeenCalled();
});

test('static content snaps on mount and append', async () => {
  await render('Static', false);
  expect(container.textContent).toBe('Static');
  await render('Static text', false);
  expect(container.textContent).toBe('Static text');
  expect(onDrained).not.toHaveBeenCalled();
});

test.each([null, undefined])(
  'useSmoothStream treats runtime %s content as empty on mount and update',
  async (value) => {
    const empty = value as unknown as string;
    await render(empty, false);
    expect(container.textContent).toBe('');
    expect(container.querySelector('span')?.dataset.streaming).toBe('false');
    await render('Ready', false);
    expect(container.textContent).toBe('Ready');
    await render(empty, true);
    expect(container.textContent).toBe('');
    expect(container.querySelector('span')?.dataset.streaming).toBe('true');
  }
);

test('a visible static append snaps while the previous stream is draining', async () => {
  await render('', true);
  await render(message, false);
  act(() => {
    vi.advanceTimersByTime(32);
  });
  expect(container.textContent.length).toBeLessThan(message.length);
  await render(message + ' Edited.', false);
  expect(container.textContent).toBe(message + ' Edited.');
  expect(onDrained).not.toHaveBeenCalled();
});

test('a static append after reconnect cannot complete the discarded backlog', async () => {
  await hideDuringDrain();
  const edited = message + ' cached edit';
  await render(edited, false, 'hidden');
  await render(edited, false);
  expect(container.textContent).toBe(edited);
  expect(onDrained).not.toHaveBeenCalled();
  await render(edited + ' later', false);
  expect(onDrained).not.toHaveBeenCalled();
});

test('a successor mounted as the sole streaming predecessor returns from Activity waits for its turn', async () => {
  const page = (visible: boolean, streaming: boolean, successor?: string) => (
    <AIMarkdownDocuments>
      <Activity mode={visible ? 'visible' : 'hidden'}>
        <AIMarkdownSmoothStream documentId="doc" content="First" streaming={streaming} />
      </Activity>
      {successor !== undefined && (
        <div id="second">
          <AIMarkdownSmoothStream documentId="doc" content={successor} />
        </div>
      )}
    </AIMarkdownDocuments>
  );
  await act(async () => root.render(page(true, true)));
  await act(async () => root.render(page(false, true)));
  await act(async () => root.render(page(true, true, '')));
  await act(async () => root.render(page(true, true, 'Second')));
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(container.querySelector('#second')!.textContent).toBe('');
  await act(async () => root.render(page(true, false, 'Second')));
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(container.querySelector('#second')!.textContent).toBe('Second');
});

test.each([null, undefined])('runtime %s content joins the queue as an empty chunk', async (initial) => {
  const page = (content: string) => (
    <AIMarkdownDocuments>
      <AIMarkdownSmoothStream documentId="doc" content="First" streaming />
      <div id="second">
        <AIMarkdownSmoothStream documentId="doc" content={content} />
      </div>
    </AIMarkdownDocuments>
  );
  await act(async () => root.render(page(initial as unknown as string)));
  expect(container.querySelector('#second')!.textContent).toBe('');
  await act(async () => root.render(page('Queued')));
  act(() => {
    vi.advanceTimersByTime(500);
  });
  expect(container.querySelector('#second')!.textContent).toBe('');
});

test('continues math preview during a smooth drain and ends with the real formula', async () => {
  const content = '$' + 'x_i+'.repeat(12) + 'y$';
  await act(async () => root.render(<AIMarkdownSmoothStream content="" streaming />));
  await act(async () => root.render(<AIMarkdownSmoothStream content={content} streaming={false} />));
  const previews = new Set<string>();
  for (let i = 0; i < 150 && !container.querySelector('annotation'); ++i) {
    await act(async () => {
      vi.advanceTimersByTime(16);
    });
    const visible = container.querySelector('.katex-html')?.textContent;
    if (visible && !container.querySelector('annotation')) previews.add(visible);
  }
  expect(previews.size).toBeGreaterThan(1);
  expect(container.querySelector('annotation')?.textContent).toBe(content.slice(1, -1));
});
