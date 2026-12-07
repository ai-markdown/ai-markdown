import { expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { AIMarkdown } from '@ai-markdown/react';
import { createMarkdownCodeBlock } from './code';

const FENCE = '```';
const CONTENT = [`${FENCE}mermaid`, 'graph TD; A-->B', FENCE, '', `${FENCE}js`, 'const a = 1;', FENCE].join('\n');
const render = (options: Parameters<typeof createMarkdownCodeBlock>[0]) =>
  renderToString(<AIMarkdown content={CONTENT} customComponents={{ pre: createMarkdownCodeBlock(options) }} />);

test('a renderer set to undefined keeps the built-in one; false turns it off', () => {
  const builtIn = render({});
  expect(render({ renderers: { mermaid: undefined } as never })).toBe(builtIn);
  expect(render({ renderers: { js: undefined } as never })).toBe(builtIn);
  expect(render({ renderers: { mermaid: false } })).not.toBe(builtIn);
});
