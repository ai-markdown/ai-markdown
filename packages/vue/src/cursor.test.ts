// @vitest-environment jsdom
//
// The streaming cursor under jsdom: what it reads from the tail marker,
// which tails keep it hidden, and that every observer, listener and frame
// it took out is released on unmount. jsdom lays nothing out, so a range
// never has client rectangles and the marker can never become visible
// here; the branch a measurement took is read from whether it reached
// `document.createRange` and on which text node.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectIndicator } from '../../../tests/cursor/indicator';
import { createApp, defineComponent, h, KeepAlive, nextTick, reactive, ref, type App } from 'vue';
import { AIMarkdown, AIMarkdownStreamingCursor, type AIMarkdownStreamingIndicatorProps } from './index';

type Callback = (...args: unknown[]) => void;
/** Every observer the cursor constructs, with its callback and spies. */
const observers: {
  kind: 'mutation' | 'resize';
  callback: Callback;
  observe: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}[] = [];
/** Pending animation frames by id. */
const frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
const runFrames = () => {
  const due = [...frames.entries()];
  frames.clear();
  for (const [, callback] of due) callback(0);
};

beforeEach(() => {
  observers.length = 0;
  frames.clear();
  nextFrame = 1;
  const make = (kind: 'mutation' | 'resize') =>
    class {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(callback: Callback) {
        observers.push({ kind, callback, observe: this.observe, disconnect: this.disconnect });
      }
    };
  vi.stubGlobal('MutationObserver', make('mutation'));
  vi.stubGlobal('ResizeObserver', make('resize'));
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      const id = nextFrame++;
      frames.set(id, callback);
      return id;
    })
  );
  vi.stubGlobal(
    'cancelAnimationFrame',
    vi.fn((id: number) => {
      frames.delete(id);
    })
  );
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

/** Mount a root `div` holding `children` and the cursor last, as AIMarkdown does. */
function mount(children: () => ReturnType<typeof h>[]): { app: App; root: HTMLElement; marker: HTMLElement } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const app = createApp({
    render: () => h('article', [...children(), h(AIMarkdownStreamingCursor)]),
  });
  app.mount(host);
  const root = host.firstElementChild as HTMLElement;
  const marker = root.querySelector<HTMLElement>('[data-aimd-streaming-cursor]')!;
  return { app, root, marker };
}
/** The indicator is mounted exactly while the cursor has a place to show. */
const shown = (marker: HTMLElement) => marker.firstElementChild!.childElementCount > 0;
const tail = (kind: string, extra: Record<string, string> = {}) =>
  h('span', { 'data-aimd-tail-kind': kind, 'data-aimd-clobber-prefix': 'doc-', style: { display: 'none' }, ...extra });

/** The text the cursor was measured against, or null when it stayed hidden. */
const anchor = (children: ReturnType<typeof h>[]) => {
  const { app } = mount(() => children);
  const range = vi.spyOn(document, 'createRange');
  runFrames();
  const measured = range.mock.results.at(-1)?.value as Range | undefined;
  const anchored = measured?.startContainer.textContent ?? null;
  range.mockRestore();
  app.unmount();
  return anchored;
};

describe('AIMarkdownStreamingCursor', () => {
  it('works without layout or animation frames and can measure again on a later resize', async () => {
    vi.stubGlobal('requestAnimationFrame', undefined);
    delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
    const { app, marker } = mount(() => [h('p', 'hello')]);
    try {
      await nextTick();
      expect(shown(marker)).toBe(false);
      Object.defineProperty(Range.prototype, 'getClientRects', {
        configurable: true,
        value: () => [new DOMRect(1, 2, 8, 20)],
      });
      window.dispatchEvent(new Event('resize'));
      await nextTick();
      expect(shown(marker)).toBe(true);
    } finally {
      app.unmount();
    }
  });
  it('renders the shared dot and ring and resets the stall clock only for content mutations', async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
    Object.defineProperty(Range.prototype, 'getClientRects', {
      configurable: true,
      value: () => [new DOMRect(10, 20, 8, 20)],
    });
    const { app, root, marker } = mount(() => [h('p', 'hello')]);
    try {
      runFrames();
      await nextTick();
      expect(shown(marker)).toBe(true);
      expectIndicator(marker, 'streaming');
      vi.advanceTimersByTime(4999);
      observers[0].callback([{ target: marker.firstElementChild }]);
      observers[1].callback([]);
      runFrames();
      vi.advanceTimersByTime(1);
      await nextTick();
      expect(shown(marker)).toBe(true);
      expectIndicator(marker, 'stalled');
      observers[0].callback([{ target: root.querySelector('p')! }]);
      await nextTick();
      expect(shown(marker)).toBe(true);
      expectIndicator(marker, 'streaming');
    } finally {
      app.unmount();
      expect(vi.getTimerCount()).toBe(0);
      vi.useRealTimers();
    }
  });
  it('starts a fresh stall window when a resize reveals the indicator', async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
    let visible = true;
    Object.defineProperty(Range.prototype, 'getClientRects', {
      configurable: true,
      value: () => (visible ? [new DOMRect(10, 20, 8, 20)] : []),
    });
    const { app, marker } = mount(() => [h('p', 'hello')]);
    const resize = async () => {
      observers[1].callback([]);
      runFrames();
      await nextTick();
    };
    try {
      await resize();
      expectIndicator(marker, 'streaming');
      visible = false;
      await resize();
      expect(shown(marker)).toBe(false);
      vi.advanceTimersByTime(6000);
      visible = true;
      await resize();
      vi.advanceTimersByTime(4999);
      await nextTick();
      expectIndicator(marker, 'streaming');
      vi.advanceTimersByTime(1);
      await nextTick();
      expectIndicator(marker, 'stalled');
    } finally {
      app.unmount();
      vi.useRealTimers();
    }
  });
  it('positions the holder relative to its own wrapper under an unpositioned custom shell', async () => {
    Object.defineProperty(Range.prototype, 'getClientRects', {
      configurable: true,
      value: () => [new DOMRect(20, 40, 8, 16)],
    });
    const typography = defineComponent({
      props: ['fontSize', 'variant', 'colorScheme'],
      setup:
        (_, { slots }) =>
        () =>
          h('article', slots.default?.()),
    });
    const host = document.createElement('div');
    const app = createApp(AIMarkdown, {
      content: 'Hello',
      Typography: typography,
      streaming: true,
      streamingCursor: AIMarkdownStreamingCursor,
    });
    app.mount(host);
    try {
      const shell = host.querySelector('article')!;
      const wrapper = shell.querySelector<HTMLElement>('[data-aimd-streaming-cursor]')!;
      vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 100, 240, 0));
      runFrames();
      await nextTick();
      const holder = wrapper.firstElementChild as HTMLElement;
      expect(shell.style.position).toBe('');
      expect(wrapper.style.position).toBe('relative');
      expect(wrapper.style.height).toBe('0px');
      expect(holder.style.position).toBe('absolute');
      expect(holder.style.transform).toBe('translate(22px, -60px)');
    } finally {
      app.unmount();
    }
  });
  it('supplies the measured character and mutation clock to a bound custom indicator', async () => {
    let characterWidth = 8;
    Object.defineProperty(Range.prototype, 'getClientRects', {
      configurable: true,
      value: () => [new DOMRect(10, 20, characterWidth, 20)],
    });
    const now = vi.spyOn(performance, 'now').mockReturnValue(100);
    const Bar = defineComponent(
      (props: AIMarkdownStreamingIndicatorProps) => () =>
        h('i', `${props.width}/${props.height}/${props.lastMutationAt}`),
      { props: ['width', 'height', 'lastMutationAt'] }
    );
    const options = reactive({ indicator: Bar });
    const BarCursor = defineComponent({ setup: () => () => h(AIMarkdownStreamingCursor, options) });
    const host = document.createElement('div');
    const app = createApp(AIMarkdown, { content: 'hello', streaming: true, streamingCursor: reactive(BarCursor) });
    const warn = vi.fn();
    app.config.warnHandler = (message) => warn(message);
    app.mount(host);
    try {
      runFrames();
      await nextTick();
      const bar = host.querySelector('i')!;
      expect(bar.textContent).toBe('8/20/100');
      now.mockReturnValue(200);
      characterWidth = 12;
      observers[1].callback([]);
      runFrames();
      await nextTick();
      expect(bar.textContent).toBe('12/20/100');
      observers[0].callback([{ target: host.querySelector('p')! }]);
      runFrames();
      await nextTick();
      expect(bar.textContent).toBe('12/20/200');
      expect(warn).not.toHaveBeenCalled();
    } finally {
      app.unmount();
    }
  });
  it('unmounts the indicator when the tail stops being text, and keeps it through a restyled re-render', async () => {
    let rect = new DOMRect(10, 20, 8, 20);
    Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: () => [rect] });
    const code = { on: false };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const app = createApp({
      render: () =>
        h('article', [
          h('p', 'hello'),
          ...(code.on ? [h('pre', 'code')] : []),
          // A caller's style merges into the shell's on every render.
          h(AIMarkdownStreamingCursor, { style: { color: 'red' } }),
        ]),
    });
    const instance = app.mount(host);
    const marker = host.querySelector<HTMLElement>('[data-aimd-streaming-cursor]')!;
    try {
      runFrames();
      await nextTick();
      expect(shown(marker)).toBe(true);
      // A taller line re-renders the shell; nothing may hide it again.
      rect = new DOMRect(10, 60, 8, 32);
      observers[0].callback([{ target: host.querySelector('p')! }]);
      runFrames();
      await nextTick();
      expect(shown(marker)).toBe(true);
      expect(marker.style.visibility).toBe('');
      code.on = true;
      instance.$forceUpdate();
      await nextTick();
      observers[0].callback([{ target: host.querySelector('article')! }]);
      runFrames();
      await nextTick();
      expect(shown(marker)).toBe(false);
    } finally {
      app.unmount();
    }
  });
  it('observes its parent on mount and measures on the next frame', () => {
    const { app, root, marker } = mount(() => [h('p', 'hello')]);
    expect(marker.parentElement).toBe(root);
    expect(marker.getAttribute('aria-hidden')).toBe('true');
    expect(shown(marker)).toBe(false);
    const [mutation, resize] = observers;
    expect(mutation.kind).toBe('mutation');
    expect(mutation.observe).toHaveBeenCalledWith(root, { childList: true, characterData: true, subtree: true });
    expect(resize.kind).toBe('resize');
    expect(resize.observe).toHaveBeenCalledWith(root);
    expect(frames.size).toBe(1);
    const range = vi.spyOn(document, 'createRange');
    runFrames();
    // The trailing text branch was followed down to "hello".
    expect(range).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
    app.unmount();
  });
  it('coalesces resize and scroll signals into one pending frame', () => {
    const { app, root } = mount(() => [h('p', 'hello')]);
    runFrames();
    expect(frames.size).toBe(0);
    for (const observer of observers) observer.callback([]);
    root.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    expect(requestAnimationFrame).toHaveBeenCalledTimes(2);
    expect(frames.size).toBe(1);
    app.unmount();
  });
  it('measures content mutations synchronously even with a resize frame pending', () => {
    const { app, root } = mount(() => [h('p', 'hello')]);
    const range = vi.spyOn(document, 'createRange');
    try {
      observers[0].callback([{ target: root.querySelector('p') }]);
      expect(range).toHaveBeenCalledTimes(1);
      observers[1].callback([]);
      expect(frames.size).toBe(1);
      runFrames();
      expect(range).toHaveBeenCalledTimes(2);
    } finally {
      app.unmount();
    }
  });

  it.each([true, false])('attaches and measures on activation (initial streaming=%s)', async (initial) => {
    const streaming = ref(initial);
    const active = ref(true);
    Object.defineProperty(Range.prototype, 'getClientRects', {
      configurable: true,
      value: () => [new DOMRect(1, 2, 8, 20)],
    });
    vi.stubGlobal('ResizeObserver', undefined);
    const View = {
      render: () =>
        h(AIMarkdown, { content: 'hello', streaming: streaming.value, streamingCursor: AIMarkdownStreamingCursor }),
    };
    const host = document.createElement('div');
    const app = createApp({ render: () => h(KeepAlive, null, () => (active.value ? h(View) : null)) });
    app.mount(host);
    const marker = () => host.querySelector<HTMLElement>('[data-aimd-streaming-cursor]')!;
    try {
      runFrames();
      await nextTick();
      if (initial) expect(shown(marker())).toBe(true);
      active.value = false;
      await nextTick();
      streaming.value = true;
      await nextTick();
      expect(frames.size).toBe(0);
      expect(observers.length).toBe(initial ? 1 : 0);
      for (const observer of observers) expect(observer.disconnect).toHaveBeenCalledTimes(1);
      active.value = true;
      await nextTick();
      expect(shown(marker())).toBe(false);
      runFrames();
      await nextTick();
      expect(shown(marker())).toBe(true);
    } finally {
      app.unmount();
    }
  });

  it('ignores fonts from an ended attachment even after reactivation', async () => {
    let ready!: () => void;
    let fonts = new Promise<void>((resolve) => {
      ready = resolve;
    });
    Object.defineProperty(document, 'fonts', { configurable: true, get: () => ({ ready: fonts }) });
    const active = ref(true);
    const View = { render: () => h('article', [h('p', 'text'), h(AIMarkdownStreamingCursor)]) };
    const app = createApp({ render: () => h(KeepAlive, null, () => (active.value ? h(View) : null)) });
    try {
      app.mount(document.createElement('div'));
      const oldReady = ready;
      active.value = false;
      await nextTick();
      fonts = new Promise<void>((resolve) => {
        ready = resolve;
      });
      active.value = true;
      await nextTick();
      runFrames();
      const range = vi.spyOn(document, 'createRange');
      oldReady();
      await nextTick();
      runFrames();
      expect(range).not.toHaveBeenCalled();
      ready();
      await nextTick();
      runFrames();
      expect(range).toHaveBeenCalledTimes(1);
    } finally {
      app.unmount();
      Reflect.deleteProperty(document, 'fonts');
    }
  });
  it('stays hidden and skips measuring while the tail is an invisible definition', () => {
    const { app, marker } = mount(() => [h('p', 'See site.'), tail('invisible-def')]);
    const range = vi.spyOn(document, 'createRange');
    runFrames();
    expect(range).not.toHaveBeenCalled();
    expect(shown(marker)).toBe(false);
    app.unmount();
  });
  it('follows a footnote-definition tail into the matching footer item, or nowhere', () => {
    const footnotes = (id: string) =>
      h('section', { 'data-footnotes': '' }, [h('ol', [h('li', { id }, [h('p', 'footnote body')])])]);
    const missing = mount(() => [
      h('p', 'Claim.'),
      footnotes('doc-fn-other'),
      tail('footnote-def', { 'data-aimd-tail-label': 'n' }),
    ]);
    const range = vi.spyOn(document, 'createRange');
    runFrames();
    expect(range).not.toHaveBeenCalled();
    missing.app.unmount();

    const present = mount(() => [
      h('p', 'Claim.'),
      footnotes('doc-fn-n'),
      tail('footnote-def', { 'data-aimd-tail-label': 'n' }),
    ]);
    range.mockClear();
    runFrames();
    expect(range).toHaveBeenCalledTimes(1);
    const measured = range.mock.results[0].value as Range;
    expect(measured.startContainer.textContent).toBe('footnote body');
    expect(measured.startContainer.parentElement?.closest('li')?.id).toBe('doc-fn-n');
    present.app.unmount();

    // A footnote item rendered by a custom component declares like any other element.
    const denied = mount(() => [
      h('p', 'Claim.'),
      h('section', { 'data-footnotes': '' }, [
        h('ol', [h('li', { id: 'doc-fn-n', 'data-aimd-cursor': 'deny' }, [h('p', 'footnote body')])]),
      ]),
      tail('footnote-def', { 'data-aimd-tail-label': 'n' }),
    ]);
    range.mockClear();
    runFrames();
    expect(range).not.toHaveBeenCalled();
    denied.app.unmount();
  });
  it('hides on a code, math or image tail instead of pointing at an earlier paragraph', () => {
    const cases = [
      [h('p', 'before'), h('pre', [h('code', 'x = 1')])],
      [h('p', 'before'), h('span', { class: 'katex' }, 'x')],
      [h('p', ['before ', h('img', { src: 'a.png' })])],
    ];
    for (const children of cases) {
      const { app, marker } = mount(() => children);
      const range = vi.spyOn(document, 'createRange');
      runFrames();
      expect(range).not.toHaveBeenCalled();
      expect(shown(marker)).toBe(false);
      range.mockRestore();
      app.unmount();
    }
  });
  it('anchors to text streaming into a table cell', () => {
    const table = h('table', [h('tbody', [h('tr', [h('td', 'first'), h('td', 'tail')])])]);
    expect(anchor([table])).toBe('tail');
  });

  it('enters a div only when it allows the cursor', () => {
    expect(anchor([h('div', 'tail')])).toBeNull();
    expect(anchor([h('div', { 'data-aimd-cursor': 'allow' }, 'tail')])).toBe('tail');
  });

  it('lets an element declare whether the walk may enter it', () => {
    const allow = { 'data-aimd-cursor': 'allow' };
    const deny = { 'data-aimd-cursor': 'deny' };
    // allow: a tag outside the list holds prose.
    expect(anchor([h('section', [h('p', 'prose')])])).toBeNull();
    expect(anchor([h('section', allow, [h('p', 'prose')])])).toBe('prose');
    // It covers that element only, and needs something to anchor after.
    expect(anchor([h('section', allow, [h('p', 'before'), h('pre', [h('code', 'x')])])])).toBeNull();
    expect(anchor([h('p', 'before'), h('section', allow)])).toBeNull();
    expect(anchor([h('p', [h('span', { class: 'katex', ...allow }, 'x')])])).toBe('x');

    // deny: a tag on the list does not hold prose.
    expect(anchor([h('p', [h('span', 'Generating…')])])).toBe('Generating…');
    expect(anchor([h('p', [h('span', deny, 'Generating…')])])).toBeNull();
    // It ends the walk: nothing below it counts, and earlier prose is not used.
    expect(anchor([h('p', ['before ', h('span', deny, [h('span', allow, 'label')])])])).toBeNull();

    // Any other value is ignored.
    expect(anchor([h('section', { 'data-aimd-cursor': 'Allow' }, 'x')])).toBeNull();
    expect(anchor([h('p', [h('span', { 'data-aimd-cursor': 'DENY' }, 'x')])])).toBe('x');
    expect(anchor([h('p', [h('span', { 'data-aimd-cursor': '' }, 'x')])])).toBe('x');
  });

  it('passes over internal elements before reading what they declare', () => {
    const { app } = mount(() => [
      h('p', 'prose'),
      h('section', { 'data-footnotes': '', 'data-aimd-cursor': 'allow' }, [h('ol', [h('li', 'note')])]),
    ]);
    const range = vi.spyOn(document, 'createRange');
    runFrames();
    expect((range.mock.results.at(-1)?.value as Range | undefined)?.startContainer.textContent).toBe('prose');
    app.unmount();
  });

  it('finds text that a component wrote with the document of another window', () => {
    const inner = document.body.appendChild(document.createElement('iframe')).contentDocument!;
    const root = inner.body.appendChild(inner.createElement('div'));
    const app = createApp(AIMarkdownStreamingCursor);
    app.mount(root);
    // Elements made in there are not instances of this window's `Element`.
    const paragraph = inner.createElement('p');
    paragraph.textContent = 'prose';
    root.prepend(paragraph);
    const range = vi.spyOn(inner, 'createRange');
    observers.find(({ kind }) => kind === 'mutation')!.callback([{ target: root }]);
    expect((range.mock.results.at(-1)?.value as Range | undefined)?.startContainer.textContent).toBe('prose');
    app.unmount();
  });

  it('starts at the content root without reading what the root declares', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const app = createApp({
      render: () => h('div', { 'data-aimd-cursor': 'deny' }, [h('p', 'prose'), h(AIMarkdownStreamingCursor)]),
    });
    app.mount(host);
    const range = vi.spyOn(document, 'createRange');
    runFrames();
    expect((range.mock.results.at(-1)?.value as Range | undefined)?.startContainer.textContent).toBe('prose');
    app.unmount();
  });

  it('disconnects observers, listeners and the pending frame on unmount', () => {
    const { app, root } = mount(() => [h('p', 'hello')]);
    const windowRemove = vi.spyOn(window, 'removeEventListener');
    const rootRemove = vi.spyOn(root, 'removeEventListener');
    // A frame is pending from mount; it must be cancelled, not run later.
    expect(frames.size).toBe(1);
    const [pending] = frames.keys();
    app.unmount();
    for (const observer of observers) expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(cancelAnimationFrame).toHaveBeenCalledWith(pending);
    expect(frames.size).toBe(0);
    expect(windowRemove).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(rootRemove).toHaveBeenCalledWith('scroll', expect.any(Function), true);
    // Signals after unmount schedule nothing.
    for (const observer of observers) observer.callback([]);
    window.dispatchEvent(new Event('resize'));
    expect(frames.size).toBe(0);
  });
});
