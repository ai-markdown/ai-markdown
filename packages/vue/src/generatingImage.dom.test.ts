// @vitest-environment jsdom
//
// An image at the tail of the stream hides the cursor in both of its phases:
// while its URL is unfinished (the "Generating…" pill, a `span` with text)
// and once it is an `img`. The cursor comes back when prose follows.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, ref } from 'vue';
import { createRemendPreprocessor } from '@ai-markdown/engine';
import { AIMarkdown, AIMarkdownStreamingCursor } from './index';
import { MarkdownImage, createMarkdownImage } from './rich/image';

const frames: FrameRequestCallback[] = [];
beforeEach(() => {
  frames.length = 0;
  const Observer = class {
    observe() {}
    disconnect() {}
  };
  vi.stubGlobal('MutationObserver', Observer);
  vi.stubGlobal('ResizeObserver', Observer);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  // jsdom's Range has no client rectangles at all; an empty list is what a
  // browser reports for a range that has no layout box yet.
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [] });
});
afterEach(() => {
  delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

it.each([
  ['the default image renderer', undefined],
  ['MarkdownImage', MarkdownImage],
  ['MarkdownImage without a preview', createMarkdownImage({ preview: false })],
])('%s: an image tail hides the cursor while it is generating and once it is done', async (_name, rich) => {
  const preprocessors = [createRemendPreprocessor()];
  for (const lead of ['Here is the chart:\n\n', 'Here is the chart: ']) {
    const content = ref(`${lead}![sales chart](https://example.com/chart.p`);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const app = createApp({
      render: () =>
        h(AIMarkdown, {
          content: content.value,
          streaming: true,
          streamingCursor: AIMarkdownStreamingCursor,
          contentPreprocessors: preprocessors,
          ...(rich ? { customComponents: { img: rich } } : {}),
        }),
    });
    app.mount(host);
    const range = vi.spyOn(document, 'createRange');
    /** The text the cursor is measured against after this frame, or null when it stays hidden. */
    const anchor = async () => {
      await nextTick();
      range.mockClear();
      // The observers are stubbed, so ask for the measurement a mutation would schedule.
      window.dispatchEvent(new Event('resize'));
      for (const callback of frames.splice(0)) callback(0);
      return (range.mock.results.at(-1)?.value as Range | undefined)?.startContainer.textContent ?? null;
    };

    expect(await anchor()).toBeNull();
    expect(host.querySelector('.aimd-image-generating')?.getAttribute('data-aimd-cursor')).toBe('deny');

    content.value = `${lead}![sales chart](https://example.com/chart.png)`;
    expect(await anchor()).toBeNull();
    expect(host.querySelector('.aimd-image-generating')).toBeNull();
    // Mounted and not loaded, the rich image shows "Loading…" text beside the img.
    if (rich) expect(host.querySelector('.aimd-image-feedback')?.textContent).toBeTruthy();
    expect(host.querySelector('img')?.getAttribute('src')).toBe('https://example.com/chart.png');

    content.value += '\n\nSales rose.';
    expect(await anchor()).toBe('Sales rose.');

    range.mockRestore();
    app.unmount();
    host.remove();
  }
});
