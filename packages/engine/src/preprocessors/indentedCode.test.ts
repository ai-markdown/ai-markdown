import { remarkDefinitionList } from 'remark-definition-list';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { expect, test, vi } from 'vitest';
import { createIndentCache, indentedCodeRanges } from './indentedCode';
import { createIncrementalLatexPreprocessor, preprocessLaTeX } from './latex';

// Count input reaching the block parser. Timing thresholds depend on the
// machine and would miss a prefix replay on a sufficiently fast runner.
const meter = vi.hoisted(() => ({ bytes: 0 }));
vi.mock(import('micromark'), async (original) => {
  const api = await original();
  return {
    ...api,
    preprocess() {
      const feed = api.preprocess();
      return (...args: Parameters<typeof feed>) => {
        meter.bytes += args[0].length;
        return feed(...args);
      };
    },
  };
});

const reference = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath, { singleDollarTextMath: false })
  .use(remarkDefinitionList);

test.each([
  'Term\n: A\n\n    $x$',
  'Term\n: A\n\n\t$x$',
  'Term\n: A\n\n      $x$',
  'Term\n:     $x$',
  '> Term\n> : A\n>\n>     $x$',
  ':     $x$',
  'intro\n    $x$\n\n    $y$\n\n    $z$',
  '>\r\n    \\[x\\]\r\n    $y$\r\n',
  '>     $x$\n    $y$\n\n>     $z$',
  '>     $x$\n>\n>     $y$\n',
  '- item\n    - child\n\n        $x$\n\n            $y$',
  '-     - $x$\n- -     $y$\n',
  '1.     $x$\r\n2.     $y$\r\n',
  '- a\n  - b\n\n    $x$\n\n        $y$',
  '> ~~~txt\n>     $x$\n> ~~~\n\n    $y$',
  '$$\n    $$\nx\n$$\n\n    $$\n    code',
  '| x |\n| - |\n    $y$\n',
  '[^n]: intro\n\n        $x$\n\n    $y$',
  'a\n\n  \t$x$\t😀\n    \uFEFF$y$\n',
  '    foo\n  \n   \n    \n$$\nx\n',
  '>     foo\n>     \n>    \n\n$$\n',
  '-     foo\n      \n    \n\n$$\n',
  '    foo\r\n  \t\n$$\n',
])('matches remark block positions for complete and partial appends: %j', (source) => {
  const cache = createIndentCache();
  for (let end = 1; end <= source.length; end++) {
    const prefix = source.slice(0, end);
    const actual = indentedCodeRanges(prefix, '', cache) ?? [];
    expect(actual).toEqual(indentedCodeRanges(prefix, '') ?? []);
  }
  const expected: { start: number; end: number }[] = [];
  visit(reference.parse(source), 'code', ({ position }) => {
    const start = position!.start.offset!;
    if (/[ \t]/.test(source[start])) expected.push({ start, end: position!.end.offset! });
  });
  expect(indentedCodeRanges(source, '', cache) ?? []).toEqual(expected);
});

test.each([
  ['Term\n: A\n\n    $x$', 'Term\n: A\n\n    $$x$$', 'Term\n: A\n\n    $x$'],
  ['Term\n: A\n\n\t\\(x\\)', 'Term\n: A\n\n\t$$x$$', 'Term\n: A\n\n\t\\(x\\)'],
  ['Term\n:     $x$', 'Term\n:     $x$', 'Term\n:     $$x$$'],
])('uses the active definition-list grammar across frozen prefixes in %j', (body, enabled, disabled) => {
  for (const enginePlugins of [undefined, []]) {
    const options = { enginePlugins, freezeThreshold: 0, backoff: false };
    const stream = createIncrementalLatexPreprocessor(options);
    let input = 'Start $t$.\n\n';
    stream(input);
    for (const char of body) {
      input += char;
      expect(stream(input)).toBe(preprocessLaTeX(input, options));
    }
    expect(stream(input)).toBe('Start $$t$$.\n\n' + (enginePlugins ? disabled : enabled));
  }
});

test.each([
  '1. a\n    [^bcd]: $x$\n\n        $y$',
  '-     [^bcd]: $x$\n\n      $y$',
  '- a\n    - [bcd]: </u v> "t"\n\n        $x$',
  '>     $x$\n>\t| a | b |\n> | - | - |\n> | `c` | ==d== |',
  '- a\n\n\t~~~~abc\n\t$x$\n\t~~~~\n\n      $y$',
  '-\t$$ab\n\t$x$\n\t$$\n\n\t    $y$',
])('a line may arrive in any two or three parts: %j', (source) => {
  const whole = indentedCodeRanges(source, '', createIndentCache(), true);
  for (let first = 1; first < source.length; first++)
    for (let second = first + 1; second <= source.length; second++) {
      const cache = createIndentCache();
      indentedCodeRanges(source.slice(0, first), '', cache, true);
      indentedCodeRanges(source.slice(0, second), '', cache, true);
      expect(indentedCodeRanges(source, '', cache, true), `${first}, ${second}`).toEqual(whole);
    }
});

test('a late partial line uses the preceding flow and resets at the next container', () => {
  const cache = createIndentCache();
  const source = '~~~js\n    $literal$\n    more\n';
  expect(indentedCodeRanges(source, '', cache)).toEqual([]);
  let input = source;
  for (const part of ['    $', 'x$\r', '\n~~~\n\n- item\n\n', '      $', 'y$\n', '\n    $z$']) {
    input += part;
    expect(indentedCodeRanges(input, '', cache)).toEqual(indentedCodeRanges(input, ''));
  }
});

test('a pending list marker settles before a following math delimiter needs classification', () => {
  const head = 'Math $x$.\n\n-     -';
  const normalized = 'Math $$x$$.\n\n-     -';
  for (const [suffix, expected] of [
    [' $x$', ' $x$'],
    ['\r\n\r\n$x$', '\r\n\r\n$$x$$'],
  ]) {
    const stream = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    expect(stream(head)).toBe(normalized);
    let input = head;
    for (const char of suffix) {
      input += char;
      expect(stream(input)).toBe(preprocessLaTeX(input));
    }
    expect(stream(input)).toBe(normalized + expected);
  }
});

test.each(['\n', '\r\n'])('truncating an open formula preserves whitespace that belongs to code (%j)', (nl) => {
  const head = 'Math $x$.' + nl.repeat(2);
  const normalized = 'Math $$x$$.' + nl.repeat(2);
  for (const line of ['    ', '  \t', '\t', '     ']) {
    const code = '    foo' + nl + line;
    const tail = nl + '$$' + nl + 'x';
    const stream = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
    let input = head;
    stream(input);
    for (const part of [...code, ...tail, nl, '$$', nl, 'after']) {
      input += part;
      expect(stream(input)).toBe(preprocessLaTeX(input));
    }
    expect(preprocessLaTeX(head + code + tail)).toBe(normalized + code);
    expect(stream(input)).toBe(normalized + code + tail + nl + '$$' + nl + 'after');
  }
});

test('HTML immediately before displays does not cause a block parser replay at each opener', () => {
  const stream = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
  let source = 'Math $x$\n\n';
  stream(source);
  meter.bytes = 0;
  for (let n = 0; n < 60; n++) {
    stream((source += '<div>X</div>\n'));
    stream((source += '$$\nx\n\n    y\n$$\n\n'));
  }
  expect(meter.bytes).toBeLessThanOrEqual(source.length * 2);
  expect(stream(source)).toBe(preprocessLaTeX(source));
});

test.each([
  ['~~~js\n', '    const a = "$n$";\n', 1200],
  ['> ~~~sh\n', '> echo "$HOME/$USER"\n', 400],
  ['- intro\n', '    - price $n$\n', 400],
  ['', '    print("$n$")\n', 400],
] as const)('feeds each complete line to the block parser once after %j', (head, line, count) => {
  const stream = createIncrementalLatexPreprocessor();
  let source = 'Formula $x$\n\n';
  // The first static snapshot intentionally retains no tokenizer.
  stream(source);
  meter.bytes = 0;
  stream((source += head));
  for (let n = 0; n < count; n++) {
    source += line;
    stream(source);
  }
  expect(meter.bytes).toBe(source.length);
  expect(stream(source)).toBe(preprocessLaTeX(source));
  // An edit discards all block/container state.
  expect(stream('text\n    $x$')).toBe('text\n    $$x$$');
});

test.each([
  '~~~js\n    const a = 1;\n~~~\n',
  '    a = 1;\n    b = 2;\n',
  'Term\n: A short definition\n\n    A longer definition.\n',
])('ordinary indentation needs no document tokenizer for line-local math: %j', (body) => {
  const stream = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
  meter.bytes = 0;
  const input = 'Price $100. Formula $x$.\n\n' + body.repeat(20);
  expect(stream(input)).toBe(preprocessLaTeX(input));
  expect(meter.bytes).toBe(0);
  // Late syntax must still use the original document's container state.
  const next = input + '\n    $code$\n\n$$\nx';
  expect(stream(next)).toBe(preprocessLaTeX(next));
  expect(meter.bytes).toBeGreaterThan(0);
});

test('completed links in a single long paragraph do not keep replaying settled lines', () => {
  const stream = createIncrementalLatexPreprocessor({ freezeThreshold: 0, backoff: false });
  let source = '';
  meter.bytes = 0;
  for (let i = 0; i < 100; i++) {
    source += '[item](/' + i + '?$a=1&$b=2) and $x$.\n';
    stream(source);
  }
  // At most one full line for the cut and one for its quiescence probe.
  expect(meter.bytes).toBeLessThanOrEqual(2 * source.length);
  expect(stream(source)).toBe(preprocessLaTeX(source));
});
