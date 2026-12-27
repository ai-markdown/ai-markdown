/**
 * `remarkSmartypants` against `remark-smartypants`, the package it replaces.
 *
 * The package joins the whole document's text, with a space before each
 * paragraph, heading and table cell. This plugin smartens each phrasing
 * block on its own and counts a definition term as one. The reference runs
 * the package once per block, on a tree holding only that block (a term
 * wrapped in a paragraph), and the two must leave identical trees on every
 * document: generated, quote-dense and the repository corpus.
 *
 * Per block is the contract, not a shortcut: under the package a block's
 * quotes can depend on the block before it, which the splice path cannot
 * see. See the test of a block opening with a quote and a sentence end.
 */
import fc from 'fast-check';
import type { Parent, Root } from 'mdast';
import remarkBreaks from 'remark-breaks';
import { remarkDefinitionList } from 'remark-definition-list';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import packageSmartypants from 'remark-smartypants';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { describe, expect, test } from 'vitest';
import { benignDocArb, hazardDocArb } from './incrementalParse/fuzzGenerators';
import remarkSmartypants from './remarkSmartypants';
import { remarkTaskCheckInItem } from './remarkTaskCheckInItem';

// The engine's tsconfig has no Node types (it must stay runtime-agnostic),
// so the corpus is read through a computed import against a minimal local
// interface, as in latexSoftAtoms.differential.test.ts.
interface NodeFsLike {
  readdirSync(p: URL): string[];
  readFileSync(p: URL, encoding: 'utf8'): string;
}
const fs = (await import('node' + ':fs')) as unknown as NodeFsLike;
const CORPUS_DIR = new URL('../../../../corpus/documents/', import.meta.url);

const packageTransform = (packageSmartypants as unknown as () => (tree: Root) => void)();
const localTransform = remarkSmartypants();

const PHRASING_BLOCKS = new Set(['paragraph', 'heading', 'tableCell', 'defListTerm']);

/** The package, run on each phrasing block alone; a term as a paragraph. */
function reference(tree: Root): void {
  visit(tree, (node) => {
    if (!PHRASING_BLOCKS.has(node.type)) return undefined;
    const block = node as Parent;
    const alone: Parent =
      block.type === ('defListTerm' as never) ? ({ type: 'paragraph', children: block.children } as never) : block;
    packageTransform({ type: 'root', children: [alone] } as never);
    return 'skip';
  });
}

function parse(doc: string, breaks: boolean): Root {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath, { singleDollarTextMath: false })
    .use(remarkDefinitionList)
    .use(remarkTaskCheckInItem);
  if (breaks) processor.use(remarkBreaks);
  return processor.runSync(processor.parse(doc)) as Root;
}

function agree(doc: string): void {
  for (const breaks of [false, true]) {
    const expected = parse(doc, breaks);
    const actual = parse(doc, breaks);
    reference(expected);
    localTransform(actual);
    expect(JSON.stringify(actual), JSON.stringify(doc)).toBe(JSON.stringify(expected));
  }
}

const word = fc.constantFrom('word', 'It', 'don', 's', '90s', 'the', '中文', '引号', 'a1', 'A');
const punctuation = fc.constantFrom(
  '"',
  "'",
  '"',
  "'",
  '.',
  '...',
  '. . .',
  '..',
  '--',
  '---',
  '``',
  "''",
  ',',
  '!',
  '?',
  ':',
  ';',
  '(',
  ')',
  '…',
  '—',
  '“',
  '’'
);
const inline = fc.constantFrom('*', '_', '**', '`c`', '[l](u)', '![i](u)', '<b>', '</b>', '$$x$$', '~~');
const space = fc.constantFrom(' ', ' ', '  ', '\n', '\u0085', '\u00a0', '\u3000');
const phrase = fc
  .array(
    fc.oneof(
      { weight: 4, arbitrary: word },
      { weight: 4, arbitrary: punctuation },
      { weight: 1, arbitrary: inline },
      { weight: 3, arbitrary: space }
    ),
    {
      minLength: 1,
      maxLength: 14,
    }
  )
  .map((parts) => parts.join('').replace(/\n+$/, ''));
const block = fc.oneof(
  phrase,
  phrase.map((p) => `# ${p}`),
  phrase.map((p) => `- ${p}`),
  phrase.map((p) => `> ${p}`),
  fc
    .tuple(phrase, phrase)
    .map(([a, b]) => `| ${a.replace(/[\n|]/g, ' ')} | x |\n| - | - |\n| ${b.replace(/[\n|]/g, ' ')} | y |`),
  fc
    .tuple(phrase, phrase)
    .map(([term, description]) => `${term.replace(/\n/g, ' ')}\n: ${description.replace(/\n/g, ' ')}`)
);
const quoteDenseDoc = fc
  .array(fc.tuple(block, fc.constantFrom('\n\n', '\n\n', '\n')), { minLength: 1, maxLength: 8 })
  .map((parts) => parts.map(([b, sep]) => b + sep).join(''));

describe('remarkSmartypants matches remark-smartypants, with terms as blocks', () => {
  test('the definition term after a paragraph opens its quote (#97)', () => {
    const tree = parse('First.\n\n"Term"\n: desc', false);
    localTransform(tree);
    const terms: string[] = [];
    visit(tree, 'defListTerm' as never, (node: Parent) => {
      terms.push(node.children.map((c) => ('value' in c ? c.value : '')).join(''));
    });
    expect(terms).toEqual(['“Term”']);
  });

  test.each([
    'First.\n\n"Term"\n: desc',
    'He said "hi\n\n"Term"\n: "desc" and \'more\'',
    "\"a\" -- b... c . . . d ``e'' '90s don't",
    '"*word*" and "[link](u)" and "`code`"',
    '| "a" | \'b\' |\n| - | - |\n| c" | "d |',
    '# "Heading"\n\n"Para" -- end...',
    'y\n\n"!Word" and "?中文"',
    // parse-latin's whitespace includes U+0085, which `\s` does not.
    'a .\u0085.\u0085. b',
  ])('%j', (doc) => agree(doc));

  test('quote-dense generated documents', () => {
    fc.assert(fc.property(quoteDenseDoc, agree), { numRuns: 3000, seed: 97 });
  }, 120_000);

  test('the incremental fuzz families', () => {
    fc.assert(
      fc.property(benignDocArb, ({ doc }) => agree(doc)),
      { numRuns: 400, seed: 970 }
    );
    fc.assert(
      fc.property(hazardDocArb, ({ doc }) => agree(doc)),
      { numRuns: 400, seed: 971 }
    );
  }, 120_000);

  test('a block opening with a quote and a sentence end reads the same after any block', () => {
    // retext ends a sentence at `!` before a capital or CJK word, unless the
    // sentence would hold nothing but punctuation. Joined to the text of the
    // block before, as the package does, `"!Word` closed its quote; at the
    // start of the document it opened it. Each block alone, it opens it.
    for (const doc of ['"!Word"', 'y\n\n"!Word"', '| a |\n| - |\n| "!Word" |']) {
      const tree = parse(doc, false);
      localTransform(tree);
      const texts: string[] = [];
      visit(tree, 'text', (node) => {
        texts.push(node.value);
      });
      expect(texts.at(-1)).toBe('“!Word”');
    }
  });

  test('text directly in an MDX script or style element or a fragment is left alone, as the package does', () => {
    const doc = () =>
      ({
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', value: 'before "a" ' },
              { type: 'mdxJsxTextElement', name: 'script', children: [{ type: 'text', value: 'let x = "ok" -- y' }] },
              { type: 'mdxJsxTextElement', name: 'b', children: [{ type: 'text', value: ' "bold"' }] },
              { type: 'mdxJsxTextElement', name: null, children: [{ type: 'text', value: ' --help' }] },
              { type: 'text', value: ' after' },
            ],
          },
        ],
      }) as unknown as Root;
    const expected = doc();
    const actual = doc();
    reference(expected);
    localTransform(actual);
    expect(actual).toEqual(expected);
    expect(JSON.stringify(actual)).toContain('let x = \\"ok\\" -- y');
    expect(JSON.stringify(actual)).toContain(' --help');
  });

  test('the repository corpus', () => {
    const names = fs.readdirSync(CORPUS_DIR).filter((n) => n.endsWith('.md'));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) agree(fs.readFileSync(new URL(name, CORPUS_DIR), 'utf8'));
  }, 120_000);
});
