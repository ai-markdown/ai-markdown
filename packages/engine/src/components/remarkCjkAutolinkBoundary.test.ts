/**
 * `remarkCjkAutolinkBoundary` ends a bare URL at fullwidth punctuation.
 * Cases read as source → the links of the default chain's output, each as
 * `[text](href)`, with the paragraph's whole text beside them where it
 * matters.
 */
import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import type { Element, Root as HastRoot, RootContent as HastContent } from 'hast';
import type { Link, Root as MdastRoot } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import remarkCjkAutolinkBoundary from './remarkCjkAutolinkBoundary';
import { buildCoreRehypePlugins, buildCoreRemarkPlugins } from './pluginChain';
import { parseStage, transformStage } from './markdown';
import { sanitizeSchema } from './sanitizeSchema';
import { defaultEnginePlugins } from '../plugins/catalog';
import type { AIMarkdownEnginePlugin } from '../plugins/defs';
import { CATALOG } from './incrementalParse/testPluginCatalog';
import { assertStreamEquivalence } from './incrementalParse/spliceArbiterHarness';

function textOf(node: HastRoot | HastContent): string {
  if (node.type === 'text') return node.value;
  if (node.type === 'element' || node.type === 'root') return node.children.map(textOf).join('');
  return '';
}

function render(markdown: string, enginePlugins: readonly AIMarkdownEnginePlugin[] = []): HastRoot {
  return transformStage(
    parseStage({
      children: markdown,
      remarkPlugins: buildCoreRemarkPlugins(enginePlugins),
      rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, ''),
      remarkRehypeOptions: { allowDangerousHtml: true, clobberPrefix: '' },
    })
  );
}

/** Every link of the rendered output as `[text](href)`. */
function links(markdown: string, enginePlugins: readonly AIMarkdownEnginePlugin[] = []): string[] {
  const out: string[] = [];
  visit(render(markdown, enginePlugins), 'element', (node: Element) => {
    if (node.tagName === 'a') out.push(`[${textOf(node)}](${String(node.properties.href)})`);
  });
  return out;
}

function mdastOf(markdown: string): MdastRoot {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkCjkAutolinkBoundary);
  return processor.runSync(processor.parse(markdown)) as MdastRoot;
}

const A = '[https://example.com](https://example.com)';

describe('remarkCjkAutolinkBoundary — the reported cases', () => {
  test.each<[string, string[]]>([
    ['见 https://example.com/路径，然后', ['[https://example.com/路径](https://example.com/%E8%B7%AF%E5%BE%84)']],
    ['官网是 https://example.com。下一句', [A]],
    [
      '打开 https://example.com/a、https://example.com/b',
      ['[https://example.com/a](https://example.com/a)', '[https://example.com/b](https://example.com/b)'],
    ],
    ['（https://example.com）', [A]],
    ['「https://example.com」', [A]],
    ['访问 www.example.com，然后', ['[www.example.com](http://www.example.com)']],
    ['联系 a@example.com，然后', ['[a@example.com](mailto:a@example.com)']],
    ['See https://example.com, then', [A]],
  ])('%s', (markdown, expected) => {
    expect(links(markdown)).toEqual(expected);
  });

  test('the text of the paragraph is unchanged', () => {
    const markdown = '打开 https://example.com/a、https://example.com/b。完';
    expect(textOf(render(markdown)).trim()).toBe(markdown);
  });
});

describe('remarkCjkAutolinkBoundary — where a URL ends', () => {
  test.each([...'。．，、？！：；（）【】「」『』〈〉《》“”‘’'])('%s ends a URL', (mark) => {
    expect(links(`看 https://example.com/a${mark}后文`)).toEqual(['[https://example.com/a](https://example.com/a)']);
  });

  test.each<[string, string[]]>([
    // ASCII punctuation before the mark leaves the link, as at the end of a URL.
    ['(见 https://example.com)，然后', [A]],
    ['https://example.com.。', [A]],
    ['https://example.com/a_(b)）', ['[https://example.com/a_(b)](https://example.com/a_(b))']],
    // CJK inside the URL stays, up to the first mark.
    ['https://例え.jp/パス。次', ['[https://例え.jp/パス](https://%E4%BE%8B%E3%81%88.jp/%E3%83%91%E3%82%B9)']],
    // The text after the mark is scanned again.
    ['https://example.com，另见https://example.org/x。', [A, '[https://example.org/x](https://example.org/x)']],
    ['https://example.com，或www.example.org', [A]],
    ['https://example.com，www.example.org。', [A, '[www.example.org](http://www.example.org)']],
    ['https://example.com，邮箱：a@example.org。', [A, '[a@example.org](mailto:a@example.org)']],
    ['https://example.com，xhttps://example.org', [A]],
    // A host without a dot is a link, as it is on its own.
    ['https://example.com，https://localhost:3000，完', [A, '[https://localhost:3000](https://localhost:3000)']],
    ['https://example.com，https://例え.jp。', [A, '[https://例え.jp](https://%E4%BE%8B%E3%81%88.jp)']],
    // The parser would link the bare `www` here; the pass does not.
    ['https://example.com，www.，完', [A]],
    ['https://example.com，a@example.org1', [A]],
    // Nothing to cut.
    ['https://example.com/路径', ['[https://example.com/路径](https://example.com/%E8%B7%AF%E5%BE%84)']],
  ])('%s', (markdown, expected) => {
    expect(links(markdown)).toEqual(expected);
  });

  test.each([
    '<https://example.com，然后>',
    '[https://example.com，然后](https://example.com，然后)',
    '[www.example.com，然后](http://www.example.com，然后)',
    '[站点，这里](https://example.com)',
  ])('an explicit link keeps its extent: %s', (markdown) => {
    expect(links(markdown)).toHaveLength(1);
    expect(links(markdown)[0]).toContain('，');
  });

  test('links in a table cell, a heading and a list item are cut too', () => {
    const markdown =
      '# 见 https://example.com。\n\n- 见 https://example.com，\n\n| a |\n| - |\n| https://example.com、 |\n';
    expect(links(markdown)).toEqual([A, A, A]);
  });

  test('the default display plugins see the returned text as text', () => {
    expect(links('见 https://example.com，然后abc', defaultEnginePlugins)).toEqual([A]);
    expect(textOf(render('见 https://example.com，然后abc', defaultEnginePlugins)).trim()).toBe(
      '见 https://example.com，然后 abc'
    );
  });
});

describe('remarkCjkAutolinkBoundary — the tree', () => {
  test('each piece carries its exact source position', () => {
    const markdown = '打开 https://example.com/a、https://example.com/b。完';
    const paragraph = mdastOf(markdown).children[0];
    if (paragraph.type !== 'paragraph') throw new Error('expected a paragraph');
    expect(paragraph.children.map((child) => child.type)).toEqual(['text', 'link', 'text', 'link', 'text']);
    for (const child of paragraph.children) {
      const { start, end } = child.position!;
      const source = markdown.slice(start.offset, end.offset);
      expect(source).toBe(
        child.type === 'link' ? (child.children[0] as { value: string }).value : (child as { value: string }).value
      );
      expect(start.column).toBe(start.offset! + 1);
      expect(end.column).toBe(end.offset! + 1);
      if (child.type === 'link') expect(child.children[0].position).toEqual(child.position);
      // Distinct objects: the splice path shifts each node's position in place.
      if (child.type === 'link') expect(child.children[0].position).not.toBe(child.position);
    }
  });

  test('the original link is replaced, not mutated, and a second run changes nothing', () => {
    const processor = unified().use(remarkParse).use(remarkGfm);
    const tree = processor.runSync(processor.parse('见 https://example.com，然后')) as MdastRoot;
    const paragraph = tree.children[0];
    if (paragraph.type !== 'paragraph') throw new Error('expected a paragraph');
    const before = paragraph.children[1] as Link;
    const snapshot = structuredClone(before);
    remarkCjkAutolinkBoundary()(tree);
    expect(paragraph.children[1]).not.toBe(before);
    expect(before).toEqual(snapshot);
    const once = structuredClone(tree);
    remarkCjkAutolinkBoundary()(tree);
    expect(tree).toEqual(once);
  });

  test('a positionless literal, as the parser’s text pass makes, is cut', () => {
    const tree: MdastRoot = {
      type: 'root',
      children: [
        {
          type: 'paragraph',
          children: [
            {
              type: 'link',
              title: null,
              url: 'http://www.example.com，后',
              children: [{ type: 'text', value: 'www.example.com，后' }],
            },
          ],
        },
      ],
    };
    remarkCjkAutolinkBoundary()(tree);
    expect((tree.children[0] as { children: unknown[] }).children).toEqual([
      {
        type: 'link',
        title: null,
        url: 'http://www.example.com',
        children: [{ type: 'text', value: 'www.example.com' }],
      },
      { type: 'text', value: '，后' },
    ]);
  });

  test('the chain runs the pass in every selection, before the other transformers', () => {
    for (const selection of [[], defaultEnginePlugins]) {
      const shape = buildCoreRemarkPlugins(selection).map((entry) => (Array.isArray(entry) ? entry[0] : entry));
      expect(shape.indexOf(remarkCjkAutolinkBoundary)).toBe(2);
    }
  });
});

describe('remarkCjkAutolinkBoundary — streaming', () => {
  test.each(['baseline', 'defaults-all-on'])('char-granular frames equal a full parse (%s)', (label) => {
    const config = CATALOG.find((entry) => entry.label === label)!;
    const doc =
      '官网是 https://example.com。下一句\n\n打开 https://example.com/a、https://example.com/b，\n或（www.example.com）。\n\n| 表 |\n| - |\n| 见 https://example.com/路径，然后 |\n';
    const frames: string[] = [];
    for (let i = 1; i <= doc.length; i++) frames.push(doc.slice(0, i));
    const stats = assertStreamEquivalence('cjk autolink boundary', frames, config);
    expect(stats.incrementalFrames).toBeGreaterThan(0);
  });
});

/** A paragraph's inline content as `text` and `[text](url)` items, adjacent
 *  text joined. `null` when the paragraph holds anything else. */
function inline(markdown: string, cutting: boolean): string[] | null {
  const processor = unified().use(remarkParse).use(remarkGfm);
  if (cutting) processor.use(remarkCjkAutolinkBoundary);
  const paragraph = (processor.runSync(processor.parse(markdown)) as MdastRoot).children[0];
  if (paragraph?.type !== 'paragraph') return null;
  const out: string[] = [];
  let text = '';
  for (const child of paragraph.children) {
    if (child.type === 'text') text += child.value;
    else if (child.type === 'link' && child.children.length === 1 && child.children[0].type === 'text') {
      if (text) out.push(text);
      text = '';
      out.push(`[${child.children[0].value}](${child.url})`);
    } else return null;
  }
  if (text) out.push(text);
  return out;
}

describe('remarkCjkAutolinkBoundary — a run after a mark is linked as the parser links it alone', () => {
  const PREFIX = 'https://example.com，';
  const HEAD = '[https://example.com](https://example.com)';

  /**
   * The oracle is the parser itself. `PREFIX + run` parses to one link and,
   * after it, the punctuation GFM left out. The part of the run inside the
   * link must come out of the pass as the parser reads it alone after a
   * mark. Returns whether the run was compared: not when it holds markup,
   * a character reference (the parser decodes it, a literal does not), or
   * the bare `www` the parser links and the pass deliberately does not.
   */
  const agrees = (run: string): boolean => {
    const plain = inline(PREFIX + run, false);
    const cutting = inline(PREFIX + run, true);
    if (!plain || !cutting || plain.length > 2 || /&[a-z]+;/i.test(run)) return false;
    const whole = /^\[(.*)\]\(.*\)$/s.exec(plain[0])?.[1];
    if (!whole?.startsWith(PREFIX)) return false;
    const alone = inline(`，${whole.slice(PREFIX.length)}`, false);
    if (!alone || alone.some((item) => /^\[www\]\(/i.test(item))) return false;
    const expected = [...alone];
    if (plain[1] !== undefined) {
      if (expected.at(-1)!.startsWith('[')) expected.push(plain[1]);
      else expected[expected.length - 1] += plain[1];
    }
    expect(cutting).toEqual([HEAD, ...expected]);
    return true;
  };

  test.each([
    'https://例え.jp',
    'https://例え.jp/パス.',
    'https://localhost',
    'https://localhost:8080/a_(b))',
    'https://a_b.example.com',
    'https://example.a_b.com',
    'https://-a.example.com',
    'https://example.com/a&amp',
    'https://example.com/a\'"',
    'https://example.com/a}',
    'https://example.com/a~',
    'https://example.com/(a).)',
    'https://example.com/(a)).',
    '另见https://example.org/x.',
    'xhttps://example.org',
    'www.example.org/a.',
    'xwww.example.org',
    '或www.example.org',
    '(www.例え.jp)',
    '(www.example.org',
    '(www.:a@b.coa',
    'www.(})',
    'www.a/(b.).)',
    'https://example.org/(b.).)',
    'www.a',
    'www.a.',
    '邮箱a@example.org',
    'a@example.org1',
    'a@example.org-',
    'a@example.o_g',
    '/a@example.org',
    'a.b+c@example.co.uk.',
    'https://example.org/a@example.org',
    'a@example.org/https://example.org',
    'HTTPS://EXAMPLE.ORG/A',
    '😀https://example.org😀www.example.org',
  ])('%s', (run) => {
    expect(agrees(run)).toBe(true);
  });

  test('generated runs', () => {
    const atoms = [
      ...'abzwWhH019.-/:@+,;!?()\'"=#%}{_*~&]|$^',
      ...'中え😀é',
      ...[
        'http://',
        'https://',
        'HTTP://',
        'www.',
        'WWW.',
        'example.com',
        'a@b.co',
        '.org',
        '&lt',
        'localhost',
        'a_b.c',
      ],
    ];
    const run = fc.array(fc.constantFrom(...atoms), { minLength: 1, maxLength: 16 }).map((parts) => parts.join(''));
    let compared = 0;
    fc.assert(
      fc.property(run, (value) => {
        if (agrees(value)) compared++;
      }),
      { numRuns: 20000, seed: 20261204 }
    );
    // Most runs are compared; the rest hold markup and are skipped.
    expect(compared).toBeGreaterThan(15000);
  }, 60_000);

  test('a 200,000-character link is cut in linear time', () => {
    const transform = remarkCjkAutolinkBoundary();
    const fastest = (build: (count: number) => string, count: number): number => {
      const value = `https://example.com，${build(count)}`;
      let best = Infinity;
      for (let sample = 0; sample < 5; sample++) {
        const link: Link = { type: 'link', title: null, url: value, children: [{ type: 'text', value }] };
        const tree: MdastRoot = { type: 'root', children: [{ type: 'paragraph', children: [link] }] };
        const start = performance.now();
        transform(tree);
        best = Math.min(best, performance.now() - start);
      }
      return best;
    };
    for (const build of [
      (count: number) => `${'!'.repeat(count)}x`,
      (count: number) => `https://a/${'('.repeat(count / 2)}${')'.repeat(count / 2)}`,
      (count: number) => `${'https://a.b_c,'.repeat(count / 14)})`,
      (count: number) => `${'&amp;'.repeat(count / 5)}x`,
      (count: number) => 'https://a.b/x，'.repeat(count / 14),
    ]) {
      // Eight times the input, with room for timer jitter and slower CI workers.
      expect(fastest(build, 200_000)).toBeLessThan(Math.max(40, 24 * fastest(build, 25_000)));
    }
  });

  test('several runs, each on its own', () => {
    const runs = ['https://例え.jp/a', '另见https://localhost.', '邮箱a@example.org', '(www.example.org)'];
    const expected: string[] = [];
    for (const item of runs.flatMap((run) => inline(`，${run}`, false)!)) {
      const last = expected.at(-1);
      if (last !== undefined && !last.startsWith('[') && !item.startsWith('['))
        expected[expected.length - 1] = last + item;
      else expected.push(item);
    }
    expect(inline(PREFIX + runs.join('，'), true)).toEqual([HEAD, ...expected]);
  });
});
