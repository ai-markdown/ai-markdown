import { describe, expect, test } from 'vitest';
import { defaultHandlers, toMarkdown, type Options } from 'mdast-util-to-markdown';
import remarkGfm from 'remark-gfm';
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

  test('resolves conflicts in editor trees without carrying a marker choice into the next span', () => {
    const md = processor({ strong: '_' });
    const tree = JSON.parse(structure(md.parse('___==x==*e*___ and _==_a_*(*==_\n\n*other* **text**')));
    const output = toMarkdown(tree, { extensions: [markHighlightToMarkdown], strong: '_' });
    expect(structure(md.parse(output))).toBe(structure(tree));
    expect(output.endsWith('\n\n*other* __text__\n')).toBe(true);
  });

  test('an unused sibling hint cannot cross paragraphs or table cells', () => {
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
