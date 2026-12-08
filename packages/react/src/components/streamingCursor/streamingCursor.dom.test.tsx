// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { expectIndicator } from '../../../../../tests/cursor/indicator';
import { AIMarkdownStreamingCursor } from './index';

test('renders both shared indicator states without adding style elements', async () => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value: () => [new DOMRect(10, 20, 8, 20)],
  });
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const styles = [...document.querySelectorAll('style')];
  const view = (content: string) => (
    <div>
      <p>{content}</p>
      <AIMarkdownStreamingCursor />
    </div>
  );
  try {
    await act(async () => root.render(view('Hello')));
    expectIndicator(host, 'streaming');
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expectIndicator(host, 'stalled');
    await act(async () => root.render(view('Hello again')));
    expectIndicator(host, 'streaming');
    expect([...document.querySelectorAll('style')]).toEqual(styles);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});

test('gives the indicator local sizes under a scaled ancestor', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // A 16px line seen through `transform: scale(2)`: rectangles are doubled, layout sizes are not.
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value: () => [new DOMRect(10, 20, 16, 32)],
  });
  const offsetWidth = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
  const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 0));
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const Probe = ({ width, height }: { width: number; height: number }) => <i data-size={`${width}x${height}`} />;
  try {
    await act(async () =>
      root.render(
        <div>
          <p>Hello</p>
          <AIMarkdownStreamingCursor indicator={Probe} />
        </div>
      )
    );
    expect(host.querySelector('[data-size]')?.getAttribute('data-size')).toBe('8x16');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    offsetWidth.mockRestore();
    rect.mockRestore();
    delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
    vi.unstubAllGlobals();
  }
});
