// @vitest-environment jsdom
/** Children drawn once can mount again: a component hides and shows its slot,
 * or changes the element around it. After hydration Vue takes a VNode that was
 * mounted before for server markup and leaves its content out of the page. */
import { expect, test } from 'vitest';
import {
  compile,
  createSSRApp,
  defineAsyncComponent,
  defineComponent,
  h,
  KeepAlive,
  nextTick,
  ref,
  Suspense,
  type VNodeChild,
} from 'vue';
import { renderToString } from 'vue/server-renderer';
import { AIMarkdown, AIMarkdownDocuments, type AIMarkdownCustomComponents, type MarkdownElementContext } from './index';

const settle = async () => {
  for (let i = 0; i < 3; i++) await new Promise((resolve) => setTimeout(resolve));
};
async function hydrate(render: () => VNodeChild) {
  const host = document.body.appendChild(document.createElement('main'));
  host.innerHTML = await renderToString(createSSRApp({ render }));
  const app = createSSRApp({ render });
  app.mount(host);
  await settle();
  return {
    host,
    stop() {
      app.unmount();
      host.remove();
    },
  };
}
const tag = ref<string | null>('div');
/** Draws its content in the current tag, or not at all. */
const Box = defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      tag.value ? h(tag.value, slots.default?.()) : null,
});
const strong = defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      h('b', slots.default?.()),
});
const em = defineComponent({
  setup:
    (_props, { slots }) =>
    () =>
      h('i', slots.default?.()),
});
const content = 'See **bold *text***, ~~struck *text*~~, [**link**][k] and[^n].\n\n[^n]: note\n\n[k]: /k';

async function check(render: () => VNodeChild, [first, second] = ['div', 'section']) {
  tag.value = first;
  const { host, stop } = await hydrate(render);
  try {
    const text = host.textContent;
    const inner = () => ['b', 'i', 'a', 'sup'].map((name) => host.querySelectorAll(name).length);
    const before = inner();
    expect(Math.min(...before)).toBeGreaterThan(0);
    for (const next of [second, null, first, null, first]) {
      tag.value = next;
      await settle();
      if (!next) continue;
      expect(inner()).toEqual(before);
      expect(host.textContent).toBe(text);
    }
  } finally {
    stop();
  }
}
const chunk = (customComponents: AIMarkdownCustomComponents, props = {}, slots = {}) =>
  h(AIMarkdown, { documentId: 'd', content, customComponents, ...props }, slots);

test('a mapped component can draw its content again', () => check(() => chunk({ p: Box, strong, em })));

test('a mapped component in a document can draw its content again', () =>
  check(() => h(AIMarkdownDocuments, null, () => chunk({ p: Box, strong, em }))));

test('a typography component can draw the message again', () =>
  check(() => chunk({ strong, em }, { Typography: Box })));

test('a component can draw its content twice', async () => {
  const open = ref(false);
  const Twice = defineComponent({
    setup:
      (_props, { slots }) =>
      () =>
        open.value ? [h('header', slots.default?.()), h('footer', slots.default?.())] : h('p'),
  });
  const { host, stop } = await hydrate(() => chunk({ p: Twice, strong }, { content: '**x**' }));
  try {
    open.value = true;
    await nextTick();
    expect(['header b', 'footer b'].map((path) => host.querySelector(path)?.textContent)).toEqual(['x', 'x']);
  } finally {
    stop();
  }
});

test('content can move out of KeepAlive and close', async () => {
  const mode = ref('kept');
  const Moves = defineComponent({
    setup:
      (_props, { slots }) =>
      () =>
        mode.value === 'kept'
          ? h('section', [h(KeepAlive, null, () => slots.default?.()[0])])
          : h('div', mode.value === 'plain' ? slots.default?.() : []),
  });
  const { host, stop } = await hydrate(() => chunk({ p: Moves, strong }, { content: '**x**' }));
  try {
    mode.value = 'plain';
    await nextTick();
    expect(host.querySelector('div b')?.textContent).toBe('x');
    mode.value = 'closed';
    await nextTick();
    expect(host.querySelector('b')).toBeNull();
  } finally {
    stop();
  }
});

test('a slot around a document reference can change its element', async () => {
  const wrap = ref('span');
  const a = ({ children, properties }: MarkdownElementContext) => [h(wrap.value, properties, children)];
  const { host, stop } = await hydrate(() =>
    h(AIMarkdownDocuments, null, () => chunk({ strong, em }, { content: '[**link**][k]\n\n[k]: /k' }, { a }))
  );
  try {
    expect(host.querySelector('span b')?.textContent).toBe('link');
    wrap.value = 'div';
    await nextTick();
    expect(host.querySelector('div[href] b')?.textContent).toBe('link');
  } finally {
    stop();
  }
});

const Template = defineComponent({
  components: { Box },
  props: ['children'],
  render: compile('<Box><q><component :is="() => children" /></q></Box>'),
});
// A slot function runs once for each drawing of its block. The component it
// passes the children to can draw them again without it.
const passed: Record<string, (context: MarkdownElementContext) => VNodeChild> = {
  'as they are': ({ children }) => h(Box, null, () => children),
  'in an element': ({ children }) => h(Box, null, () => h('q', children)),
  'in a template': ({ children }) => h(Template, { children }),
  'in Suspense': ({ children }) => h(Box, null, () => h(Suspense, null, { default: () => h('q', children) })),
};
test.each(Object.entries(passed))('a slot can pass its children to a component, %s', (_name, bold) => {
  const slots = { strong: (context: MarkdownElementContext) => h('b', [bold(context)]) };
  return check(() => h(AIMarkdownDocuments, null, () => chunk({ em }, {}, slots)), ['span', 'cite']);
});

test('children passed to a component keep their server markup', async () => {
  tag.value = 'span';
  const render = () => chunk({ em }, { content: '**a *b***' }, { strong: passed['in an element'] });
  const host = document.createElement('main');
  host.innerHTML = await renderToString(createSSRApp({ render }));
  const before = host.querySelector('i');
  const app = createSSRApp({ render });
  app.mount(host);
  await settle();
  expect(before?.textContent).toBe('b');
  const now = [...host.querySelectorAll('i')];
  expect(now).toHaveLength(1);
  expect(now[0]).toBe(before);
  app.unmount();
});

test.each([
  ['at once', undefined],
  ['later', (hydrateNow: () => void) => void setTimeout(hydrateNow)],
])('an async component in the passed children comes back, hydrated %s', async (_name, hydrateWhen) => {
  const Async = defineAsyncComponent({
    loader: () => Promise.resolve(em),
    ...(hydrateWhen && { hydrate: hydrateWhen }),
  });
  tag.value = 'span';
  const slots = {
    strong: passed['in an element'],
    em: ({ children }: MarkdownElementContext) => h(Async, null, () => children),
  };
  const { host, stop } = await hydrate(() => chunk({}, { content: '**a *b***' }, slots));
  try {
    for (const next of [null, 'span', 'cite', null, 'span']) {
      tag.value = next;
      await settle();
      expect(host.querySelector('q')?.textContent).toBe(next ? 'a b' : undefined);
      expect(host.querySelectorAll('i')).toHaveLength(next ? 1 : 0);
    }
  } finally {
    stop();
  }
});
