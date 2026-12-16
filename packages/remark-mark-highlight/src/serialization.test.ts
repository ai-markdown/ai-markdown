import { describe, expect, test } from 'vitest';
import { gfmStrikethroughToMarkdown } from 'mdast-util-gfm-strikethrough';
import { defaultHandlers, toMarkdown, type Options } from 'mdast-util-to-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { markHighlightToMarkdown, remarkMarkHighlight } from './index.js';

// A string can be stable after losing a mark. Compare the complete trees,
// ignoring only offsets, which change when a marker or escape changes.
const structure = (node: unknown) => JSON.stringify(node, (key, value) => (key === 'position' ? undefined : value));

function processor(options: Options = {}) {
  return unified().use(remarkParse).use(remarkMarkHighlight).use(remarkStringify, options);
}

function roundTrip(md: ReturnType<typeof processor>, source: string) {
  const tree = md.parse(source);
  const original = structure(tree);
  expect(original).toContain('"type":"mark"');
  const output = md.stringify(tree);
  expect(structure(md.parse(output)), source + ' → ' + output).toBe(original);
  return output.trimEnd();
}

describe('mark serialization', () => {
  test.each([
    '**==_~~z~~*中==b==*_==**',
    '_==*a ~~b~~*==_',
    '~~_==*a*==_~~',
    '~~*==*_「重点」_*==*~~',
    '[~~*_==*_x_*==_*~~](/)',
  ])('preserves marks and attention inside and around GFM strikethrough in %s', (source) => {
    // 2.0.0 called the handler directly. 2.0.1 also exposes attention.
    // Exercise both paths even if the host deduplicates the two versions.
    const handler = gfmStrikethroughToMarkdown().handlers!.delete!;
    for (const del of [handler, handler.bind(null)]) {
      const md = unified()
        .use(remarkParse)
        .use(remarkGfm)
        .use(remarkMarkHighlight)
        .use(remarkStringify, { handlers: { delete: del } });
      roundTrip(md, source);
    }
  });

  test('preserves nested emphasis inside a highlighted link label', () => {
    roundTrip(processor(), '[*==_*「重点」*_==*](/)');
  });

  test.each([
    ['_==*x*==_', '*==_x_==*'],
    ['_==*a* = b==_', '*==_a_ \\= b==*'],
    ['__==**x**==__', '**==__x__==**'],
    ['_==**bold**==_', '*==**bold**==*'],
    ['==*italic* & **bold**==', '==*italic* & **bold**=='],
    ['*a* _==*b*==_ ==*c*== *d*', '*a* *==_b_==* ==*c*== *d*'],
  ])('preserves nesting and scopes marker changes in %s', (source, expected) => {
    expect(roundTrip(processor(), source)).toBe(expected);
  });

  test.each(['*', '_'] as const)('respects the %s emphasis preference outside conflicting spans', (emphasis) => {
    for (const strong of ['*', '_'] as const) {
      const md = processor({ emphasis, strong });
      for (const source of [
        '*==___x___==*',
        '*==(***x***)==*',
        '*==_x_==*',
        '___==**x**==___',
        '**_==*x*==_**',
        '_==左*x*右==_',
        '_周==左*x*右==边_',
        '_==*a* [x](u) `=` **b**==_',
        '_==*x*\n*y*==_',
        '_==*x*==_ and **==__y__==**',
      ]) {
        roundTrip(md, source);
      }
      expect(md.stringify(md.parse('*other* **text**'))).toBe(
        emphasis + 'other' + emphasis + ' ' + strong.repeat(2) + 'text' + strong.repeat(2) + '\n'
      );
    }
  });

  test('round-trips nested attention across punctuation, text and both mark boundaries', () => {
    const md = processor();
    const delimiters = ['*', '_', '**', '__', '***', '___'];
    const surrounds = [
      ['', ''],
      ['a ', ' b'],
      ['a ', ''],
      ['', ' b'],
      ['周', '边'],
      ['(', ')'],
    ] as const;
    const spans = delimiters.flatMap((delimiter) =>
      surrounds.map(([left, right]) => ({
        wrap: (body: string) => delimiter + left + body + right + delimiter,
        inside: (text: string) => left + delimiter + text + delimiter + right,
      }))
    );
    const failures: string[] = [];
    let checked = 0;
    for (const outer of spans) {
      for (const inner of spans) {
        for (const text of ['x', '中', 'a b']) {
          const source = outer.wrap('==' + inner.inside(text) + '==');
          const tree = md.parse(source);
          const parsed = structure(tree);
          // Some combinations are literal text under Markdown flanking rules.
          if (!parsed.includes('"type":"mark"')) continue;
          checked++;
          const output = md.stringify(tree);
          if (structure(md.parse(output)) !== parsed) failures.push(source + ' → ' + output);
        }
      }
    }
    expect(checked).toBe(3120);
    expect(failures).toEqual([]);
  });

  test('keeps adjacent or nested runs separate at both ends of a highlight', () => {
    for (const emphasis of ['*', '_'] as const) {
      for (const strong of ['*', '_'] as const) {
        const md = processor({ emphasis, strong });
        for (const source of [
          '_==_i_*(*==_',
          '_==_i_*[*==_',
          '_==_中_*_a*==_',
          '_==_𐐀_*(*==_',
          '___==x==*𐐀*___',
          '_==_i_*[](/u)test*==_',
          '_==_i_*`c`test*==_',
          '__==__i__**(**==__',
          '_==_ab*cd*_==_',
          '__==__ab**cd**__==__',
          '___==x==*e*___',
          '***==中==_i_***',
          '___==a **z**==_i____',
        ]) {
          const output = roundTrip(md, source);
          expect(roundTrip(md, output)).toBe(output);
        }
      }
    }
  });

  test('preserves deeply mixed runs, literal markers and required escapes with every marker preference', () => {
    for (const emphasis of ['*', '_'] as const) {
      for (const strong of ['*', '_'] as const) {
        const md = processor({ emphasis, strong });
        for (const source of [
          '___==***a**e*==___',
          '_==_a*_a*_==_',
          '_==*_a****_a***==_',
          '__*==a==*a_**__',
          '___*e*==word**=testword**(==(___',
          '___==漢字 🐈**=testa=b**\\===_i____',
          '___*e*==a=b*=test[](/url)*!==\\=___',
          '_==*a*==_ [a](https://a.test/?a=b) `\\_b`',
        ]) {
          const tree = md.parse(source);
          // Some parser versions read unusual runs as ordinary text.
          if (!structure(tree).includes('"type":"mark"')) continue;
          const output = roundTrip(md, source);
          expect(roundTrip(md, output)).toBe(output);
          if (source.includes('=test')) expect(output).toContain('\\=test');
          const edited = JSON.parse(structure(tree));
          const raw = toMarkdown(edited, { extensions: [markHighlightToMarkdown], emphasis, strong });
          expect(structure(md.parse(raw))).toBe(structure(tree));
        }
      }
    }
  });

  test.each([
    ['link', '[entry][a]\n\n[a]: /item'],
    ['image', '![x][a]\n\n[a]: /img'],
    ['footnote', '[^note]\n\n[^note]: body'],
    ['math', '$a=b$'],
  ])('preserves mixed runs next to %s syntax', (_, neighbor) => {
    const md = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkMath)
      .use(remarkMarkHighlight)
      .use(remarkStringify, { emphasis: '_' });
    roundTrip(md, '___==***a**e*==___ and ' + neighbor);
    const [inline, definition] = neighbor.split('\n\n');
    roundTrip(md, '_==*x* ' + inline + '==_' + (definition ? '\n\n' + definition : ''));
  });

  test('validates escaped code pipes in the context of a table cell', () => {
    const md = unified().use(remarkParse).use(remarkGfm).use(remarkMarkHighlight).use(remarkStringify);
    roundTrip(md, '| a |\n| - |\n| _==*x*==_ and `a\\|b` |');
  });

  test('repeated nested runs vary together without exhausting the search budget', () => {
    const md = processor({ strong: '_' });
    const run = Array(12).fill('**_x_**').join(' ');
    const tree = md.parse('*==' + run + '==*');
    const parser = md.parser!;
    let parses = 0;
    md.parser = (value, file) => {
      parses++;
      return parser(value, file);
    };
    const output = md.stringify(tree);
    expect(structure(md.parse(output))).toBe(structure(tree));
    expect(parses).toBeLessThan(16);
    roundTrip(md, '_==' + Array(12).fill('*x*').join(' ') + '==_');
    roundTrip(md, '_' + Array(12).fill('==*x*==').join(' ') + '_');
  });

  test('does not lose a later highlight when earlier delimiter runs were parsed as text', () => {
    const md = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkMarkHighlight).use(remarkStringify);
    for (const prefix of [
      '*a==___test中___*a*==*',
      '**a*==__a___***a*test中 a**_中 a==_i_*',
      '__*$x$==~~s~~__atest x __*a*==__a__*__',
      '_**__a__==*a***!test中 a**==~~s~~**_',
    ]) {
      const output = roundTrip(md, prefix + ' _==*x*==_');
      expect(output).toContain('\\=');
      expect(roundTrip(md, output)).toBe(output);
    }
  });

  test('recovers distinct runs inside and outside the same highlight without source offsets', () => {
    const md = processor();
    for (const source of [
      '___)**_*e*==a __***a**testa=b*__**a**==_***e*___',
      '***_i_**_i_==中**_test,_**!==**a******a*****',
    ]) {
      const tree = JSON.parse(structure(md.parse(source)));
      expect(structure(tree)).toContain('"type":"mark"');
      const output = toMarkdown(tree, { extensions: [markHighlightToMarkdown] });
      expect(structure(md.parse(output))).toBe(structure(tree));
    }
  });

  test('resolves many independent conflicts within one paragraph', () => {
    const md = processor({ strong: '_' });
    const span = '___==***a**e*==___';
    for (const separator of [' and ', ', ', '，', ' —']) {
      const output = roundTrip(md, Array(20).fill(span).join(separator));
      expect(output).toBe(Array(20).fill(roundTrip(md, span)).join(separator));
    }
    roundTrip(md, 'prefix '.repeat(10000) + '_==*x*==_');
  });

  test('supports headings, lists, links, standalone blocks and stringify-only processors', () => {
    const md = processor();
    const nested = '___==***a**e*==___';
    for (const source of ['## ' + nested, '- ' + nested, '[' + nested + '](/url)', '> ' + nested]) {
      roundTrip(md, source);
    }
    const tree = md.parse(nested);
    const raw = toMarkdown(tree.children[0], { extensions: [markHighlightToMarkdown] });
    expect(structure(md.parse(raw))).toBe(structure(tree));
    const onlyWriter = unified().use(remarkMarkHighlight).use(remarkStringify);
    expect(structure(md.parse(onlyWriter.stringify(tree)))).toBe(structure(tree));
  });

  test('reuses a custom leaf spelling during retries and skips validation for ordinary prose', () => {
    let calls = 0;
    const inlineCode = Object.assign(
      () => {
        calls++;
        return '`x=y`';
      },
      { peek: () => '`' }
    );
    const md = processor({ handlers: { inlineCode } });
    roundTrip(md, '_==*a* `x=y`==_');
    expect(calls).toBe(1);
    const ordinary = md.parse(
      '==just text== and `a`\n\n*unrelated*\n\nThis has **bold** and ==highlighted== in a normal paragraph. And *italic*.'
    );
    const parser = md.parser!;
    let parses = 0;
    md.parser = (value, file) => {
      parses++;
      return parser(value, file);
    };
    md.stringify(ordinary);
    expect(parses).toBe(0);
  });

  test('reuses validation parses only within one write of repeated nested spans', () => {
    const md = processor();
    const one = md.parse('_==*word*==_');
    const many = md.parse('_==*word*==_\n\n'.repeat(32));
    const parser = md.parser!;
    let parses = 0;
    md.parser = (value, file) => {
      parses++;
      return parser(value, file);
    };
    md.stringify(one);
    const perWrite = parses;
    expect(perWrite).toBeGreaterThan(0);
    const output = md.stringify(many);
    expect(parses).toBe(2 * perWrite);
    expect(structure(md.parse(output))).toBe(structure(many));
  });

  test('resolves conflicts in editor trees without carrying a marker choice into the next span', () => {
    const md = processor({ strong: '_' });
    const tree = JSON.parse(structure(md.parse('___==x==*e*___ and _==_a_*(*==_\n\n*other* **text**')));
    const output = toMarkdown(tree, { extensions: [markHighlightToMarkdown], strong: '_' });
    expect(structure(md.parse(output))).toBe(structure(tree));
    expect(output.endsWith('\n\n*other* __text__\n')).toBe(true);
  });

  test('marker choices stay local to a paragraph or table cell', () => {
    const md = unified().use(remarkParse).use(remarkGfm).use(remarkMarkHighlight).use(remarkStringify, { strong: '_' });
    const before = '___==x==___';
    const after = '***word _i_***';
    const expected = md.stringify(md.parse(after)).trimEnd();
    expect(expected).toContain('*i*');
    expect(
      roundTrip(md, before + '\n\n' + after)
        .split('\n\n')
        .at(-1)
    ).toBe(expected);
    expect(roundTrip(md, '| a | b |\n| - | - |\n| ' + before + ' | ' + after + ' |')).toContain(expected);
  });

  test('respects block handlers installed before the plugin', () => {
    const md = unified()
      .data('toMarkdownExtensions', [{ handlers: { paragraph: () => 'custom paragraph' } }])
      .use(remarkMarkHighlight)
      .use(remarkParse)
      .use(remarkStringify);
    expect(md.stringify(md.parse('_==*x*==_'))).toBe('custom paragraph\n');
    roundTrip(md, '# _==*x*==_');
  });

  test('a custom attention handler keeps its restricted marker set', () => {
    const emphasis = Object.assign(() => 'custom', {
      attention: () => ({ construct: 'emphasis', markers: ['*'], sizes: [1] }),
      peek: () => '*',
    });
    const md = processor({ handlers: { emphasis } });
    expect(md.stringify(md.parse('_==_i_*(*==_'))).toBe('*==*i**(*==*\n');
  });

  test('preserves GFM tables, strikethrough and code spans with nested marks', () => {
    const md = unified().use(remarkParse).use(remarkGfm).use(remarkMarkHighlight).use(remarkStringify);
    for (const source of ['| h |\n| - |\n| _==*x*==_ |', '~~_==*x*==_~~', '_==*x* `a=b`==_']) {
      roundTrip(md, source);
    }
  });

  test('the raw writer extension leaves options, defaults and the input tree intact', () => {
    const md = processor();
    // A transformed or editor-created tree has no original delimiters or offsets.
    const tree = JSON.parse(structure(md.parse('_==*x*==_')));
    const before = JSON.stringify(tree);
    const handlers = [defaultHandlers.emphasis, defaultHandlers.strong];
    const descriptors = handlers.map((handler) => Object.getOwnPropertyDescriptors(handler));
    const options = Object.freeze({ extensions: [markHighlightToMarkdown] });
    const output = toMarkdown(tree, options);
    expect(structure(md.parse(output))).toBe(structure(tree));
    expect([defaultHandlers.emphasis, defaultHandlers.strong]).toEqual(handlers);
    expect(handlers.map((handler) => Object.getOwnPropertyDescriptors(handler))).toEqual(descriptors);
    expect(JSON.stringify(tree)).toBe(before);
  });

  test('respects a custom handler without attention support', () => {
    const md = processor({ handlers: { strong: () => 'custom' } });
    expect(md.stringify(md.parse('_==**x**==_ **y**'))).toBe('*==custom==* custom\n');
  });
});
