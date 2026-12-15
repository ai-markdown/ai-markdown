// @vitest-environment jsdom
import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';
import { renderToString } from '@vue/server-renderer';
import {
  createApp,
  createSSRApp,
  h,
  isReadonly,
  nextTick,
  shallowReactive,
  shallowRef,
  type App,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue';
import type { CodeHighlightInput, CodeHighlightResult, CodeHighlightSnapshot } from '@ai-markdown/core/components';
import { useCodeBlock, useCodeHighlight, type CodeBlockInput } from './code-plain';
import { useDiagram, type DiagramInput } from './diagram';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  app = undefined;
  vi.useRealTimers();
});

const settle = async () => {
  for (let i = 0; i < 12; i++) await nextTick();
};

test('a reactive input commits each throttle window and rewrite, a setup copy stays fixed', async () => {
  expectTypeOf(useCodeBlock).parameter(0).toEqualTypeOf<MaybeRefOrGetter<CodeBlockInput>>();
  vi.useFakeTimers();
  const input = shallowReactive<CodeBlockInput>({
    code: 'a',
    language: 'js',
    streaming: true,
    highlightIntervalMs: 50,
    autoDetect: false,
    formatJson: false,
    expandNestedJson: false,
  });
  const host = document.createElement('div');
  app = createApp({
    setup() {
      const fixed = useCodeBlock({ ...input });
      const { text } = useCodeBlock(input);
      const { language, generation } = useCodeBlock(() => input);
      expectTypeOf(text).toEqualTypeOf<ComputedRef<string>>();
      expectTypeOf(language).toEqualTypeOf<ComputedRef<string>>();
      expectTypeOf(generation).toEqualTypeOf<ComputedRef<number>>();
      expect([text, language, generation].every(isReadonly)).toBe(true);
      return () => h('output', [fixed.text.value, text.value, language.value, generation.value].join('/'));
    },
  });
  app.mount(host);
  await nextTick();
  input.code += 'b';
  await nextTick();
  expect(host.textContent).toBe('a/a/js/0');
  vi.advanceTimersByTime(50);
  await nextTick();
  expect(host.textContent).toBe('a/ab/js/0');
  input.code = 'x';
  input.language = 'ts';
  await nextTick();
  expect(host.textContent).toBe('a/x/ts/1');
  input.code += 'y';
  await nextTick();
  expect(host.textContent).toBe('a/x/ts/1');
  input.streaming = false;
  await nextTick();
  expect(host.textContent).toBe('a/xy/ts/1');
  expect(vi.getTimerCount()).toBe(0);
});

test('a late highlighter cannot supersede a replacement, and retry uses the newest frame', async () => {
  expectTypeOf(useCodeHighlight).parameter(0).toEqualTypeOf<MaybeRefOrGetter<CodeHighlightInput>>();
  const waiting = Promise.withResolvers<void>();
  const failed = new Error('temporarily unavailable');
  const prepare = vi.fn().mockRejectedValueOnce(failed).mockResolvedValue(undefined);
  const dispose = vi.fn();
  const input = shallowRef<CodeHighlightInput>({
    code: 'old',
    language: 'a',
    colorScheme: 'light',
    generation: 0,
    adapter: {
      languageFormat: (value) => value,
      prepare: () => waiting.promise,
      highlight: () => ({ html: 'obsolete' }),
    },
  });
  const host = document.createElement('div');
  let current!: ReturnType<typeof useCodeHighlight>;
  app = createApp({
    setup() {
      current = useCodeHighlight(input);
      const { language, status, result, error, retry } = current;
      expectTypeOf(language).toEqualTypeOf<ComputedRef<string>>();
      expectTypeOf(status).toEqualTypeOf<ComputedRef<CodeHighlightSnapshot['status']>>();
      expectTypeOf(result).toEqualTypeOf<ComputedRef<CodeHighlightResult | undefined>>();
      expectTypeOf(error).toEqualTypeOf<ComputedRef<unknown>>();
      expectTypeOf(retry).toEqualTypeOf<() => void>();
      expect([language, status, result, error].every(isReadonly)).toBe(true);
      return () => h('button', { onClick: retry }, status.value);
    },
  });
  app.mount(host);
  const { language, status, result, error, retry } = current;
  await nextTick();
  expect(host.textContent).toBe('loading');
  expect(result.value).toBeUndefined();
  expect(error.value).toBeUndefined();
  input.value = {
    ...input.value,
    code: 'new',
    language: 'b',
    adapter: {
      languageFormat: (value) => value.toUpperCase(),
      prepare,
      highlight: () => undefined,
      createSession: () => ({ highlight: ({ code }) => ({ tokens: [{ text: code }] }), dispose }),
    },
  };
  await settle();
  expect(status.value).toBe('error');
  expect(language.value).toBe('B');
  expect(error.value).toBe(failed);
  waiting.resolve();
  await settle();
  expect(error.value).toBe(failed);
  expect(result.value).toBeUndefined();
  input.value = { ...input.value, code: 'latest' };
  await nextTick();
  host.querySelector('button')!.click();
  await settle();
  expect(prepare).toHaveBeenCalledTimes(2);
  expect(status.value).toBe('ready');
  expect(language.value).toBe('B');
  expect(result.value).toEqual({ tokens: [{ text: 'latest' }] });
  expect(error.value).toBeUndefined();
  expect(current.retry).toBe(retry);
  app.unmount();
  app = undefined;
  expect(dispose).toHaveBeenCalledOnce();
});

test('destructured fields share the current frame through SSR, hydration and rewrites', async () => {
  const source = shallowRef({ code: '<first>', language: 'ts', active: true });
  const adapter = {
    languageFormat: (name: string) => name.toUpperCase(),
    highlight: vi.fn(({ code }: { code: string }) => ({ tokens: [{ text: code }] })),
  };
  const View = {
    setup() {
      const { text, language, generation } = useCodeBlock(() => ({
        ...source.value,
        streaming: false,
        autoDetect: false,
        formatJson: false,
        expandNestedJson: false,
        highlightIntervalMs: 0,
      }));
      const {
        language: converted,
        status,
        result,
      } = useCodeHighlight(() => ({
        code: text.value,
        language: language.value,
        generation: generation.value,
        colorScheme: 'light',
        adapter,
        active: source.value.active,
      }));
      return () => {
        const tokens = result.value && 'tokens' in result.value ? result.value.tokens : undefined;
        return h('output', [generation.value, converted.value, status.value, tokens?.[0].text ?? text.value].join('/'));
      };
    },
  };
  const host = document.createElement('div');
  host.innerHTML = await renderToString(createSSRApp(View));
  expect(host.innerHTML).toBe('<output>0/TS/ready/&lt;first&gt;</output>');
  const initial = host.firstChild;
  app = createSSRApp(View);
  app.mount(host);
  await nextTick();
  expect(host.firstChild).toBe(initial);
  expect(host.textContent).toBe('0/TS/ready/<first>');
  source.value = { code: 'second', language: 'js', active: true };
  await nextTick();
  expect(host.textContent).toBe('1/JS/ready/second');
  source.value = { code: 'second+', language: 'js', active: false };
  await nextTick();
  expect(host.textContent).toBe('1/js/plain/second+');
  expect(adapter.highlight).toHaveBeenCalledTimes(3);
});

test('diagram commits field changes on a stable object, resets on loader replacement and retries current input', async () => {
  expectTypeOf(useDiagram).parameter(0).toEqualTypeOf<MaybeRefOrGetter<DiagramInput>>();
  const render = vi.fn(async (_id: string, code: string, dark: boolean) => ({ svg: code + dark }));
  const input = shallowReactive<DiagramInput>({
    code: 'A',
    active: true,
    colorScheme: 'light',
    streaming: false,
    resetKey: 'one',
    load: async () => ({ kind: 'svg', render }),
  });
  const host = document.createElement('div');
  app = createApp({
    setup() {
      const { state, retry } = useDiagram(input);
      return () => {
        const { view } = state.value;
        return h('button', { onClick: retry }, view.kind === 'diagram' ? view.svg : view.kind);
      };
    },
  });
  app.mount(host);
  await settle();
  expect(host.textContent).toBe('Afalse');
  input.code = 'B';
  input.colorScheme = 'dark';
  await settle();
  expect(host.textContent).toBe('Btrue');
  let broken = true;
  input.load = async () => ({
    kind: 'svg',
    async render(_, code) {
      if (broken) throw new Error('retry');
      return { svg: 'new:' + code };
    },
  });
  input.code = 'C';
  await settle();
  expect(host.textContent).toBe('error');
  broken = false;
  host.querySelector('button')!.click();
  await settle();
  expect(host.textContent).toBe('new:C');
  expect(render).toHaveBeenCalledTimes(2);
});
