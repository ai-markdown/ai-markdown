// @vitest-environment jsdom
/** What a block reads while it converts is tracked for that block alone. */
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  compile,
  createApp,
  defineAsyncComponent,
  defineComponent,
  h,
  KeepAlive,
  nextTick,
  reactive,
  ref,
  shallowRef,
  type App,
  type VNodeChild,
} from 'vue';
import {
  AIMarkdown,
  AIMarkdownSmoothStream,
  type AIMarkdownCustomComponents,
  type AIMarkdownMetadata,
  type MarkdownElementContext,
} from './index';

// Four of twelve paragraphs hold a link and strong text.
const content = Array.from({ length: 12 }, (_, i) => (i % 3 ? `Plain ${i}` : `Para ${i} **b${i}** [l](/u${i})`)).join(
  '\n\n'
);
let paragraphs = 0;
const customComponents: AIMarkdownCustomComponents = {
  p: defineComponent({
    setup:
      (_props, { slots }) =>
      () => {
        paragraphs++;
        return h('p', slots.default?.());
      },
  }),
};
let host: HTMLElement;
let app: App;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('main'));
});
afterEach(() => {
  app.unmount();
  host.remove();
  vi.restoreAllMocks();
});
function mount(render: () => VNodeChild) {
  app = createApp({ render });
  app.mount(host);
  paragraphs = 0;
}
const marks = (name: string) => [...host.querySelectorAll('b')].map((node) => node.getAttribute(name));

test('reactive data in a slot updates the blocks that use the slot', async () => {
  const label = ref('one');
  const slots = { strong: ({ children }: MarkdownElementContext) => [h('b', { 'data-label': label.value }, children)] };
  mount(() => h(AIMarkdown, { content, customComponents }, slots));
  label.value = 'two';
  await nextTick();
  expect(marks('data-label')).toEqual(['two', 'two', 'two', 'two']);
  expect(paragraphs).toBe(4);
});

test('reactive data in a url transform updates the blocks that have urls', async () => {
  const origin = ref('https://a.test');
  const urlTransform = vi.fn((url: string) => origin.value + url);
  mount(() => h(AIMarkdown, { content, customComponents, urlTransform }));
  urlTransform.mockClear();
  origin.value = 'https://b.test';
  await nextTick();
  expect([...host.querySelectorAll('a')].map((node) => node.getAttribute('href'))).toEqual(
    [0, 3, 6, 9].map((i) => `https://b.test/u${i}`)
  );
  expect(paragraphs).toBe(4);
  expect(urlTransform).toHaveBeenCalledTimes(4);
});

test('an append calls neither slots nor the url transform for finished blocks', async () => {
  const source = ref(content);
  const strong = vi.fn(({ children }: MarkdownElementContext) => [h('b', children)]);
  const urlTransform = vi.fn((url: string) => url);
  mount(() => h(AIMarkdown, { content: source.value, customComponents, urlTransform }, { strong }));
  strong.mockClear();
  urlTransform.mockClear();
  source.value += ' more';
  await nextTick();
  expect(host.textContent).toContain('Plain 11 more');
  expect(paragraphs).toBe(1);
  expect(strong).not.toHaveBeenCalled();
  expect(urlTransform).not.toHaveBeenCalled();
});

test('a new slot function reaches the blocks that use it', async () => {
  const turn = ref(0);
  mount(() => {
    const now = turn.value;
    return h(
      AIMarkdown,
      { content, customComponents },
      { strong: ({ children }: MarkdownElementContext) => [h('b', { 'data-turn': now }, children)] }
    );
  });
  turn.value = 7;
  await nextTick();
  expect(marks('data-turn')).toEqual(['7', '7', '7', '7']);
  expect(paragraphs).toBe(4);
});

test('a slot can appear and disappear', async () => {
  const on = ref(false);
  const slots = { strong: ({ children }: MarkdownElementContext) => [h('b', children)] };
  mount(() => h(AIMarkdown, { content, customComponents }, on.value ? slots : {}));
  for (const enabled of [true, false]) {
    on.value = enabled;
    await nextTick();
    expect(host.querySelectorAll('b')).toHaveLength(enabled ? 4 : 0);
    expect(host.querySelectorAll('strong')).toHaveLength(enabled ? 0 : 4);
  }
});

test('a template keeps its slots across parent renders', async () => {
  const source = ref(content);
  const label = ref('one');
  mount(() =>
    h(
      defineComponent({
        components: { AIMarkdown },
        setup: () => ({ source, label, customComponents }),
        render: compile(
          '<AIMarkdown :content="source" :custom-components="customComponents">' +
            '<template #strong="{ children }"><b :data-label="label"><component :is="() => children" /></b></template>' +
            '</AIMarkdown>'
        ),
      })
    )
  );
  source.value += ' more';
  await nextTick();
  expect(paragraphs).toBe(1);
  paragraphs = 0;
  label.value = 'two';
  await nextTick();
  expect(marks('data-label')).toEqual(['two', 'two', 'two', 'two']);
  expect(paragraphs).toBe(4);
});

test('streaming and metadata update only the components that declare them', async () => {
  const state = reactive({ streaming: true, metadata: { v: 1 } as AIMarkdownMetadata });
  let declared = 0;
  const strong = defineComponent({
    props: { streaming: Boolean, metadata: { type: Object, required: true } },
    setup: (props) => () => {
      declared++;
      return h('b', { 'data-state': `${props.streaming}/${props.metadata.v}` });
    },
  });
  mount(() => h(AIMarkdown, { content, customComponents: { ...customComponents, strong }, ...state }));
  declared = 0;
  state.streaming = false;
  await nextTick();
  expect(marks('data-state')).toEqual(Array(4).fill('false/1'));
  state.metadata = { v: 2 };
  await nextTick();
  expect(marks('data-state')).toEqual(Array(4).fill('false/2'));
  expect(declared).toBe(8);
  expect(paragraphs).toBe(0);
});

test('an equal component definition keeps its instances, even one that refers to itself', async () => {
  const setup = vi.fn();
  const define = (render: () => VNodeChild) => {
    const component = { setup, render, components: {} as Record<string, object> };
    component.components.Self = component;
    return component;
  };
  const draw = () => h('b', 'one');
  const strong = shallowRef(define(draw));
  mount(() => h(AIMarkdown, { content, customComponents: { strong: strong.value } }));
  const first = host.querySelector('b');
  strong.value = define(draw);
  await nextTick();
  expect(host.querySelector('b')).toBe(first);
  expect(setup).toHaveBeenCalledTimes(4);
  strong.value = define(() => h('b', 'two'));
  await nextTick();
  expect(host.querySelector('b')!.textContent).toBe('two');
  expect(setup).toHaveBeenCalledTimes(8);
});

test('an async component gets values that change before it loads', async () => {
  let load!: (component: object) => void;
  const strong = defineAsyncComponent(() => new Promise<object>((resolve) => (load = resolve)) as never);
  const metadata = shallowRef({ v: 1 });
  mount(() => h(AIMarkdown, { content: '**x**', metadata: metadata.value, customComponents: { strong } }));
  metadata.value = { v: 2 };
  await nextTick();
  load(defineComponent({ props: ['metadata'], setup: (props) => () => h('b', { 'data-v': props.metadata.v }) }));
  await vi.waitFor(() => expect(marks('data-v')).toEqual(['2']));
  metadata.value = { v: 3 };
  await nextTick();
  expect(marks('data-v')).toEqual(['3']);
});

test('the smooth wrapper passes slots that read its metadata', async () => {
  const metadata = shallowRef({ v: 1 });
  const slots = {
    strong: ({ children, metadata }: MarkdownElementContext) => [h('b', { 'data-v': metadata?.v }, children)],
  };
  mount(() => h(AIMarkdownSmoothStream, { content, customComponents, metadata: metadata.value }, slots));
  metadata.value = { v: 2 };
  await nextTick();
  expect(marks('data-v')).toEqual(['2', '2', '2', '2']);
  expect(paragraphs).toBe(4);
});

test('a block kept alive shows what changed while it was hidden', async () => {
  const shown = ref(true);
  const source = ref(content);
  const label = ref('one');
  const slots = { strong: ({ children }: MarkdownElementContext) => [h('b', { 'data-label': label.value }, children)] };
  const Page = defineComponent({ render: () => h(AIMarkdown, { content: source.value, customComponents }, slots) });
  mount(() => h(KeepAlive, null, { default: () => (shown.value ? h(Page) : null) }));
  const first = host.querySelector('p');
  shown.value = false;
  await nextTick();
  label.value = 'two';
  source.value += ' more';
  await nextTick();
  shown.value = true;
  await nextTick();
  expect(host.querySelector('p')).toBe(first);
  expect(marks('data-label')).toEqual(['two', 'two', 'two', 'two']);
  expect(host.textContent).toContain('Plain 11 more');
});
