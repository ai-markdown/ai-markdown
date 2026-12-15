// @vitest-environment jsdom
import { renderToString } from '@vue/server-renderer';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp, createSSRApp, h, nextTick, ref, shallowRef, type App } from 'vue';
import { AIMarkdown } from '../AIMarkdown';
import { AIMarkdownBehaviorsProvider } from '../context';
import {
  createMarkdownCodeBlock,
  type CodeBlockOptions,
  type CodeRendererInput,
  type DiagramEngineLoader,
} from './code';
import { createMarkdownCodeBlock as createPlain } from './code-plain';
import { createMarkdownCodeBlock as createIndependent } from './code-independent';

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  app = undefined;
});

const settle = async () => {
  for (let i = 0; i < 16; i++) await nextTick();
};

test('the selected group supplies defaults, labels and highlighting without resetting local expansion', async () => {
  const label = ref('Copy source');
  const outer: CodeBlockOptions = {
    defaultExpanded: false,
    formatJson: true,
    labels: () => ({ copy: label.value }),
    languageFormat: (name) => 'group-' + name,
  };
  const inner = shallowRef<CodeBlockOptions>();
  const highlight = (text: string, language: string) => h('i', { 'data-language': language }, text);
  const inherited = createPlain({ highlight, labels: undefined });
  const explicit = createPlain({
    highlight,
    defaultExpanded: true,
    formatJson: false,
    labels: { copy: 'Own' },
    languageFormat: () => 'own',
  });
  const markdown = (pre: typeof inherited) =>
    h(AIMarkdown, {
      content: '```json\n{"n":1}\n```',
      customComponents: { pre },
    });
  const Root = {
    render: () =>
      h(AIMarkdownBehaviorsProvider, { value: { codeBlock: outer } }, () =>
        h(AIMarkdownBehaviorsProvider, { value: inner.value ? { codeBlock: inner.value } : {} }, () => [
          markdown(inherited),
          markdown(explicit),
        ])
      ),
  };
  const host = document.createElement('div');
  host.innerHTML = await renderToString(createSSRApp(Root));
  const copies = () =>
    Array.from(host.querySelectorAll('.aimd-toolbar button:first-of-type'), (button) => button.textContent);
  const sources = () => Array.from(host.querySelectorAll('code'), (el) => el.textContent);
  const languages = () => Array.from(host.querySelectorAll('i'), (el) => el.dataset.language);
  const expansion = () =>
    Array.from(host.querySelectorAll('[aria-expanded]'), (button) => button.getAttribute('aria-expanded'));
  expect(copies()).toEqual(['Copy source', 'Own']);
  expect(languages()).toEqual(['group-json', 'own']);
  expect(expansion()).toEqual(['false', 'true']);
  expect(sources()[0]).toContain('"n": 1');
  expect(sources()[1]).toContain('{"n":1}');
  app = createSSRApp(Root);
  app.mount(host);
  await settle();
  label.value = 'New label';
  await nextTick();
  expect(copies()).toEqual(['New label', 'Own']);
  const first = host.querySelector('.aimd-code');
  inner.value = { defaultExpanded: true };
  await nextTick();
  expect(copies()).toEqual(['Copy code', 'Own']);
  expect(sources()[0]).toEqual(sources()[1]);
  expect(languages()).toEqual(['json', 'own']);
  expect(expansion()).toEqual(['false', 'true']);
  inner.value = {
    highlighter: {
      languageFormat: (name) => name.toUpperCase(),
      highlight: ({ language }) => ({ tokens: [{ text: 'adapter-' + language }] }),
    },
  };
  await settle();
  expect(sources()).toEqual(['adapter-JSON', 'adapter-JSON']);
  inner.value = undefined;
  await settle();
  expect(host.querySelector('.aimd-code')).toBe(first);
  expect(languages()).toEqual(['group-json', 'own']);
  expect(copies()).toEqual(['New label', 'Own']);
});

test('engine selection follows the active group and explicit false wins even over a language renderer', async () => {
  const host = document.createElement('div');
  const loader = (name: string): DiagramEngineLoader =>
    vi.fn(async () => ({
      kind: 'svg' as const,
      render: async () => ({ svg: `<svg data-engine="${name}"/>` }),
    }));
  const one = loader('one'),
    two = loader('two');
  const inherited = shallowRef<CodeBlockOptions>({ mermaidEngine: one, mermaidIntervalMs: 0 });
  const custom = (input: CodeRendererInput) =>
    h('output', [input.language, input.code, String(input.active)].join('/'));
  const blocks = [
    createMarkdownCodeBlock({ renderers: { mermaid: undefined } }),
    createPlain(),
    createPlain({ renderers: { ' MERMAID ': custom } }),
    createIndependent({ mermaidEngine: two }),
    createMarkdownCodeBlock({ mermaidEngine: false, renderers: { mermaid: custom } }),
    createMarkdownCodeBlock({ renderers: { mermaid: false } }),
  ];
  app = createApp({
    render: () =>
      h(AIMarkdownBehaviorsProvider, { value: { codeBlock: inherited.value } }, () =>
        blocks.map((pre) => h(AIMarkdown, { content: '```mermaid\nflow\n```', customComponents: { pre } }))
      ),
  });
  app.mount(host);
  await settle();
  const views = () =>
    Array.from(
      host.querySelectorAll('.aimd-code'),
      (block) =>
        block.querySelector('svg')?.dataset.engine ??
        block.querySelector('output')?.textContent ??
        block.querySelector('code')?.textContent
    );
  expect(views()).toEqual(['one', 'flow\n', 'mermaid/flow\n/true', 'two', 'flow\n', 'flow\n']);
  inherited.value = { mermaidEngine: false };
  await settle();
  expect(views()).toEqual(['flow\n', 'flow\n', 'flow\n', 'two', 'flow\n', 'flow\n']);
  inherited.value = { mermaidEngine: two };
  await settle();
  expect(views()[0]).toBe('two');
  inherited.value = { mermaidEngine: one };
  await settle();
  expect(views()[0]).toBe('one');
  expect(one).toHaveBeenCalledTimes(2);
});
