/* global console, process */

// Deliberately includes ambiguous and malformed input. Only inputs the
// installed parser recognizes as highlights participate in the check.
// A previous ESM entry is optional. Any changed tree fails even without it.
import { pathToFileURL } from 'node:url';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { remarkMarkHighlight } from '../dist/index.js';

const baseline = process.argv[2] ? (await import(pathToFileURL(process.argv[2]))).remarkMarkHighlight : undefined;
if (process.argv[2] && typeof baseline !== 'function') throw new Error('Expected a remarkMarkHighlight export');
const preferences = [{}, { emphasis: '_' }, { strong: '_' }, { emphasis: '_', strong: '_' }];
function createWriters(plugins) {
  return preferences.map((options) => {
    const writer = (plugin) => unified().use(remarkParse).use(plugins).use(plugin).use(remarkStringify, options);
    return { options, current: writer(remarkMarkHighlight), previous: baseline && writer(baseline) };
  });
}
const plain = createWriters([]);
const gfm = createWriters([remarkGfm]);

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

function check(source, first = 0, writers = plain) {
  const tree = writers[0].current.parse(source);
  const expected = structure(tree);
  if (!marks(expected)) return;
  for (let i = 0; i < writers.length; i++) {
    const { current, previous, options } = writers[(first + i) % writers.length];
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
}

for (let i = 0; i < 16000; i++) {
  const source = wrap(wrap(wrap('test'), '=='));
  // Keep the original seed sequence and extend each sample to all four
  // writer preferences, starting with the originally selected one.
  check(source, pick([0, 1, 2, 3]));
}

const runs = [...markers, '*__', '_**', '**_', '__*'];
const edges = ['a', '!', '_a', 'a_', '(a'];
const span = (run, value) => run + value + [...run].reverse().join('');
for (const outer of runs) {
  for (const inner of runs) {
    for (const left of edges) {
      for (const right of edges) {
        const last = span(inner, right);
        check(span(outer, '==' + left + '==' + last));
        for (const first of runs) {
          check(span(outer, '==' + span(first, left) + last + '=='));
          check(span(outer, '==' + span(first, left + last) + '=='));
        }
      }
    }
  }
}

// A label can pair attention differently from an isolated paragraph.
// Exercise that boundary both inside and around GFM attention and cells.
const mixed = ['*', '_', '**', '__', '*_', '_*'];
const contexts = [
  '#',
  '[#](/)',
  '[#][ref]\n\n[ref]: /',
  '~~#~~',
  '| # |\n| - |',
  '| [#](/) |\n| - |',
  '~~#~~ _==*a*==_',
  '[~~#~~](/)',
];
for (const outer of mixed) {
  for (const inner of mixed) {
    for (const text of ['「重点」', 'a ~~b~~', '~~z~~*中==b==*', '~~z~~', '中', 'x']) {
      const body = span(outer, '==' + span(inner, text) + '==');
      for (const context of contexts) check(context.replace('#', body), 0, gfm);
    }
  }
}

console.log(counts);
if (baseline) console.log(comparison);
if (!counts.checked || counts.changed) process.exitCode = 1;
