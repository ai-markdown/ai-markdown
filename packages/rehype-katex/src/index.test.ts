import type { Element, Root } from 'hast';
import katex from 'katex';
import upstream from 'rehype-katex';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { describe, expect, test, vi } from 'vitest';
import rehypeKatex, { rehypeKatex as named, type Options } from './index';

function marker(value: string, className = 'math-inline'): Element {
  return {
    type: 'element',
    tagName: 'code',
    properties: { className: [className] },
    position: { start: { line: 1, column: 1 }, end: { line: 1, column: 10 } },
    children: [{ type: 'text', value }],
  };
}

const fence: Element = {
  type: 'element',
  tagName: 'pre',
  properties: {},
  children: [marker('x^2\n', 'language-math')],
};

function run(plugin: typeof rehypeKatex, children: Element[], options?: Options) {
  const tree: Root = { type: 'root', children: structuredClone(children) };
  const file = new VFile();
  unified().use(plugin, options).runSync(tree, file);
  return { tree, messages: file.messages };
}

describe('same KaTeX, same serialized tree as rehype-katex 7.0.1', () => {
  const cases: [string, Element[], Options?][] = [
    ['inline and display', [marker('x^2'), marker('\\frac{1}{2}', 'math-display')]],
    ['fence and next sibling', [fence, marker('x+y')]],
    ['unrelated code', [marker('<script>', 'language-js')]],
    ['invalid then valid', [marker('x^{'), marker('y')]],
    ['HTML only', [marker('\\alpha')], { output: 'html' }],
    ['MathML only', [marker('x')], { output: 'mathml' }],
    ['macros', [marker('\\R')], { macros: { '\\R': '\\mathbb{R}' } }],
    ['untrusted link', [marker('\\href{https://example.com}{x}')]],
  ];

  test.each(cases)('%s', (_, nodes, options) => {
    const actual = run(rehypeKatex, nodes, options);
    const expected = run(upstream, nodes, options);
    expect(JSON.stringify(actual.tree)).toBe(JSON.stringify(expected.tree));
    expect(actual.messages.map(String)).toEqual(expected.messages.map(String));
  });
});

test('exports one plugin and replaces a math fence with a positionless display span', () => {
  expect(named).toBe(rehypeKatex);
  const { tree } = run(rehypeKatex, [fence]);
  expect(tree.children).toMatchObject([{ tagName: 'span', properties: { className: ['katex-display'] } }]);
  expect(tree.children[0].position).toBeUndefined();
});

test('reports the source position and keeps rendering siblings after a parse error', () => {
  const bad = marker('x^{');
  const { tree, messages } = run(rehypeKatex, [bad, marker('y')]);
  expect(messages).toHaveLength(1);
  expect(messages[0]).toMatchObject({
    source: 'rehype-katex',
    ruleId: 'parseerror',
    fatal: false,
    place: bad.position,
    reason: 'Could not render math with KaTeX',
  });
  expect(tree.children).toMatchObject([
    { properties: { className: ['katex-error'] } },
    { properties: { className: ['katex'] } },
  ]);
});

test('a second failure leaves TeX as text with the original error and requested color', () => {
  const render = vi.spyOn(katex, 'renderToString').mockImplementation(() => {
    throw new Error('bad input');
  });
  try {
    const value = '<img src="x">';
    const { tree, messages } = run(rehypeKatex, [marker(value)], { errorColor: '#123456' });
    expect(render).toHaveBeenCalledTimes(2);
    expect(render.mock.calls[1][1]).toMatchObject({ strict: 'ignore', throwOnError: false });
    expect(messages[0].ruleId).toBe('error');
    expect(tree.children).toEqual([
      {
        type: 'element',
        tagName: 'span',
        properties: { className: ['katex-error'], style: 'color:#123456', title: 'Error: bad input' },
        children: [{ type: 'text', value }],
      },
    ]);
  } finally {
    render.mockRestore();
  }
});

test('a second marker under an already replaced pre cannot replace a later unrelated sibling', () => {
  const pre: Element = {
    ...fence,
    children: [marker('x', 'language-math'), marker('y', 'language-math')],
  };
  const sibling = marker('keep', 'language-js');
  const { tree } = run(rehypeKatex, [pre, sibling]);
  expect(tree.children).toHaveLength(2);
  expect(tree.children[1]).toEqual(sibling);
});

test('a non-Error thrown by a callback is reported without losing the next formula', () => {
  const { tree, messages } = run(rehypeKatex, [marker('\\href{https://example.com}{x}'), marker('y')], {
    trust() {
      throw 'callback failed';
    },
  });
  expect(messages[0].cause).toMatchObject({ message: 'callback failed' });
  expect(tree.children).toMatchObject([
    { properties: { className: ['katex-error'], title: 'callback failed' } },
    { properties: { className: ['katex'] } },
  ]);
});

test('a fence passed as the entire tree has no parent in which to replace it', () => {
  const tree = structuredClone(fence);
  const file = new VFile();
  // @ts-expect-error JavaScript callers can pass a HAST fragment instead of a Root.
  unified().use(rehypeKatex).runSync(tree, file);
  expect(tree).toEqual(fence);
  expect(file.messages).toEqual([]);
});
