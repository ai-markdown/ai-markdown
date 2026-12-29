/**
 * Optimistic reference freezing (`AdvanceOptions.optimisticReferences`):
 * every frame of every scenario, driven one code point at a time, must be
 * deep-equal (mdast and hast, positions included) to a full parse of the
 * same snapshot. The scenarios are the ways a definition can appear,
 * change or vanish after a reference to it has frozen — each one a frame
 * the G5/G6 checks must turn into a full parse.
 *
 * Two non-vacuity checks per scenario: the optimistic stream must splice
 * MORE frames than the L4 stream over the same snapshots (otherwise the
 * scenario never froze a reference the L4 rule would have held back, and
 * the checks were never needed), and the document's effective definitions
 * must change at least once mid-stream (otherwise G6 never had to fire).
 * `scripts/review/optimistic-reference-evidence.mjs --mutations` removes
 * each check in turn and requires a failure here.
 */
import { describe, expect, test } from 'vitest';
import type { Root as MdastRoot } from 'mdast';

import { buildCoreRehypePlugins, buildCoreRemarkPlugins, buildCoreRemarkRehypeOptions } from '../pluginChain';
import { sanitizeSchema } from '../sanitizeSchema';
import { advanceIncrementalParse, type AdvanceOptions } from './advanceIncrementalParse';
import { codePointSnapshots } from './codePointSnapshots';
import { phantomSuffixCloser } from '../remarkInjectPhantomDefs';
import { sameDefinitions, signatureOfTree } from './referenceSignature';
import { assertStreamEquivalenceFor, runCrossChunk, runFullWith, type FramePair } from './spliceArbiterHarness';
import {
  ADAPTER_GRAMMAR,
  buildAdvanceOptions,
  buildCrossChunkAdvanceOptions,
  CATALOG,
  MATH_OFF_CATALOG,
} from './testPluginCatalog';

const MODES = { l4: false, optimistic: true } as const;
const CONFIGS = [CATALOG[0], CATALOG.find((config) => config.label === 'defaults-all-on')!];

/** Standalone scenarios. Each opens with references that have no
 *  definition yet and settles them (or fails to) further down. */
const SCENARIOS: Array<{ name: string; doc: string }> = [
  {
    name: 'late definitions',
    doc:
      'Intro cites [1] and [2].\n\nSecond paragraph.\n\nThird paragraph.\n\n' +
      '[1]: https://a.example/one "One"\n[2]: <https://b.example/two>\n\nAfter the definitions [1].\n',
  },
  {
    name: 'image, collapsed and full references',
    doc:
      'Logo ![logo][img], [Foo][], [text][foo] and [Foo].\n\nMiddle.\n\n' +
      "[img]: /img.png 'Img'\n\n[foo]: /foo\n\nEnd ![again][img].\n",
  },
  {
    name: 'footnotes',
    doc:
      'Claim[^a] and again[^b].\n\nMiddle prose.\n\n[^a]: Note A with **bold**.\n\nMore[^a] text.\n\n' +
      '[^b]: Note B\n    continued.\n\nTail[^c] never defined.\n',
  },
  {
    name: 'definitions inside a blockquote, a list item and a footnote body',
    doc:
      'See [q], [l] and [f].\n\nMiddle.\n\n> [q]: /quote\n\n- item\n\n  [l]: /list\n\n' +
      '[^n]: body\n\n    [f]: /in-footnote\n\nEnd[^n].\n',
  },
  {
    name: 'definition lines that later text turns back into paragraphs',
    doc:
      'Ref [d] and [e] and [g].\n\nMiddle.\n\n[d]: /url "title" trailing\n\n[e]: /e\n"title\nmore" junk\n\n' +
      '[g]: /g\nlazy text\n\nEnd.\n',
  },
  {
    name: 'duplicate definitions: the first one wins',
    doc: 'Use [a] and [A].\n\nMiddle.\n\n[a]: /first "T1"\n\n[A]: /second\n\n[a]: /third\n\nEnd [a].\n',
  },
  {
    name: 'label case folding and whitespace normalization',
    doc:
      'Cite [Foo  Bar], [ẞ] and [ΑΒΓ].\n\nMiddle.\n\n[foo\nbar]: /foo-bar\n\n[SS]: /ss\n\n' +
      '[αβγ]: /greek\n\nEnd [foo bar].\n',
  },
  {
    name: 'definition look-alikes in code, math and html',
    doc:
      'Text [c], [m] and [h].\n\nMiddle.\n\n```\n[c]: /code\n```\n\n$$\n[m]: /math\n$$\n\n' +
      '    [h]: /indented-code\n\n<div>\n[h]: /html\n</div>\n\nEnd [c].\n\n[c]: /real\n',
  },
  {
    name: 'bracketed numbers inside math',
    doc:
      'Inline $a[1] + b[2]$ and cite [1].\n\n$$\nx[1] = y[^1]\n$$\n\nMiddle.\n\n' +
      '[1]: /one\n\n[^1]: fn\n\nEnd[^1].\n',
  },
];

function optionsFor(config: (typeof CONFIGS)[number], optimisticReferences: boolean): AdvanceOptions {
  return { ...buildAdvanceOptions(config), ...ADAPTER_GRAMMAR, optimisticReferences };
}

/** How many times the full-parse definitions change across the stream. */
function definitionChanges(snapshots: string[], options: AdvanceOptions): number {
  let changes = 0;
  let previous: ReturnType<typeof signatureOfTree> | null = null;
  for (const snapshot of snapshots) {
    const signature = signatureOfTree(runFullWith(snapshot, options).mdast as MdastRoot);
    if (previous !== null && !sameDefinitions(previous.table, signature.table)) changes += 1;
    previous = signature;
  }
  return changes;
}

describe('optimistic references — every code point equals a full parse', () => {
  for (const scenario of SCENARIOS) {
    for (const config of CONFIGS) {
      test(`${scenario.name} [${config.label}]`, () => {
        const snapshots = codePointSnapshots(scenario.doc, 1);
        // The L4 control may splice nothing at all — an unresolved
        // reference at the top holds its boundary at 0, the cost this mode
        // removes.
        const l4 = assertStreamEquivalenceFor(scenario.name, snapshots, optionsFor(config, MODES.l4), 'l4', {
          minIncrementalFrames: 0,
        });
        const optimisticOptions = optionsFor(config, MODES.optimistic);
        const optimistic = assertStreamEquivalenceFor(scenario.name, snapshots, optimisticOptions, 'optimistic');
        expect(
          optimistic.incrementalFrames,
          `optimistic spliced ${optimistic.incrementalFrames} frames, L4 ${l4.incrementalFrames}`
        ).toBeGreaterThan(l4.incrementalFrames);
        expect(definitionChanges(snapshots, optimisticOptions)).toBeGreaterThan(0);
      });
    }
  }
});

describe('optimistic references — coordinated mode (phantom definitions)', () => {
  const crossChunkOptions = (config: (typeof CONFIGS)[number]) => (frame: FramePair) => ({
    ...buildCrossChunkAdvanceOptions(new Set(frame.footnotes), new Set(frame.links), config),
    ...ADAPTER_GRAMMAR,
    optimisticReferences: true,
  });

  test.each(CONFIGS)('phantom link and footnote definitions added and removed mid-stream [$label]', (config) => {
    const doc =
      'Uses [SPEC] and note[^A1] and [^A2].\n\nMiddle paragraph.\n\nMore [OTHER] here.\n\n' +
      'Closing paragraph one.\n\nClosing paragraph two.\n';
    const snapshots = codePointSnapshots(doc, 1);
    const n = snapshots.length;
    const frames: FramePair[] = snapshots.map((content, i) => {
      if (i < n * 0.25) return { content, footnotes: ['A1'], links: [] };
      if (i < n * 0.5) return { content, footnotes: ['A1', 'A2'], links: ['SPEC'] }; // add
      if (i < n * 0.75) return { content, footnotes: ['A2'], links: ['SPEC', 'OTHER'] }; // remove one, add one
      return { content, footnotes: [], links: ['OTHER'] }; // remove
    });
    const stats = runCrossChunk(`phantom churn [${config.label}]`, frames, crossChunkOptions(config));
    expect(stats.incrementalFrames).toBeGreaterThan(n / 2);
  });

  test.each(CONFIGS)("the chunk's own definition takes over from a phantom [$label]", (config) => {
    const doc =
      'See [SPEC] and note[^A1].\n\nMiddle paragraph.\n\n[SPEC]: /local "Local"\n\n' +
      'After the link definition.\n\n[^A1]: local footnote\n\nEnd [SPEC][^A1].\n';
    // Production subtracts the chunk's own labels from the phantom sets
    // (coordinationPreparation); the definition takes over the moment the
    // parser would see it, which the line-level check below approximates
    // from the side of keeping the phantom one frame too long.
    const frames: FramePair[] = codePointSnapshots(doc, 1).map((content) => ({
      content,
      footnotes: /^\[\^A1\]:/m.test(content) ? [] : ['A1'],
      links: /^\[SPEC\]:/m.test(content) ? [] : ['SPEC'],
    }));
    const stats = runCrossChunk(`phantom takeover [${config.label}]`, frames, crossChunkOptions(config));
    expect(stats.incrementalFrames).toBeGreaterThan(frames.length / 2);
  });

  test('a suffix change is a full parse; an unchanged suffix splices', () => {
    const doc = 'Uses [SPEC] here.\n\nMiddle paragraph.\n\nTail ';
    const frames: FramePair[] = [
      { content: doc, footnotes: [], links: ['SPEC'] },
      { content: `${doc}a`, footnotes: [], links: ['SPEC'] },
      { content: `${doc}ab`, footnotes: [], links: ['SPEC', 'X'] },
      { content: `${doc}abc`, footnotes: [], links: ['SPEC', 'X'] },
    ];
    const stats = runCrossChunk('suffix gate', frames, crossChunkOptions(CATALOG[0]));
    expect(stats.changes).toBe(1);
    expect(stats.results).toEqual([false, true, false, true]);
  });
});

describe('optimistic references — coordinated mode, open blocks', () => {
  // While the chunk ends inside an open fence or `$$` block, the phantom
  // suffix starts with a closer whose leading newline comes and goes as
  // each line ends. Only the definition lines matter to frozen references,
  // so those frames splice; every frame still equals a full parse.
  test.each(CONFIGS)('closer-only suffix changes splice [$label]', (config) => {
    const doc =
      'Uses [SPEC] and [^N].\n\nMiddle paragraph.\n\n```ts\nconst a = [1];\nconst b = 2;\n```\n\n' +
      '$$\nx = [SPEC]\n$$\n\nAfter.\n';
    const frames: FramePair[] = codePointSnapshots(doc, 1).map((content) => ({
      content,
      footnotes: ['N'],
      links: ['SPEC'],
    }));
    const stats = runCrossChunk(`closer churn [${config.label}]`, frames, (frame) => ({
      ...buildCrossChunkAdvanceOptions(new Set(frame.footnotes), new Set(frame.links), config),
      ...ADAPTER_GRAMMAR,
      optimisticReferences: true,
    }));
    const suffix = (content: string) => phantomSuffixCloser(content) + 'defs';
    const closerOnly = frames
      .map((frame, i) => i > 0 && suffix(frame.content) !== suffix(frames[i - 1].content))
      .map((changed, i) => (changed ? i : -1))
      .filter((i) => i > 0);
    // Non-vacuity: the stream does change the closer, and more than a
    // handful of those frames splice (some fall back for other reasons —
    // the boundary itself sits before the open block).
    expect(closerOnly.length).toBeGreaterThan(8);
    expect(stats.changes).toBe(0);
    expect(closerOnly.filter((i) => stats.results[i]).length).toBeGreaterThan(closerOnly.length / 2);
  });
});

describe('optimistic references — state lineage', () => {
  const doc = 'Cites [1] first.\n\nSecond paragraph.\n\n';
  const grown = `${doc}Third paragraph.\n\n`;

  test('the L4 rule keeps the caller deps key element for element, with no signature', () => {
    const options = buildAdvanceOptions(CATALOG[0]);
    const first = advanceIncrementalParse(null, doc, { ...options, optimisticReferences: false });
    expect(first.nextState.depsKey).toBe(options.depsKey);
    expect('referenceSignature' in first.nextState).toBe(false);
    const omitted = { ...options };
    delete omitted.optimisticReferences;
    expect(advanceIncrementalParse(null, doc, omitted).nextState.depsKey).toBe(options.depsKey);
  });

  test('the optimistic mode marks its deps key; switching modes drops the retained trees', () => {
    const l4 = { ...buildAdvanceOptions(CATALOG[0]), optimisticReferences: false };
    const optimistic = { ...l4, optimisticReferences: true };
    const a = advanceIncrementalParse(null, doc, optimistic);
    expect(a.nextState.depsKey.slice(0, -1)).toEqual(l4.depsKey);
    expect(a.nextState.depsKey).toHaveLength(l4.depsKey.length + 1);
    // Same mode: the unresolved [1] does not stop the splice.
    expect(advanceIncrementalParse(a.nextState, grown, optimistic).usedIncremental).toBe(true);
    // Mode switches are G0 misses in both directions, even on an append.
    expect(advanceIncrementalParse(a.nextState, grown, l4).usedIncremental).toBe(false);
    const b = advanceIncrementalParse(null, doc, l4);
    const c = advanceIncrementalParse(b.nextState, grown, optimistic);
    expect(c.usedIncremental).toBe(false);
    expect(c.mdast.children[0]).not.toBe(b.mdast.children[0]);
  });

  test('a definition arriving for a frozen reference forces a full parse, then splicing resumes', () => {
    const options = { ...buildAdvanceOptions(CATALOG[0]), ...ADAPTER_GRAMMAR, optimisticReferences: true };
    const a = advanceIncrementalParse(null, doc, options);
    const b = advanceIncrementalParse(a.nextState, grown, options);
    expect(b.usedIncremental).toBe(true);
    expect(b.boundary).toBeGreaterThan(0);
    const defined = `${grown}[1]: /one\n\n`;
    const c = advanceIncrementalParse(b.nextState, defined, options);
    expect(c.usedIncremental).toBe(false);
    expect(c).toMatchObject({ mdast: runFullWith(defined, options).mdast });
    const d = advanceIncrementalParse(c.nextState, `${defined}More.\n\n`, options);
    expect(d.usedIncremental).toBe(true);
  });
});

describe('optimistic references — prefix injection and tail edge cases', () => {
  // State sessions, seed 244222806. After another definition, four columns
  // of indentation let a link label start with `^`. Three start a footnote.
  test.each([
    ['three spaces', '   ', '^b', 'footnoteReference'],
    ['four spaces', '    ', '^b', 'linkReference'],
    ['a tab', '\t', '^b', 'linkReference'],
    ['a 999-character label', '    ', `^${'b'.repeat(998)}`, 'linkReference'],
    ['an ordinary label', '    ', 'b', 'linkReference'],
  ])('replays consecutive definitions with %s', (_, indent, label, type) => {
    const options = {
      ...buildCrossChunkAdvanceOptions(new Set(), new Set(), MATH_OFF_CATALOG[0]),
      gfmTaskListItems: true,
      optimisticReferences: true,
    };
    const prefix = `[a]: /u\n${indent}[${label}]: /v "Title"\n\nMiddle.\n\n`;
    const first = advanceIncrementalParse(null, `${prefix}See`, options);
    expect(first.nextState.stableBoundary).toBe(prefix.length);
    const content = `${prefix}See [${label}]`;
    const next = advanceIncrementalParse(first.nextState, content, options);
    const full = runFullWith(content, options);
    expect(next.mdast.children.at(-1)).toMatchObject({ children: [{ type: 'text' }, { type }] });
    expect(next.mdast).toEqual(full.mdast);
    expect(next.hast).toEqual(full.hast);
    if (type === 'footnoteReference' || !label.startsWith('^')) expect(next.usedIncremental).toBe(true);
  });

  // The adapters' own chain (no catalog plugins), in both reference modes.
  const chain = {
    remarkPlugins: buildCoreRemarkPlugins([]),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'review-'),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
  };
  const optionsIn = (optimisticReferences: boolean): AdvanceOptions => ({
    ...chain,
    depsKey: ['review'],
    defListEnabled: false,
    gfmTaskListItems: true,
    mathFlow: true,
    optimisticReferences,
  });
  test.each([
    // A footnote reference in a table cell past the header's width is never
    // rendered, and the prefix injection must not replay it as a call: a
    // full parse has no footer for it.
    ['a footnote in a cell past the table width', '| h |\n| - |\n| a | [^x] |\n\nNext.\n\n[^x]: X'],
    // The injection replays footnote bodies in front of its terminator
    // definition; a mention of the terminator's label there stays literal.
    [
      'a footnote body citing the injection terminator',
      '[^n]: [label][__aimd_injection_terminator__]\n\nsee[^n].\n\nTail',
    ],
    // The empty `<p>` of a stray `</p>`, before display math (whose KaTeX
    // output carries no position either).
    ['a stray </p> before display math', 'b</p>\n\n$$\nx\n$$\n'],
    // A nested definition's later lines, CR-only input: any line ending,
    // CR included, keeps them from being replayed outside their container.
    // Authored `<footnote-sup>` (this chain has no provenance check, so
    // sanitize keeps it): the repair still compares it, so the link inside
    // takes the new href.
    // U+FEFF at the very start of the tail is content, not a byte order mark.
    ['a U+FEFF opening the tail', 'See [1].\n\n\uFEFF# Heading'],
    ['a U+FEFF opening the tail, nothing unresolved', 'See.\n\n\uFEFF# Heading'],
    ['an authored <footnote-sup> around a link', '<footnote-sup>[link][a]</footnote-sup>\n\npara\n\n[a]: https://old'],
    ['a nested definition on CR-only input', 'First [1].\r\r> [x]:\r> /u\r\rMiddle.\r\rTail [x]'],
  ])('%s', (name, doc) => {
    for (const optimistic of [false, true]) {
      const frames = [doc, `${doc}!`, `${doc}2`, `${doc}2 more`];
      assertStreamEquivalenceFor(name, frames, optionsIn(optimistic), optimistic ? 'optimistic' : 'l4', {
        minIncrementalFrames: 0,
      });
    }
  });
});

test.each([
  ['a reference link', '[x<object>][r]</object>\n\n[r]: https://ex.com/1'],
  ['an inline link', '[x<marquee>](/u)</marquee>\n\n[a]: /u'],
])('a scope barrier inside %s keeps the link open for later blocks', (name, doc) => {
  // The barrier, opened and closed on one line, swallows the link's
  // generated `</a>`: parse5 reconstructs the `<a>` around every later block,
  // and nothing before the new block shows it.
  const chain = {
    remarkPlugins: buildCoreRemarkPlugins([]),
    rehypePlugins: buildCoreRehypePlugins(sanitizeSchema, 'review-'),
    remarkRehypeOptions: buildCoreRemarkRehypeOptions(false),
  };
  for (const optimisticReferences of [false, true]) {
    const options: AdvanceOptions = {
      ...chain,
      depsKey: ['review'],
      defListEnabled: false,
      gfmTaskListItems: true,
      mathFlow: true,
      optimisticReferences,
    };
    assertStreamEquivalenceFor(
      name,
      [doc, `${doc}\n\ntail`, `${doc}\n\ntail more`],
      options,
      String(optimisticReferences),
      {
        minIncrementalFrames: 0,
      }
    );
  }
});

test('the mode marker cannot collide with a deps key a caller passes', () => {
  const options = { ...buildAdvanceOptions(CATALOG[0]), ...ADAPTER_GRAMMAR };
  const doc = 'See [x].\n\nMiddle.\n\n[x]: /a';
  const a = advanceIncrementalParse(null, doc, {
    ...options,
    depsKey: [...options.depsKey, 'ai-markdown:optimistic-references'],
    optimisticReferences: false,
  });
  const b = advanceIncrementalParse(a.nextState, doc, { ...options, optimisticReferences: true });
  expect(b.usedIncremental).toBe(false);
});
