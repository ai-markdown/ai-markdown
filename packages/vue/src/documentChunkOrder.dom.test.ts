// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createApp,
  createSSRApp,
  defineAsyncComponent,
  defineComponent,
  Fragment,
  h,
  KeepAlive,
  nextTick,
  ref,
  Suspense,
  type App,
  type VNodeChild,
} from 'vue';
import { renderToString } from '@vue/server-renderer';
import { AIMarkdown, AIMarkdownDocuments, type AIMarkdownTypographyComponent } from './index';
import { useAIMarkdownDocument } from './context';
import { useDocumentScope } from './documents';

let app: App;
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('main');
  document.body.appendChild(host);
});
afterEach(() => {
  app?.unmount();
  host.remove();
  vi.restoreAllMocks();
});

const content = {
  a: 'Alpha[^a].\n\n[^a]: First note',
  b: 'Beta[^b] and shared[^shared].\n\n[^b]: Middle note\n\n[^shared]: Definition from b',
  c: 'Gamma[^c] and shared[^shared].\n\n[^c]: Last note\n\n[^shared]: Definition from c',
};
type Name = keyof typeof content;
function chunk(name: Name, options: { text?: string; key?: string; typography?: AIMarkdownTypographyComponent } = {}) {
  return h('div', { key: name, 'data-chunk': name }, [
    h(AIMarkdown, {
      documentId: 'doc',
      content: options.text ?? content[name],
      key: options.key ?? name,
      Typography: options.typography,
    }),
  ]);
}
function documents(children: () => VNodeChild) {
  return { render: () => h(AIMarkdownDocuments, null, { default: children }) };
}
// Vue commits, then the registry's deferred release and publication notifications settle.
async function settle() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await nextTick();
}
async function mount(children: () => VNodeChild) {
  app = createApp(documents(children));
  app.mount(host);
  await settle();
}

function expectDocument(...order: Name[]) {
  const footers = host.querySelectorAll('[data-footnotes]');
  expect(footers).toHaveLength(1);
  expect(footers[0].closest('[data-chunk]')?.getAttribute('data-chunk')).toBe(order.at(-1));
  const own = (name: Name) => (name === 'a' ? [name] : [name, 'shared']);
  const labels = [...new Set(order.flatMap(own))];
  const items = [...footers[0].querySelectorAll('li')];
  expect(items.map((item) => item.id)).toEqual(labels.map((label) => 'doc-user-content-fn-' + label));
  const shared: Name[] = order.filter((name) => name !== 'a');
  for (const name of order) {
    const refs = [...host.querySelectorAll(`[data-chunk="${name}"] [data-footnote-ref]`)];
    expect(refs.map((ref) => ref.textContent)).toEqual(own(name).map((label) => String(labels.indexOf(label) + 1)));
    own(name).forEach((label, index) => {
      const item = items[labels.indexOf(label)];
      expect(refs[index].getAttribute('href')).toBe('#' + item.id);
      const occurrence = label === 'shared' ? shared.indexOf(name) : 0;
      const backrefs = item.querySelectorAll('[data-footnote-backref]');
      expect(backrefs).toHaveLength(label === 'shared' ? shared.length : 1);
      expect(refs[index].id).toBe('doc-user-content-fnref-' + label + (occurrence ? '-' + (occurrence + 1) : ''));
      expect(backrefs[occurrence].getAttribute('href')).toBe('#' + refs[index].id);
    });
  }
  if (shared.length) {
    const definition = items[labels.indexOf('shared')].textContent;
    expect(definition).toContain('Definition from ' + shared[0]);
    if (shared[1]) expect(definition).not.toContain('Definition from ' + shared[1]);
  }
}

test('v-if remount restores a middle chunk to its page position', async () => {
  const middle = ref(true);
  await mount(() => [chunk('a'), middle.value && chunk('b'), chunk('c')]);
  expectDocument('a', 'b', 'c');
  middle.value = false;
  await settle();
  expectDocument('a', 'c');
  middle.value = true;
  await settle();
  expectDocument('a', 'b', 'c');
});

test('a regenerated middle chunk can start empty and publish its new definitions', async () => {
  const key = ref('original');
  const text = ref(content.b);
  await mount(() => [chunk('a'), chunk('b', { key: key.value, text: text.value }), chunk('c')]);
  key.value = 'regenerated';
  text.value = '';
  await settle();
  expectDocument('a', 'c');
  text.value = content.b;
  await settle();
  expectDocument('a', 'b', 'c');
});

test.each([true, false])('reverse mount order with connected=%s', async (connected) => {
  if (!connected) host.remove();
  const count = ref(1);
  await mount(() => [count.value > 2 && chunk('a'), count.value > 1 && chunk('b'), chunk('c')]);
  count.value++;
  await settle();
  count.value++;
  await settle();
  if (connected) expectDocument('a', 'b', 'c');
  else expectDocument('c', 'b', 'a');
});

test('caching a middle chunk yields numbering while a sibling remounts', async () => {
  const active = ref(true);
  const first = ref(true);
  const Middle = { render: () => chunk('b') };
  await mount(() => [
    first.value && chunk('a'),
    h(KeepAlive, null, () => (active.value ? h(Middle) : null)),
    chunk('c'),
  ]);
  expectDocument('a', 'b', 'c');
  active.value = false;
  await settle();
  expectDocument('a', 'c');
  first.value = false;
  await settle();
  expectDocument('c');
  first.value = true;
  await settle();
  expectDocument('a', 'c');
  active.value = true;
  await settle();
  expectDocument('a', 'b', 'c');
});

test('a cached cross-chunk link keeps its mapped component state', async () => {
  const active = ref(true);
  const Link = defineComponent({
    setup() {
      const clicks = ref(0);
      return () => h('a', { onClick: () => clicks.value++ }, String(clicks.value));
    },
  });
  const Cached = {
    render: () => h(AIMarkdown, { documentId: 'doc', content: '[link][ref]', customComponents: { a: Link } }),
  };
  await mount(() => [
    h(KeepAlive, null, () => (active.value ? h(Cached) : null)),
    h(AIMarkdown, { documentId: 'doc', content: '[ref]: /shared' }),
  ]);
  const link = host.querySelector<HTMLAnchorElement>('a[href="/shared"]')!;
  link.click();
  await settle();
  expect(link.textContent).toBe('1');
  active.value = false;
  await settle();
  expect(host.contains(link)).toBe(false);
  active.value = true;
  await settle();
  expect(host.querySelector('a[href="/shared"]')).toBe(link);
  expect(link.textContent).toBe('1');
});

test('a wholly cached document rejoins the same registry as a new chunk', async () => {
  const active = ref(true);
  const first = ref(false);
  const Old = { render: () => [chunk('b'), chunk('c')] };
  await mount(() => [first.value && chunk('a'), h(KeepAlive, null, () => (active.value ? h(Old) : null))]);
  expectDocument('b', 'c');
  active.value = false;
  await settle();
  first.value = active.value = true;
  await settle();
  expectDocument('a', 'b', 'c');
});

test('editing the last cached chunk and evicting it leaves no registry in the scope', async () => {
  const page = ref(0);
  const text = ref(content.a);
  const Cached = { render: () => chunk('a', { text: text.value }) };
  const Other = { render: () => h('div') };
  let scope!: NonNullable<ReturnType<typeof useDocumentScope>>;
  const Probe = defineComponent({
    setup() {
      scope = useDocumentScope()!;
      vi.spyOn(scope, 'acquire');
      return () => null;
    },
  });
  await mount(() => [
    h(Probe),
    h(KeepAlive, { max: 2 }, () => (page.value ? h(Other, { key: page.value }) : h(Cached))),
  ]);
  const initial = scope.acquire('doc');
  vi.mocked(scope.acquire).mockClear();
  page.value++;
  await settle();
  expect(initial.chunkOrder).toHaveLength(0);
  text.value += '\n\nCached[^new].\n\n[^new]: Changed';
  await settle();
  page.value++;
  await settle();
  expect(scope.acquire).not.toHaveBeenCalled();
  expect(scope.acquire('doc')).not.toBe(initial);
});

test('a new chunk inside an already cached view joins only on activation', async () => {
  const active = ref(true);
  const late = ref(false);
  const View = { render: () => [late.value && chunk('b'), chunk('c')] };
  await mount(() => [chunk('a'), h(KeepAlive, null, () => (active.value ? h(View) : null))]);
  active.value = false;
  await settle();
  late.value = true;
  await settle();
  expectDocument('a');
  active.value = true;
  await settle();
  expectDocument('a', 'b', 'c');
});

const FragmentTypography = defineComponent({
  inheritAttrs: false,
  setup:
    (_, { slots }) =>
    () =>
      h(Fragment, [h('header'), h('article', slots.default?.())]),
});
test.each([
  { name: 'fragment', typography: FragmentTypography },
  { name: 'async', typography: defineAsyncComponent(async () => FragmentTypography) },
])('$name typography anchors a late sibling', async ({ typography }) => {
  const first = ref(false);
  await mount(() => [first.value && chunk('b', { typography }), chunk('c', { typography })]);
  first.value = true;
  await settle();
  expectDocument('b', 'c');
});

test('replacing the typography keeps its live anchor when a preceding chunk mounts', async () => {
  const replaced = ref(false);
  const middle = ref(false);
  await mount(() => [middle.value && chunk('b'), chunk('c', replaced.value ? { typography: FragmentTypography } : {})]);
  replaced.value = true;
  await settle();
  middle.value = true;
  await settle();
  expectDocument('b', 'c');
});

test.each([false, true])('the middle Suspense boundary resolves last (hydrate=%s)', async (hydrate) => {
  let resolve!: () => void;
  const pending = new Promise<void>((done) => {
    resolve = done;
  });
  const tree = (wait: Promise<void>) => {
    const Late = defineComponent({
      async setup() {
        await wait;
        return () => chunk('b');
      },
    });
    return documents(() => [
      chunk('a'),
      h(Suspense, null, { default: () => h(Late), fallback: () => 'Waiting' }),
      chunk('c'),
    ]);
  };
  let serverNode: Element | null = null;
  const error = vi.spyOn(console, 'error');
  const warn = vi.spyOn(console, 'warn');
  if (hydrate) {
    host.innerHTML = await renderToString(createSSRApp(tree(Promise.resolve())));
    serverNode = host.querySelector('[data-chunk="b"]');
    expect(serverNode).toBeTruthy();
    app = createSSRApp(tree(pending));
  } else app = createApp(tree(pending));
  app.mount(host);
  await settle();
  if (!hydrate) expectDocument('a', 'c');
  resolve();
  await settle();
  expectDocument('a', 'b', 'c');
  if (hydrate) expect(host.querySelector('[data-chunk="b"]')).toBe(serverNode);
  expect(error).not.toHaveBeenCalled();
  expect(warn).not.toHaveBeenCalled();
});

for (const wrapper of [true, false]) {
  test.each(['', null])(
    'documentId %j generates independent scopes and anchor ids (wrapper=' + wrapper + ')',
    async (documentId) => {
      const scopes = new Set<object>();
      const Probe = {
        setup() {
          const info = useAIMarkdownDocument();
          scopes.add(info.scope.value);
          return () => h('output', { 'data-document': info.documentId.value });
        },
      };
      const chunks = () =>
        ['first', 'second'].map((label) =>
          h(AIMarkdown, {
            documentId: documentId as string,
            content: `**${label}**[^x].\n\n[^x]: ${label}`,
            customComponents: { strong: Probe },
          })
        );
      app = createApp({ render: () => (wrapper ? h(AIMarkdownDocuments, null, chunks) : h('div', chunks())) });
      app.mount(host);
      await settle();
      expect(scopes.size).toBe(2);
      const ids = [...host.querySelectorAll('output')].map((node) => node.dataset.document);
      expect(new Set(ids).size).toBe(2);
      expect(ids.every(Boolean)).toBe(true);
      expect([...host.querySelectorAll('[data-footnote-ref]')].map((node) => node.getAttribute('href'))).toEqual(
        ids.map((id) => '#' + id + '-user-content-fn-x')
      );
      expect(host.querySelectorAll('[data-footnotes]')).toHaveLength(2);
    }
  );
}

test('keeps percent-escaped footnotes separate when the second definition changes', async () => {
  const second = ref('Beta');
  await mount(() => [
    chunk('a', { text: 'A[^a%b] B[^a%25b]' }),
    chunk('b', { text: '[^a%b]: Alpha\n\n[^a%25b]: ' + second.value }),
  ]);
  const check = (body: string) => {
    const items = [...host.querySelectorAll('section[data-footnotes] li')];
    const refs = [...host.querySelectorAll('a[data-footnote-ref]')];
    expect(items.map((item) => item.textContent?.trim().split(' ')[0])).toEqual(['Alpha', body]);
    expect(items[0].id).not.toBe(items[1].id);
    expect(refs.map((node) => node.getAttribute('href'))).toEqual(items.map((item) => '#' + item.id));
  };
  check('Beta');
  second.value = 'Updated';
  await settle();
  check('Updated');
});

test.each([
  { chunks: ['A[^a] [^b]', '[^a]: A and **[^b]** [^b]\n[^b]: B'], ids: ['a', 'b', 'b-2', 'b-3'] },
  { chunks: ['[^a]', '[^a]: A [^b] [^b]', '[^b]: B'], ids: ['a', 'b', 'b-2'] },
  { chunks: ['[^a]', '[^a]: A [^b] [^b]', '[^b] [^b]', '[^b]: B'], ids: ['a', 'b', 'b-2', 'b-3', 'b-4'] },
  { chunks: ['[^a]', '[^a]: A [^a]'], ids: ['a', 'a-2'] },
  { chunks: ['[^b] [^b-2]', '[^b]: B [^b]\n[^b-2]: Separate'], ids: ['b', 'b%2d2', 'b-2'] },
  { chunks: ['[^a]', '[^a]: A [^b]', '[^a]: duplicate [^b] [^b]\n[^b]: B'], ids: ['a', 'b'] },
  { chunks: ['[^a]: orphan with [^b] [^b]', '[^b]: B'], ids: ['b', 'b-2'] },
  { chunks: ['[^b] [^a]', '[^a]: A [^b]', '[^b]: B [^a]'], ids: ['b', 'a', 'a-2', 'b-2'] },
])('nested footnote marks and backrefs agree in rendered order: $ids', async ({ chunks, ids }) => {
  await mount(() => chunks.map((text, index) => h(AIMarkdown, { key: index, documentId: 'doc', content: text })));
  const marks = [...host.querySelectorAll('a[data-footnote-ref]')];
  const targets = ids.map((id) => 'doc-user-content-fnref-' + id);
  expect(marks.map((mark) => mark.id)).toEqual(targets);
  const backrefs = [...host.querySelectorAll('a[data-footnote-backref]')];
  expect(backrefs.map((a) => a.getAttribute('href')).sort()).toEqual(targets.map((id) => '#' + id).sort());
  for (const mark of marks) {
    const target = document.getElementById(mark.getAttribute('href')!.slice(1));
    expect(target?.querySelector('[data-footnote-backref][href="#' + mark.id + '"]')).toBeTruthy();
  }
});
