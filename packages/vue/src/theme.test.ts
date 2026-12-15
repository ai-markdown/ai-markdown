// @vitest-environment jsdom
import { renderToString } from '@vue/server-renderer';
import { createApp, createSSRApp, Fragment, defineComponent, shallowRef, h, isReadonly, nextTick, ref } from 'vue';
import { expect, test, vi } from 'vitest';
import AIMarkdown, {
  defineTheme,
  useAIMarkdownMetadata,
  useAIMarkdownState,
  useAIMarkdownTheme,
  type AIMarkdownProps,
  type AIMarkdownTypographyProps,
} from './index';
import { MarkdownCodeBlock } from './rich/code-plain';
import { MarkdownTable } from './rich/table';
import { MarkdownImage } from './rich/image';

test.each([
  [undefined, '0.9375rem'],
  [null, '0.9375rem'],
  ['', '0.9375rem'],
  [0, '0px'],
  [16, '16px'],
  ['1.2em', '1.2em'],
])('default shell resolves fontSize %s on the server', async (fontSize, expected) => {
  const host = document.createElement('div');
  host.innerHTML = await renderToString(
    h(AIMarkdown, {
      content: 'Hello',
      streaming: true,
      fontSize: fontSize as AIMarkdownProps['fontSize'],
    })
  );
  const root = host.firstElementChild as HTMLElement;
  expect(root.matches('div.aimd-typography-root[data-aimd-variant="default"][data-aimd-color-scheme="light"]')).toBe(
    true
  );
  expect(root.style.fontSize).toBe(expected);
  expect(root.style.getPropertyValue('--aimd-font-size-root')).toBe(expected);
  expect(root.hasAttribute('aria-busy')).toBe(false);
  expect(root.querySelector('p')?.textContent).toBe('Hello');
});

test.each([useAIMarkdownTheme, useAIMarkdownState, useAIMarkdownMetadata])(
  '%s requires an enclosing renderer',
  async (useContext) => {
    const Probe = defineComponent({
      setup() {
        useContext();
        return () => null;
      },
    });
    await expect(renderToString(h(Probe))).rejects.toThrow(`${useContext.name} must be called inside <AIMarkdown>`);
  }
);

test('single-root shells receive attributes and nest the default slot; descendants track the nearest provider', async () => {
  const Probe = defineComponent({
    setup() {
      const theme = useAIMarkdownTheme(),
        state = useAIMarkdownState(),
        metadata = useAIMarkdownMetadata<{ label: string }>();
      expect([theme, state, metadata].every(isReadonly)).toBe(true);
      return () =>
        h(
          'output',
          [theme.fontSize, theme.variant, theme.colorScheme, state.streaming, metadata.value?.label].join('/')
        );
    },
  });
  const Shell = defineComponent(
    (props: AIMarkdownTypographyProps, { slots }) =>
      () =>
        h('article', { title: props.colorScheme }, slots.default?.()),
    { props: ['fontSize', 'variant', 'colorScheme'] }
  );
  const Extra = defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('section', [h(Probe), slots.default?.()]),
  });
  const settings = ref<AIMarkdownProps>({ content: 'hello', streaming: true, metadata: { label: 'first' } });
  const host = document.createElement('div');
  const app = createApp({
    render: () =>
      h(AIMarkdown, {
        ...settings.value,
        Typography: Shell,
        ExtraStyles: Extra,
        class: 'answer',
        style: { padding: '7px' },
        customComponents: { p: () => h(AIMarkdown, { content: 'nested', customComponents: { p: Probe } }) },
      }),
  });
  app.mount(host);
  try {
    const shell = host.firstElementChild as HTMLElement;
    const outer = shell.querySelector(':scope > section > output')!;
    const inner = shell.querySelector('section > div > output')!;
    expect(shell.matches('article.answer')).toBe(true);
    expect(shell.style.padding).toBe('7px');
    expect(outer.textContent).toBe('0.9375rem/default/light/true/first');
    settings.value = { content: 'hello', fontSize: 20, variant: 'article', colorScheme: 'sepia' };
    await nextTick();
    expect(shell.title).toBe('sepia');
    expect(shell.style.getPropertyValue('--aimd-font-size-root')).toBe('20px');
    expect(outer.textContent).toBe('20px/article/sepia/false/');
    expect(inner.textContent).toBe('0.9375rem/default/light/false/');
  } finally {
    app.unmount();
  }
});

test('rich roots carry all three markers even when custom typography supplies none', async () => {
  const shell = defineComponent(
    (_: AIMarkdownTypographyProps, { slots }) =>
      () =>
        h('article', slots.default?.()),
    { props: ['fontSize', 'variant', 'colorScheme'] }
  );
  const host = document.createElement('div');
  host.innerHTML = await renderToString(
    h(AIMarkdown, {
      content: '```js\ncode\n```\n\n| cell |\n| --- |\n| value |\n\n![photo](/image.png)',
      Typography: shell,
      streaming: true,
      metadata: { label: 'private' },
      variant: 'book',
      fontSize: 17,
      colorScheme: 'sepia',
      customComponents: { pre: MarkdownCodeBlock, table: MarkdownTable, img: MarkdownImage },
    })
  );
  expect(host.querySelector('[streaming], [metadata], [node]')).toBeNull();
  for (const selector of ['.aimd-code', '.aimd-table', '.aimd-image']) {
    const element = host.querySelector<HTMLElement>(selector)!;
    expect(element.dataset.aimdVariant).toBe('book');
    expect(element.dataset.aimdColorScheme).toBe('sepia');
    expect(element.style.getPropertyValue('--aimd-font-size-root')).toBe('17px');
  }
});

test('a shell receives only the theme props it declares', async () => {
  const Bare = defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('article', slots.default?.()),
  });
  const OnlyScheme = defineComponent({
    props: ['colorScheme'],
    setup:
      (props, { slots }) =>
      () =>
        h('article', { 'data-scheme': props.colorScheme }, slots.default?.()),
  });
  const host = document.createElement('div');
  host.innerHTML = await renderToString(h(AIMarkdown, { content: 'Hello', Typography: Bare, colorScheme: 'dark' }));
  const bare = host.firstElementChild as HTMLElement;
  expect(bare.getAttributeNames().sort()).toEqual(['style']);
  expect(bare.style.getPropertyValue('--aimd-font-size-root')).toBe('0.9375rem');
  host.innerHTML = await renderToString(
    h(AIMarkdown, { content: 'Hello', Typography: OnlyScheme, colorScheme: 'dark' })
  );
  expect((host.firstElementChild as HTMLElement).getAttributeNames().sort()).toEqual(['data-scheme', 'style']);
});

test('a shell with kebab-case prop declarations receives the resolved theme', async () => {
  const Shell = defineComponent({
    props: ['font-size', 'color-scheme'],
    setup: (props: Record<string, unknown>) => () => h('article', [props.fontSize, props.colorScheme].join('/')),
  });
  const html = await renderToString(
    h(AIMarkdown, { content: 'Hello', Typography: Shell, fontSize: 18, colorScheme: 'dark' })
  );
  expect(html).toContain('>18px/dark</article>');
});

test('rich components take the streaming state from context, not from a forwarded prop', async () => {
  // An element slot that renders the component without forwarding `streaming`.
  const render = (streaming: boolean) =>
    renderToString(
      h(
        AIMarkdown,
        { content: '![chart](https://example.com/chart.png)', streaming },
        { img: () => h(MarkdownImage, { alt: 'chart', 'data-status': 'generating' }) }
      )
    );
  expect(await render(true)).toContain('data-status="generating"');
  expect(await render(false)).toContain('data-status="error"');
});

test.each(['Typography', 'ExtraStyles'] as const)(
  'allows Fragment as %s without dropping or wrapping content',
  async (field) => {
    const root = { render: () => h(AIMarkdown, { content: '**Hello**', class: 'answer', [field]: Fragment }) };
    const host = document.createElement('div');
    const warnings: string[] = [];
    const app = () => {
      const instance = createSSRApp(root);
      instance.config.warnHandler = (message) => warnings.push(message);
      return instance;
    };
    host.innerHTML = await renderToString(app());
    const strong = host.querySelector('strong');
    expect(strong?.textContent).toBe('Hello');
    expect(host.querySelector('.aimd-typography-root') === null).toBe(field === 'Typography');
    expect(host.querySelector('.answer') === null).toBe(field === 'Typography');
    const client = app();
    client.mount(host);
    try {
      expect(host.querySelector('strong')).toBe(strong);
      expect(warnings).toEqual([]);
    } finally {
      client.unmount();
    }
  }
);

test.each([true, false])(
  'remaps native tags, preserves fragment children and updates the retained prefix with blockMemo %s',
  async (blockMemo) => {
    const overrides = shallowRef<NonNullable<AIMarkdownProps['customComponents']>>({ h1: 'h2', a: Fragment });
    const root = {
      render: () =>
        h(AIMarkdown, {
          content: '# Title\n\n[**link**](/example)',
          streaming: true,
          blockMemo,
          customComponents: overrides.value,
          metadata: { id: 1 },
        }),
    };
    const host = document.createElement('div');
    host.innerHTML = await renderToString(createSSRApp(root));
    expect(host.querySelector('h2')?.outerHTML).toBe('<h2>Title</h2>');
    expect(host.querySelector('a')).toBeNull();
    expect(host.querySelector('strong')?.textContent).toBe('link');
    const app = createSSRApp(root);
    app.mount(host);
    try {
      overrides.value = { h1: 'h3', a: 'a' };
      await nextTick();
      expect(host.querySelector('h3')?.outerHTML).toBe('<h3>Title</h3>');
      expect(host.querySelector('a')?.getAttribute('href')).toBe('/example');
      overrides.value = { h1: undefined };
      await nextTick();
      expect(host.querySelector('h1')?.textContent).toBe('Title');
    } finally {
      app.unmount();
    }
  }
);

test.each([
  ':Typography="Shell" :ExtraStyles="Extra"',
  'v-bind="theme"',
  'v-bind="settings"',
  'v-bind="{ Typography: Shell, ExtraStyles: Extra }"',
])('passes component-valued theme props in a Vue template with %s', async (binding) => {
  const Shell = defineComponent({
    props: { fontSize: String },
    setup:
      (props, { slots }) =>
      () =>
        h('article', { 'data-size': props.fontSize }, slots.default?.()),
  });
  const Extra = defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('aside', slots.default?.()),
  });
  const theme = defineTheme({ Typography: Shell, ExtraStyles: Extra });
  const app = createSSRApp({
    components: { AIMarkdown },
    setup: () => ({ Shell, Extra, theme, settings: ref({ ...theme }) }),
    template: `<AIMarkdown content="Hello" :font-size="18" class="article" ${binding} />`,
  });
  const warn = vi.fn();
  app.config.warnHandler = (message) => warn(message);
  const host = document.createElement('div');
  host.innerHTML = await renderToString(app);
  expect(warn).not.toHaveBeenCalled();
  expect(host.querySelector('article.article[data-size="18px"] > aside > p')?.textContent).toBe('Hello');
});

test('object binding preserves component names after the browser parses an in-DOM template', () => {
  const host = document.createElement('div');
  host.innerHTML = '<ai-markdown v-bind="theme" content="# Hello" :custom-components="overrides"></ai-markdown>';
  const Shell = defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('article', slots.default?.()),
  });
  const Extra = defineComponent({
    setup:
      (_, { slots }) =>
      () =>
        h('aside', slots.default?.()),
  });
  const app = createApp({
    components: { 'ai-markdown': AIMarkdown },
    setup: () => ({
      theme: defineTheme({ Typography: Shell, ExtraStyles: Extra }),
      overrides: { h1: 'h2' },
    }),
  });
  app.mount(host);
  try {
    expect(host.querySelector('article > aside > h2')?.textContent).toBe('Hello');
  } finally {
    app.unmount();
  }
});

test('does not forward legacy component names to the shell or the DOM', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const html = await renderToString(
      h(AIMarkdown, {
        content: 'Hello',
        class: 'answer',
        style: { color: 'red' },
        ...{ typography: 'article', extraStyles: 'aside', 'extra-styles': 'span', extrastyles: 'b' },
      })
    );
    expect(html).toContain('answer');
    expect(html).toContain('color:red');
    expect(html).not.toMatch(/ (?:typography|extra-?styles)=/i);
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('Typography and ExtraStyles'));
  } finally {
    warn.mockRestore();
  }
});
