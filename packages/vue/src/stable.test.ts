// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue';
import { AIMarkdown } from './AIMarkdown';
import { afterEach, expect, test, vi } from 'vitest';
import { defaultEnginePlugins, definitionList, highlight, pangu } from '@ai-markdown/engine';
import { createPropStabilizer, deepEqual } from './stable';
import { sanitizeEnginePlugins } from './sanitizeEnginePlugins';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test('warns after three reference flips, with a five-second cooldown and a ten-second flip window', () => {
  vi.useFakeTimers();
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const stabilize = createPropStabilizer('urlTransform');
  const initial = () => '';
  stabilize(undefined);
  stabilize(undefined);
  stabilize(initial);
  stabilize(initial);
  expect(warn).not.toHaveBeenCalled();
  vi.advanceTimersByTime(11_000);
  stabilize(() => '');
  stabilize(initial);
  expect(warn).not.toHaveBeenCalled();
  const next = () => '';
  expect(stabilize(next)).toBe(next);
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`urlTransform` reference is changing'));
  stabilize(initial);
  expect(warn).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(5000);
  stabilize(next);
  expect(warn).toHaveBeenCalledTimes(2);
});

test('restores equal data and passes through changed contents', () => {
  const stabilize = createPropStabilizer('sanitizeSchema', deepEqual);
  const first = { tagNames: ['a'] };
  expect(stabilize(first)).toBe(first);
  expect(stabilize({ tagNames: ['a'] })).toBe(first);
  const changed = { tagNames: ['b'] };
  expect(stabilize(changed)).toBe(changed);
});

test('preserves a valid plugin list and deduplicates repeated names with a warning', () => {
  expect(sanitizeEnginePlugins(defaultEnginePlugins)).toBe(defaultEnginePlugins);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(sanitizeEnginePlugins([pangu, pangu, highlight])).toEqual([pangu, highlight]);
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('duplicate entries for "pangu"'));
});

test.each([
  { name: 'smartypants', '~sealed': 'ai-react-markdown/engine-plugin' },
  { name: 'pangu', stage: 'displayOptimize' },
])('drops an unsealed engine plugin %j with a warning', (forged) => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(sanitizeEnginePlugins([forged as never, definitionList])).toEqual([definitionList]);
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('not a sealed engine plugin'));
});

test('the renderer probes component and function props while ignoring slots and metadata', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const frame = ref(0);
  const Emphasis = () => h('em');
  const app = createApp({
    render: () =>
      h(
        AIMarkdown,
        {
          content: String(frame.value),
          urlTransform: (url) => url,
          streamingCursor: () => h('i'),
          customComponents: { em: Emphasis },
          metadata: {},
        },
        { p: () => h('p') }
      ),
  });
  app.mount(document.createElement('div'));
  try {
    for (let i = 0; i < 3; i++) {
      frame.value++;
      await nextTick();
    }
    expect(warn).toHaveBeenCalledTimes(3);
    for (const name of ['urlTransform', 'streamingCursor', 'customComponents'])
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('`' + name + '`'));
  } finally {
    app.unmount();
  }
});
