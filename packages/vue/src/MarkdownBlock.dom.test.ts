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
  renderSlot,
  shallowRef,
  Suspense,
  type App,
  type VNodeChild,
} from 'vue';
import {
  AIMarkdown,
  AIMarkdownDocuments,
  AIMarkdownSmoothStream,
  AIMarkdownStateProvider,
  type AIMarkdownCustomComponents,
  type AIMarkdownMetadata,
  type MarkdownElementContext,
} from './index';
import { sanitizeSchema } from '@ai-markdown/engine';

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

test.each([
  ['alone', (markdown: string) => markdown],
  ['in a document', (markdown: string) => `<AIMarkdownDocuments>${markdown}</AIMarkdownDocuments>`],
  ['in a provider', (markdown: string) => `<AIMarkdownStateProvider :value="{}">${markdown}</AIMarkdownStateProvider>`],
])('a template keeps its slots across parent renders, %s', async (_name, wrap) => {
  const source = ref(content);
  const label = ref('one');
  mount(() =>
    h(
      defineComponent({
        components: { AIMarkdown, AIMarkdownDocuments, AIMarkdownStateProvider },
        setup: () => ({ source, label, customComponents }),
        render: compile(
          wrap(
            '<AIMarkdown :content="source" :custom-components="customComponents">' +
              '<template #strong="{ children }"><b :data-label="label"><component :is="() => children" /></b></template>' +
              '</AIMarkdown>'
          )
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

test.each([
  ['alone', (markdown: string) => markdown],
  ['in a document', (markdown: string) => `<AIMarkdownDocuments>${markdown}</AIMarkdownDocuments>`],
])('hot reload replaces the slots of a template, %s', async (_name, wrap) => {
  const hot = (globalThis as unknown as { __VUE_HMR_RUNTIME__: Record<string, (...args: unknown[]) => void> })
    .__VUE_HMR_RUNTIME__;
  const template = (label: string) =>
    compile(
      wrap(`<AIMarkdown :content="content"><template #strong><b data-label="${label}" /></template></AIMarkdown>`)
    );
  const id = `hot ${_name}`;
  const Page = defineComponent({
    __hmrId: id,
    components: { AIMarkdown, AIMarkdownDocuments },
    setup: () => ({ content }),
    render: template('one'),
  });
  hot.createRecord(id, Page);
  mount(() => h(Page));
  expect(marks('data-label')).toEqual(['one', 'one', 'one', 'one']);
  hot.rerender(id, template('two'));
  await nextTick();
  expect(marks('data-label')).toEqual(['two', 'two', 'two', 'two']);
});

test.each([
  ['alone', AIMarkdown],
  ['with smooth output', AIMarkdownSmoothStream],
])('switching to another template slot in the same place replaces the slot, %s', async (_name, component) => {
  const outlet = ref<'one' | 'two'>('one');
  const Outlets = defineComponent({
    setup:
      (_props, { slots }) =>
      () =>
        slots[outlet.value]?.(),
  });
  const markdown = (label: string) =>
    `<Markdown :content="content"><template #strong><b data-label="${label}" /></template></Markdown>`;
  mount(() =>
    h(
      defineComponent({
        components: { Outlets, Markdown: component },
        setup: () => ({ content }),
        render: compile(
          `<Outlets><template #one>${markdown('one')}</template><template #two>${markdown('two')}</template></Outlets>`
        ),
      })
    )
  );
  outlet.value = 'two';
  await nextTick();
  expect(marks('data-label')).toEqual(['two', 'two', 'two', 'two']);
});

test.each([
  ['directly', { props: ['metadata'] }],
  ['through a mixin', { mixins: [{ props: ['metadata'] }] }],
])('hot reload can declare a context prop %s', async (name, declaration) => {
  const hot = (globalThis as unknown as { __VUE_HMR_RUNTIME__: Record<string, (...args: unknown[]) => void> })
    .__VUE_HMR_RUNTIME__;
  const id = `declares ${name}`;
  const strong = defineComponent({ __hmrId: id, setup: () => () => h('b') });
  hot.createRecord(id, strong);
  mount(() => h(AIMarkdown, { content: '**x**', metadata: { v: 1 }, customComponents: { strong } }));
  hot.reload(id, {
    __hmrId: id,
    ...declaration,
    setup: (props: { metadata?: AIMarkdownMetadata }) => () => h('b', { 'data-v': props.metadata?.v }),
  });
  await nextTick();
  await nextTick();
  expect(marks('data-v')).toEqual(['1']);
});

test('a url transform sees the source style again on an edit', async () => {
  const source = ref('one');
  const schema = {
    ...sanitizeSchema,
    attributes: { ...sanitizeSchema.attributes, span: ['style', 'itemId'] },
    protocols: { ...sanitizeSchema.protocols, itemId: undefined },
  } as unknown as typeof sanitizeSchema;
  const seen: unknown[] = [];
  const urlTransform = (url: string, _key: string, node: { properties: { style?: unknown } }) => {
    seen.push(node.properties.style);
    return url;
  };
  mount(() =>
    h(AIMarkdown, {
      content: `<span style="color:red" itemid="/item">${source.value}</span>`,
      sanitizeSchema: schema,
      urlTransform: urlTransform as never,
    })
  );
  source.value = 'two';
  await nextTick();
  expect(seen).toEqual(['color:red', 'color:red']);
});

test.each([undefined, 'other'])('a footer keeps its state in its own document, moving to %s', async (target) => {
  const documentId = ref<string | undefined>('d');
  const li = defineComponent({
    setup:
      (_props, { slots }) =>
      () =>
        h('li', [h('input'), slots.default?.()]),
  });
  const chunk = (key: number, content: string, id?: string) =>
    h(AIMarkdown, { key, documentId: id, documentIndex: key, content, customComponents: { li } });
  mount(() =>
    h(AIMarkdownDocuments, null, {
      default: () => [
        chunk(0, 'a[^alpha]\n\n[^alpha]: alpha', 'd'),
        chunk(1, 'c[^gamma]\n\n[^gamma]: gamma', 'other'),
        chunk(2, 'b[^beta]\n\n[^beta]: beta', documentId.value),
      ],
    })
  );
  await new Promise((resolve) => setTimeout(resolve));
  const last = () => [...host.querySelectorAll('section[data-footnotes]')].at(-1)!;
  expect(last().textContent).toContain('alpha');
  last().querySelector('input')!.value = 'draft for alpha';
  documentId.value = target;
  await new Promise((resolve) => setTimeout(resolve));
  expect(last().textContent).toContain('beta');
  expect(last().textContent).not.toContain('alpha');
  expect([...last().querySelectorAll('input')].map((input) => input.value).join('')).toBe('');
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

test('the smooth wrapper keeps finished blocks when the caller keeps its slots', async () => {
  const source = ref(content);
  const strong = vi.fn(({ children }: MarkdownElementContext) => [h('b', children)]);
  mount(() => h(AIMarkdownSmoothStream, { content: source.value, customComponents }, { strong }));
  strong.mockClear();
  source.value += ' more';
  await nextTick();
  expect(host.textContent).toContain('Plain 11 more');
  expect(paragraphs).toBe(1);
  expect(strong).not.toHaveBeenCalled();
});

test('a hidden footnote mark waits, then shows its new occurrence', async () => {
  const shown = ref(true);
  const first = ref('x');
  let drawn = 0;
  const sup = defineComponent({
    setup:
      (_props, { slots }) =>
      () => {
        drawn++;
        return h('sup', slots.default?.());
      },
  });
  const chunk = (documentIndex: number, content: string, customComponents = {}) =>
    h(AIMarkdown, { documentId: 'd', documentIndex, content, customComponents });
  const Page = defineComponent({ render: () => chunk(1, 'see[^n]\n\n[^n]: note', { sup }) });
  const settle = async () => {
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve));
    await nextTick();
  };
  mount(() =>
    h(AIMarkdownDocuments, null, {
      default: () => [chunk(0, first.value), h(KeepAlive, null, { default: () => (shown.value ? h(Page) : null) })],
    })
  );
  await settle();
  const mark = host.querySelector('sup')!;
  const id = mark.querySelector('a')!.id;
  shown.value = false;
  await settle();
  drawn = 0;
  first.value = 'x[^n]\n\n[^n]: note';
  await settle();
  expect(drawn).toBe(0);
  shown.value = true;
  await settle();
  expect(host.querySelectorAll('sup')[1]).toBe(mark);
  expect(mark.querySelector('a')!.id).not.toBe(id);
});

test('a footnote mark waiting in Suspense shows the occurrence it missed', async () => {
  const first = ref('x');
  const waiting = ref(false);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const Gate = defineComponent({
    async setup() {
      await gate;
      return () => null;
    },
  });
  const p = defineComponent({
    setup:
      (_props, { slots }) =>
      () =>
        h(Suspense, { key: String(waiting.value) }, () => h('p', [slots.default?.(), waiting.value ? h(Gate) : null])),
  });
  const chunk = (documentIndex: number, content: string, customComponents = {}) =>
    h(AIMarkdown, { documentId: 'd', documentIndex, content, customComponents });
  const settle = async () => {
    for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve));
  };
  mount(() =>
    h(AIMarkdownDocuments, null, {
      default: () => [chunk(0, first.value), chunk(1, 'see[^n]\n\n[^n]: note', { p })],
    })
  );
  await settle();
  waiting.value = true;
  await settle();
  first.value = 'x[^n]\n\n[^n]: note';
  await settle();
  release();
  await settle();
  const ids = [...host.querySelectorAll('sup a')].map((node) => node.id);
  expect(ids).toHaveLength(2);
  expect(ids[1]).toBe(`${ids[0]}-2`);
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

interface Forwarded {
  components?: AIMarkdownCustomComponents;
  slots: Record<string, () => VNodeChild>;
}

const Pass = defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      h('section', slots.default?.()),
});

test.each([
  ['drawn by the slot itself', (drawn: VNodeChild): Forwarded => ({ slots: { p: () => [drawn] } })],
  [
    'inside a component that draws its content',
    (drawn: VNodeChild): Forwarded => ({ components: { p: Pass }, slots: { strong: () => [drawn] } }),
  ],
])('forwarded template content keeps updating, %s', async (_name, use) => {
  const count = ref(1);
  const Forward = defineComponent({
    setup: (_props, { slots }) => {
      return () => {
        const { components, slots: own } = use(renderSlot(slots, 'default'));
        return h(AIMarkdown, { content: '**x**', documentId: 'd', customComponents: components }, own);
      };
    },
  });
  const app = createApp({
    components: { Forward },
    setup: () => ({ count }),
    render: compile('<Forward><div><i>{{ count }}</i></div></Forward>'),
  });
  const host = document.createElement('div');
  app.mount(host);
  for (count.value = 2; count.value < 4; count.value++) {
    await nextTick();
    expect(host.querySelector('i')?.textContent).toBe(String(count.value));
  }
  app.unmount();
});
