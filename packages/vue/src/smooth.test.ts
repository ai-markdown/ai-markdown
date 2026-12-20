// @vitest-environment jsdom
//
// Step the controller clock and animation frames together to observe the revealed prefix and drain events.
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { renderToString } from '@vue/server-renderer';
import {
  computed,
  createApp,
  createSSRApp,
  defineComponent,
  h,
  KeepAlive,
  nextTick,
  onMounted,
  onUnmounted,
  reactive,
  shallowRef,
  Suspense,
  type App,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue';
import { createSmoothStreamController, type SmoothStreamOptions, type SmoothStreamPacing } from '@ai-markdown/engine';
import {
  AIMarkdownSmoothStream,
  useDocumentSmoothStream,
  useSmoothStream,
  type AIMarkdownSmoothStreamProps,
  type UseDocumentSmoothStreamOptions,
  type UseSmoothStreamOptions,
  type UseSmoothStreamResult,
} from './smooth';
import { AIMarkdown } from './AIMarkdown';
import { useAIMarkdownMetadata } from './context';
import { AIMarkdownDocuments } from './documents';

interface State {
  content: string;
  streaming: boolean;
  pacing: SmoothStreamPacing;
  onSmoothDrained?: () => void;
}
let app: App | undefined;
let host: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
      'Date',
    ],
  });
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  host.remove();
  vi.useRealTimers();
});

const StreamingProbe = () => h('span', { 'data-streaming': '' });

function mount(state: State) {
  app = createApp({
    render: () =>
      h(AIMarkdownSmoothStream, {
        content: state.content,
        streaming: state.streaming,
        smoothPacing: state.pacing,
        onSmoothDrained: state.onSmoothDrained,
        streamingCursor: StreamingProbe,
        enginePlugins: [],
      }),
  });
  app.mount(host);
}
/** Text the reader sees. Plain words render as one paragraph, so the text
 * is the revealed prefix plus the block separator newline. */
const visible = () => (host.querySelector('.aimd-typography-root')?.textContent ?? '').replace(/\n$/, '');
const streaming = () => host.querySelector('.aimd-typography-root [data-streaming]') !== null;

/** Advance one 16 ms frame and let Vue commit. */
async function frame() {
  vi.advanceTimersByTime(16);
  await nextTick();
}
/** Check the reveal invariants against `previous` and return the new prefix. */
function check(state: State, previous: string): string {
  const now = visible();
  expect(state.content.startsWith(now), `"${now}" is not a prefix of "${state.content}"`).toBe(true);
  expect(now.length, 'the visible prefix shrank').toBeGreaterThanOrEqual(previous.length);
  return now;
}
const words = (count: number, from = 0) => Array.from({ length: count }, (_, i) => `word${from + i}`).join(' ');

function manualClock() {
  let time = 0;
  const frames = new Set<() => void>();
  const schedule = (tick: () => void) => {
    frames.add(tick);
    return () => frames.delete(tick);
  };
  return {
    now: () => time,
    schedule,
    frames,
    advance(ms: number) {
      time += ms;
      for (const tick of [...frames]) {
        frames.delete(tick);
        tick();
      }
    },
  };
}

describe('smooth composable inputs and clocks', () => {
  it('SSR exposes initial content and the document gate without starting clocks or calling listeners', async () => {
    const now = vi.fn(() => 0);
    const schedule = vi.fn(() => () => {});
    const onDrained = vi.fn();
    const initial: UseSmoothStreamOptions = { content: 'initial', streaming: true, now, schedule, onDrained };
    const pending: UseDocumentSmoothStreamOptions = { ...initial, content: '', documentId: 'doc' };
    const View = {
      setup() {
        const { content, streaming } = useSmoothStream(initial);
        const queued = useDocumentSmoothStream(pending);
        return () =>
          h('output', [content.value, streaming.value, queued.content.value, queued.streaming.value].join('/'));
      },
    };
    const html = await renderToString(createSSRApp({ render: () => h(AIMarkdownDocuments, null, () => h(View)) }));
    expect(html).toContain('<output>initial/true//false</output>');
    expect(now).not.toHaveBeenCalled();
    expect(schedule).not.toHaveBeenCalled();
    expect(onDrained).not.toHaveBeenCalled();
  });

  it('static edits in either direction never enter a streaming frame', async () => {
    const input = reactive({ content: 'first' });
    const seen: boolean[] = [];
    app = createApp({
      setup() {
        const { content, streaming } = useSmoothStream(input);
        return () => {
          seen.push(streaming.value);
          return h('output', content.value);
        };
      },
    });
    app.mount(host);
    for (const text of ['other', 'new', 'new longer', 'completely different']) {
      input.content = text;
      await nextTick();
      expect(host.textContent).toBe(text);
    }
    expect(seen).not.toContain(true);
  });

  it('accepts normal values, getters, computed refs and reactive objects without unwrapping callbacks', async () => {
    const state = reactive({ content: 'first' });
    const props: AIMarkdownSmoothStreamProps<{ id: string }> = {
      content: 'text',
      metadata: { id: 'm' },
      smoothWaiting: undefined,
      onSmoothDrained: undefined,
    };
    expectTypeOf(props).toMatchTypeOf<InstanceType<typeof AIMarkdownSmoothStream>['$props']>();
    expectTypeOf<AIMarkdownSmoothStreamProps['smoothCoordination']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf(useSmoothStream).parameter(0).toEqualTypeOf<MaybeRefOrGetter<UseSmoothStreamOptions>>();
    expectTypeOf(useDocumentSmoothStream)
      .parameter(0)
      .toEqualTypeOf<MaybeRefOrGetter<UseDocumentSmoothStreamOptions>>();
    expectTypeOf<ReturnType<typeof useDocumentSmoothStream>>().toEqualTypeOf<UseSmoothStreamResult>();
    app = createApp({
      setup() {
        const fixed = useSmoothStream({ content: state.content });
        const { content, streaming, flush } = useSmoothStream(state);
        const getter = useDocumentSmoothStream(() => ({ content: state.content }));
        const derived = useSmoothStream(computed(() => state));
        const plain = useDocumentSmoothStream({ content: 'done', waiting: undefined });
        expectTypeOf(content).toEqualTypeOf<ComputedRef<string>>();
        expectTypeOf(streaming).toEqualTypeOf<ComputedRef<boolean>>();
        expectTypeOf(flush).toEqualTypeOf<() => void>();
        return () =>
          h(
            'output',
            [fixed.content.value, content.value, getter.content.value, derived.content.value, plain.content.value].join(
              '/'
            )
          );
      },
    });
    app.mount(host);
    for (const text of ['first', 'second', 'third']) {
      state.content = text;
      await nextTick();
      expect(host.textContent).toBe(`first/${text}/${text}/${text}/done`);
    }
  });

  it('matches the controller frame by frame with live pacing, the initial scheduler and the latest drain callback', async () => {
    const clock = manualClock();
    const unused = manualClock();
    const first = vi.fn(),
      latest = vi.fn();
    const options: SmoothStreamOptions = { now: clock.now, schedule: clock.schedule, pacing: 'smooth' };
    const reference = createSmoothStreamController(options);
    reference.snap('start');
    const input = shallowRef<UseSmoothStreamOptions>({
      content: 'start',
      streaming: true,
      ...options,
      onDrained: first,
    });
    let stream!: UseSmoothStreamResult;
    app = createApp({
      setup() {
        stream = useSmoothStream(input);
        return () => h('output', stream.content.value);
      },
    });
    app.mount(host);
    const { content, streaming, flush } = stream;
    for (const pacing of ['smooth', 'responsive', undefined] as const) {
      input.value = {
        ...input.value,
        content: input.value.content + words(50),
        pacing,
        now: unused.now,
        schedule: unused.schedule,
      };
      options.pacing = pacing;
      reference.update(input.value.content);
      await nextTick();
      expect(clock.frames.size).toBe(2);
      clock.advance(32);
      await nextTick();
      expect(content.value).toBe(reference.getVisible());
      expect(streaming.value).toBe(true);
      expect(unused.frames.size).toBe(0);
    }
    input.value = { ...input.value, streaming: false, onDrained: latest };
    reference.finish();
    await nextTick();
    expect(latest).not.toHaveBeenCalled();
    clock.advance(1000);
    expect(content.value).toBe(input.value.content);
    expect(streaming.value).toBe(false);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledOnce();
    input.value = { ...input.value, content: input.value.content + ' more', streaming: true };
    await nextTick();
    input.value = { ...input.value, content: 'rewrite' };
    await nextTick();
    expect(content.value).toBe('rewrite');
    expect(clock.frames.size).toBe(0);
    input.value = { ...input.value, content: 'rewrite again' };
    await nextTick();
    expect(clock.frames.size).toBe(1);
    app.unmount();
    app = undefined;
    flush();
    expect(clock.frames.size).toBe(0);
    expect(latest).toHaveBeenCalledOnce();
    reference.dispose();
  });

  it('times a waiting turn with the supplied clock and drains the latest queued text after a document switch', async () => {
    const clock = manualClock();
    const drained = vi.fn();
    const options = { now: clock.now, schedule: clock.schedule, documentId: 'a', content: '' };
    const first = reactive({ ...options, waiting: true });
    const second = shallowRef<UseDocumentSmoothStreamOptions>({ ...options, onDrained: drained });
    let queued!: UseSmoothStreamResult;
    const Chunk = defineComponent({
      props: { waiting: Boolean },
      setup(props) {
        const stream = useDocumentSmoothStream(props.waiting ? first : second);
        if (!props.waiting) queued = stream;
        return () => h('output', stream.content.value);
      },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      app = createApp({ render: () => h(AIMarkdownDocuments, null, () => [h(Chunk, { waiting: true }), h(Chunk)]) });
      app.mount(host);
      await nextTick();
      second.value = { ...second.value, content: 'obsolete' };
      await nextTick();
      const { content, streaming, flush } = queued;
      flush();
      expect([content.value, streaming.value, clock.frames.size]).toEqual(['', false, 0]);
      vi.advanceTimersByTime(10_000);
      expect(warn).not.toHaveBeenCalled();
      clock.advance(10_001);
      vi.advanceTimersByTime(10_000);
      expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('stuck `streaming` flag'));
      second.value = { ...second.value, documentId: 'b', content: words(100) };
      await nextTick();
      await nextTick();
      expect(streaming.value).toBe(true);
      expect(clock.frames.size).toBe(1);
      clock.advance(16);
      expect(content.value.length).toBeGreaterThan(0);
      expect(content.value.length).toBeLessThan(second.value.content.length);
      flush();
      expect(content.value).toBe(second.value.content);
      expect(streaming.value).toBe(false);
      expect(drained).toHaveBeenCalledOnce();
      expect(clock.frames.size).toBe(0);
    } finally {
      warn.mockRestore();
    }
  });
});

describe('AIMarkdownSmoothStream', () => {
  it('forwards Typography, ExtraStyles and typed metadata through hydration and later updates', async () => {
    type Metadata = { id: number };
    expectTypeOf<{ content: string; metadata: number }>().not.toMatchTypeOf<AIMarkdownSmoothStreamProps>();
    const metadata = shallowRef<Metadata>({ id: 1 });
    const Typography = defineComponent({
      setup(_, { slots }) {
        const current = useAIMarkdownMetadata<Metadata>();
        return () => h('article', { 'data-id': current.value?.id }, slots.default?.());
      },
    });
    const ExtraStyles = defineComponent({
      setup:
        (_, { slots }) =>
        () =>
          h('section', slots.default?.()),
    });
    const Root = {
      render: () => {
        const props: AIMarkdownSmoothStreamProps<Metadata> = {
          content: 'body',
          metadata: metadata.value,
          Typography,
          ExtraStyles,
        };
        return h(AIMarkdownSmoothStream, props);
      },
    };
    host.innerHTML = await renderToString(createSSRApp(Root));
    const article = host.querySelector('article')!;
    expect(article.dataset.id).toBe('1');
    expect(article.querySelector('section > p')?.textContent).toBe('body');
    app = createSSRApp(Root);
    app.mount(host);
    for (const id of [2, 3]) {
      metadata.value = { id };
      await nextTick();
      expect(host.querySelector('article')).toBe(article);
      expect(article.dataset.id).toBe(String(id));
    }
  });

  it('content changes in an object-producing getter never release a waiting successor', async () => {
    const state = reactive({
      first: { content: '', streaming: true },
      second: { content: '', streaming: true },
    });
    const Chunk = (key: 'first' | 'second') => ({
      setup() {
        const smooth = useDocumentSmoothStream(() => ({ ...state[key], documentId: 'shared' }));
        return () => h('output', { id: key }, smooth.content.value);
      },
    });
    const First = Chunk('first'),
      Second = Chunk('second');
    app = createApp({ render: () => h(AIMarkdownDocuments, null, { default: () => [h(First), h(Second)] }) });
    app.mount(host);
    await nextTick();
    state.first = { content: words(20), streaming: true };
    state.second = { content: 'ready successor', streaming: false };
    await nextTick();
    for (let i = 0; i < 100; i++) {
      await frame();
      expect(host.querySelector('#second')!.textContent).toBe('');
    }
    state.first = { ...state.first, streaming: false };
    await nextTick();
    for (let i = 0; i < 200; i++) {
      await frame();
      if (host.querySelector('#second')!.textContent) {
        expect(host.querySelector('#first')!.textContent).toBe(state.first.content);
      }
    }
    expect(host.querySelector('#second')!.textContent).toBe(state.second.content);
  });
  it('yields its turn while cached and resumes its prefix while the successor is still revealing', async () => {
    const state = reactive({ active: true, a: '', b: '' });
    const props = { documentId: 'doc', streaming: true, streamingCursor: StreamingProbe, enginePlugins: [] };
    const A = { render: () => h(AIMarkdownSmoothStream, { ...props, id: 'a', content: state.a }) };
    app = createApp({
      render: () =>
        h(AIMarkdownDocuments, null, () => [
          h(KeepAlive, null, () => (state.active ? h(A) : null)),
          h(AIMarkdownSmoothStream, { ...props, id: 'b', content: state.b }),
        ]),
    });
    app.mount(host);
    await nextTick();
    state.a = words(80);
    state.b = words(60);
    await nextTick();
    const a = host.querySelector('#a.aimd-typography-root')!;
    for (let i = 0; i < 100 && !a.textContent; i++) await frame();
    const prefix = a.textContent!;
    expect(prefix.length).toBeGreaterThan(0);
    expect(prefix.length).toBeLessThan(state.a.length);
    expect(host.querySelector('#b.aimd-typography-root')?.textContent).toBe('');
    expect(host.querySelector('#b [data-streaming]')).toBeNull();
    state.active = false;
    await nextTick();
    for (let i = 0; i < 100 && !host.querySelector('#b.aimd-typography-root')?.textContent; i++) await frame();
    expect(host.querySelector('#b.aimd-typography-root')!.textContent!.length).toBeGreaterThan(0);
    expect(a.textContent).toBe(prefix);
    state.active = true;
    await nextTick();
    expect(host.querySelector('#a.aimd-typography-root')).toBe(a);
    expect(a.textContent).toBe(prefix);
    expect(a.querySelector('[data-streaming]')).toBeTruthy();
    const before = host.querySelector('#b.aimd-typography-root')!.textContent!;
    for (let i = 0; i < 30; i++) await frame();
    expect(host.querySelector('#b.aimd-typography-root')!.textContent!.length).toBeGreaterThan(before.length);
    expect(a.textContent!.startsWith(prefix)).toBe(true);
    expect(a.textContent!.length).toBeGreaterThan(prefix.length);
  });

  it.each([false, true])(
    'queues a fresh empty chunk behind a predecessor returning in the same flush (nested=%s)',
    async (nested) => {
      const state = reactive({ active: true, fresh: false, producing: true, a: '', b: '' });
      const A = {
        render: () =>
          h(AIMarkdownSmoothStream, { id: 'a', documentId: 'doc', content: state.a, streaming: state.producing }),
      };
      const cached = () => h(KeepAlive, null, () => (state.active ? h(A) : null));
      const Child = { render: cached };
      app = createApp({
        render: () =>
          h(AIMarkdownDocuments, null, () => [
            nested ? h(Child) : cached(),
            state.fresh && h(AIMarkdownSmoothStream, { id: 'b', documentId: 'doc', content: state.b }),
          ]),
      });
      app.mount(host);
      state.a = words(50);
      await nextTick();
      await frame();
      expect(host.querySelector('#a')!.textContent.length).toBeGreaterThan(0);
      expect(host.querySelector('#a')!.textContent.length).toBeLessThan(state.a.length);
      state.active = false;
      await nextTick();
      state.active = true;
      state.fresh = true;
      await nextTick();
      state.b = 'fresh text';
      await nextTick();
      await frame();
      expect(host.querySelector('#b')!.textContent).toBe('');
      state.producing = false;
      await nextTick();
      for (let i = 0; i < 200 && host.querySelector('#b')!.textContent !== state.b; i++) {
        await frame();
        if (host.querySelector('#a')!.textContent !== state.a) expect(host.querySelector('#b')!.textContent).toBe('');
      }
      expect(host.querySelector('#b')!.textContent).toBe(state.b);
    }
  );

  it('restores a cached pair in page order until the streaming predecessor drains', async () => {
    const state = reactive({ active: true, producing: true, a: '', b: '' });
    const View = {
      render: () => [
        h(AIMarkdownSmoothStream, { documentId: 'doc', id: 'a', content: state.a, streaming: state.producing }),
        h(AIMarkdownSmoothStream, { documentId: 'doc', id: 'b', content: state.b }),
      ],
    };
    app = createApp({
      render: () => h(AIMarkdownDocuments, null, () => h(KeepAlive, null, () => (state.active ? h(View) : null))),
    });
    app.mount(host);
    state.a = words(30);
    state.b = words(20);
    await nextTick();
    await frame();
    expect(host.querySelector('#a')!.textContent.length).toBeGreaterThan(0);
    expect(host.querySelector('#b')!.textContent).toBe('');
    state.active = false;
    await nextTick();
    state.active = true;
    await nextTick();
    await frame();
    expect(host.querySelector('#b')!.textContent).toBe('');
    state.producing = false;
    await nextTick();
    for (let i = 0; i < 100 && host.querySelector('#b')!.textContent !== state.b; i++) {
      await frame();
      if (host.querySelector('#a')!.textContent !== state.a) expect(host.querySelector('#b')!.textContent).toBe('');
    }
    expect(host.querySelector('#b')!.textContent).toBe(state.b);
  });

  it('skips preprocessors on a queued chunk until its turn', async () => {
    const state = reactive({ waiting: true, content: '' });
    const prefix = vi.fn((source: string) => 'prefix ' + source);
    const contentPreprocessors = [prefix];
    app = createApp({
      render: () =>
        h(AIMarkdownDocuments, null, () => [
          h(AIMarkdownSmoothStream, { documentId: 'doc', content: '', smoothWaiting: state.waiting }),
          h(AIMarkdownSmoothStream, { documentId: 'doc', content: state.content, contentPreprocessors }),
        ]),
    });
    app.mount(host);
    state.content = 'ready';
    await nextTick();
    expect(host.textContent).toBe('');
    expect(prefix).not.toHaveBeenCalled();
    state.waiting = false;
    await nextTick();
    for (let i = 0; i < 100 && host.textContent !== 'prefix ready'; i++) await frame();
    expect(host.textContent).toBe('prefix ready');
  });

  it('keeps a cached successor waiting after reactivation until its predecessor finishes', async () => {
    const state = reactive({ active: true, producing: true, content: '' });
    const B = {
      render: () => h(AIMarkdownSmoothStream, { id: 'b', documentId: 'doc', content: state.content, streaming: false }),
    };
    app = createApp({
      render: () =>
        h(AIMarkdownDocuments, null, () => [
          h(AIMarkdownSmoothStream, { documentId: 'doc', content: '', streaming: state.producing }),
          h(KeepAlive, null, () => (state.active ? h(B) : null)),
        ]),
    });
    app.mount(host);
    await nextTick();
    expect(host.querySelector('#b.aimd-typography-root')?.textContent).toBe('');
    state.active = false;
    await nextTick();
    state.content = words(10);
    await nextTick();
    state.active = true;
    await nextTick();
    await frame();
    expect(host.querySelector('#b.aimd-typography-root')?.textContent).toBe('');
    state.producing = false;
    await nextTick();
    for (let i = 0; i < 100 && host.textContent !== state.content; i++) await frame();
    expect(host.textContent).toBe(state.content);
  });

  it('a smooth chunk first mounted in a cached view waits to join the visible queue', async () => {
    const state = reactive({ active: true, late: false, successor: false, done: false, content: '' });
    const Cached = {
      render: () =>
        state.late
          ? h(AIMarkdownSmoothStream, {
              id: 'late',
              documentId: 'doc',
              content: state.content,
              streaming: true,
            })
          : null,
    };
    app = createApp({
      render: () =>
        h(AIMarkdownDocuments, null, () => [
          h(KeepAlive, null, () => (state.active ? h(Cached) : null)),
          state.successor &&
            h(AIMarkdownSmoothStream, { id: 'successor', documentId: 'doc', content: '', streaming: !state.done }),
        ]),
    });
    app.mount(host);
    state.active = false;
    await nextTick();
    state.late = true;
    await nextTick();
    state.successor = true;
    await nextTick();
    expect(host.querySelector('#successor.aimd-typography-root')).toBeTruthy();
    state.content = words(10);
    await nextTick();
    state.active = true;
    await nextTick();
    expect(host.querySelector('#late.aimd-typography-root')?.textContent).toBe('');
    state.done = true;
    await nextTick();
    for (let i = 0; i < 100 && !host.querySelector('#late.aimd-typography-root')?.textContent; i++) await frame();
    expect(host.querySelector('#late.aimd-typography-root')!.textContent!.length).toBeGreaterThan(0);
  });
  it('shows text that arrived behind a Suspense fallback instead of replaying it', async () => {
    let resolve!: () => void;
    const ready = new Promise<void>((done) => (resolve = done));
    const Slow = defineComponent({
      async setup() {
        await ready;
        return () => h('i');
      },
    });
    const state = reactive({ content: 'seed', streaming: true });
    app = createApp({
      render: () =>
        h(Suspense, null, {
          default: () =>
            h('div', [
              h(AIMarkdownSmoothStream, {
                content: state.content,
                streaming: state.streaming,
                smoothPacing: 'smooth',
                streamingCursor: StreamingProbe,
                enginePlugins: [],
              }),
              h(Slow),
            ]),
          fallback: () => h('p', 'loading'),
        }),
    });
    app.mount(host);
    await nextTick();
    state.content = 'seed final answer';
    state.streaming = false;
    await nextTick();
    resolve();
    await ready;
    for (let tick = 0; tick < 4; tick++) await nextTick();
    expect(visible()).toBe('seed final answer');
    expect(streaming()).toBe(false);
  });

  it('reveals a monotone prefix of the source and drains once streaming ends', async () => {
    const state = reactive<State>({ content: 'seed', streaming: true, pacing: 'balanced' });
    mount(state);
    await nextTick();
    // The initial content is complete at mount: nothing hides on hydration.
    expect(visible()).toBe('seed');
    expect(streaming()).toBe(true);
    let last = 'seed';
    let animated = false;
    for (let i = 0; i < 12; i++) {
      state.content += ' ' + words(4, i * 4);
      await nextTick();
      for (let f = 0; f < 5; f++) {
        await frame();
        last = check(state, last);
        if (last !== state.content) animated = true;
      }
    }
    // The stream was fast enough that at least one frame lagged the source.
    expect(animated).toBe(true);
    state.streaming = false;
    await nextTick();
    // Streaming stays reported while the backlog drains.
    expect(streaming()).toBe(true);
    for (let f = 0; f < 600 && visible() !== state.content; f++) {
      await frame();
      last = check(state, last);
    }
    expect(visible()).toBe(state.content);
    expect(streaming()).toBe(false);
  });
  it('the composable flush reveals the confirmed backlog at once', async () => {
    const original = vi.fn();
    const latest = vi.fn();
    const state = reactive({ content: 'seed', streaming: true, pacing: 'smooth' as const, onDrained: original });
    let flush!: () => void;
    app = createApp({
      setup() {
        const smooth = useSmoothStream(() => state);
        flush = smooth.flush;
        return () =>
          h(AIMarkdown, {
            content: smooth.content.value,
            streaming: smooth.streaming.value,
            streamingCursor: StreamingProbe,
          });
      },
    });
    app.mount(host);
    await nextTick();
    state.content += ' ' + words(40);
    await nextTick();
    await frame();
    expect(visible().length).toBeLessThan(state.content.length);
    flush();
    expect(original).not.toHaveBeenCalled();
    await nextTick();
    // While the stream is open the trailing grapheme stays held back (it
    // may be half of a cluster); everything before it is up.
    const flushed = visible();
    expect(state.content.startsWith(flushed)).toBe(true);
    expect(flushed.length).toBeGreaterThanOrEqual(state.content.length - 1);
    state.streaming = false;
    state.onDrained = latest;
    await nextTick();
    flush();
    await nextTick();
    expect(original).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
    expect(visible()).toBe(state.content);
    expect(streaming()).toBe(false);
  });
  it('a pacing switch mid-stream keeps the reveal monotone and still drains', async () => {
    const state = reactive<State>({ content: 'seed', streaming: true, pacing: 'smooth' });
    mount(state);
    await nextTick();
    let last = 'seed';
    for (let i = 0; i < 6; i++) {
      state.content += ' ' + words(6, i * 6);
      await nextTick();
      for (let f = 0; f < 3; f++) {
        await frame();
        last = check(state, last);
      }
    }
    expect(visible().length).toBeLessThan(state.content.length);
    state.pacing = 'responsive';
    await nextTick();
    last = check(state, last);
    for (let i = 6; i < 12; i++) {
      state.content += ' ' + words(6, i * 6);
      await nextTick();
      for (let f = 0; f < 3; f++) {
        await frame();
        last = check(state, last);
      }
    }
    state.pacing = 'balanced';
    await nextTick();
    last = check(state, last);
    state.streaming = false;
    await nextTick();
    for (let f = 0; f < 600 && visible() !== state.content; f++) {
      await frame();
      last = check(state, last);
    }
    expect(visible()).toBe(state.content);
  });
  it('a content replacement snaps instead of animating, and a static update shows at once', async () => {
    const onSmoothDrained = vi.fn();
    const state = reactive<State>({
      content: 'seed ' + words(10),
      streaming: true,
      pacing: 'balanced',
      onSmoothDrained,
    });
    mount(state);
    await nextTick();
    state.content += ' ' + words(20, 10);
    await nextTick();
    await frame();
    expect(visible().length).toBeLessThan(state.content.length);
    // Not an extension of the previous source: no backlog survives.
    state.content = 'replaced ' + words(5);
    await nextTick();
    await frame();
    expect(visible()).toBe(state.content);
    state.streaming = false;
    await nextTick();
    for (let f = 0; f < 20 && streaming(); f++) await frame();
    state.content = 'static ' + words(30);
    await nextTick();
    expect(visible()).toBe(state.content);
    expect(streaming()).toBe(false);
    expect(onSmoothDrained).not.toHaveBeenCalled();
  });

  it('emits once per drain, including a single-grapheme round, to the current listener', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const state = reactive<State>({ content: '', streaming: true, pacing: 'balanced', onSmoothDrained: first });
    mount(state);
    state.content = words(20);
    await nextTick();
    for (let i = 0; i < 100; i++) await frame();
    expect(first).not.toHaveBeenCalled();
    state.streaming = false;
    await nextTick();
    for (let i = 0; i < 200 && streaming(); i++) await frame();
    expect(visible()).toBe(state.content);
    expect(first).toHaveBeenCalledTimes(1);

    state.streaming = true;
    state.content += '。';
    await nextTick();
    state.onSmoothDrained = second;
    await nextTick();
    expect(second).not.toHaveBeenCalled();
    state.streaming = false;
    await nextTick();
    for (let i = 0; i < 200 && streaming(); i++) await frame();
    expect(visible()).toBe(state.content);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('a visible static append snaps while the previous stream is draining', async () => {
    const onSmoothDrained = vi.fn();
    const state = reactive<State>({ content: '', streaming: true, pacing: 'balanced', onSmoothDrained });
    mount(state);
    state.content = words(40);
    state.streaming = false;
    await nextTick();
    await frame();
    expect(visible().length).toBeGreaterThan(0);
    expect(visible().length).toBeLessThan(state.content.length);
    state.content += ' edited';
    await nextTick();
    expect(visible()).toBe(state.content);
    expect(onSmoothDrained).not.toHaveBeenCalled();
  });

  it.each(['append', 'replacement', 'unchanged'])('handles a cached %s during a finished drain', async (edit) => {
    const onDrained = vi.fn();
    const state = reactive({ active: true, content: '', streaming: true });
    const Chunk = {
      setup() {
        const smooth = useSmoothStream(() => ({ ...state, onDrained }));
        return () => h('output', smooth.content.value);
      },
    };
    app = createApp({ render: () => h(KeepAlive, null, () => (state.active ? h(Chunk) : null)) });
    app.mount(host);
    state.content = words(40);
    state.streaming = false;
    await nextTick();
    await frame();
    const prefix = host.textContent;
    expect(prefix.length).toBeGreaterThan(0);
    expect(prefix.length).toBeLessThan(state.content.length);
    state.active = false;
    await nextTick();
    if (edit === 'append') state.content += ' cached';
    if (edit === 'replacement') state.content = prefix + ' new ending';
    await nextTick();
    state.active = true;
    await nextTick();
    expect(host.textContent).toBe(edit === 'unchanged' ? prefix : state.content);
    for (let i = 0; i < 200 && host.textContent !== state.content; i++) await frame();
    expect(host.textContent).toBe(state.content);
    state.content += ' later';
    await nextTick();
    expect(onDrained).toHaveBeenCalledTimes(edit === 'unchanged' ? 1 : 0);
  });

  it.each(['before caching', 'while cached'])(
    'resumes a stream finished %s and cancels notifications on unmount',
    async (finish) => {
      const onDrained = vi.fn();
      const state = reactive({ active: true, content: '', streaming: true });
      const Chunk = {
        setup() {
          const smooth = useSmoothStream(() => ({ ...state, onDrained }));
          return () => h('output', smooth.content.value);
        },
      };
      app = createApp({ render: () => h(KeepAlive, null, () => (state.active ? h(Chunk) : null)) });
      app.mount(host);
      state.content = words(30);
      await nextTick();
      if (finish === 'before caching') {
        state.streaming = false;
        await nextTick();
      }
      await frame();
      const prefix = host.textContent!;
      expect(prefix.length).toBeGreaterThan(0);
      expect(prefix.length).toBeLessThan(state.content.length);
      state.active = false;
      await nextTick();
      state.streaming = false;
      await nextTick();
      vi.advanceTimersByTime(5000);
      expect(onDrained).not.toHaveBeenCalled();
      state.active = true;
      await nextTick();
      await frame();
      expect(host.textContent!.length).toBeGreaterThan(prefix.length);
      expect(host.textContent!.length).toBeLessThan(state.content.length);
      for (let i = 0; i < 200 && host.textContent !== state.content; i++) await frame();
      expect(onDrained).toHaveBeenCalledTimes(1);
      state.content += ' again';
      state.streaming = true;
      await nextTick();
      state.streaming = false;
      await nextTick();
      app.unmount();
      app = undefined;
      vi.advanceTimersByTime(5000);
      expect(onDrained).toHaveBeenCalledTimes(1);
    }
  );
});

describe('document turn-taking', () => {
  const mountQueue = () => {
    const state = reactive({
      waiting: true,
      streaming: false,
      content: '',
      successor: '',
      turnTaking: true,
    });
    const onDrained = vi.fn();
    let flush: () => void;
    const Successor = {
      setup() {
        const smooth = useDocumentSmoothStream(() => ({
          documentId: 'doc',
          content: state.successor,
          onDrained,
          streaming: false,
        }));
        flush = smooth.flush;
        return () => h('output', { 'data-streaming': String(smooth.streaming.value) }, smooth.content.value);
      },
    };
    app = createApp({
      render: () =>
        h(AIMarkdownDocuments, { smoothTurnTaking: state.turnTaking }, () => [
          h(AIMarkdownSmoothStream, {
            documentId: 'doc',
            content: state.content,
            streaming: state.streaming,
            smoothWaiting: state.waiting,
            streamingCursor: StreamingProbe,
          }),
          h(Successor),
        ]),
    });
    app.mount(host);
    return { state, onDrained, output: () => host.querySelector('output')!, flush: () => flush() };
  };

  it('cancels a pending registration when its chunk leaves in the mounting flush', async () => {
    const state = reactive({ first: false, second: false, content: '' });
    const events: string[] = [];
    const First = {
      setup() {
        onMounted(() => {
          state.first = false;
          // Queued just before the composable schedules the registration batch.
          queueMicrotask(() => events.push('batch'));
        });
        onUnmounted(() => events.push('left'));
        const stream = useDocumentSmoothStream({ documentId: 'doc', content: '', streaming: true });
        return () => h('output', stream.content.value);
      },
    };
    app = createApp({
      render: () =>
        h(AIMarkdownDocuments, null, () => [
          state.first && h(First),
          state.second && h(AIMarkdownSmoothStream, { id: 'second', documentId: 'doc', content: state.content }),
        ]),
    });
    app.mount(host);
    state.first = true;
    await nextTick();
    expect(events).toEqual(['left', 'batch']);
    state.second = true;
    await nextTick();
    state.content = 'second';
    await nextTick();
    for (let i = 0; i < 32; i++) await frame();
    expect(host.querySelector('#second')!.textContent).toBe('second');
  });

  it('waiting before input reserves the turn until the predecessor finishes and drains', async () => {
    const { state, onDrained, output, flush } = mountQueue();
    await nextTick();
    expect(streaming()).toBe(false);
    state.successor = 'aborted while gated';
    await nextTick();
    state.successor = words(60);
    await nextTick();
    flush();
    expect(onDrained).not.toHaveBeenCalled();
    expect(output().dataset.streaming).toBe('false');
    expect(output().textContent).toBe('');

    state.streaming = true;
    state.content = words(30);
    await nextTick();
    await frame();
    // Waiting only affects completion: streaming still shows its cursor and reveals.
    expect(streaming()).toBe(true);
    for (let i = 0; i < 40 && !visible(); i++) await frame();
    expect(visible().length).toBeGreaterThan(0);
    state.waiting = false;
    await nextTick();
    expect(output().textContent).toBe('');
    state.streaming = false;
    await nextTick();
    for (let i = 0; i < 300 && output().dataset.streaming === 'false'; i++) await frame();
    expect(visible()).toBe(state.content);
    expect(output().dataset.streaming).toBe('true');
    expect(output().textContent!.length).toBeLessThan(state.successor.length);
    for (let i = 0; i < 300 && output().dataset.streaming === 'true'; i++) await frame();
    expect(output().textContent).toBe(state.successor);
    expect(onDrained).toHaveBeenCalledTimes(1);
    expect(output().dataset.streaming).toBe('false');
  });

  it('clearing waiting releases an empty result without showing its cursor', async () => {
    const { state, output } = mountQueue();
    state.successor = 'ready';
    await nextTick();
    await frame();
    expect(output().textContent).toBe('');
    state.waiting = false;
    await nextTick();
    for (let i = 0; i < 80 && output().textContent !== 'ready'; i++) await frame();
    expect(output().textContent).toBe('ready');
    expect(streaming()).toBe(false);
  });

  it('turning off smoothTurnTaking releases a pending successor and turning it on never hides it again', async () => {
    const { state, output } = mountQueue();
    state.successor = 'ready';
    await nextTick();
    expect(output().textContent).toBe('');
    state.turnTaking = false;
    await nextTick();
    expect(output().textContent).toBe('ready');
    state.turnTaking = true;
    await nextTick();
    expect(output().textContent).toBe('ready');
  });

  it('a gated chunk owns the document footer before its turn and retains it when opting out', async () => {
    const state = reactive({ coordination: null as boolean | null, content: '' });
    app = createApp({
      render: () =>
        h(AIMarkdownDocuments, null, () => [
          h(AIMarkdownSmoothStream, { content: 'First[^a].\n\n[^a]: shared note', documentId: 'doc', streaming: true }),
          h(AIMarkdownSmoothStream, {
            id: 'second',
            documentId: 'doc',
            content: state.content,
            // An untyped caller can still supply null. As in React, it uses the default.
            smoothCoordination: state.coordination as boolean,
            streamingCursor: StreamingProbe,
          }),
        ]),
    });
    app.mount(host);
    state.content = 'second body';
    await nextTick();
    await frame();
    const chunk = host.querySelector('#second.aimd-typography-root')!;
    expect(chunk.querySelector(':scope > p')).toBeNull();
    expect(chunk.querySelector('[data-streaming]')).toBeNull();
    expect(host.querySelectorAll('[data-footnotes]')).toHaveLength(1);
    expect(chunk.querySelector('[data-footnotes]')?.textContent).toContain('shared note');
    state.coordination = false;
    await nextTick();
    expect(chunk.querySelector(':scope > p')?.textContent).toBe(state.content);
    expect(chunk.querySelector('[data-footnotes]')?.textContent).toContain('shared note');
    state.coordination = true;
    await nextTick();
    expect(host.querySelector('#second')).toBe(chunk);
    expect(chunk.querySelector(':scope > p')?.textContent).toBe(state.content);
  });

  it('rearms the stuck-predecessor warning on visible progress and warns once when progress stops', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { state } = mountQueue();
      state.streaming = true;
      await nextTick();
      vi.advanceTimersByTime(9000);
      state.content = words(5);
      await nextTick();
      for (let i = 0; i < 80; i++) await frame();
      expect(visible().length).toBeGreaterThan(0);
      expect(warn).not.toHaveBeenCalled();
      vi.advanceTimersByTime(20_000);
      expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('stuck `streaming` flag'));
    } finally {
      warn.mockRestore();
    }
  });
});

for (const wrapped of [true, false]) {
  it.each(['', null])(
    'documentId %j leaves empty streaming siblings ungated (wrapper=' + wrapped + ')',
    async (documentId) => {
      const chunks = () =>
        [0, 1].map((key) =>
          h(AIMarkdownSmoothStream, {
            documentId: documentId as string,
            key,
            content: '',
            streaming: true,
            streamingCursor: StreamingProbe,
          })
        );
      app = createApp({ render: () => (wrapped ? h(AIMarkdownDocuments, null, chunks) : h('div', chunks())) });
      app.mount(host);
      await nextTick();
      expect(host.querySelectorAll('[data-streaming]')).toHaveLength(2);
    }
  );
}

it('continues math preview during a smooth drain and ends with the real formula', async () => {
  const state = reactive<State>({ content: '', streaming: true, pacing: 'balanced' });
  mount(state);
  state.content = '$' + 'x_i+'.repeat(12) + 'y$';
  state.streaming = false;
  await nextTick();
  const previews = new Set<string>();
  for (let i = 0; i < 150 && !host.querySelector('annotation'); ++i) {
    await frame();
    const visible = host.querySelector('.katex-html')?.textContent;
    if (visible && !host.querySelector('annotation')) previews.add(visible);
  }
  expect(previews.size).toBeGreaterThan(1);
  expect(host.querySelector('annotation')?.textContent).toBe(state.content.slice(1, -1));
});
