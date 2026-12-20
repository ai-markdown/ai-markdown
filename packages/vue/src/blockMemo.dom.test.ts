// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  createApp,
  createSSRApp,
  defineAsyncComponent,
  defineComponent,
  h,
  hydrateOnInteraction,
  nextTick,
  reactive,
  ref,
  Suspense,
  useId,
  shallowReactive,
  shallowRef,
  type App,
  type VNodeChild,
} from 'vue';
import { renderToString } from '@vue/server-renderer';
import {
  AIMarkdown,
  AIMarkdownDocuments,
  type MarkdownElementContext,
  type AIMarkdownCustomComponents,
  type AIMarkdownTypographyProps,
} from './index';
import * as chunkModule from './useMarkdownChunk';
import { useDocumentScope } from './documents';

let host: HTMLElement;
let app: App;
beforeEach(() => {
  host = document.createElement('main');
  document.body.appendChild(host);
});
afterEach(() => {
  app?.unmount();
  host.remove();
  vi.restoreAllMocks();
});

function mount(render: () => VNodeChild) {
  app = createApp({ render });
  app.mount(host);
}

test('switching math removes and restores a definition hidden inside a math block', async () => {
  const math = ref(true);
  mount(() =>
    h(AIMarkdownDocuments, null, () => [
      h(AIMarkdown, { documentId: 'doc', content: '[go][a]\n\n$$\nx', math: false }),
      h(AIMarkdown, { documentId: 'doc', content: '$$\n\n[a]: /hidden\n\n$$', math: math.value }),
    ])
  );
  for (const enabled of [true, false, true]) {
    math.value = enabled;
    await settle();
    expect(host.querySelector('a[href="/hidden"]')?.textContent).toBe(enabled ? undefined : 'go');
    expect(host.textContent?.match(/\$\$/g)).toHaveLength(enabled ? 1 : 3);
  }
});

test('localized names survive hydration and aggregation and follow locale changes', async () => {
  const content = '正文[^x] 重复[^x]\n\n- [ ] ![](pic.png)\n- [x] 中文\n\n[^x]: 说明';
  const labels = {
    footnotes: '脚注区',
    footnote: (n: number) => '脚注' + n,
    footnoteBackref: (n: number, i: number) => '返回' + n + '-' + i,
    task: '任务',
  };
  const names = (selector: string) =>
    Array.from(host.querySelectorAll(selector), (el) => el.getAttribute('aria-label'));
  const localized = ref(true);
  const View = {
    render: () =>
      h(AIMarkdownDocuments, null, () =>
        [0, 1].map((key) =>
          h(AIMarkdown, {
            key,
            documentId: 'doc',
            content,
            accessibilityLabels: localized.value ? labels : undefined,
          })
        )
      ),
  };
  host.innerHTML = await renderToString(createSSRApp(View));
  expect(names('section[data-footnotes]')).toEqual(['脚注区', '脚注区']);
  expect(names('[data-footnote-ref]')).toEqual(Array(4).fill('脚注1'));
  expect(names('[data-footnote-backref]')).toEqual(['返回1-1', '返回1-2', '返回1-1', '返回1-2']);
  expect(names('input')).toEqual(['任务', '中文', '任务', '中文']);
  app = createSSRApp(View);
  const warn = vi.fn();
  app.config.warnHandler = warn;
  app.mount(host);
  await settle();
  expect(warn).not.toHaveBeenCalled();
  expect(names('section[data-footnotes]')).toEqual(['脚注区']);
  expect(names('[data-footnote-ref]')).toEqual(Array(4).fill('脚注1'));
  expect(names('[data-footnote-backref]')).toEqual(['返回1-1', '返回1-2', '返回1-3', '返回1-4']);
  localized.value = false;
  await settle();
  expect(names('section[data-footnotes]')).toEqual(['Footnotes']);
  expect(names('[data-footnote-ref]')).toEqual(Array(4).fill('Footnote 1'));
  expect(names('[data-footnote-backref]').at(-1)).toBe('Back to reference 1-4');
  expect(names('input')).toEqual(['Task', '中文', 'Task', '中文']);
});

test.each([
  'One[^x] two[^x].',
  '[One[^x] more](/url) two[^x].',
  '<a href="/url">One[^x]</a> two[^x].',
  '<a href="/url">One[^x] two[^x].',
  '<a href="/url"><b>One[^x] two[^x].',
  '[One *bold[^x]* more][ref] two[^x].',
])('local footnotes have unique, reversible anchors until coordination takes over: %s', async (body) => {
  const content = body + '\n\n[^x]: note\n\n[ref]: /url';
  const assertAnchors = (count: number) => {
    expect(host.querySelector('a a')).toBeNull();
    expect(host.querySelector('[id$="footnote-label"]')).toBeNull();
    expect(host.querySelectorAll('sup > a[data-footnote-ref][aria-label]')).toHaveLength(4);
    if (body !== 'One[^x] two[^x].') {
      const linked = Array.from(host.querySelectorAll('p a[href="/url"]'), (node) => node.textContent).join('');
      expect(linked).toContain('One');
      if (body.includes('more')) expect(linked).toContain('more');
    }
    const ids = Array.from(host.querySelectorAll('[id]'), (node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(host.querySelectorAll('section[data-footnotes] li')).toHaveLength(count);
    expect(host.querySelectorAll('[data-footnote-ref]')).toHaveLength(4);
    expect(host.querySelectorAll('[data-footnote-backref]')).toHaveLength(4);
    for (const link of host.querySelectorAll('a[href^="#"]')) {
      const target = link.getAttribute('href')!.slice(1);
      expect(ids).toContain(target);
      if (count === 2) {
        const chunk = link.closest('.aimd-typography-root')!;
        expect(Array.from(chunk.querySelectorAll('[id]'), (node) => node.id)).toContain(target);
      }
    }
  };
  const View = {
    render: () => h(AIMarkdownDocuments, null, () => [0, 1].map(() => h(AIMarkdown, { documentId: 'doc', content }))),
  };
  host.innerHTML = await renderToString(createSSRApp(View));
  assertAnchors(2);
  const first = host.querySelector('p');
  app = createSSRApp(View);
  const warn = vi.fn();
  app.config.warnHandler = warn;
  app.mount(host);
  await settle();
  expect(warn).not.toHaveBeenCalled();
  expect(host.querySelector('p')).toBe(first);
  assertAnchors(1);
  expect(host.querySelector('section li')?.id).toBe('doc-user-content-fn-x');
});

test('only visible marks and winning definitions contribute across chunks', async () => {
  const body = '| A |\n|---|\n| ok | [^a] |\n\nB[^b] [link][x]';
  const defs = '[^b]: first\n\n[^b]: second[^a]\n\n[^a]: alpha\n\nTerm\n: [x]: /beta';
  const enabled = ref(true);
  mount(() =>
    h(AIMarkdownDocuments, { preserveOrphanReferences: false }, () => [
      h(AIMarkdown, { documentId: 'doc', documentIndex: 0, content: body }),
      h(AIMarkdown, {
        documentId: 'doc',
        documentIndex: 1,
        content: defs,
        enginePlugins: enabled.value ? undefined : [],
      }),
    ])
  );
  for (const value of [true, false, true]) {
    enabled.value = value;
    await settle();
    expect(Array.from(host.querySelectorAll('[data-footnote-ref]'), (a) => a.textContent)).toEqual(['1']);
    expect(host.querySelectorAll('section[data-footnotes] li')).toHaveLength(1);
    expect(host.querySelector('section li')?.textContent).toContain('first');
    expect(host.querySelector('a[href="/beta"]')?.textContent).toBe(value ? 'link' : undefined);
    const back = host.querySelectorAll('[data-footnote-backref]');
    expect(back).toHaveLength(1);
    expect(back[0].getAttribute('href')).toBe('#' + host.querySelector('[data-footnote-ref]')?.id);
  }
});

test('an append skips a mapped block while its own dependencies and context stay live', async () => {
  const label = ref('first');
  const metadata = ref({ name: 'one' });
  const streaming = ref(true);
  const content = ref('# heading\n\nFinished.\n\ntail');
  const render = vi.fn();
  const setup = vi.fn();
  const Heading = defineComponent({
    props: ['streaming', 'metadata'],
    setup(props, { slots }) {
      setup();
      return () => {
        render();
        return h('h1', [label.value, String(props.streaming), props.metadata.name, slots.default?.()]);
      };
    },
  });
  const map = shallowReactive<AIMarkdownCustomComponents>({ h1: Heading });
  const blockMemo = ref(true);
  mount(() =>
    h(AIMarkdown, {
      content: content.value,
      customComponents: map,
      streaming: streaming.value,
      metadata: metadata.value,
      blockMemo: blockMemo.value,
    })
  );
  const count = render.mock.calls.length;
  content.value += ' token';
  await nextTick();
  expect(render).toHaveBeenCalledTimes(count);
  label.value = 'second';
  await nextTick();
  expect(host.querySelector('h1')?.textContent).toBe('secondtrueoneheading');
  metadata.value = { name: 'two' };
  await nextTick();
  expect(host.querySelector('h1')?.textContent).toBe('secondtruetwoheading');
  metadata.value.name = 'three';
  await nextTick();
  expect(host.querySelector('h1')?.textContent).toBe('secondtruethreeheading');
  streaming.value = false;
  await nextTick();
  expect(host.querySelector('h1')?.textContent).toBe('secondfalsethreeheading');
  for (const enabled of [false, true]) {
    blockMemo.value = enabled;
    await nextTick();
  }
  expect(setup).toHaveBeenCalledTimes(3);
  map.h1 = () => h('h2', 'changed');
  await nextTick();
  expect(host.querySelector('h2')?.textContent).toBe('changed');
  map.h1 = undefined;
  await nextTick();
  expect(host.querySelector('h1')?.textContent).toBe('heading');
});

test('a component keeps its instance across plain and reactive maps and reacts to replacements', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const Paragraph = defineAsyncComponent(async () => defineComponent({ render: () => h('input') }));
  const plain: AIMarkdownCustomComponents = { p: Paragraph };
  const overrides = reactive<AIMarkdownCustomComponents>({ ...plain });
  const active = shallowRef<AIMarkdownCustomComponents>(overrides);
  mount(() => h(AIMarkdown, { content: 'text', customComponents: active.value }));
  await settle();
  const input = host.querySelector('input')!;
  input.value = 'editing';
  for (const map of [plain, overrides]) {
    active.value = map;
    await settle();
    expect(host.querySelector('input')).toBe(input);
    expect(input.value).toBe('editing');
  }
  overrides.p = defineComponent({ render: () => h('output', 'replaced') });
  await nextTick();
  expect(host.querySelector('output')?.textContent).toBe('replaced');
  expect(warn).not.toHaveBeenCalled();
});

test('a mounted cold override receives context on its first resolved render', async () => {
  const firstRender = vi.fn();
  const Async = defineAsyncComponent(async () =>
    defineComponent({
      props: ['node', 'metadata', 'streaming'],
      setup(props) {
        return () => {
          firstRender(props.node?.tagName, props.metadata.label, props.streaming);
          return h('output', props.metadata.label);
        };
      },
    })
  );
  const metadata = ref({ label: 'ready' });
  mount(() =>
    h(AIMarkdown, { content: 'text', streaming: true, metadata: metadata.value, customComponents: { p: Async } })
  );
  await vi.waitFor(() => expect(host.querySelector('output')).toBeTruthy());
  expect(firstRender.mock.calls[0]).toEqual(['p', 'ready', true]);
  expect(host.querySelector('output')!.textContent).toBe('ready');
  metadata.value = { label: 'updated' };
  await nextTick();
  expect(host.querySelector('output')!.textContent).toBe('updated');
});

function coldParagraph(capture: (...values: unknown[]) => void, hydrate?: ReturnType<typeof hydrateOnInteraction>) {
  const p = defineAsyncComponent({
    ...(hydrate && { hydrate }),
    loader: async () =>
      defineComponent({
        props: ['node', 'metadata', 'streaming'],
        setup(props) {
          const values = [props.node?.tagName, props.metadata.label, props.streaming];
          capture(...values);
          const id = useId();
          return () => h('output', { id }, values.join('/'));
        },
      }),
  });
  return {
    render: () =>
      h(AIMarkdown, { content: 'text', metadata: { label: 'ready' }, streaming: true, customComponents: { p } }),
  };
}

test('a cold override under Suspense has its context during setup', async () => {
  const capture = vi.fn();
  const Page = coldParagraph(capture);
  mount(() => h(Suspense, null, { default: () => h(Page) }));
  await settle();
  expect(capture.mock.calls).toEqual([['p', 'ready', true]]);
  expect(host.querySelector('output')?.textContent).toBe('p/ready/true');
});

test('a fresh async wrapper hydrates the server element with the same setup props and id', async () => {
  host.innerHTML = await renderToString(createSSRApp(coldParagraph(vi.fn())));
  const server = host.querySelector('output')!;
  expect(server.textContent).toBe('p/ready/true');
  const id = server.id;
  const capture = vi.fn();
  const warn = vi.spyOn(console, 'warn');
  const error = vi.spyOn(console, 'error');
  app = createSSRApp(coldParagraph(capture));
  app.mount(host);
  await settle();
  expect(capture.mock.calls).toEqual([['p', 'ready', true]]);
  expect(host.querySelector('output')).toBe(server);
  expect(server.id).toBe(id);
  expect(server.textContent).toBe('p/ready/true');
  expect([...warn.mock.calls, ...error.mock.calls].flat().join(' ')).not.toMatch(/hydration|mismatch/i);
});

test('a lazy async override hydrates the server element with context only after interaction', async () => {
  host.innerHTML = await renderToString(createSSRApp(coldParagraph(vi.fn())));
  const server = host.querySelector('output')!;
  const capture = vi.fn();
  app = createSSRApp(coldParagraph(capture, hydrateOnInteraction('click')));
  app.mount(host);
  await settle();
  expect(capture).not.toHaveBeenCalled();
  expect(host.querySelector('output')).toBe(server);
  server.click();
  await settle();
  expect(capture).toHaveBeenCalledExactlyOnceWith('p', 'ready', true);
  expect(host.querySelector('output')).toBe(server);
});

function asyncShell(capture: (...values: unknown[]) => void, hydrate?: ReturnType<typeof hydrateOnInteraction>) {
  return defineAsyncComponent({
    ...(hydrate && { hydrate }),
    loader: async () =>
      defineComponent(
        (props: AIMarkdownTypographyProps, { slots }) => {
          const id = useId();
          capture(props.fontSize, props.variant, props.colorScheme, id);
          return () =>
            h(
              'article',
              { id, 'data-theme': [props.fontSize, props.variant, props.colorScheme].join('/') },
              slots.default?.()
            );
        },
        { props: ['fontSize', 'variant', 'colorScheme'] }
      ),
  });
}

const shellContent = { content: 'Hello', fontSize: 18, variant: 'article', colorScheme: 'dark', class: 'answer' };

test.each([false, true])(
  'async typography keeps declared theme props and ids across cold and warm SSR and hydration (lazy=%s)',
  async (lazy) => {
    const setup = vi.fn();
    const Shell = asyncShell(setup);
    const server = () => renderToString(h(AIMarkdown, { ...shellContent, Typography: Shell }));
    const cold = await server();
    expect(await server()).toBe(cold);
    host.innerHTML = cold;
    const element = host.querySelector('article')!;
    expect(element.dataset.theme).toBe('18px/article/dark');
    expect(element.classList.contains('answer')).toBe(true);
    expect(element.querySelector('p')?.textContent).toBe('Hello');
    expect(element.style.getPropertyValue('--aimd-font-size-root')).toBe('18px');
    const expected = ['18px', 'article', 'dark', element.id];
    expect(setup.mock.calls).toEqual([expected, expected]);

    const clientSetup = vi.fn();
    const Typography = asyncShell(clientSetup, lazy ? hydrateOnInteraction('click') : undefined);
    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    app = createSSRApp({ render: () => h(AIMarkdown, { ...shellContent, Typography }) });
    app.mount(host);
    await settle();
    if (lazy) {
      expect(clientSetup).not.toHaveBeenCalled();
      element.click();
      await settle();
    }
    expect(clientSetup.mock.calls).toEqual([expected]);
    expect(host.querySelector('article')).toBe(element);
    expect([...warn.mock.calls, ...error.mock.calls].flat().join(' ')).not.toMatch(/hydration|mismatch/i);
  }
);

test('async typography receives the latest declared props on initial mount and subsequent updates', async () => {
  const pending = Promise.withResolvers<void>();
  const first = vi.fn();
  const Typography = defineAsyncComponent({
    delay: 0,
    loadingComponent: { render: () => h('progress') },
    loader: async () => {
      await pending.promise;
      return defineComponent({
        props: ['color-scheme'],
        setup(props: Record<string, unknown>, { slots }) {
          first(props.colorScheme);
          return () => h('article', { 'data-scheme': props.colorScheme }, slots.default?.());
        },
      });
    },
  });
  const scheme = ref('dark');
  mount(() => h(AIMarkdown, { ...shellContent, Typography, colorScheme: scheme.value, style: { padding: '5px' } }));
  expect(host.querySelector('progress')).toBeTruthy();
  scheme.value = 'sepia';
  await nextTick();
  pending.resolve();
  await settle();
  const article = host.querySelector('article')!;
  expect(first).toHaveBeenCalledExactlyOnceWith('sepia');
  expect(article.getAttributeNames().sort()).toEqual(['class', 'data-scheme', 'style']);
  expect(article.style.padding).toBe('5px');
  expect(article.style.getPropertyValue('--aimd-font-size-root')).toBe('18px');
  scheme.value = 'blue';
  await nextTick();
  expect(host.querySelector('article')).toBe(article);
  expect(article.dataset.scheme).toBe('blue');
  expect(first).toHaveBeenCalledTimes(1);
});

test('only fresh equal component maps count toward the reference warning', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const link = () => h('a', 'mapped');
  const map = shallowRef({ a: link });
  const content = ref('[x](/x)\n\ntail');
  mount(() => h(AIMarkdown, { content: content.value, customComponents: map.value }));
  for (let i = 0; i < 5; i++) {
    content.value += ' x';
    await nextTick();
  }
  expect(warn).not.toHaveBeenCalled();
  for (let i = 0; i < 3; i++) {
    map.value = { a: link };
    await nextTick();
  }
  expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`customComponents`'));
});

const mapped = {
  a: defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('a', { class: 'mapped' }, slots.default?.()),
  }),
};

test.each(['slot', 'url'])('reactive %s bypass survives appends and can be removed', async (kind) => {
  const content = ref('[x](/source)\n\nunchanged\n\ntail');
  const target = ref('/first');
  const bypass = ref(false);
  const slot = ({ children }: MarkdownElementContext) => [h('a', { href: target.value }, children)];
  const transform = () => target.value;
  mount(() =>
    h(
      AIMarkdown,
      {
        content: content.value,
        customComponents: mapped,
        ...(bypass.value && kind === 'url' ? { urlTransform: transform } : {}),
      },
      bypass.value && kind === 'slot' ? { a: slot } : {}
    )
  );
  const paragraph = host.querySelector('p');
  const href = () => host.querySelector('a')?.getAttribute('href');
  expect(href()).toBe('/source');
  bypass.value = true;
  await nextTick();
  expect(href()).toBe('/first');
  expect(host.querySelector('a')?.classList.contains('mapped')).toBe(kind === 'url');
  target.value = '/second';
  await nextTick();
  expect(href()).toBe('/second');
  content.value += ' next';
  await nextTick();
  target.value = '/third';
  await nextTick();
  expect(href()).toBe('/third');
  bypass.value = false;
  await nextTick();
  expect(href()).toBe('/source');
  expect(host.querySelector('a')?.className).toBe('mapped');
  expect(host.querySelector('p')).toBe(paragraph);
});

async function settle() {
  await nextTick();
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

test.each(['block cache', 'URL transform bypass'])(
  'an unclosed disclosure leaves only the aggregate footnote target with %s',
  async (path) => {
    const content = ref('Note[^x].\n\n[^x]: shared note');
    mount(() =>
      h(AIMarkdownDocuments, null, () =>
        h(AIMarkdown, {
          content: content.value,
          documentId: 'doc',
          streaming: true,
          ...(path === 'URL transform bypass' && { urlTransform: (url: string) => url }),
        })
      )
    );
    await settle();
    content.value += '\n\n<details><summary>More</summary><section data-footnotes>Authored</section>';
    await settle();
    const target = host.querySelector('[data-footnote-ref]')?.getAttribute('href');
    expect(target).toBe('#doc-user-content-fn-x');
    expect(host.querySelectorAll(target!)).toHaveLength(1);
    expect(host.querySelector(target!)?.closest('details')).toBeNull();
    expect(host.querySelector('details section[data-footnotes]')?.textContent).toBe('Authored');
  }
);

test('mapped references refresh on publication, edits, removal and mode switches', async () => {
  const destination = ref('');
  const enabled = ref(true);
  const first = 'First[^a] and [remote][r].\n\n[^a]: first note';
  const second = 'Second[^b].\n\n[^b]: second note';
  let scope: NonNullable<ReturnType<typeof useDocumentScope>>;
  const Chunks = defineComponent({
    setup() {
      scope = useDocumentScope()!;
      return () =>
        [first, second + destination.value].map((content, index) =>
          h('article', { key: index }, [
            h(AIMarkdown, {
              content,
              documentId: 'doc',
              documentIndex: index,
              customComponents: mapped,
              blockMemo: enabled.value,
            }),
          ])
        );
    },
  });
  mount(() => h(AIMarkdownDocuments, null, () => h(Chunks)));
  await settle();
  const registry = scope!.acquire('doc');
  const [a, b] = host.querySelectorAll('article');
  const href = () =>
    a.querySelector('a.mapped:not([data-footnote-ref]):not([data-footnote-backref])')?.getAttribute('href');
  const number = () => b.querySelector('a.mapped[data-footnote-ref]')?.textContent;
  const coordinated = () => {
    expect(scope.acquire('doc').chunkOrder).toHaveLength(2);
    expect(number()).toBe('2');
    expect(a.querySelector('[data-footnotes]')).toBeNull();
    expect(b.querySelectorAll('[data-footnotes] li')).toHaveLength(2);
  };
  coordinated();
  for (const url of ['/one', '/two', undefined, '/three']) {
    destination.value = url ? '\n\n[r]: ' + url : '';
    await settle();
    expect(href()).toBe(url);
  }
  enabled.value = false;
  await settle();
  expect(registry.chunkOrder).toHaveLength(0);
  expect(href()).toBeUndefined();
  expect(number()).toBe('1');
  for (const article of [a, b]) expect(article.querySelectorAll('[data-footnotes] li')).toHaveLength(1);
  enabled.value = true;
  await settle();
  expect(href()).toBe('/three');
  coordinated();
});

test.each([true, false])(
  'hydrates a definition tail with blockMemo=%s and then resolves mounted chunks',
  async (blockMemo) => {
    const Root = {
      render: () =>
        h(AIMarkdownDocuments, null, () => [
          h(AIMarkdown, { documentId: 'doc', content: 'See [remote][r].', blockMemo }),
          h(AIMarkdown, {
            documentId: 'doc',
            content: '[r]: /remote\n\nNote[^x].\n\n[^x]: body',
            streaming: true,
            blockMemo,
          }),
        ]),
    };
    host.innerHTML = await renderToString(createSSRApp(Root));
    const marker = () => host.querySelector('[data-aimd-tail-kind="footnote-def"]');
    expect(!!marker()).toBe(blockMemo);
    expect(host.querySelector('a[href="/remote"]')).toBeNull();
    const warn = vi.spyOn(console, 'warn');
    const error = vi.spyOn(console, 'error');
    app = createSSRApp(Root);
    app.mount(host);
    await settle();
    expect(!!marker()).toBe(blockMemo);
    expect(!!host.querySelector('a[href="/remote"]')).toBe(blockMemo);
    expect([...warn.mock.calls, ...error.mock.calls].flat().join(' ')).not.toMatch(/hydration|mismatch/i);
  }
);

test.each([true, false])(
  'streaming appends match full parsing with preserveOrphanReferences=%s',
  async (preserveOrphanReferences) => {
    const chunks = vi.spyOn(chunkModule, 'useMarkdownChunk');
    const content = ref('Hello');
    const streaming = ref(true);
    mount(() =>
      [true, false].map((blockMemo) =>
        h('article', { key: String(blockMemo) }, [
          h(AIMarkdown, {
            documentId: 'test',
            content: content.value,
            streaming: streaming.value,
            blockMemo,
            preserveOrphanReferences,
          }),
        ])
      )
    );
    const [memo, full] = host.querySelectorAll('article');
    expect(chunks.mock.calls.map(([input]) => input().incrementalParse)).toEqual([true, false]);
    for (const append of [
      'World',
      '<div>A</div><div>B</div>',
      'See[^x].',
      '[^x]: hello\n\nNext paragraph.',
      '[^y]: defined first\n\nSee[^y].',
      '[^o]: orphan body\n\nStill being written',
      '## Sources\n\n[^s]: source\n[^t]: tag\n\nAnother paragraph',
      'Intro with ==mark==.\n\nTerm\n:   Definition.',
    ]) {
      content.value += '\n\n' + append;
      await nextTick();
      expect(memo.innerHTML).toBe(full.innerHTML);
    }
    streaming.value = false;
    await nextTick();
    expect(memo.innerHTML).toBe(full.innerHTML);
    expect(memo.textContent.includes('orphan body')).toBe(preserveOrphanReferences);
  }
);

test.each([true, false])('keys the same component by the original inline tag (blockMemo=%s)', async (blockMemo) => {
  let mounts = 0;
  const Local = defineComponent({
    setup(_, { slots }) {
      const instance = ++mounts;
      return () => h('output', { 'data-instance': instance }, slots.default?.());
    },
  });
  const content = ref('[same](/text)');
  const customComponents = { a: Local, em: Local };
  mount(() => h(AIMarkdown, { content: content.value, customComponents, blockMemo }));
  const first = host.querySelector('output');
  expect(first?.textContent).toBe('same');
  content.value += ' tail';
  await nextTick();
  expect(host.querySelector('output')).toBe(first);
  content.value = '*same* tail';
  await nextTick();
  expect(host.querySelector('output')).not.toBe(first);
  expect(host.querySelector('output')?.dataset.instance).toBe('2');
  expect(mounts).toBe(2);
});

test.each([true, false])('uses React’s top-level key policy across edits (blockMemo=%s)', async (blockMemo) => {
  const content = ref('## Example\n\n    sample');
  mount(() => h(AIMarkdown, { content: content.value, blockMemo }));
  const first = host.querySelector('pre');
  expect(first).toBeTruthy();
  content.value += '\n\nmore';
  await nextTick();
  expect(host.querySelector('pre')).toBe(first);
  content.value = content.value.replace('Example', 'Changed');
  await nextTick();
  expect(host.querySelector('pre')).toBe(first);
  content.value = content.value.replace('Changed', 'Replacement');
  await nextTick();
  expect(host.querySelector('pre') === first).toBe(!blockMemo);
});
