/* global console, process */

// Diagnostic corpus, deliberately including ambiguous and malformed input.
// Compare against a previously built ESM entry to reject new structural
// changes or mark losses, without baking parser-version-specific totals in.
import { pathToFileURL } from 'node:url';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { remarkMarkHighlight } from '../dist/index.js';

const baseline = process.argv[2] ? (await import(pathToFileURL(process.argv[2]))).remarkMarkHighlight : undefined;
if (process.argv[2] && typeof baseline !== 'function') throw new Error('Expected a remarkMarkHighlight export');
const writers = [{}, { emphasis: '_' }, { strong: '_' }, { emphasis: '_', strong: '_' }].map((options) => {
  const writer = (plugin) => unified().use(remarkParse).use(plugin).use(remarkStringify, options);
  return { options, current: writer(remarkMarkHighlight), previous: baseline && writer(baseline) };
});

let seed = 20261215;
function pick(values) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return values[Math.floor((seed * values.length) / 2 ** 32)];
}

const markers = ['*', '_', '**', '__', '***', '___'];
const sides = [
  '',
  'word',
  '中',
  '!',
  '(',
  ')',
  '`c`',
  '**a**',
  'a ',
  ' a',
  '_i_',
  '*e*',
  '=',
  '\\=',
  'a=b',
  '[](/url)',
  '漢字 🐈',
];
const wrap = (body, marker = pick(markers)) => marker + pick(sides) + body + pick(sides) + marker;
const structure = (tree) => JSON.stringify(tree, (key, value) => (key === 'position' ? undefined : value));
const marks = (json) => json.match(/"type":"mark"/g)?.length ?? 0;
const counts = { checked: 0, changed: 0, lostMark: 0 };
const comparison = { previousChanged: 0, previousLostMark: 0, repaired: 0, regressions: 0 };

for (let i = 0; i < 16000; i++) {
  const source = wrap(wrap(wrap('test'), '=='));
  const { current, previous, options } = pick(writers);
  const tree = current.parse(source);
  const expected = structure(tree);
  if (!marks(expected)) continue;
  counts.checked++;

  const output = current.stringify(tree);
  const actual = structure(current.parse(output));
  const before = previous && structure(current.parse(previous.stringify(tree)));
  if (before && before !== expected) {
    comparison.previousChanged++;
    if (marks(before) < marks(expected)) comparison.previousLostMark++;
  }
  if (actual === expected) {
    if (before && before !== expected) comparison.repaired++;
    continue;
  }
  counts.changed++;
  const lost = marks(actual) < marks(expected);
  if (lost) counts.lostMark++;
  const regression = before && (before === expected || (lost && marks(before) === marks(expected)));
  if (regression) comparison.regressions++;
  if (regression || counts.changed <= 3) console.log({ source, options, output, lost });
}

console.log(counts);
if (baseline) console.log(comparison);
if (comparison.regressions) process.exitCode = 1;
