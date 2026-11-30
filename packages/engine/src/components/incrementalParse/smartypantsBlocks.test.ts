/**
 * SmartyPants decides a quote from the tokens next to it, so a block's
 * quotes must not read the block before it: the splice path parses the
 * tail without the frozen prefix. A definition term is a block of its own
 * (#97): after a paragraph, `"Term"` opens its quote whether the term is
 * parsed with the paragraph or alone.
 */
import { describe, expect, test } from 'vitest';
import { advanceIncrementalParse, type AdvanceOptions } from './advanceIncrementalParse';
import { codePointSnapshots } from './codePointSnapshots';
import { assertStreamEquivalenceFor, runFullWith } from './spliceArbiterHarness';
import { ADAPTER_GRAMMAR, buildAdvanceOptions, CATALOG } from './testPluginCatalog';

const CONFIG = CATALOG.find((config) => config.label === 'defaults-all-on')!;
const optionsFor = (optimisticReferences: boolean): AdvanceOptions => ({
  ...buildAdvanceOptions(CONFIG),
  ...ADAPTER_GRAMMAR,
  optimisticReferences,
});

const DOCS = [
  'First.\n\n"Term"\n: desc',
  'First [1].\n\n"Term"\n: desc',
  'He said "hi\n\n"Term" and 中文"引号"中文\n: "desc" -- more...',
  'y\n\n"!Word" ends here.\n\nNext "line".',
  "台北's population\n\n他写'台北's 夜景'为题\n\n选中'*90s*'标签",
  "中文'*90s* 与 '90s的音乐\n\n写作'*90s𠮷*'即可\n\n把'甲'**'乙'**连起来",
  "he said ``中文''\n\n他说\"甲''又说\"乙\"。\n\n术语're-entry'在此",
];

describe('smartypants reads each block alone', () => {
  for (const [label, optimistic] of [
    ['conservative', false],
    ['optimistic', true],
  ] as const) {
    test(`the issue's two frames splice and equal the full parse [${label}]`, () => {
      const options = optionsFor(optimistic);
      const first = advanceIncrementalParse(null, DOCS[0], options);
      const second = advanceIncrementalParse(first.nextState, `${DOCS[0]}!`, options);
      expect(second.usedIncremental).toBe(true);
      expect(second.hast).toEqual(runFullWith(`${DOCS[0]}!`, options).hast);
      expect(JSON.stringify(second.hast)).toContain('“Term”');
    });

    test.each(DOCS)(`every code point equals a full parse [${label}]: %j`, (doc) => {
      assertStreamEquivalenceFor(doc, codePointSnapshots(doc, 1), optionsFor(optimistic), label, {
        minIncrementalFrames: 0,
      });
    });
  }
});
