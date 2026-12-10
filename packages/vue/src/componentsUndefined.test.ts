import { expect, test } from 'vitest';
import { createSSRApp, h } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { AIMarkdown } from './AIMarkdown';
import { createMarkdownCodeBlock } from './rich/code';

const FENCE = '```';
const CONTENT = [
  '# Title',
  '',
  `${FENCE}mermaid`,
  'graph TD; A-->B',
  FENCE,
  '',
  `${FENCE}js`,
  'const a = 1;',
  FENCE,
].join('\n');
const render = (extra: Record<string, unknown> = {}) =>
  renderToString(createSSRApp({ render: () => h(AIMarkdown, { content: CONTENT, documentId: 'test', ...extra }) }));

test('a component set to undefined renders like an absent map', async () => {
  expect(await render({ customComponents: { pre: undefined, h1: undefined } })).toBe(await render());
});

test('a renderer set to undefined keeps the built-in one; false turns it off', async () => {
  const withCode = (options: Parameters<typeof createMarkdownCodeBlock>[0]) =>
    render({ customComponents: { pre: createMarkdownCodeBlock(options) } });
  const builtIn = await withCode({});
  expect(await withCode({ renderers: { mermaid: undefined } as never })).toBe(builtIn);
  expect(await withCode({ renderers: { mermaid: false } })).not.toBe(builtIn);
});
