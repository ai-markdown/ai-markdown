/**
 * Optimistic reference mode, frames where only a definition's url or title
 * changed (referenceRepair.ts): instead of a full parse, the frozen blocks
 * that cite the changed labels are re-rendered from their mdast. Every
 * frame, driven one code point at a time, must be deep-equal (mdast and
 * hast, positions included) to a full parse of the same snapshot.
 *
 * Non-vacuity, per scenario: the stream has frames whose definitions
 * changed only in value, and the expected share of them spliced (the
 * repair ran) — or, for the scenarios whose blocks the repair must refuse,
 * none of them did.
 */
import { describe, expect, test } from 'vitest';
import isEqual from 'lodash-es/isEqual';
import type { Root as HastRoot } from 'hast';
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
    ['raw html in an earlier uncited block', '<b>x\n\nCite [2].\n\n</b>\n\nMiddle.\n\nMore.\n\n[2]: /two-and-more\n'],
    ['raw html in the cited block', 'Cite [2] <b>bold</b>.\n\nMiddle.\n\n[2]: /two-and-more\n'],
    [
      'a footnote reference in the cited block',
      'Claim[^a] cites [2].\n\nMiddle.\n\n[^a]: note\n\n[2]: /two-and-more\n',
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
    const doc = `Uses [SPEC] and note[^A1].\n\nOnly [local] and [SPEC] here.\n\nPlain.\n\n[local]: ${url}\n`;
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

  test('refuses a block that earlier raw html leaks into', () => {
    // parse5 reopens the unclosed <a> inside the heading on a full parse.
    const doc = (url: string) => `x <a href="/q">\n\n# t [2]\n\n[2]: ${url}\n`;
    expect(repair(doc('#tw'), doc('#two'), 2).result).toBeNull();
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
