// Attribute mapping of the Vue renderer: hast property names go through
// hast-util-to-jsx-runtime to the attribute names `h()` receives, so SSR emits
// the same attributes React does for the same markdown. Each SSR case
// renders the markdown through both adapters and compares the attribute
// maps of the element under test; the client cases inspect the VNode props
// `renderTree` builds.
import { describe, it, expect } from 'vitest';
import { createSSRApp, defineComponent, h, type VNode } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { isGeneratingImage } from '@ai-markdown/core/components';
import { createElement, type ComponentPropsWithoutRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactAIMarkdown from '@ai-markdown/react';
import { MarkdownImage as ReactMarkdownImage } from '@ai-markdown/react/components/image';
import { createRemendPreprocessor, defaultUrlTransform, sanitizeSchema } from '@ai-markdown/engine';
import type { Root } from 'hast';
import { renderTree } from './render';
import { AIMarkdown, extendSanitizeSchema, type MarkdownElementContext } from './index';
import { MarkdownTable } from './rich/table';
import { MarkdownImage as VueMarkdownImage } from './rich/image';

/** The default schema plus what the raw-HTML cases below need: inline svg,
 * `area` (for `coords`), `srcSet` on images, `style` everywhere and a few
 * global attributes on `div`. */
const broad = extendSanitizeSchema((draft) => {
  draft.tagNames = [...(draft.tagNames ?? []), 'svg', 'path', 'area'];
  draft.attributes = {
    ...draft.attributes,
    svg: ['viewBox', 'width', 'height'],
    path: ['d'],
    img: [...(draft.attributes?.img ?? []), 'srcSet', 'sizes'],
    div: ['className', 'ariaHidden', 'dataFooBar'],
    '*': [...(draft.attributes?.['*'] ?? []), 'style'],
  };
});

const vueSSR = (content: string, extra: Record<string, unknown> = {}) =>
  renderToString(createSSRApp({ render: () => h(AIMarkdown, { content, documentId: 'd', ...extra }) }));
const reactSSR = (content: string, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(ReactAIMarkdown, { content, documentId: 'd', ...extra }));

it('renders the default generating chip in both adapters and lets img overrides handle the same frames', async () => {
  const ended = { contentPreprocessors: [createRemendPreprocessor()] };
  const opts = { ...ended, streaming: true };
  const partial = '![diagram](/fig';
  for (const html of [reactSSR(partial, opts), await vueSSR(partial, opts)]) {
    expect(html).toContain('aimd-image-generating');
    expect(html).toContain('data-status="generating"');
    expect(html).toContain('role="status"');
    expect(html).toContain('Generating…');
    expect(html).toContain('<svg');
    expect(html).not.toContain('<img');
  }
  // The message ended with the URL unfinished: a plain image without a source, left to the browser.
  for (const html of [reactSSR(partial, ended), await vueSSR(partial, ended)]) {
    expect(html).toMatch(/<img alt="diagram"\/?>/);
    expect(html).not.toContain('aimd-image-generating');
    expect(html).not.toContain('data-status');
    expect(html).not.toContain('Generating…');
  }

  for (const content of [partial, partial + '.png)']) {
    const html = [
      reactSSR(content, {
        ...opts,
        customComponents: {
          img: (props: ComponentPropsWithoutRef<'img'> & { 'data-status'?: string }) =>
            createElement('output', { title: props.alt }, isGeneratingImage(props) ? 'generating' : props.src),
        },
      }),
      await vueSSR(content, {
        ...opts,
        customComponents: {
          img: defineComponent({
            inheritAttrs: false,
            setup(_, { attrs }) {
              return () =>
                h('output', { title: attrs.alt }, isGeneratingImage(attrs) ? 'generating' : String(attrs.src));
            },
          }),
        },
      }),
    ];
    for (const result of html)
      expect(result).toContain(`<output title="diagram">${content === partial ? 'generating' : '/fig.png'}</output>`);
  }
});

/** Attributes of the first `<tag>` in `html`, order-independent. HTML
 * attribute names are case-insensitive (React emits `srcSet`, Vue
 * `srcset`), so they are lowercased except inside svg, where case is
 * significant and `viewBox` must survive as such. A bare boolean attribute
 * (Vue) and an empty-valued one (React) are the same thing. `id` carries
 * each adapter's own clobber prefix and is left out. A trailing `;` in a
 * style string is serializer noise. */
function attributes(html: string, tag: string, index = 0): Record<string, string> {
  const match = [...html.matchAll(new RegExp(`<${tag}\\b([^>]*?)\\s*/?>`, 'g'))][index];
  if (!match) throw new Error(`no <${tag}> #${index} in ${html}`);
  const svg = tag === 'svg' || tag === 'path';
  const out: Record<string, string> = {};
  for (const [, name, value] of match[1].matchAll(/([^\s=/"]+)(?:="([^"]*)")?/g)) {
    if (name === 'id') continue;
    out[svg ? name : name.toLowerCase()] = (value ?? '').replace(/;\s*$/, '');
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** Both adapters render `content`; the first `<tag>` must carry the same
 * attributes. Each adapter's root element is a `div`, so a `div` case
 * compares the second one. */
async function same(content: string, tag: string, extra: Record<string, unknown> = {}) {
  const index = tag === 'div' ? 1 : 0;
  const vue = attributes(await vueSSR(content, extra), tag, index);
  const react = attributes(reactSSR(content, extra), tag, index);
  expect(vue).toEqual(react);
  return vue;
}

it('renders the rich generating status during SSR before mounting an image', async () => {
  const ended = { contentPreprocessors: [createRemendPreprocessor()] };
  const options = { ...ended, streaming: true, colorScheme: 'dark' };
  const partial = '![diagram](/fig';
  const react = reactSSR(partial, { ...options, customComponents: { img: ReactMarkdownImage } });
  const vue = await vueSSR(partial, { ...options, customComponents: { img: VueMarkdownImage } });
  for (const html of [react, vue]) {
    expect(html).toMatch(/<span class="aimd-image-generating"[^>]*data-status="generating"/);
    expect(html).toMatch(/class="aimd-image-generating"[^>]*data-aimd-color-scheme="dark"/);
    expect(html).not.toContain('class="aimd-image"');
    expect(html).not.toContain('<img');
  }
  // Once the message has ended it is an image that failed: the image box, not the chip.
  for (const html of [
    reactSSR(partial, { ...ended, customComponents: { img: ReactMarkdownImage } }),
    await vueSSR(partial, { ...ended, customComponents: { img: VueMarkdownImage } }),
  ]) {
    expect(html).toMatch(
      /<span class="aimd-image"[^>]*data-status="error"[^>]*><span class="aimd-image-feedback" role="alert"/
    );
    expect(html).not.toContain('aimd-image-generating');
    expect(html).not.toContain('Generating…');
    expect(html).not.toContain('<img');
  }
});

it.each([
  ['React', reactSSR, { customComponents: { img: ReactMarkdownImage } }],
  ['Vue', vueSSR, { customComponents: { img: VueMarkdownImage } }],
] as const)('%s MarkdownImage forwards a status allowed by the application schema', async (_, render, components) => {
  const schema = extendSanitizeSchema((draft) => {
    draft.attributes!.img!.push(['dataStatus', 'archived']);
  });
  const content = '<img alt="diagram" src="/fig.png" data-status="archived">';
  const html = await render(content, { sanitizeSchema: schema, ...components });
  expect(attributes(html, 'img')).toMatchObject({ src: '/fig.png', 'data-status': 'archived' });
});

describe('SSR attribute mapping matches the React adapter', () => {
  it('renders GFM task-list checkboxes as bare boolean attributes', async () => {
    const html = await vueSSR('- [x] done\n- [ ] todo');
    expect(html).toContain('<input type="checkbox" checked disabled aria-label="done">');
    expect(html).toContain('<input type="checkbox" disabled aria-label="todo">');
    expect(html).not.toContain('checked="');
    expect(await same('- [x] done', 'input')).toEqual({
      checked: '',
      disabled: '',
      type: 'checkbox',
      'aria-label': 'done',
    });
  });
  it('keeps the camelCase viewBox name on an inline svg', async () => {
    const source = '<svg viewBox="0 0 10 10" width="10" height="10"><path d="M0 0"/></svg>';
    const svg = await same(source, 'svg', { sanitizeSchema: broad });
    expect(svg).toEqual({ height: '10', viewBox: '0 0 10 10', width: '10' });
    expect(await same(source, 'path', { sanitizeSchema: broad })).toEqual({ d: 'M0 0' });
    // Case is what is under test: `viewbox` would be a different attribute
    // and a lowercased one is what browsers refuse to honour.
    expect(await vueSSR(source, { sanitizeSchema: broad })).toContain(' viewBox="0 0 10 10"');
  });
  it('drops srcset by default and maps srcSet to srcset when the schema allows it', async () => {
    const source = '<img src="a.png" srcset="a.png 1x, b.png 2x" sizes="100vw" alt="x">';
    const closed = await same(source, 'img');
    expect(closed).toEqual({ alt: 'x', src: 'a.png' });
    expect(await vueSSR(source)).not.toMatch(/srcset/i);
    const open = await same(source, 'img', { sanitizeSchema: broad });
    expect(open).toEqual({ alt: 'x', sizes: '100vw', src: 'a.png', srcset: 'a.png 1x, b.png 2x' });
    expect(await vueSSR(source, { sanitizeSchema: broad })).toContain(' srcset="a.png 1x, b.png 2x"');
  });
  it('joins comma-separated list properties with ", " (accept, coords)', async () => {
    // rehype-sanitize forces `type="checkbox"` on every input; `accept`
    // survives as a global attribute.
    expect(await same('<input type="file" accept=".png,.jpg">', 'input')).toEqual({
      accept: '.png, .jpg',
      disabled: '',
      type: 'checkbox',
    });
    expect(
      await same('<area shape="rect" coords="0,0,10,10" href="https://e.com" alt="a">', 'area', {
        sanitizeSchema: broad,
      })
    ).toEqual({ alt: 'a', coords: '0, 0, 10, 10', shape: 'rect' });
  });
  it('joins space-separated class lists with " "', async () => {
    expect(await same('- [x] done', 'ul')).toEqual({ class: 'contains-task-list' });
    expect(await same('- [x] done', 'li')).toEqual({ class: 'task-list-item' });
    expect(await same('<div class="a b">t</div>', 'div', { sanitizeSchema: broad })).toEqual({ class: 'a b' });
  });
  it('maps aria-* and data-* names back to their hyphenated forms', async () => {
    expect(await same('<img src="a.png" alt="x" aria-label="picture">', 'img')).toEqual({
      alt: 'x',
      'aria-label': 'picture',
      src: 'a.png',
    });
    expect(await same('<div aria-hidden="true" data-foo-bar="baz">t</div>', 'div', { sanitizeSchema: broad })).toEqual({
      'aria-hidden': 'true',
      'data-foo-bar': 'baz',
    });
  });
  it.each(['span', 'em'])('preserves allowed raw styles when rendering span as %s', async (span) => {
    const source = '<span style="height:-1em;color:red">raw</span> <em style="height:-2em">native</em>';
    const options = { sanitizeSchema: broad, customComponents: span === 'span' ? {} : { span } };
    for (const html of [reactSSR(source, options), await vueSSR(source, options)]) {
      expect(attributes(html, span)).toEqual({ style: 'height:-1em;color:red' });
      expect(attributes(html, 'em', span === 'em' ? 1 : 0)).toEqual({ style: 'height:-2em' });
    }
  });
  it('normalizes a style declaration, lowercases tabIndex and keeps numeric colSpan/rowSpan', async () => {
    expect(await same('<input tabindex="2" style="color: red">', 'input', { sanitizeSchema: broad })).toEqual({
      disabled: '',
      style: 'color:red',
      tabindex: '2',
      type: 'checkbox',
    });
    const table = '<table><tr><td colspan="2" rowspan="3">x</td></tr></table>';
    expect(await same(table, 'td')).toEqual({ colspan: '2', rowspan: '3' });
    expect(await vueSSR(table)).toContain('<td colspan="2" rowspan="3">');
  });
});

describe('client VNode props', () => {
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
  const props = (tree: Root) => {
    const { key: _key, ...rest } = (renderTree(tree, options)[0] as VNode).props!;
    return rest;
  };
  it('keeps booleans and numbers typed and joins list properties by their separator', () => {
    expect(
      props({
        type: 'root',
        children: [
          {
            type: 'element',
            tagName: 'input',
            properties: {
              type: 'checkbox',
              checked: true,
              disabled: true,
              tabIndex: 2,
              accept: ['.png', '.jpg'],
              className: ['a', 'b'],
              ariaLabel: 'pick',
              dataFooBar: 'baz',
              style: 'color: red',
            },
            children: [],
          },
        ],
      })
    ).toEqual({
      type: 'checkbox',
      checked: true,
      disabled: true,
      tabindex: 2,
      accept: '.png, .jpg',
      class: 'a b',
      'aria-label': 'pick',
      'data-foo-bar': 'baz',
      style: { color: 'red' },
    });
    expect(
      props({
        type: 'root',
        children: [{ type: 'element', tagName: 'td', properties: { colSpan: 2, rowSpan: 3 }, children: [] }],
      })
    ).toEqual({ colspan: 2, rowspan: 3 });
    // property-information keeps `srcSet` as one string (its entries carry
    // spaces of their own), so the value passes through unchanged.
    expect(
      props({
        type: 'root',
        children: [
          {
            type: 'element',
            tagName: 'img',
            properties: { src: 'a.png', srcSet: 'a.png 1x, b.png 2x', sizes: '100vw' },
            children: [],
          },
        ],
      })
    ).toEqual({ src: 'a.png', srcset: 'a.png 1x, b.png 2x', sizes: '100vw' });
  });
  it('maps native tags even when a Vue peer omits them from its intrinsic table', () => {
    const tags = ['big', 'center', 'menuitem', 'search', 'set', 'slot'] as const;
    const root: Root = {
      type: 'root',
      children: tags.map((tagName) => ({ type: 'element', tagName, properties: {}, children: [] })),
    };
    const children = renderTree(root, {
      ...options,
      customComponents: {
        big: 'center',
        center: 'menuitem',
        menuitem: 'search',
        search: 'set',
        set: 'slot',
        slot: 'big',
      },
    }) as VNode[];
    expect(children.map((child) => child.type)).toEqual([...tags.slice(1), tags[0]]);
  });

  it('uses the svg attribute table inside <svg> and the html one again inside foreignObject', () => {
    const svg = renderTree(
      {
        type: 'root',
        children: [
          {
            type: 'element',
            tagName: 'svg',
            properties: { viewBox: '0 0 10 10', strokeWidth: '2', className: ['icon'] },
            children: [
              { type: 'element', tagName: 'path', properties: { d: 'M0 0', strokeLinecap: 'round' }, children: [] },
              {
                type: 'element',
                tagName: 'foreignObject',
                properties: {},
                children: [
                  {
                    type: 'element',
                    tagName: 'div',
                    properties: { className: ['x'], tabIndex: 1, htmlFor: ['input'], acceptCharset: ['utf-8'] },
                    children: [],
                  },
                ],
              },
            ],
          },
        ],
      },
      options
    )[0] as VNode;
    const { key: _key, ...root } = svg.props!;
    expect(root).toEqual({ viewBox: '0 0 10 10', 'stroke-width': '2', class: 'icon' });
    const [path, foreign] = svg.children as VNode[];
    expect(path.props).toEqual({ key: 'path-0', d: 'M0 0', 'stroke-linecap': 'round' });
    const [div] = foreign.children as VNode[];
    expect(div.props).toMatchObject({ class: 'x', tabindex: 1, for: 'input', 'accept-charset': 'utf-8' });
  });
});

describe('table cell alignment', () => {
  const table = '| L | C | R | U |\n| :--- | :---: | ---: | --- |\n| l | c | r | u |';
  for (const streaming of [false, true]) {
    it.each([false, true])(
      'matches React for headers and body, streaming ' + streaming + ', enhanced %s',
      async (rich) => {
        for (const html of [
          reactSSR(table, { streaming }),
          await vueSSR(table, { streaming, customComponents: rich ? { table: MarkdownTable } : {} }),
        ]) {
          const cells = html.match(/<t[dh](?: [^>]*)?>/g) ?? [];
          expect(cells).toHaveLength(8);
          for (let i = 0; i < cells.length; i++) {
            const align = ['left', 'center', 'right', undefined][i % 4];
            expect(cells[i]).not.toContain(' align=');
            if (align) expect(cells[i]).toContain('text-align:' + align);
            else expect(cells[i]).not.toContain('text-align');
          }
        }
      }
    );
  }
  it.each([
    ['th', 'td'],
    ['header', 'div'],
  ])('applies cell alignment before remapping th to %s and td to %s', async (th, td) => {
    const options = { customComponents: { th, td } };
    for (const html of [reactSSR(table, options), await vueSSR(table, options)]) {
      for (const tag of [th, td]) {
        const cells = html.match(new RegExp('<' + tag + '(?: [^>]*)?>', 'g')) ?? [];
        // A mapped div can share a tag with the outer typography.
        const aligned = cells.filter((cell) => cell.includes('text-align:'));
        expect(aligned.map((cell) => cell.match(/text-align:(\w+)/)?.[1])).toEqual(['left', 'center', 'right']);
        expect(cells.join('')).not.toContain(' align=');
      }
    }
  });

  it('forwards normalized styles and retains original HAST for slots and components', async () => {
    const content =
      '<table><thead><tr><th align="right" style="color:red">H</th></tr></thead>' +
      '<tbody><tr><td align="center" style="color:blue">C</td></tr></tbody></table>';
    const Header = defineComponent({
      inheritAttrs: false,
      props: ['node'],
      setup(props, { attrs, slots }) {
        expect(props.node.properties.align).toBe('right');
        expect(props.node.properties.style).toBe('color:red');
        expect(attrs).not.toHaveProperty('align');
        expect(attrs.style).toEqual({ color: 'red', textAlign: 'right' });
        return () => h('th', attrs, slots.default?.());
      },
    });
    const td = ({ node, properties, children }: MarkdownElementContext) => {
      expect(node.properties.align).toBe('center');
      expect(node.properties.style).toBe('color:blue');
      expect(properties).not.toHaveProperty('align');
      expect(properties.style).toEqual({ color: 'blue', textAlign: 'center' });
      return h('td', properties, children);
    };
    const html = await renderToString(
      h(AIMarkdown, { content, sanitizeSchema: broad, customComponents: { th: Header } }, { td })
    );
    expect(html).toMatch(/<th [^>]*text-align:right[^>]*>H<\/th>/);
    expect(html).toMatch(/<td [^>]*text-align:center[^>]*>C<\/td>/);
  });

  it.each([
    ['color:red;text-align:right', true],
    ['color:red; ignored', false],
  ])('prioritizes align after parsing allowed style %s', async (style, keepColor) => {
    const source = '<table><tbody><tr><td align="center" style="' + style + '">cell</td></tr></tbody></table>';
    for (const html of [reactSSR(source, { sanitizeSchema: broad }), await vueSSR(source, { sanitizeSchema: broad })]) {
      const td = html.match(/<td [^>]+>/)?.[0] ?? '';
      expect(td).toContain('text-align:center');
      expect(td.includes('color:red')).toBe(keepColor);
      expect(td).not.toContain('right');
    }
  });
});
