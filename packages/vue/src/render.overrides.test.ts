import { describe, expect, test, vi } from 'vitest';
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from '@vue/server-renderer';
import type { Root, Element } from 'hast';
import { defaultUrlTransform, sanitizeSchema } from '@ai-markdown/engine';
import { renderTree } from './render';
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

describe('element overrides', () => {
  test('reserves document placeholders before slots and mappings', async () => {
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
    const out = await html(renderTree(tree, context));
    expect(intercept).not.toHaveBeenCalled();
    expect(transform.mock.calls.map(([url]) => url)).toEqual(['#cache-fn-n', '/go', '/img']);
    expect(out).toContain('<strong>');
    expect(out).toContain('href="/proxy/go"');
    expect(out).toContain('src="/proxy/img"');
    expect(out.match(/data-custom="yes"/g)).toHaveLength(3);
  });

  test('repeated span styles keep their source and independent normalized props across blocks', async () => {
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
    const context = { ...options, customComponents, spanStyles: new Map() };
    const first = root(span());
    await html(renderTree(first, context));
    values[0].marginRight = 'mutated';
    const next = root(span(), span());
    const output = await html(renderTree(next, context));
    expect(values).toHaveLength(3);
    expect(values[1]).not.toBe(values[2]);
    expect(values[1]).toEqual({ marginRight: '0.4em', '--Unit': '1' });
    expect(output).toBe(await html(renderTree(next, { ...context, spanStyles: undefined })));
    expect(next.children).toEqual([span(), span()]);
  });

  test('inherited, non-enumerable and computed overrides apply like own ones', async () => {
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
      const context = { ...options, customComponents };
      expect(await html(renderTree(tree, context))).toContain('<strong>');
      customComponents.p = Em;
      expect(await html(renderTree(tree, context))).toContain('<em>');
    }
  });

  test.each([null, false])('ignores a disabled component override (%s)', async (disabled) => {
    const children = renderTree(root(paragraph('text')), {
      ...options,
      customComponents: { p: disabled as never },
    });
    expect(await html(children)).toContain('<p>text</p>');
  });
});
