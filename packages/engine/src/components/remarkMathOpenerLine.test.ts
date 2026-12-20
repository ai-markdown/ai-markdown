import { describe, expect, test } from 'vitest';
import type { Root } from 'mdast';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { buildCoreRemarkPlugins } from './pluginChain';
import { preprocessLaTeX } from '../preprocessors/latex';
import { renderer } from '../preprocessors/mathPreviewProbe';

function displays(markdown: string, math?: boolean) {
  const processor = unified().use(remarkParse).use(buildCoreRemarkPlugins([], math));
  const tree = processor.runSync(processor.parse(markdown)) as Root;
  const out: { meta: unknown; value: string; code: string; container: string[] }[] = [];
  visit(tree, 'math', (node, _index, parent) => {
    const code = (node.data as { hChildren: { children: { value: string }[] }[] }).hChildren[0].children;
    out.push({
      meta: node.meta,
      value: node.value,
      code: code.map((child) => child.value).join(''),
      container: parent ? [parent.type] : [],
    });
  });
  return out;
}

describe('formula text on the opening line of a display in a container', () => {
  test.each([
    ['> $$\\frac{a}{b}\n> \\cdot c\n> $$', 'blockquote'],
    ['- $$\\frac{a}{b}\n  \\cdot c\n  $$', 'listItem'],
    ['1. $$\\frac{a}{b}\r\n   \\cdot c\r\n   $$', 'listItem'],
    ['> - $$\\frac{a}{b}\n>   \\cdot c\n>   $$', 'listItem'],
    ['> > $$\\frac{a}{b}\n> > \\cdot c\n> > $$', 'blockquote'],
  ])('keeps the first line of %j', (source, container) => {
    const [math] = displays(source);
    const nl = source.includes('\r\n') ? '\r\n' : '\n';
    expect(math).toEqual({
      meta: null,
      value: '\\frac{a}{b}' + nl + '\\cdot c',
      code: '\\frac{a}{b}' + nl + '\\cdot c',
      container: [container],
    });
  });

  test('reads the raw line, not the decoded metadata', () => {
    const [math] = displays('> $$\\{a\\} \\\\ b &amp; c\n> d\n> $$');
    expect(math.value).toBe('\\{a\\} \\\\ b &amp; c\nd');
    expect(math.meta).toBeNull();
  });

  test('keeps a formula ending at its opener, a body ending in prose and the next block', () => {
    expect(displays('> $$\\frac{a}{b}\n> $$\n\nAfter')[0].value).toBe('\\frac{a}{b}');
    expect(displays('- $$E = mc^2\n  $$\n- next')[0].value).toBe('E = mc^2');
    const render = renderer();
    const view = render('> $$\\frac{a}{b}\n> \\cdot c\n> $$\n> quoted\n\nAfter $$x$$');
    expect(view.text).toBe('ba⋅cx');
    expect(view.prose).toContain('quoted');
    expect(view.prose).toContain('After');
  });

  test('leaves metadata, a separate opener, an inline pair and code alone', () => {
    expect(displays('> $$ label\n> x\n> $$')[0]).toMatchObject({ meta: 'label', value: 'x' });
    expect(displays('- $$ 公式\n  x\n  $$')[0]).toMatchObject({ meta: '公式', value: 'x' });
    expect(displays('> $$\n> x\n> $$')[0]).toMatchObject({ meta: null, value: 'x' });
    expect(displays('> $$x$$ and $$y$$')).toEqual([]);
    expect(displays('```\n> $$\\frac{a}{b}\n```')).toEqual([]);
    expect(displays('> $$\\frac{a}{b}\n> c\n> $$', false)).toEqual([]);
  });

  test.each([
    '{#eq:1}',
    '{#eq-energy}',
    '{.numbered}',
    '{.推导 #方程-1}',
    '{ #eq:1 .numbered data-name="a b" x=1 }',
    '{width=50%}',
    'class="numbered"',
    'class=numbered',
    "id='eq-1' class=numbered",
    'id=eq-1',
    'equation-1',
    'eq-1',
    '\\label{eq:1}',
  ])('keeps %j in metadata and out of KaTeX', (meta) => {
    const render = renderer();
    for (const [start, next] of [
      ['', '\n'],
      ['> ', '\n> '],
      ['- ', '\r\n  '],
    ]) {
      const source = start + '$$ ' + meta + next + 'x^2' + next + '$$\n\nAfter';
      const text = preprocessLaTeX(source);
      expect(text).toBe(source);
      expect(displays(text)).toMatchObject([{ meta, value: 'x^2', code: 'x^2' }]);
      const result = render(text);
      expect(result).toMatchObject({ displays: 1, text: 'x2', notes: ['x^2'] });
      expect(result.prose).toContain('After');
    }
  });

  test('a line the preprocessor already moved is not added twice', () => {
    const source = '$$\\frac{a}{b}\n\\cdot c\n$$';
    expect(displays(preprocessLaTeX(source))).toEqual([
      { meta: null, value: '\\frac{a}{b}\n\\cdot c', code: '\\frac{a}{b}\n\\cdot c', container: ['root'] },
    ]);
    expect(displays(source)[0].value).toBe('\\frac{a}{b}\n\\cdot c');
  });

  test('every parse builds its own nodes', () => {
    const processor = unified().use(remarkParse).use(buildCoreRemarkPlugins([]));
    const source = '> $$\\frac{a}{b}\n> c\n> $$\n\n> $$ note\n> d\n> $$';
    const first = processor.runSync(processor.parse(source)) as Root;
    const second = processor.runSync(processor.parse(source)) as Root;
    expect(second).toEqual(first);
    const values: unknown[] = [];
    visit(second, 'math', (node) => void values.push([node.meta, node.value]));
    expect(values).toEqual([
      [null, '\\frac{a}{b}\nc'],
      ['note', 'd'],
    ]);
  });
});
