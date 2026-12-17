import { describe, expect, test, vi } from 'vitest';
import { createSSRApp, defineAsyncComponent, defineComponent, h, markRaw, useId, type VNode } from 'vue';
import { renderToString } from '@vue/server-renderer';
import type { Root, Element } from 'hast';
import {
  buildCoreRemarkPlugins,
  buildCoreRehypePlugins,
  buildCoreRemarkRehypeOptions,
  defaultUrlTransform,
  createRegistry,
  sanitizeSchema,
} from '@ai-markdown/engine';
import { createPipelineSession, type PipelineFrameOptions } from '@ai-markdown/core';
import { createTreeRenderer, renderTree } from './render';
import type { MarkdownElementContext } from './types';

const options = {
  registry: null,
  sym: null,
  clobberPrefix: 'cache-',
  sanitizeSchema,
  urlTransform: defaultUrlTransform,
  customComponents: {},
  slots: {},
  streaming: true,
  metadata: undefined,
};
const paragraph = (value: string): Element => ({
  type: 'element',
  tagName: 'p',
  properties: {},
  children: [{ type: 'text', value }],
});
const root = (...children: Element[]): Root => ({ type: 'root', children });
const html = (children: ReturnType<typeof renderTree>) =>
  renderToString(createSSRApp({ render: () => h('div', children) }));

describe('default Vue render cache', () => {
  test.each([true, false])(
    'reserves document placeholders before slots and mappings with blockMemo %s',
    async (blockMemo) => {
      const intercept = vi.fn(() => [h('i', 'intercepted')]);
      const internal = { 'footnote-sup': intercept, 'cross-chunk-link': intercept, 'cross-chunk-image': intercept };
      const tree = root({
        type: 'element',
        tagName: 'p',
        properties: {},
        children: [
          {
            type: 'element',
            tagName: 'footnote-sup',
            properties: { label: 'n', localNumber: 1, localOccurrence: 1 },
            children: [],
          },
          {
            type: 'element',
            tagName: 'cross-chunk-link',
            properties: { label: 'x', localUrl: '/go' },
            children: [{ type: 'text', value: 'go' }],
          },
          {
            type: 'element',
            tagName: 'cross-chunk-image',
            properties: { label: 'y', localUrl: '/img', alt: 'photo' },
            children: [],
          },
        ],
      });
      const transform = vi.fn((url: string) => '/proxy' + url);
      const context = {
        ...options,
        urlTransform: transform,
        customComponents: {
          ...internal,
          sup: 'strong' as const,
          img: defineComponent({
            setup:
              (_, { attrs }) =>
              () =>
                h('img', { ...attrs, 'data-custom': 'yes' }),
          }),
        },
        slots: {
          ...internal,
          a: ({ properties, children }: MarkdownElementContext) => [
            h('a', { ...properties, 'data-custom': 'yes' }, children),
          ],
        },
      };
      const out = await html(createTreeRenderer()(tree, context, blockMemo));
      expect(intercept).not.toHaveBeenCalled();
      expect(transform.mock.calls.map(([url]) => url)).toEqual(['#cache-fn-n', '/go', '/img']);
      expect(out).toContain('<strong>');
      expect(out).toContain('href="/proxy/go"');
      expect(out).toContain('src="/proxy/img"');
      expect(out.match(/data-custom="yes"/g)).toHaveLength(3);
    }
  );

  test('repeated span styles keep their source and independent normalized props across blocks', async () => {
    const render = createTreeRenderer();
    const raw = 'margin-right:0.4em;--Unit:1';
    const span = (): Element => ({ type: 'element', tagName: 'span', properties: { style: raw }, children: [] });
    const values: Record<string, string>[] = [];
    const customComponents = {
      span: defineComponent({
        props: ['node', 'style'],
        setup(props) {
          expect(props.node.properties.style).toBe(raw);
          values.push(props.style);
          return () => h('span', { style: props.style });
        },
      }),
    };
    const context = { ...options, customComponents };
    const first = root(span());
    await html(render(first, context));
    values[0].marginRight = 'mutated';
    const next = root(span(), span());
    const output = await html(render(next, context));
    expect(values).toHaveLength(3);
    expect(values[1]).not.toBe(values[2]);
    expect(values[1]).toEqual({ marginRight: '0.4em', '--Unit': '1' });
    expect(output).toBe(await html(renderTree(next, context)));
    expect(next.children).toEqual([span(), span()]);
  });

  test('keeps raw-node removal and the following positionless keys identical to uncached rendering', async () => {
    const tree: Root = { type: 'root', children: [{ type: 'raw', value: '<b>raw</b>' }, paragraph('safe')] };
    const cached = createTreeRenderer()(tree, options);
    const uncached = renderTree(tree, options);
    expect(cached.length).toBe(uncached.length);
    expect((cached[0] as VNode).key).toBe((uncached[0] as VNode).key);
    expect(await html(cached)).toBe(await html(uncached));
  });

  test('inherited and non-enumerable component overrides retain their render behavior', async () => {
    const tree = root(paragraph('text'));
    const Strong = () => h('strong');
    const Em = () => h('em');
    for (const customComponents of [
      Object.create({ p: Strong }),
      Object.defineProperty({}, 'p', { value: Strong, writable: true }),
      {
        get p() {
          return this.override;
        },
        set p(value) {
          this.override = value;
        },
        override: Strong,
      },
    ]) {
      const render = createTreeRenderer();
      const context = { ...options, customComponents };
      expect(await html(render(tree, context))).toContain('<strong>');
      customComponents.p = Em;
      expect(await html(render(tree, context))).toContain('<em>');
    }
  });

  test.each([null, false])('ignores a disabled component override (%s)', async (disabled) => {
    const children = createTreeRenderer()(root(paragraph('text')), {
      ...options,
      customComponents: { p: disabled as never },
    });
    expect(await html(children)).toContain('<p>text</p>');
  });

  test('an async override starts caching only after its context props are known', async () => {
    const tree = root(paragraph('text'));
    const Async = defineAsyncComponent(async () =>
      defineComponent({
        props: ['metadata'],
        setup(props) {
          const id = useId();
          return () => h('p', { id }, String(props.metadata.label));
        },
      })
    );
    const render = createTreeRenderer();
    const context = { ...options, customComponents: { p: Async }, metadata: { label: 'resolved' } };
    const unresolved = render(tree, context);
    const first = await html(unresolved);
    expect(first).toContain('>resolved</p>');
    const resolved = render(tree, context);
    expect(await html(resolved)).toBe(first);
    expect(render(tree, context)[0]).toBe(resolved[0]);
  });

  test('a registry publication refreshes a cached reference without changing its HAST', async () => {
    const registry = createRegistry();
    const sym = registry.registerChunk('definition', new Set(), new Set(['X']));
    const publish = (url: string) =>
      registry.contributeChunkData(sym, {
        refs: [],
        defs: new Map(),
        linkDefs: new Map([['X', { identifier: 'X', url }]]),
        ownFootnoteLabels: new Set(),
        ownLinkLabels: new Set(['X']),
      });
    const tree = root({
      type: 'element',
      tagName: 'cross-chunk-link',
      properties: { identifier: 'X', label: 'X' },
      children: [{ type: 'text', value: 'link' }],
    });
    const render = createTreeRenderer();
    const context = { ...options, registry, sym };
    publish('https://example.com/first');
    expect(await html(render(tree, context))).toContain('href="https://example.com/first"');
    publish('https://example.com/second');
    expect(await html(render(tree, context))).toContain('href="https://example.com/second"');
    registry.releaseSymbol('definition');
    await Promise.resolve();
    expect(await html(render(tree, context))).not.toContain('href=');
  });
  test('reuses retained blocks, updates the tail, and evicts removed blocks', async () => {
    const render = createTreeRenderer();
    const first = paragraph('stable'),
      tail = paragraph('tail');
    const before = render(root(first, tail), options);
    const tree = root(first, paragraph('changed'));
    const after = render(tree, options);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    expect(await html(after)).toBe(await html(renderTree(tree, options)));
    render(root(), options);
    expect(render(root(first), options)[0]).not.toBe(before[0]);
  });

  test('reuses a retained block with a markRaw component map', () => {
    const render = createTreeRenderer();
    const first = paragraph('stable');
    const context = { ...options, customComponents: markRaw({ p: () => h('p') }) };
    const before = render(root(first, paragraph('tail')), context);
    expect(render(root(first, paragraph('append')), context)[0]).toBe(before[0]);
  });

  test('invalidates render context and never shares VNodes across instances', () => {
    const render = createTreeRenderer();
    const tree = root(paragraph('stable'));
    const first = render(tree, options)[0];
    expect(createTreeRenderer()(tree, options)[0]).not.toBe(first);
    const second = render(tree, { ...options, streaming: false })[0];
    expect(second).not.toBe(first);
    expect(render(tree, { ...options, streaming: false, clobberPrefix: 'other-' })[0]).not.toBe(second);
  });

  test('custom URL callbacks and slots are executed on every frame, even with stable identities', async () => {
    const render = createTreeRenderer();
    const tree = root({ type: 'element', tagName: 'a', properties: { href: '/original' }, children: [] });
    let destination = '/first';
    const urlTransform = vi.fn(() => destination);
    const custom = { ...options, urlTransform };
    await html(render(tree, custom));
    destination = '/second';
    expect(await html(render(tree, custom))).toContain('/second');
    expect(urlTransform).toHaveBeenCalledTimes(2);
    let label = 'first';
    const slot = vi.fn(() => [h('b', label)]);
    const slotted = { ...options, slots: { a: slot } };
    await html(render(tree, slotted));
    label = 'second';
    expect(await html(render(tree, slotted))).toContain('<b>second</b>');
    expect(slot).toHaveBeenCalledTimes(2);
  });

  test('real incremental frames reuse converted prefixes and match uncached output through rewrites', async () => {
    const session = createPipelineSession();
    const parseOptions: PipelineFrameOptions = {
      content: '',
      targetPhantoms: { missingFootnotes: new Set(), missingLinks: new Set() },
      remarkPlugins: buildCoreRemarkPlugins([]),
      rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, options.clobberPrefix),
      remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
      preserveForBodyHarvest: false,
      documentId: 'cache',
      provenance: 'test',
      incrementalParse: true,
      defListEnabled: false,
    };
    const render = createTreeRenderer();
    let previous: ReturnType<typeof render> = [];
    let reused = 0;
    const Link = () => h('b', 'mapped');
    let component = Link;
    const prefix = '[link](/url)\n\n# Title\n\n' + 'A **finished** paragraph.\n\n'.repeat(10);
    const sources = Array.from({ length: 20 }, (_, i) => prefix + 'tail '.repeat(i + 1));
    sources.push('Replacement\n\n[link](https://example.com)', '', prefix);
    for (const [i, content] of sources.entries()) {
      const tree = session.parse({ ...parseOptions, content }).hast;
      const context = { ...options, customComponents: { a: component, ...(i % 2 ? { p: undefined } : {}) } };
      const cached = render(tree, context);
      if (i > 0 && i < 20) expect(cached.at(-1)).not.toBe(previous.at(-1));
      if (i === 10) expect(cached[0]).not.toBe(previous[0]);
      if (previous[0] && cached[0] === previous[0]) reused++;
      expect(await html(cached)).toBe(await html(renderTree(tree, context)));
      if (i === 9) component = () => h('i', 'replacement');
      previous = cached;
    }
    expect(reused).toBeGreaterThanOrEqual(18);
  });

  test('index keys remain correct when a positionless node moves', () => {
    const render = createTreeRenderer();
    const first = paragraph('first'),
      second = paragraph('second');
    render(root(first, second), options);
    const [moved] = render(root(second), options) as VNode[];
    expect(moved.key).toBe('inline-i0');
  });
});

test('reconstructed siblings sharing a source offset get stable distinct keys with or without the cache', () => {
  const point = { line: 1, column: 8, offset: 7 };
  const positioned = (text: string) => ({ ...paragraph(text), position: { start: point, end: point } });
  const a = positioned('one'),
    b = positioned('two'),
    c = positioned('three');
  const render = createTreeRenderer();
  for (const children of [
    render(root(a, b, c), options),
    renderTree(root(a, b, c), options),
    render(root(c, b, a), options),
  ]) {
    expect((children as VNode[]).map((n) => n.key)).toEqual(['block-7', 'block-7~1', 'block-7~2']);
  }
  expect((render(root(b), options)[0] as VNode).key).toBe('block-7');
});
