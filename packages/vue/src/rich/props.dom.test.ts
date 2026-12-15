// @vitest-environment jsdom
import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import type { Element } from 'hast';
import { AIMarkdown } from '../AIMarkdown';
import type { MarkdownElementContext } from '../types';
import * as components from './index';
import * as code from './code';
import * as plain from './code-plain';
import * as independent from './code-independent';
import { createMarkdownImage, type ImageIconProps, type MarkdownImageIcon, type MarkdownImageProps } from './image';
import { createMarkdownTable, type MarkdownTableProps } from './table';
import { DiagramViewport, type DiagramViewportProps } from './diagram';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  app = undefined;
});

test('component entries expose the props their factories accept, including native attributes', () => {
  expectTypeOf<components.MarkdownCodeBlockProps>().toEqualTypeOf<code.MarkdownCodeBlockProps>();
  expectTypeOf<plain.MarkdownCodeBlockProps>().toEqualTypeOf<code.MarkdownCodeBlockProps>();
  expectTypeOf<components.MarkdownImageProps>().toEqualTypeOf<MarkdownImageProps>();
  expectTypeOf<components.ImageIconProps>().toEqualTypeOf<ImageIconProps>();
  expectTypeOf<components.MarkdownTableProps>().toEqualTypeOf<MarkdownTableProps>();
  expectTypeOf<InstanceType<typeof components.MarkdownImage>['$props']['src']>().toEqualTypeOf<string | undefined>();
  expectTypeOf<InstanceType<typeof components.MarkdownTable>['$props']['node']>().toEqualTypeOf<Element | undefined>();
  expectTypeOf<InstanceType<typeof plain.MarkdownCodeBlock>['$props']['tabindex']>().toEqualTypeOf<
    plain.MarkdownCodeBlockProps['tabindex']
  >();
  expectTypeOf<InstanceType<typeof DiagramViewport>['$props']['id']>().toEqualTypeOf<string | undefined>();
  expectTypeOf<DiagramViewportProps>().not.toHaveProperty('innerHTML');
  expectTypeOf<DiagramViewportProps>().not.toHaveProperty('children');
  expectTypeOf<{ id: string }>().not.toMatchTypeOf<DiagramViewportProps>();
  expectTypeOf<{ code: number }>().not.toMatchTypeOf<code.CodeRendererInput>();
  const pre: code.MarkdownCodeBlockProps = { node: undefined, tabindex: 0, class: 'code', style: { color: 'red' } };
  const options: code.MarkdownCodeBlockOptions = {
    renderers: {
      demo: (props: code.CodeRendererInput) => h('output', props.code),
      disabled: false,
      inherited: undefined,
    },
    highlight: (source, language) => h('span', { class: language }, source),
  };
  h(plain.createMarkdownCodeBlock(options), pre);
  h(code.createMarkdownCodeBlock(options), pre);
  h(components.createMarkdownCodeBlock(options), pre);
  h(independent.createMarkdownCodeBlock({ ...options, mermaidEngine: false }), pre);
  expectTypeOf<{}>().not.toMatchTypeOf<Parameters<typeof independent.createMarkdownCodeBlock>[0]>();
  type Renderer = NonNullable<code.MarkdownCodeBlockOptions['renderers']>[string];
  const invalid = defineComponent({ props: { code: Number }, render: () => null });
  expectTypeOf(invalid).not.toMatchTypeOf<Renderer>();
  const icon = defineComponent({ props: { 'aria-hidden': Boolean }, render: () => h('i') });
  createMarkdownImage({ icons: { placeholder: icon } });
  expectTypeOf<(input: { code: number }) => null>().not.toMatchTypeOf<Renderer>();
  expectTypeOf<(input: { 'aria-hidden': number }) => null>().not.toMatchTypeOf<MarkdownImageIcon>();
});

test('image listeners observe native events while unrelated attribute updates preserve the loaded image', async () => {
  const host = document.createElement('div');
  const alt = ref('first');
  const loaded = vi.fn((event: Event) => event.stopImmediatePropagation());
  const Image = createMarkdownImage();
  app = createApp({
    render: () =>
      h(
        AIMarkdown,
        { content: '![a](/a.png)' },
        {
          img: () => h(Image, { src: '/a.png', alt: alt.value, onLoad: loaded }),
        }
      ),
  });
  app.mount(host);
  await nextTick();
  const img = host.querySelector('img')!;
  img.dispatchEvent(new Event('load'));
  await nextTick();
  expect(loaded).toHaveBeenCalledOnce();
  const button = host.querySelector('button')!;
  expect(button.disabled).toBe(false);
  for (const name of ['second', 'third']) {
    alt.value = name;
    await nextTick();
    expect(host.querySelector('img')).toBe(img);
    expect(img.alt).toBe(name);
    expect(button.getAttribute('aria-label')).toBe('Preview image: ' + name);
    expect(button.disabled).toBe(false);
  }
});

test('wrappers can forward native props, node and the default slot without leaking context into the DOM', async () => {
  const host = document.createElement('div');
  const loaded = vi.fn(),
    failed = vi.fn(),
    click = vi.fn();
  const hidden: Array<boolean | undefined> = [];
  const icon: MarkdownImageIcon = (props: ImageIconProps) => {
    hidden.push(props['aria-hidden']);
    return h('i', { class: props.class }, 'loading');
  };
  const Image = createMarkdownImage({ icons: { placeholder: icon, error: h('b', 'missing') } });
  const Code = plain.createMarkdownCodeBlock();
  const Table = createMarkdownTable();
  app = createApp({
    render: () =>
      h(
        AIMarkdown,
        { content: '```js\nexample\n```\n\n![cat](/cat.png)\n\n| Header |\n| - |\n| Cell |' },
        {
          pre: ({ node, children }: MarkdownElementContext) => {
            const props: plain.MarkdownCodeBlockProps = { node, id: 'source', tabindex: 2, onClick: click };
            return h(Code, props, () => children);
          },
          img: ({ node }: MarkdownElementContext) => {
            const props: MarkdownImageProps = {
              node,
              alt: 'cat',
              src: '/cat.png',
              loading: 'lazy',
              'data-status': 'ready',
              onLoad: loaded,
              onError: failed,
            };
            return h(Image, props);
          },
          table: ({ node, children }: MarkdownElementContext) => {
            const props: MarkdownTableProps = { node, class: 'data', cellpadding: 3, 'aria-label': 'Results' };
            return h(Table, props, () => children);
          },
        }
      ),
  });
  app.mount(host);
  await nextTick();
  const pre = host.querySelector<HTMLPreElement>('.aimd-code pre#source')!;
  expect(pre.tabIndex).toBe(2);
  expect(pre.textContent).toContain('example');
  pre.click();
  expect(click).toHaveBeenCalledOnce();
  expect(host.querySelector('table.data[cellpadding="3"][aria-label="Results"] td')?.textContent).toBe('Cell');
  expect(host.querySelector<HTMLButtonElement>('.aimd-table button')?.disabled).toBe(false);
  expect(host.querySelector('[node], [metadata], [streaming]')).toBeNull();
  expect(hidden.length).toBeGreaterThan(0);
  expect(hidden.every(Boolean)).toBe(true);
  const image = host.querySelector('img[loading="lazy"][data-status="ready"]')!;
  image.dispatchEvent(new Event('load'));
  await nextTick();
  expect(loaded).toHaveBeenCalledOnce();
  image.dispatchEvent(new Event('error'));
  await nextTick();
  expect(failed).toHaveBeenCalledOnce();
  expect(host.querySelector('[data-image-icon="error"] b')?.textContent).toBe('missing');
});

test('the viewport owns its subtree and forwards host attributes and events', () => {
  const host = document.createElement('div');
  const onClick = vi.fn();
  const props: DiagramViewportProps = {
    id: 'chart',
    class: 'viewport',
    'aria-label': 'Chart',
    onClick,
    view: { kind: 'source' },
  };
  app = createApp({ render: () => h(DiagramViewport, props, () => h('p', 'unused')) });
  app.mount(host);
  const target = host.querySelector<HTMLElement>('#chart.viewport[aria-label="Chart"]')!;
  expect(target.childNodes).toHaveLength(0);
  target.click();
  expect(onClick).toHaveBeenCalledOnce();
});
