import type { Element, Root } from 'hast';
import katex from 'katex';
import upstream, { type Options } from 'rehype-katex';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { describe, expect, test, vi } from 'vitest';
import rehypeKatex, { rehypeKatex as named } from './index';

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

function run(plugin: typeof upstream, children: Element[], options?: Options) {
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

test('a space within an operator leaves the visible formula beside the MathML', () => {
  const { tree, messages } = run(named, [marker('x‼'), marker('y')]);
  expect(messages).toEqual([]);
  for (const katexSpan of tree.children as Element[])
    expect(katexSpan.children.map((child) => (child as Element).properties.className)).toEqual([
      ['katex-mathml'],
      ['katex-html'],
    ]);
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

describe('macro lifetime', () => {
  const define = marker('\\gdef\\docname{A}\\docname');
  const read = marker('\\docname');

  test('a processor shares definitions within one document and resets them for the next', () => {
    const macros = Object.freeze({ '\\seed': 'S' });
    const processor = unified().use(rehypeKatex, { macros });
    const render = (children: Element[]) => {
      const file = new VFile();
      const tree: Root = { type: 'root', children: structuredClone(children) };
      processor.runSync(tree, file);
      return { tree, messages: file.messages };
    };
    const first = render([define, read, marker('\\seed')]);
    expect(first.messages).toHaveLength(0);
    expect(first.tree.children).toMatchObject(Array(3).fill({ properties: { className: ['katex'] } }));
    expect(render([read, marker('\\seed')]).messages).toMatchObject([{ ruleId: 'parseerror' }]);
    expect(macros).toEqual({ '\\seed': 'S' });
  });

  test('global definitions cannot replace caller macros on a reused processor', () => {
    const macros = { '\\RR': '\\mathbb{R}' };
    const processor = unified().use(rehypeKatex, { macros });
    const render = (value: string) => processor.runSync({ type: 'root', children: [marker(value)] });
    const before = render('\\RR');
    render('\\gdef\\RR{B}\\RR');
    expect(render('\\RR')).toEqual(before);
    expect(macros).toEqual({ '\\RR': '\\mathbb{R}' });
  });

  test('shared scope preserves upstream persistence when explicitly requested', () => {
    const macros = {};
    const processor = unified().use(rehypeKatex, { macros, macroScope: 'shared' });
    processor.runSync({ type: 'root', children: [structuredClone(define)] });
    const file = new VFile();
    processor.runSync({ type: 'root', children: [structuredClone(read)] }, file);
    expect(file.messages).toHaveLength(0);
    expect(Object.hasOwn(macros, '\\docname')).toBe(true);
  });

  test('without a macro map formulas stay independent, as in the engine', () => {
    expect(run(rehypeKatex, [define, read]).messages).toMatchObject([{ ruleId: 'parseerror' }]);
  });
});

test.each([
  ['null prototype', Object.create(null)],
  ['invalid toString', { toString: 'invalid' }],
  ['invalid name', Object.assign(new Error('failure'), { name: null })],
  [
    'throwing getter',
    Object.defineProperty(new Error(), 'name', {
      get() {
        throw new Error('invalid');
      },
    }),
  ],
] as const)('a callback throwing a value with %s does not interrupt the document', (_, value) => {
  const { tree, messages } = run(rehypeKatex, [marker('\\href{https://example.org}{x}'), marker('y')], {
    trust() {
      throw value;
    },
  });
  expect(messages).toMatchObject([{ ruleId: 'error', fatal: false, cause: expect.any(Error) }]);
  expect(tree.children).toMatchObject([
    { properties: { className: ['katex-error'], title: expect.stringMatching(/.+/) } },
    { properties: { className: ['katex'] } },
  ]);
});

test('detached inline and nested markers do not add diagnostics for a valid fence', () => {
  const pre: Element = {
    ...fence,
    children: [
      marker('x^{', 'language-math'),
      marker('2}'),
      { type: 'element', tagName: 'span', properties: {}, children: [marker('y^{'), marker('3}')] },
    ],
  };
  const { tree, messages } = run(rehypeKatex, [pre, marker('z')]);
  expect(messages).toHaveLength(0);
  expect(tree.children).toMatchObject([
    { properties: { className: ['katex-display'] } },
    { properties: { className: ['katex'] } },
  ]);
});

test('a replaced fence invokes its trust callback only once', () => {
  const trust = vi.fn(() => false);
  const pre = { ...fence, children: [marker('x', 'language-math'), marker('\\href{https://example.org}{y}')] };
  run(rehypeKatex, [pre], { trust });
  expect(trust).toHaveBeenCalledTimes(1);
});

test('a callback removing its own marker cannot overwrite an unrelated sibling', () => {
  const sibling = marker('keep', 'language-js');
  const tree: Root = { type: 'root', children: [marker('\\href{https://example.org}{x}'), sibling] };
  rehypeKatex({
    trust() {
      tree.children.shift();
      return false;
    },
  })(tree, new VFile());
  expect(tree.children).toEqual([sibling]);
});

test('undefined settings are omitted and plugin options do not reach KaTeX', () => {
  const render = vi.spyOn(katex, 'renderToString');
  try {
    const tree: Root = { type: 'root', children: [marker('x')] };
    rehypeKatex({ macroScope: 'document', output: undefined, strict: undefined, macros: undefined, fleqn: false })(
      tree,
      new VFile()
    );
    expect(render.mock.calls[0][1]).toStrictEqual({ fleqn: false, displayMode: false, throwOnError: true });
  } finally {
    render.mockRestore();
  }
});
