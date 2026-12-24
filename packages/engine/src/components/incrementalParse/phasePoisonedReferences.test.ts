import { describe, expect, test } from 'vitest';
import { computeFreezeBoundary } from './computeFreezeBoundary';
import { assertStreamEquivalence } from './spliceArbiterHarness';
import { engineProbe } from './conformanceOracles';
import { CATALOG } from './testPluginCatalog';

const cases = [
  { kind: 'footnote', ref: '[^b]', definition: '[^b]:', tail: '[^b]: probe body\n' },
  { kind: 'link', ref: '[b]', definition: '[b]: /ghost', tail: '[b]: /real\n' },
];
for (const config of CATALOG) {
  describe(config.label, () => {
    for (const { kind, ref, definition, tail } of cases) {
      for (const eol of ['\n', '\r\n', '\r']) {
        test(`${kind} after ambiguous HTML/math with ${JSON.stringify(eol)}`, () => {
          const doc = `${ref}\n\n|\n--\n<y>\n$$\n\n$$\n${definition}\n\n$$\n`.replaceAll('\n', eol);
          const suffix = tail.replaceAll('\n', eol);
          const scan = computeFreezeBoundary(doc, { defListEnabled: config.defList });
          expect(scan.boundary).toBe(0);
          for (let cut = 1; cut < doc.length; cut++) {
            assertStreamEquivalence(`poisoned ${kind} cut=${cut}`, [doc.slice(0, cut), doc, doc + suffix], config, {
              minIncrementalFrames: 0,
            });
          }
        });
      }
    }
  });
}
test('the original oracle footnote collision matches a full parse', () => {
  const doc =
    '```\nconst x = "[a]<div>";\n```\rclaim[^b] made\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n| a | b |\n| - | - |\n<x-y/>\nrow follower\r\n$$\ne = mc^2\n\n$$\n\nsee [b] maybe, or [b][b] even ![b]\n\n<svg/>\r\r$$\ne = mc^2\n\n$$\n\n```\nconst x = "[a]<div>";\n```\r\n\r\n[^b]: body text\n\n    indented continuation\r\r[^\u6ce8\u4e00]: body text\n\n    indented continuation\n\n$$\ne = mc^2\n\n';
  const result = engineProbe(
    doc,
    '[^b]: probe body\n',
    CATALOG.find((c) => c.label === 'display-only')!
  );
  expect(result.disagreement).toBeNull();
});
test('definitions settled before uncertain syntax still release earlier references', () => {
  const doc = '[^b]\n\n[^b]: body\n\n|\n--\n<y>\n$$\n\n';
  expect(computeFreezeBoundary(doc, { defListEnabled: false }).boundary).toBeGreaterThan(0);
});

test('an unrelated stable prefix still splices while the unresolved reference stays in the tail', () => {
  const prefix = 'stable paragraph\n\n';
  const first = prefix + '[^b]\n\n';
  const doc = first + '|\n--\n<y>\n$$\n\n$$\n[^b]:\n\n$$\n';
  const scan = computeFreezeBoundary(doc, { defListEnabled: false });
  expect(scan.boundary).toBe(prefix.length);
  assertStreamEquivalence('stable prefix before poisoned definition', [first, doc, doc + '[^b]: body\n'], CATALOG[0]);
});

// Only `[^a b]`, which cannot be a footnote's label, is a link for good.
describe('a footnote label with a link resource behind it', () => {
  test.each(['[^a](/u) w', '![^a](/u) w', '[^a]() w', '[x [^a](/u) y](/v) w', '[^a][b] w'])('%s', (head) => {
    const text = `${head}\n\n[b]: /b\n\n[^a]: note\n\nend\n`;
    for (const config of CATALOG)
      assertStreamEquivalence(
        head,
        Array.from(text, (_, i) => text.slice(0, i + 1)),
        config,
        { minIncrementalFrames: 0 }
      );
  });
  test('white space in the label leaves a link', () => {
    expect(computeFreezeBoundary('[^a b](/u) w\n\nend\n\n', { defListEnabled: false }).boundary).toBeGreaterThan(0);
  });
});

test.each([
  ['[b]: <u>"t"', '[b]: /b'],
  ['[b]: <u>(t)', '[b]: /b'],
  ['[b]: </i>"t"', '[b]: /b'],
  ['[^a b]: /u garbage', '[^a b]: /real'],
  ['[^a b](/u `text`)', '[^a b]: /real'],
  ['[docs](/keys "Type `") See [guide] for \\`.', '[guide]: /real'],
  ['a <img title="`"> [guide] with \\`', '[guide]: /real'],
  ['[docs](/wiki/A_(B) "Type `") See [guide] for \\`.', '[guide]: /real'],
  ['Use \\` with [guide], then type \\`.', '[guide]: /real'],
  ['[docs](/help "Press ( or `") See [guide] for \\`.', '[guide]: /real'],
  ['see [a]\n\n[a]: /fake\n:-\nrow', '[a]: /real'],
  ...[
    '|h|\n|-|\n    code\np',
    'h\n:-\n    code',
    '-\n  para\n:-',
    '[^n]: note\n\n    more',
    '-\n  code\np\n:-',
    'h\n:-\n*\np',
    'p | q\n===\n|---|',
    '[b]: /b\n--',
    '- x\n--',
    '-\n  x\n--',
  ].map((above): [string, string] => [`[a]\n\n${above}\n<br>\n<pre>\n\n[a]: /fake\n\n</pre>`, '[a]: /real']),
  ['[a]\n\n[a]: /a|\\|\n-|-\nrow\n\nx', '[a]: /real'],
  ['see [a]\n\n|\n|---|\n<br>\n<pre>\n\n[a]: /fake\n\n</pre>\n\np', '[a]: /real'],
  ['[a]\n\nh\n:-\n<br>\n~~~\n\n~~~\n[a]: /fake\n\n~~~', '[a]: /real'],
  ['see [a]\n\n[a]: /fake\n| - |\nrow', '[a]: /real'],
  // GFM only rules out spaces, tabs and line endings in a footnote's label.
  ['See [^a\u00a0b](/u)', '[^a\u00a0b]: x'],
])('the label in %j can still change', (line, definition) => {
  const text = `${line}\n\nw\n\n${definition}\n\nend\n`;
  for (const config of CATALOG)
    assertStreamEquivalence(
      line,
      Array.from(text, (_, i) => text.slice(0, i + 1)),
      config,
      { minIncrementalFrames: 0 }
    );
});
