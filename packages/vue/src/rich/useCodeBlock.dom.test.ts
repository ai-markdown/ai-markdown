// @vitest-environment jsdom
//
// The `useCodeBlock` composable around core's code block session: what a
// component shows per update, not what the session publishes. Timers are
// faked so the throttle is measured against a clock. Mirrors the React hook's
// suite.
import { afterEach, expect, test, vi } from 'vitest';
import { computed, createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import { useCodeBlock } from './useCodeBlock';

interface Props {
  code: string;
  language: string;
  streaming: boolean;
  interval: number;
}
const initial: Props = { code: 'a', language: 'js', streaming: true, interval: 50 };
const props = ref<Props>({ ...initial });
/** Every text the component rendered, in order. */
const seen: string[] = [];
const Probe = defineComponent({
  setup() {
    const block = useCodeBlock(
      computed(() => ({
        code: props.value.code,
        language: props.value.language,
        streaming: props.value.streaming,
        autoDetect: false,
        formatJson: false,
        expandNestedJson: false,
        highlightIntervalMs: props.value.interval,
      }))
    );
    return () => {
      seen.push(block.value.text);
      return h('output', block.value.text);
    };
  },
});

let app: App | undefined;
let container: HTMLElement | undefined;
const flush = async () => {
  for (let i = 0; i < 5; i++) await nextTick();
};
async function render(next: Partial<Props>) {
  props.value = { ...props.value, ...next };
  if (!app) {
    container = document.createElement('div');
    document.body.append(container);
    app = createApp(Probe);
    app.mount(container);
  }
  await flush();
}
const shown = () => container!.querySelector('output')!.textContent;
const tick = async (ms: number) => {
  vi.advanceTimersByTime(ms);
  await flush();
};
afterEach(() => {
  app?.unmount();
  container?.remove();
  app = container = undefined;
  props.value = { ...initial };
  seen.length = 0;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('outside streaming every update passes through at once, with no timer', async () => {
  vi.useFakeTimers();
  await render({ code: 'a', streaming: false });
  expect(shown()).toBe('a');
  await render({ code: 'ab', streaming: false });
  expect(shown()).toBe('ab');
  await render({ code: 'x', streaming: false });
  expect(shown()).toBe('x');
  expect(seen.filter((value, i) => i === 0 || value !== seen[i - 1])).toEqual(['a', 'ab', 'x']);
  expect(vi.getTimerCount()).toBe(0);
  // A zero interval while streaming is the same pass-through.
  await render({ code: 'xy', streaming: true, interval: 0 });
  expect(shown()).toBe('xy');
  expect(vi.getTimerCount()).toBe(0);
});

test('streamed appends show the previous frame until the interval elapses, then the latest text', async () => {
  vi.useFakeTimers();
  await render({ code: 'a' });
  await render({ code: 'ab' });
  await tick(10);
  await render({ code: 'abc' });
  expect(shown()).toBe('a');
  expect(vi.getTimerCount()).toBe(1);
  // The deadline is measured from the first pending append, not the last.
  await tick(39);
  expect(shown()).toBe('a');
  await tick(1);
  expect(shown()).toBe('abc');
  expect(vi.getTimerCount()).toBe(0);
  // The next burst opens a new window.
  await render({ code: 'abcd' });
  expect(shown()).toBe('abc');
  await tick(50);
  expect(shown()).toBe('abcd');
});

test('a replacement or a language change shows at once and drops the pending frame', async () => {
  vi.useFakeTimers();
  await render({ code: 'abc' });
  await render({ code: 'abcd' });
  expect(shown()).toBe('abc');
  await render({ code: 'abX' });
  expect(shown()).toBe('abX');
  expect(vi.getTimerCount()).toBe(0);
  await render({ code: 'abXY' });
  expect(shown()).toBe('abX');
  await render({ language: 'python' });
  expect(shown()).toBe('abXY');
  expect(vi.getTimerCount()).toBe(0);
  // Whatever the timer would have shown is stale; nothing changes later.
  await tick(200);
  expect(shown()).toBe('abXY');
});

test('the end of the stream flushes the latest text immediately', async () => {
  vi.useFakeTimers();
  await render({ code: 'a' });
  await render({ code: 'ab' });
  expect(shown()).toBe('a');
  await render({ code: 'abc', streaming: false });
  expect(shown()).toBe('abc');
  expect(vi.getTimerCount()).toBe(0);
});

test('unmount cancels the pending frame and no update reaches the unmounted component', async () => {
  vi.useFakeTimers();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await render({ code: 'a' });
  await render({ code: 'ab' });
  expect(vi.getTimerCount()).toBe(1);
  const renders = seen.length;
  app!.unmount();
  app = undefined;
  expect(vi.getTimerCount()).toBe(0);
  await tick(200);
  expect(seen.length).toBe(renders);
  expect(warn).not.toHaveBeenCalled();
});
