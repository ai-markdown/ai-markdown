/**
 * Optimistic reference mode, frames where only a definition's url or title
 * changed (referenceRepair.ts): instead of a full parse, the frozen blocks
 * that cite the changed labels are re-rendered from their mdast. Every
 * frame, driven one code point at a time, must be deep-equal (mdast and
 * hast, positions included) to a full parse of the same snapshot.
 *
 * Non-vacuity, per scenario: the stream has frames whose definitions
 * changed only in value, and the expected share of them spliced (the
 * repair ran and its witness held) — or, for the scenarios whose blocks the
 * repair must refuse, none of them did.
 */
import { describe, expect, test } from 'vitest';
import isEqual from 'lodash-es/isEqual';
import type { Element, Root as HastRoot, Text } from 'hast';
import type { Root as MdastRoot } from 'mdast';

import { advanceIncrementalParse, type AdvanceOptions, type IncrementalParseState } from './advanceIncrementalParse';
import { codePointSnapshots } from './codePointSnapshots';
import { changedLinkLabels, repairReferenceValues } from './referenceRepair';
import { signatureOfTree, type DefinitionTable } from './referenceSignature';
import { runCrossChunk, runFullWith, type FramePair } from './spliceArbiterHarness';
import { ADAPTER_GRAMMAR, buildAdvanceOptions, buildCrossChunkAdvanceOptions, CATALOG } from './testPluginCatalog';

const CONFIGS = [CATALOG[0], CATALOG.find((config) => config.label === 'defaults-all-on')!];

const optionsFor = (config: (typeof CONFIGS)[number]): AdvanceOptions => ({
  ...buildAdvanceOptions(config),
  ...ADAPTER_GRAMMAR,
  optimisticReferences: true,
});

interface Stats {
  /** Frames whose full-parse definitions changed in value only. */
  valueFrames: number;
  /** Of those, frames the engine spliced (the repair ran and held). */
  repaired: number;
  /** Of the repaired frames, top-level hast elements carried over from the
   *  previous frame by identity, and elements replaced. */
  kept: number;
  replaced: number;
}

function stream(name: string, doc: string, options: AdvanceOptions): Stats {
  const stats: Stats = { valueFrames: 0, repaired: 0, kept: 0, replaced: 0 };
  let state: IncrementalParseState | null = null;
  let previousTable: DefinitionTable | null = null;
  codePointSnapshots(doc, 1).forEach((snapshot, frame) => {
    const previousHast = state?.hast;
    const result = advanceIncrementalParse(state, snapshot, options);
    state = result.nextState;
    const expected = runFullWith(snapshot, options);
    const where = `${name} frame=${frame} incremental=${result.usedIncremental}`;
    expect(isEqual(result.hast, expected.hast), `${where} — hast`).toBe(true);
    expect(isEqual(result.mdast, expected.mdast), `${where} — mdast`).toBe(true);

    const table = signatureOfTree(expected.mdast as MdastRoot).table;
    const changed = previousTable && changedLinkLabels(previousTable, table);
    previousTable = table;
    if (!changed || changed.size === 0) return;
    stats.valueFrames += 1;
    if (!result.usedIncremental) return;
    stats.repaired += 1;
    const before = new Set(previousHast!.children);
    for (const child of result.hast.children) {
      if (child.type !== 'element') continue;
      if (before.has(child)) stats.kept += 1;
      else if (child.position && child.position.end.offset! <= result.boundary) stats.replaced += 1;
    }
  });
  return stats;
}

const ANSWER =
  'Short answer: see [1] and [2].\n\n## Details [3]\n\n- first point [1]\n- second ![chart][4]\n\n' +
  '| source | note |\n| - | - |\n| [2] | primary |\n\n> Quoted from [Three][3].\n\nUnrelated paragraph.\n\n' +
  'Another unrelated paragraph.\n\n' +
  '[1]: https://example.test/a "Alpha"\n[2]: <https://example.test/b>\n[3]: /three \'Three\'\n[4]: /chart.png\n';

describe('reference repair — url/title-only frames splice and equal a full parse', () => {
  test.each(CONFIGS)('a streamed reference list after cited blocks [$label]', (config) => {
    const stats = stream('answer', ANSWER, optionsFor(config));
    // A title streaming on its own line voids the definition until the
    // closing quote (an existence change, a full parse), so the value
    // frames are the url characters and the quote-closing frames.
    expect(stats.valueFrames).toBeGreaterThan(30);
    // Every value frame is a splice: no cited block holds anything the
    // repair refuses.
    expect(stats.repaired).toBe(stats.valueFrames);
    // Uncited blocks keep their hast identity; cited ones were re-rendered.
    expect(stats.kept).toBeGreaterThan(stats.repaired);
    expect(stats.replaced).toBeGreaterThan(0);
  });

  test.each(CONFIGS)('duplicate definitions and case folding: only the first counts [$label]', (config) => {
    const doc = 'Use [Foo] and [bar].\n\nAlso [FOO].\n\nPlain.\n\n[foo]: /first\n[Foo]: /second\n[BAR]: /b "T"\n';
    const stats = stream('duplicates', doc, optionsFor(config));
    expect(stats.valueFrames).toBeGreaterThan(5);
    expect(stats.repaired).toBe(stats.valueFrames);
  });

  test.each(CONFIGS)('a definition nested in a quote, cited from a list and a heading [$label]', (config) => {
    const doc = '# Title [q]\n\n1. one [q]\n2. two\n\nMiddle.\n\n> [q]: /quoted "Quote"\n';
    const stats = stream('nested', doc, optionsFor(config));
    expect(stats.valueFrames).toBeGreaterThan(5);
    expect(stats.repaired).toBe(stats.valueFrames);
  });
});

describe('reference repair — raw html and footnotes, witnessed', () => {
  // The fresh block must agree with its previous rendering everywhere but
  // the repointed references; these blocks do, so every value frame splices.
  test.each([
    ['closed raw html in the cited block', 'Cite [2] <b>bold</b> and <kbd>K</kbd>.\n\nMiddle.\n\n[2]: /two-and-more\n'],
    [
      'a <br> in a cited table cell',
      '| a | b |\n| - | - |\n| [2]<br>more | x<br>y |\n\nMiddle.\n\n[2]: /two-and-more\n',
    ],
    [
      'closed raw html in an earlier uncited block',
      'Intro <sup>1</sup> and <br> here.\n\nCite [2].\n\nMiddle.\n\n[2]: /two-and-more\n',
    ],
    [
      'footnote references in the cited blocks (numbering kept)',
      'Claim[^a] cites [2].\n\nAgain[^b][^a] and ![i][2].\n\nMiddle.\n\n[^b]: bee\n\n[^a]: note\n\n[2]: /two-and-more\n',
    ],
    [
      // Alone, the cited block would number [^a] 1; in the document it is 2.
      'a footnote numbered by an earlier uncited block',
      'First[^z] and [^a].\n\nCite[^a] and [2].\n\nMiddle.\n\n[^z]: zed\n\n[^a]: note\n\n[2]: /two-and-more\n',
    ],
    [
      'a footnote reference and raw html in one cited block',
      'See[^a] <b>[2]</b> now.\n\nMiddle.\n\n[^a]: note <i>it</i>\n\n[2]: /two-and-more "T"\n',
    ],
  ])('%s', (name, doc) => {
    for (const config of CONFIGS) {
      const stats = stream(name, doc, optionsFor(config));
      expect(stats.valueFrames).toBeGreaterThan(3);
      expect(stats.repaired).toBe(stats.valueFrames);
      expect(stats.replaced).toBeGreaterThan(0);
    }
  });
});

describe('reference repair — blocks it must refuse are parsed in full', () => {
  // Each document's cited block depends on more than itself and its
  // definitions; the value frames must all be full parses (and still equal).
  test.each([
    // parse5 carries the unclosed <a> into the heading on a full parse.
    ['raw html before the cited block', 'x <a href="/q">\n\n# t [2]\n\nMiddle.\n\n[2]: #heading-two\n'],
    [
      'raw html closed after the cited block',
      'x <a href="/q">\n\n# t [2]\n\n</a>\n\nMiddle.\n\nMore.\n\n[2]: #heading-two\n',
    ],
    // The unclosed <b> is reopened inside the cited paragraph: the witness
    // sees a node positioned outside the block.
    ['raw html in an earlier uncited block', '<b>x\n\nCite [2].\n\n</b>\n\nMiddle.\n\nMore.\n\n[2]: /two-and-more\n'],
    // The footer renders the definition's [2]; the block's own hast does
    // not hold it, so only the refusal keeps the footer from going stale.
    [
      'a footnote definition citing the label in the cited block',
      '> Quote.\n>\n> [^a]: note [2]\n\nUse[^a].\n\nMiddle.\n\n[2]: /two-and-more\n',
    ],
  ])('%s', (_, doc) => {
    for (const config of CONFIGS) {
      const stats = stream(_, doc, optionsFor(config));
      expect(stats.valueFrames).toBeGreaterThan(3);
      expect(stats.repaired).toBe(0);
    }
  });
});

describe('reference repair — coordinated mode', () => {
  test.each(CONFIGS)('local definitions stream while phantom ones stay [$label]', (config) => {
    const url = 'https://example.test/local';
    // The cited block also holds the second [^A1]: its placeholder's
    // occurrence number is the document's (2), not the block's own (1).
    const doc = `Uses [SPEC] and note[^A1].\n\nOnly [local], [SPEC] and[^A1] here.\n\nPlain.\n\n[local]: ${url}\n`;
    const frames: FramePair[] = codePointSnapshots(doc, 1).map((content) => ({
      content,
      footnotes: ['A1'],
      links: ['SPEC'],
    }));
    const stats = runCrossChunk(`coordinated repair [${config.label}]`, frames, (frame) => ({
      ...buildCrossChunkAdvanceOptions(new Set(frame.footnotes), new Set(frame.links), config),
      ...ADAPTER_GRAMMAR,
      optimisticReferences: true,
    }));
    // The url streams over the last frames, each one a value change that
    // the cited second block absorbs (it also cites the phantom [SPEC],
    // whose definition the repair takes from the suffix). The first frame
    // of the url is the definition appearing: a full parse.
    const urlFrames = stats.results.slice(-url.length, -1);
    expect(urlFrames.every(Boolean), stats.results.map(Number).join('')).toBe(true);
  });
});

/**
 * The checks the state machine cannot reach today, driven directly: the
 * boundary scanner never freezes past an unclosed html element, so a frozen
 * block that raw html leaks into does not occur in a stream. The repair
 * refuses it anyway (defense in depth). Inputs: the new frame's full-parse
 * mdast, the OLD frame's hast (stale where the changed label is cited).
 */
describe('repairReferenceValues — direct', () => {
  const options = optionsFor(CATALOG[0]);
  function repair(before: string, after: string, prefixCount: number) {
    const old = runFullWith(before, options);
    const next = runFullWith(after, options);
    const result = repairReferenceValues({
      mdast: next.mdast as MdastRoot,
      hast: old.hast as never,
      prefixCount,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(next.mdast as MdastRoot).table,
      source: after,
      pipeline: options,
    });
    return { result, expected: next.hast as HastRoot };
  }

  test('re-renders the cited blocks into exactly a full parse (non-vacuity)', () => {
    const doc = (url: string) => `Cite [2].\n\n- item ![i][2]\n\nPlain.\n\n[2]: ${url}\n`;
    const { result, expected } = repair(doc('/tw'), doc('/two'), 3);
    expect(result).not.toBeNull();
    // The root's own position comes from the input (the splice sets it);
    // here the input is the old frame's root, one character shorter.
    expect(isEqual(result!.children, expected.children)).toBe(true);
  });

  test('runs only the to-hast half of the pipeline, never the remark plugins again', () => {
    // The caller hands in its full option set; the frozen nodes were already
    // transformed, and are shared with the retained state.
    const doc = (url: string) => `Cite [2].\n\nPlain.\n\n[2]: ${url}\n`;
    const old = runFullWith(doc('/tw'), options);
    const next = runFullWith(doc('/two'), options);
    let transforms = 0;
    const result = repairReferenceValues({
      mdast: next.mdast as MdastRoot,
      hast: old.hast as never,
      prefixCount: 2,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(next.mdast as MdastRoot).table,
      source: doc('/two'),
      pipeline: { ...options, remarkPlugins: [() => () => void (transforms += 1)] } as AdvanceOptions,
    });
    expect(result).not.toBeNull();
    expect(transforms).toBe(0);
  });

  test('a repointed link takes the fresh element whole, data included', () => {
    // A block-local rehype plugin deriving `data` from the href.
    const stamp = () => (tree: HastRoot) => {
      const visit = (node: HastRoot | Element): void => {
        for (const child of node.children)
          if (child.type === 'element') {
            if (child.tagName === 'a') child.data = { target: String(child.properties.href) } as never;
            visit(child);
          }
      };
      visit(tree);
    };
    const stamped = { ...options, rehypePlugins: [...(options.rehypePlugins ?? []), stamp] } as AdvanceOptions;
    const doc = (url: string) => `See [x].\n\nMiddle.\n\n[x]: ${url}\n`;
    const old = runFullWith(doc('/old'), stamped);
    const next = runFullWith(doc('/old2'), stamped);
    const result = repairReferenceValues({
      mdast: next.mdast as MdastRoot,
      hast: old.hast as never,
      prefixCount: 2,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(next.mdast as MdastRoot).table,
      source: doc('/old2'),
      pipeline: stamped,
    });
    expect(result).not.toBeNull();
    expect(isEqual(result!.children, (next.hast as HastRoot).children)).toBe(true);
  });

  test('a link a plugin turned into another element with its url in data', () => {
    // `<a href>` → `<span data.target>`: tag and properties stay equal, so
    // only the data shows the repointed url.
    const toSpan = () => (tree: HastRoot) => {
      const visit = (node: HastRoot | Element): void => {
        for (const child of node.children)
          if (child.type === 'element') {
            if (child.tagName === 'a') {
              child.tagName = 'span';
              child.data = { target: String(child.properties.href) } as never;
              delete child.properties.href;
            }
            visit(child);
          }
      };
      visit(tree);
    };
    const spanned = { ...options, rehypePlugins: [...(options.rehypePlugins ?? []), toSpan] } as AdvanceOptions;
    const doc = (url: string) => `Go [r].\n\nMiddle.\n\n[r]: ${url}\n`;
    const old = runFullWith(doc('/a'), spanned);
    const next = runFullWith(doc('/ab'), spanned);
    const result = repairReferenceValues({
      mdast: next.mdast as MdastRoot,
      hast: old.hast as never,
      prefixCount: 2,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(next.mdast as MdastRoot).table,
      source: doc('/ab'),
      pipeline: spanned,
    });
    if (result !== null) expect(isEqual(result.children, (next.hast as HastRoot).children)).toBe(true);
  });

  test('refuses a block that earlier raw html leaks into', () => {
    // parse5 reopens the unclosed <a> inside the heading on a full parse.
    const doc = (url: string) => `x <a href="/q">\n\n# t [2]\n\n[2]: ${url}\n`;
    expect(repair(doc('#tw'), doc('#two'), 2).result).toBeNull();
  });

  test('refuses when a copy of a repointed link turns up in another block', () => {
    // What parse5 does with a raw end tag inside a link's text: later text
    // reopens a copy of the <a>, positioned at the original. Simulated on the
    // old hast — the witness of the cited block itself still holds.
    const doc = (url: string) => `Cite [2] <b>b</b>.\n\nNext.\n\n[2]: ${url}\n`;
    const old = runFullWith(doc('/tw'), options);
    const oldHast = old.hast as HastRoot;
    const cited = oldHast.children[0] as Element;
    const link = cited.children.find((node): node is Element => node.type === 'element' && node.tagName === 'a')!;
    const next = oldHast.children.find(
      (node): node is Element => node.type === 'element' && node !== cited && node.tagName === 'p'
    )!;
    const leaked: HastRoot = {
      ...oldHast,
      children: oldHast.children.map((node) =>
        node === next ? { ...next, children: [{ ...link, children: [...link.children] }, ...next.children] } : node
      ),
    };
    const after = runFullWith(doc('/two'), options);
    const input = {
      mdast: after.mdast as MdastRoot,
      prefixCount: 2,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(after.mdast as MdastRoot).table,
      source: doc('/two'),
      pipeline: options,
    };
    // Non-vacuity: without the copy the same frame repairs.
    expect(repairReferenceValues({ ...input, hast: oldHast })).not.toBeNull();
    expect(repairReferenceValues({ ...input, hast: leaked })).toBeNull();
  });

  // The witness compares the fresh block with its previous rendering
  // exactly; each tamper below is a difference no repointed reference
  // explains. The engine's chain renders blocks locally, so streams cannot
  // produce these; a rehype plugin that reads beyond its block could.
  describe('the witness refuses any other difference', () => {
    const doc = (url: string) => `Cite [2] and <b>bold</b> text.\n\nNext.\n\n[2]: ${url}\n`;
    const old = runFullWith(doc('/tw'), options);
    const after = runFullWith(doc('/two'), options);
    const input = {
      mdast: after.mdast as MdastRoot,
      prefixCount: 2,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(after.mdast as MdastRoot).table,
      source: doc('/two'),
      pipeline: options,
    };
    const oldHast = old.hast as HastRoot;
    const cited = oldHast.children[0] as Element;
    const bold = cited.children.findIndex((node) => node.type === 'element' && node.tagName === 'b');
    const withCited = (next: Element): HastRoot => ({
      ...oldHast,
      children: oldHast.children.map((node) => (node === cited ? next : node)),
    });
    const withBold = (change: (b: Element) => Element) =>
      withCited({
        ...cited,
        children: cited.children.map((node, i) => (i === bold ? change(node as Element) : node)),
      });

    test('untampered, the frame repairs into a full parse (non-vacuity)', () => {
      const result = repairReferenceValues({ ...input, hast: oldHast });
      expect(result).not.toBeNull();
      expect(isEqual(result!.children, (after.hast as HastRoot).children)).toBe(true);
    });
    test.each([
      ['a property', () => withBold((b) => ({ ...b, properties: { className: ['x'] } }))],
      ['a text value', () => withBold((b) => ({ ...b, children: [{ ...(b.children[0] as Text), value: 'BOLD' }] }))],
      [
        'a position',
        () =>
          withBold((b) => ({
            ...b,
            position: { start: { ...b.position!.start, offset: 1 }, end: b.position!.end },
          })),
      ],
      ['an extra child', () => withBold((b) => ({ ...b, children: [...b.children, { type: 'text', value: '' }] }))],
      ['a missing child', () => withBold((b) => ({ ...b, children: [] }))],
      [
        // What an earlier unclosed tag leaves: a node from outside the block,
        // which the fresh rendering holds too when the leak is in the batch.
        'a node positioned outside the block',
        () =>
          withBold((b) => ({
            ...b,
            position: {
              start: { line: 9, column: 1, offset: 900 },
              end: { line: 9, column: 2, offset: 901 },
            },
          })),
      ],
    ])('%s', (_, tamper) => {
      expect(repairReferenceValues({ ...input, hast: tamper() })).toBeNull();
    });
  });

  test('refuses a position-less <a> in another frozen block', () => {
    // The adoption agency's copies of a link carry no position at all.
    const doc = (url: string) => `Cite [2] <b>b</b>.\n\nNext.\n\n[2]: ${url}\n`;
    const old = runFullWith(doc('/tw'), options);
    const after = runFullWith(doc('/two'), options);
    const oldHast = old.hast as HastRoot;
    const next = oldHast.children.find(
      (node): node is Element => node.type === 'element' && node.tagName === 'p' && node !== oldHast.children[0]
    )!;
    const copy: Element = { type: 'element', tagName: 'a', properties: { href: '/tw' }, children: [] };
    const leaked: HastRoot = {
      ...oldHast,
      children: oldHast.children.map((node) =>
        node === next ? { ...next, children: [copy, ...next.children] } : node
      ),
    };
    const input = {
      mdast: after.mdast as MdastRoot,
      prefixCount: 2,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(after.mdast as MdastRoot).table,
      source: doc('/two'),
      pipeline: options,
    };
    expect(repairReferenceValues({ ...input, hast: oldHast })).not.toBeNull();
    expect(repairReferenceValues({ ...input, hast: leaked })).toBeNull();
  });

  test('exempts only the footnote <sup>, not a paragraph sharing its span', () => {
    // The quote's second paragraph is nothing but `[^a]`: its <p> has the
    // reference's span. A copy of the link inside it must still be seen.
    const doc = (url: string) => `> Cite [2] <b>b</b>.\n>\n> [^a]\n\nNext.\n\n[^a]: note\n\n[2]: ${url}\n`;
    const old = runFullWith(doc('/tw'), options);
    const after = runFullWith(doc('/two'), options);
    const oldHast = old.hast as HastRoot;
    const quote = oldHast.children[0] as Element;
    const only = quote.children.filter((node): node is Element => node.type === 'element' && node.tagName === 'p')[1];
    const copy: Element = { type: 'element', tagName: 'a', properties: { href: '/tw' }, children: [] };
    const tampered: HastRoot = {
      ...oldHast,
      children: oldHast.children.map((node) =>
        node === quote
          ? {
              ...quote,
              children: quote.children.map((c) => (c === only ? { ...only, children: [copy, ...only.children] } : c)),
            }
          : node
      ),
    };
    const input = {
      mdast: after.mdast as MdastRoot,
      prefixCount: 2,
      previous: signatureOfTree(old.mdast as MdastRoot).table,
      current: signatureOfTree(after.mdast as MdastRoot).table,
      source: doc('/two'),
      pipeline: options,
    };
    const untampered = repairReferenceValues({ ...input, hast: oldHast });
    expect(untampered).not.toBeNull();
    expect(isEqual(untampered!.children[0], (after.hast as HastRoot).children[0])).toBe(true);
    expect(repairReferenceValues({ ...input, hast: tampered })).toBeNull();
  });

  test('refuses a cited block holding a footnote definition or a definition', () => {
    // The scanner does not freeze past these today. The footer renders the
    // footnote definition's [2], outside the block's own hast: repointing
    // the block would leave the footer's link stale.
    const footnote = (url: string) => `> Quote.\n>\n> [^a]: note [2]\n\nUse[^a].\n\nMiddle.\n\n[2]: ${url}\n`;
    expect(repair(footnote('/tw'), footnote('/two'), 3).result).toBeNull();
    const nested = (url: string) => `> Cite [2].\n>\n> [3]: /three\n\nMiddle.\n\n[2]: ${url}\n`;
    expect(repair(nested('/tw'), nested('/two'), 2).result).toBeNull();
  });

  test('refuses when a definition appeared or vanished', () => {
    const before = 'Cite [2].\n\nPlain.\n\n[2]: /two\n';
    expect(repair(before, `${before}[3]: /three\n`, 2).result).toBeNull();
  });
});

describe('changedLinkLabels', () => {
  const table = (entries: Record<string, string>): DefinitionTable => new Map(Object.entries(entries));
  test('value changes of link definitions', () => {
    expect(changedLinkLabels(table({ La: '/a\0', Fn: '' }), table({ La: '/a2\0', Fn: '' }))).toEqual(new Set(['a']));
    expect(changedLinkLabels(table({ La: '/a\0' }), table({ La: '/a\0' }))).toEqual(new Set());
  });
  test('a definition that appeared or vanished is not a value change', () => {
    expect(changedLinkLabels(table({ La: '/a\0' }), table({ La: '/a\0', Lb: '/b\0' }))).toBeNull();
    expect(changedLinkLabels(table({ La: '/a\0', Lb: '/b\0' }), table({ La: '/a\0' }))).toBeNull();
    expect(changedLinkLabels(table({ La: '/a\0' }), table({ Lb: '/a\0' }))).toBeNull();
    expect(changedLinkLabels(table({ Fa: '' }), table({ La: '' }))).toBeNull();
  });
});
