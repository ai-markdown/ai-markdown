import { sanitizeSchema, createRegistry, defaultUrlTransform } from '@ai-markdown/engine';
import type { Element, Root } from 'hast';
import { renderBlock, renderTree } from './render';
import { describe, it, expect, vi } from 'vitest';
import { createSSRApp, h, defineComponent, isVNode, type Component, type VNode } from 'vue';
import { renderToString } from '@vue/server-renderer';
import {
  AIMarkdown,
  defineBehaviors,
  AIMarkdownDocuments,
  AIMarkdownSmoothStream,
  AIMarkdownStreamingCursor,
  useAIMarkdownDocument,
  useSmoothStream,
  useDocumentSmoothStream,
  extendSanitizeSchema,
} from './index';

const render = (content: string, extra = {}) =>
  renderToString(createSSRApp({ render: () => h(AIMarkdown, { content, documentId: 'test', ...extra }) }));
describe('Vue SSR contracts', () => {
  it('treats null content and preprocessors as empty at the SSR boundary', async () => {
    expect(await render(null as never, { contentPreprocessors: null })).toBe(await render(''));
    expect(await render('**hello**', { contentPreprocessors: null })).toBe(await render('**hello**'));
  });
  it.each([
    ['msg-7', 'msg-7'],
    ['a/b c', 'a%2Fb%20c'],
    ['550e8400-e29b-41d4-a716-446655440000', '[A-Za-z0-9]{1,6}'],
  ])('shortens and encodes %s only in the DOM prefix', async (documentId, prefix) => {
    const Probe = {
      setup() {
        const info = useAIMarkdownDocument();
        return () => h('output', info.documentId.value);
      },
    };
    const html = await render('**probe**[^x].\n\n[^x]: body', { documentId, customComponents: { strong: Probe } });
    expect(html).toContain(`<output>${documentId}</output>`);
    expect(html).toMatch(new RegExp(`id="${prefix}-user-content-fn-x"`));
    expect(html).toMatch(new RegExp(`href="#${prefix}-user-content-fn-x"`));
  });
  it.each([true, false])('math controls the entire SSR chain with blockMemo=%s', async (blockMemo) => {
    const plain = defineBehaviors({ math: false, blockMemo });
    const content = '# Title\n\n$x_i$\n\n```math\nx^2\n```\n\n$$\nx+1';
    const seen: string[] = [];
    const html = await render('\uFEFF' + content, {
      ...plain,
      streaming: true,
      contentPreprocessors: [
        (source: string) => {
          seen.push(source);
          return source;
        },
      ],
    });
    expect(seen).toEqual([content]);
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('$x_i$');
    expect(html).toContain('language-math');
    expect(html).toContain('x+1');
    expect(html).not.toContain('katex');
    expect(await render('$x_i$', { ...plain, math: true, enginePlugins: [] })).toContain('katex');
  });

  it('renders semantic definition lists only while their plugin is enabled', async () => {
    const source = 'Term\n: Definition';
    const enabled = await render(source);
    expect(enabled).toContain('<dl>');
    expect(enabled).toContain('<dt>Term</dt>');
    expect(enabled).toContain('<dd>');
    const disabled = await render(source, { enginePlugins: [] });
    expect(disabled).not.toContain('<dl>');
    expect(disabled).toContain(': Definition');
  });
  it('renders the formula, following prose and indented code on a fresh server render', async () => {
    const html = await render('$$\n\\verb+$$+\n$$\n\nKEEP\n\n    $$\n    print(1)\n');
    expect(html).toContain('katex-display');
    expect(html).toContain('KEEP');
    expect(html).toContain('$$\nprint(1)');
  });
  it('renders actual HTML, math, GFM and defaults without browser globals', async () => {
    const html = await render('# Hello\n\n**bold** ==marked== $x^2$\n\n| a | b |\n| - | - |\n| c | d |');
    expect(html).toContain('<h1');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<mark>marked</mark>');
    expect(html).toContain('katex');
    expect(html).toContain('<table>');
  });
  it('keeps local footnotes and applies final URL policy once', async () => {
    const html = await render('[safe](https://example.com) [bad](javascript:alert)\n\nref[^x]\n\n[^x]: body', {
      urlTransform: (url: string) => (url.startsWith('https:') ? url + '?once' : url),
    });
    expect(html).toContain('https://example.com?once');
    expect(html).not.toContain('?once?once');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('data-footnote-ref');
    expect(html).toContain('aria-label="Footnote 1"');
    expect(html).not.toContain('aria-describedby=');
    expect(html).toContain('data-footnotes');
  });
  it('routes sanitized elements through components and scoped slots', async () => {
    const Code = defineComponent({
      props: ['node', 'streaming'],
      setup:
        (props, { slots }) =>
        () =>
          h('output', { 'data-streaming': String(props.streaming) }, slots.default?.()),
    });
    const html = await render('```ts\nhello\n```', { streaming: true, customComponents: { code: Code } });
    expect(html).toContain('<output data-streaming="true"');
    expect(html).toContain('hello');
    const slot = await renderToString(
      createSSRApp({
        render: () =>
          h(
            AIMarkdown,
            { content: '**text**' },
            { strong: ({ children }: { children: string[] }) => h('b', { 'data-slot': 'yes' }, children) }
          ),
      })
    );
    expect(slot).toContain('<b data-slot="yes">text</b>');
  });
  it('does not render forged engine placeholders or DOM insertion sinks', async () => {
    const html = await render(
      '<cross-chunk-link label="x" local-url="javascript:alert(1)">safe</cross-chunk-link><img src="x" onerror="alert(1)">'
    );
    expect(html).not.toContain('cross-chunk-link');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('javascript:');
    const broad = extendSanitizeSchema((draft) => {
      draft.attributes = { ...draft.attributes, div: ['innerHTML', 'onClick'] };
    });
    expect(
      await render('<div innerHTML="attack" onClick="attack">safe</div>', { sanitizeSchema: broad })
    ).not.toContain('attack');
  });
  it('preserves complete SSR content for smooth rendering and isolates requests', async () => {
    const html = await renderToString(
      createSSRApp({
        render: () =>
          h(AIMarkdownDocuments, null, {
            default: () =>
              h(AIMarkdownSmoothStream, { content: 'complete[^x]\n\n[^x]: body', documentId: 'same', streaming: true }),
          }),
      })
    );
    expect(html).toContain('complete');
    expect(html).toContain('body');
    const other = await render('missing[^x]');
    expect(other).not.toContain('body');
  });
  it.each([true, false])('renders the same SSR markup as AIMarkdown with streaming=%s', async (streaming) => {
    const onSmoothDrained = vi.fn();
    const base = { content: '**text**', documentId: 'test', streaming, streamingCursor: AIMarkdownStreamingCursor };
    const html = await renderToString(
      createSSRApp({
        render: () =>
          h(AIMarkdownSmoothStream, {
            ...base,
            onSmoothDrained,
            smoothCoordination: false,
            smoothPacing: 'responsive',
            smoothWaiting: true,
            class: 'host',
          }),
      })
    );
    expect(html).toBe(await render(base.content, { ...base, class: 'host' }));
    expect(onSmoothDrained).not.toHaveBeenCalled();
  });
  it('emits definition markers only while streaming in memo mode', async () => {
    const source = 'See [site][u].\n\n[u]: https://example.com';
    for (const streamingCursor of [undefined, AIMarkdownStreamingCursor]) {
      const streaming = { streaming: true, streamingCursor };
      const link = await render(source, streaming);
      expect(link).toContain('data-aimd-tail-kind="invisible-def"');
      expect(link).not.toContain('data-aimd-tail-label');
      expect(link).not.toContain('data-aimd-clobber-prefix');
      expect(await render(source, { ...streaming, blockMemo: null })).toBe(link);
      const note = await render('Claim[^n].\n\n[^n]: body', streaming);
      expect(note).toContain('data-aimd-tail-kind="footnote-def"');
      expect(note).toContain('data-aimd-tail-label="n"');
      expect(note).toContain('data-aimd-clobber-prefix="test-user-content-"');
      const legacy = await render(source, { ...streaming, blockMemo: false });
      expect(legacy).not.toContain('data-aimd-tail-kind');
      expect(legacy.includes('data-aimd-streaming-cursor')).toBe(!!streamingCursor);
      expect(await render(source, { streamingCursor })).not.toContain('data-aimd-tail-kind');
    }
  });
});

it('applies URL policy and element overrides to coordinated footnote marks', async () => {
  const registry = createRegistry();
  const calls: string[] = [];
  const html = await renderToString(
    createSSRApp({
      render: () =>
        h(
          'main',
          renderTree(
            {
              type: 'root',
              children: [
                {
                  type: 'element',
                  tagName: 'footnote-sup',
                  properties: { label: 'N', localNumber: 1, localOccurrence: 1 },
                  children: [],
                },
              ],
            },
            {
              registry,
              sym: null,
              clobberPrefix: 'doc-',
              sanitizeSchema,
              urlTransform: (url) => {
                calls.push(url);
                return '/reader' + url;
              },
              customComponents: {
                sup: defineComponent({
                  setup:
                    (_props, { slots }) =>
                    () =>
                      h('sup', { 'data-custom': 'yes' }, slots.default?.()),
                }),
              },
              slots: { a: ({ properties, children }) => [h('a', { ...properties, 'data-slot': 'yes' }, children)] },
              streaming: false,
              metadata: undefined,
            }
          )
        ),
    })
  );
  expect(calls).toEqual(['#doc-fn-n']);
  expect(html).toContain('href="/reader#doc-fn-n"');
  expect(html).toContain('data-custom="yes"');
  expect(html).toContain('data-slot="yes"');
});

describe('VNode keys', () => {
  const options = {
    registry: null,
    sym: null,
    clobberPrefix: 'k-',
    sanitizeSchema,
    urlTransform: defaultUrlTransform,
    customComponents: {},
    slots: {},
    streaming: false,
    metadata: undefined,
  };
  const position = (start: number, end: number) => ({
    start: { line: 1, column: 1, offset: start },
    end: { line: 1, column: 1, offset: end },
  });
  const sup = (occurrence: number): Element => ({
    type: 'element',
    tagName: 'footnote-sup',
    properties: { label: 'n', localNumber: 1, localOccurrence: occurrence },
    children: [],
  });
  it('keys siblings by tag and occurrence, repeated footnote marks included', () => {
    const tree: Root = {
      type: 'root',
      children: [
        { type: 'element', tagName: 'p', properties: {}, children: [sup(1), sup(2)], position: position(0, 8) },
        { type: 'text', value: '\n' },
        { type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: 'b' }] },
        { type: 'element', tagName: 'hr', properties: {}, children: [] },
      ],
    };
    const out = renderTree(tree, options);
    expect(out.map((child) => (isVNode(child) ? child.key : typeof child))).toEqual(['p-0', 'string', 'p-1', 'hr-0']);
    const marks = (out[0] as VNode).children as VNode[];
    expect(marks).toHaveLength(2);
    expect(marks.map((mark) => mark.type)).toEqual(['sup', 'sup']);
    expect(marks.map((mark) => mark.key)).toEqual(['footnote-sup-0', 'footnote-sup-1']);
  });
  it('gives the root of a planned block one key whatever its tag', () => {
    const block = (tagName: string): Element => ({ type: 'element', tagName, properties: {}, children: [] });
    expect((renderBlock(block('p'), options) as VNode).key).toBe((renderBlock(block('h1'), options) as VNode).key);
    expect(renderBlock({ type: 'raw', value: '<b>raw</b>' }, options)).toBeUndefined();
  });
  it('keys a slot that returns several children as one fragment and leaves text unkeyed', () => {
    const tree: Root = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'p',
          properties: {},
          children: [{ type: 'text', value: 'a' }],
          position: position(0, 1),
        },
      ],
    };
    const out = renderTree(tree, { ...options, slots: { p: () => [h('span', 'x'), h('span', 'y')] } });
    expect(out).toHaveLength(1);
    const fragment = out[0] as VNode;
    expect(isVNode(fragment)).toBe(true);
    expect(fragment.key).toBe('p-0');
    expect((fragment.children as unknown[]).length).toBe(2);
  });
});

describe('context props reach only components that declare them', () => {
  const Undeclared = defineComponent({
    setup:
      (_props, { slots }) =>
      () =>
        h('p', slots.default?.()),
  });
  const Declared = defineComponent({
    props: ['node', 'streaming', 'metadata'],
    setup:
      (props, { slots }) =>
      () =>
        h(
          'p',
          {
            'data-tag': props.node.tagName,
            'data-streaming': String(props.streaming),
            'data-meta': String(props.metadata.id),
          },
          slots.default?.()
        ),
  });
  const ObjectDeclared = defineComponent({
    props: { streaming: Boolean },
    setup:
      (props, { slots }) =>
      () =>
        h('p', { 'data-streaming': String(props.streaming) }, slots.default?.()),
  });
  const Extended = defineComponent({
    extends: { props: ['metadata'] },
    setup:
      (props, { slots }) =>
      () =>
        h('p', { 'data-meta': String((props as { metadata: { id: string } }).metadata.id) }, slots.default?.()),
  });
  const Functional = (props: { streaming?: boolean }, { slots }: { slots: { default?: () => VNode[] } }) =>
    h('p', { 'data-streaming': String(props.streaming) }, slots.default?.());
  const extra = { streaming: true, metadata: { id: 'm1' } };

  it('SSR emits no stray attributes for an undeclared component and the values for a declared one', async () => {
    const undeclared = await render('text', { ...extra, customComponents: { p: Undeclared } });
    expect(undeclared).toContain('<p>text</p>');
    expect(undeclared).not.toMatch(/\bstreaming=/);
    expect(undeclared).not.toContain('[object Object]');
    const declared = await render('text', { ...extra, customComponents: { p: Declared } });
    expect(declared).toContain('<p data-tag="p" data-streaming="true" data-meta="m1">text</p>');
    const object = await render('text', { ...extra, customComponents: { p: ObjectDeclared } });
    expect(object).toContain('<p data-streaming="true">text</p>');
    expect(object).not.toContain('[object Object]');
    const extended = await render('text', { ...extra, customComponents: { p: Extended } });
    expect(extended).toContain('<p data-meta="m1">text</p>');
    expect(extended).not.toMatch(/\bstreaming=/);
    // A functional component with no props option takes every attribute as
    // a prop; Vue falls only class, style and listeners through.
    const functional = await render('text', { ...extra, customComponents: { p: Functional } });
    expect(functional).toContain('<p data-streaming="true">text</p>');
  });
  it('the client VNode carries context props only for a declaring component', () => {
    const tree: Root = {
      type: 'root',
      children: [
        { type: 'element', tagName: 'p', properties: { id: 'x' }, children: [{ type: 'text', value: 'text' }] },
      ],
    };
    const options = {
      registry: null,
      sym: null,
      clobberPrefix: 'c-',
      sanitizeSchema,
      urlTransform: defaultUrlTransform,
      slots: {},
      streaming: true,
      metadata: { id: 'm1' },
    };
    // A component that takes `streaming` or `metadata` sits in a wrapper that
    // reads them. The key is not a prop the component sees.
    const props = (component: Component) => {
      let vnode = renderTree(tree, { ...options, customComponents: { p: component } })[0] as VNode;
      if (vnode.type !== component) {
        const wrapper = vnode.type as { setup: (props: unknown) => () => VNode };
        vnode = wrapper.setup(vnode.props)();
        expect(vnode.type).toBe(component);
      }
      const { key: _key, ...rest } = vnode.props!;
      return rest;
    };
    expect(Object.keys(props(Undeclared))).toEqual(['id']);
    const declared = props(Declared);
    expect(Object.keys(declared)).toEqual(['id', 'node', 'streaming', 'metadata']);
    expect(declared.streaming).toBe(true);
    expect(declared.metadata).toEqual({ id: 'm1' });
    expect(declared.node.tagName).toBe('p');
    expect(Object.keys(props(ObjectDeclared))).toEqual(['id', 'streaming']);
    expect(Object.keys(props(Extended))).toEqual(['id', 'metadata']);
    expect(Object.keys(props(Functional))).toEqual(['id', 'node', 'streaming', 'metadata']);
  });
});

describe('DOM sink hardening', () => {
  it('drops sink keys under the prefixes h() treats as forced props or attributes', async () => {
    const payload = '<img src=x onerror="attack()">';
    const tree: Root = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'div',
          properties: {
            '.innerHTML': payload,
            '^innerHTML': payload,
            innerHTML: payload,
            '.textContent': 'attack',
            '.onclick': 'attack()',
            '^onClick': 'attack()',
            onClick: 'attack()',
            '.is': 'attack',
            '.dataSafe': 'attack',
            dataSafe: 'ok',
          },
          children: [{ type: 'text', value: 'safe' }],
        },
      ],
    };
    const options = {
      registry: null,
      sym: null,
      clobberPrefix: 'c-',
      sanitizeSchema,
      urlTransform: defaultUrlTransform,
      customComponents: {},
      slots: {},
      streaming: false,
      metadata: undefined,
    };
    const vnode = renderTree(tree, options)[0] as VNode;
    expect(Object.keys(vnode.props!).filter((key) => key !== 'key')).toEqual(['data-safe']);
    const html = await renderToString(createSSRApp({ render: () => h('main', renderTree(tree, options)) }));
    expect(html).toContain('<div data-safe="ok">safe</div>');
    expect(html).not.toContain('attack');
  });
});

describe('orphan definitions inside AIMarkdownDocuments', () => {
  const inDocuments = (wrapper: Record<string, unknown>, chunk: Record<string, unknown>) =>
    renderToString(
      createSSRApp({
        render: () =>
          h(AIMarkdownDocuments, wrapper, {
            default: () => h(AIMarkdown, { content: '[^o]: Orphan body', documentId: 'doc', ...chunk }),
          }),
      })
    );
  it('SSR renders an unreferenced definition in the footer by default, like React', async () => {
    const html = await inDocuments({}, {});
    expect(html).toContain('data-footnotes');
    expect(html).toContain('Orphan body');
    expect(await render('[^o]: Orphan body')).toContain('Orphan body');
    expect(await render('[^o]: Orphan body', { preserveOrphanReferences: false })).not.toContain('Orphan body');
  });
  it('the wrapper value wins over the chunk prop, as in React', async () => {
    expect(await inDocuments({}, { preserveOrphanReferences: false })).toContain('Orphan body');
    expect(await inDocuments({ preserveOrphanReferences: false }, {})).not.toContain('Orphan body');
    expect(await inDocuments({ preserveOrphanReferences: false }, { preserveOrphanReferences: true })).not.toContain(
      'Orphan body'
    );
  });
});

describe('nested AIMarkdownDocuments', () => {
  const nested = () =>
    renderToString(
      h(AIMarkdownDocuments, { preserveOrphanReferences: true }, () =>
        h(AIMarkdownDocuments, { preserveOrphanReferences: false }, () =>
          h(AIMarkdown, { content: '[^o]: Outer policy applies' })
        )
      )
    );

  it('throws in development', async () => {
    await expect(nested()).rejects.toThrow(/must not be nested/);
  });
  it('logs once and renders the inner subtree with the outer policy in production', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('NODE_ENV', 'production');
    try {
      expect(await nested()).toContain('Outer policy applies');
      expect(error).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\[ai-markdown\/vue\].*must not be nested/));
    } finally {
      vi.unstubAllEnvs();
      error.mockRestore();
    }
  });
});

describe('document smooth streaming on the first render', () => {
  const probe = (content: string, documentId?: string, plain = false, streaming = true) =>
    h({
      setup() {
        const input = () => ({ content, streaming, documentId });
        const smooth = plain ? useSmoothStream(input) : useDocumentSmoothStream(input);
        return () => h('pre', String(smooth.streaming.value) + '|' + smooth.content.value);
      },
    });

  it('an empty streaming chunk renders empty and not-streaming (no cursor slot)', async () => {
    const html = await renderToString(h(AIMarkdownDocuments, null, () => probe('', 'doc')));
    expect(html).toContain('<pre>false|</pre>');
  });
  it('passes through nonempty chunks, including successors behind streaming predecessors', async () => {
    const html = await renderToString(
      h(AIMarkdownDocuments, null, () => [probe('first', 'doc'), probe('second', 'doc')])
    );
    expect(html).toContain('<pre>true|first</pre><pre>true|second</pre>');
  });
  it('uses plain smooth streaming without a scope, without an explicit id, or with turn-taking disabled', async () => {
    for (const source of ['', 'existing', null as never]) {
      for (const streaming of [true, false]) {
        const plain = await renderToString(probe(source, undefined, true, streaming));
        expect(plain).toBe(`<pre>${streaming}|${source ?? ''}</pre>`);
        expect(await renderToString(probe(source, 'doc', false, streaming))).toBe(plain);
        for (const id of [undefined, '', null as never]) {
          expect(
            await renderToString(h(AIMarkdownDocuments, null, () => probe(source, id, false, streaming)))
          ).toContain(plain);
        }
        expect(
          await renderToString(
            h(AIMarkdownDocuments, { smoothTurnTaking: false }, () => probe(source, 'doc', false, streaming))
          )
        ).toContain(plain);
      }
    }
  });
});
